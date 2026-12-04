import sharp from 'sharp';
import path from 'path';
import { mkdir } from 'fs/promises';

export interface NormalizedBox {
    ymin: number; // 0 - 1000
    xmin: number; // 0 - 1000
    ymax: number; // 0 - 1000
    xmax: number; // 0 - 1000
}

/**
 * Computer-Vision Receipt Detector using Sharp raw pixel analysis:
 * Detects 1 or multiple distinct receipts (Kassenzettel / Belege) placed on a background
 * via adaptive background-difference + luminance thresholding, morphological closing,
 * connected-component labeling, and vertical valley splitting.
 */
export async function detectReceiptBoxesCV(buffer: Buffer): Promise<NormalizedBox[]> {
    try {
        const GRID = 240;
        const { data, info } = await sharp(buffer)
            .rotate()
            .resize(GRID, GRID, { fit: 'fill' })
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });

        const W = info.width;
        const H = info.height;
        const channels = info.channels;

        const lum = new Float32Array(W * H);
        const rArr = new Float32Array(W * H);
        const gArr = new Float32Array(W * H);
        const bArr = new Float32Array(W * H);

        for (let i = 0; i < W * H; i++) {
            const r = data[i * channels];
            const g = data[i * channels + 1];
            const b = data[i * channels + 2];
            rArr[i] = r;
            gArr[i] = g;
            bArr[i] = b;
            lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        }

        // 1. Sample outer border pixels (top, bottom, left, right 4px margin) to estimate table/background color
        const borderLums: number[] = [];
        let borderRSum = 0;
        let borderGSum = 0;
        let borderBSum = 0;
        let borderCount = 0;

        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                if (x < 4 || x >= W - 4 || y < 4 || y >= H - 4) {
                    const idx = y * W + x;
                    borderLums.push(lum[idx]);
                    borderRSum += rArr[idx];
                    borderGSum += gArr[idx];
                    borderBSum += bArr[idx];
                    borderCount++;
                }
            }
        }

        borderLums.sort((a, b) => a - b);
        const medianBorderLum = borderLums[Math.floor(borderLums.length * 0.5)] || 100;
        const bgR = borderRSum / Math.max(1, borderCount);
        const bgG = borderGSum / Math.max(1, borderCount);
        const bgB = borderBSum / Math.max(1, borderCount);

        const allLums = Array.from(lum).sort((a, b) => a - b);
        const p55Lum = allLums[Math.floor(allLums.length * 0.55)] || 140;
        const p85Lum = allLums[Math.floor(allLums.length * 0.85)] || 200;

        // If the border is already bright white (>215) and uniform, the image is likely already a cropped scan
        if (medianBorderLum > 220 && p85Lum - medianBorderLum < 25) {
            return [{ ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 }];
        }

        const lumThreshold = Math.max(
            medianBorderLum + 24,
            Math.min(p55Lum, (medianBorderLum + p85Lum) * 0.5)
        );

        // 2. Build binary paper mask (1 = receipt paper, 0 = table background)
        const rawMask = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) {
            const colorDist = Math.hypot(rArr[i] - bgR, gArr[i] - bgG, bArr[i] - bgB);
            const isBrightPaper = lum[i] >= lumThreshold && colorDist > 22;
            const isVeryBright = lum[i] >= Math.max(185, medianBorderLum + 32);
            if (isBrightPaper || isVeryBright) {
                rawMask[i] = 1;
            }
        }

        // 3. Morphological Closing (dilate radius 2, then erode radius 2) to fuse text holes inside a receipt
        //    without merging separate receipts separated by >= 5 grid cells (~2% gap)
        const dilate = (src: Uint8Array, radius: number): Uint8Array => {
            const dst = new Uint8Array(W * H);
            for (let y = 0; y < H; y++) {
                for (let x = 0; x < W; x++) {
                    let found = 0;
                    for (let dy = -radius; dy <= radius && !found; dy++) {
                        const ny = y + dy;
                        if (ny < 0 || ny >= H) continue;
                        for (let dx = -radius; dx <= radius; dx++) {
                            const nx = x + dx;
                            if (nx < 0 || nx >= W) continue;
                            if (src[ny * W + nx]) {
                                found = 1;
                                break;
                            }
                        }
                    }
                    dst[y * W + x] = found;
                }
            }
            return dst;
        };

        const erode = (src: Uint8Array, radius: number): Uint8Array => {
            const dst = new Uint8Array(W * H);
            for (let y = 0; y < H; y++) {
                for (let x = 0; x < W; x++) {
                    let allOne = 1;
                    for (let dy = -radius; dy <= radius && allOne; dy++) {
                        const ny = y + dy;
                        if (ny < 0 || ny >= H) continue;
                        for (let dx = -radius; dx <= radius; dx++) {
                            const nx = x + dx;
                            if (nx < 0 || nx >= W) continue;
                            if (!src[ny * W + nx]) {
                                allOne = 0;
                                break;
                            }
                        }
                    }
                    dst[y * W + x] = allOne;
                }
            }
            return dst;
        };

        // Light opening (radius 1) to remove tiny noise specs, then closing (radius 2) to solidify receipts
        const opened = dilate(erode(rawMask, 1), 1);
        const closed = erode(dilate(opened, 2), 2);

        // 4. Connected-Component Labeling (Flood Fill)
        const visited = new Uint8Array(W * H);
        const rawBoxes: {
            minX: number;
            minY: number;
            maxX: number;
            maxY: number;
            area: number;
        }[] = [];

        const minComponentPixels = Math.floor(W * H * 0.03); // At least 3% of image area

        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const startIdx = y * W + x;
                if (!closed[startIdx] || visited[startIdx]) continue;

                const queue: number[] = [startIdx];
                visited[startIdx] = 1;

                let minX = x;
                let maxX = x;
                let minY = y;
                let maxY = y;
                let area = 0;

                while (queue.length > 0) {
                    const curr = queue.pop()!;
                    const cy = Math.floor(curr / W);
                    const cx = curr % W;
                    area++;

                    if (cx < minX) minX = cx;
                    if (cx > maxX) maxX = cx;
                    if (cy < minY) minY = cy;
                    if (cy > maxY) maxY = cy;

                    const neighbors = [
                        cy > 0 ? (cy - 1) * W + cx : -1,
                        cy < H - 1 ? (cy + 1) * W + cx : -1,
                        cx > 0 ? cy * W + (cx - 1) : -1,
                        cx < W - 1 ? cy * W + (cx + 1) : -1,
                    ];

                    for (const nIdx of neighbors) {
                        if (nIdx >= 0 && closed[nIdx] && !visited[nIdx]) {
                            visited[nIdx] = 1;
                            queue.push(nIdx);
                        }
                    }
                }

                const boxW = maxX - minX + 1;
                const boxH = maxY - minY + 1;
                if (area >= minComponentPixels && boxW >= W * 0.1 && boxH >= H * 0.15) {
                    rawBoxes.push({ minX, minY, maxX, maxY, area });
                }
            }
        }

        // 5. Valley Splitting: If a single wide box spans >55% width, check if there is a vertical gap
        //    (e.g. 2 receipts touching at one corner)
        const finalGridBoxes: typeof rawBoxes = [];

        for (const b of rawBoxes) {
            const boxW = b.maxX - b.minX + 1;
            const boxH = b.maxY - b.minY + 1;

            if (boxW > W * 0.52) {
                // Compute vertical column projection inside [minX..maxX, minY..maxY]
                const colCounts = new Float32Array(boxW);
                for (let cx = b.minX; cx <= b.maxX; cx++) {
                    let sum = 0;
                    for (let cy = b.minY; cy <= b.maxY; cy++) {
                        sum += closed[cy * W + cx];
                    }
                    colCounts[cx - b.minX] = sum / boxH;
                }

                // Search for a deep vertical valley in the middle 25%..75% of the box
                const searchStart = Math.floor(boxW * 0.25);
                const searchEnd = Math.floor(boxW * 0.75);
                let minDensity = 1.0;
                let splitOffset = -1;

                for (let i = searchStart; i <= searchEnd; i++) {
                    if (colCounts[i] < minDensity) {
                        minDensity = colCounts[i];
                        splitOffset = i;
                    }
                }

                if (minDensity < 0.12 && splitOffset > 0) {
                    const splitX = b.minX + splitOffset;
                    finalGridBoxes.push({
                        minX: b.minX,
                        minY: b.minY,
                        maxX: Math.max(b.minX + 10, splitX - 2),
                        maxY: b.maxY,
                        area: Math.floor(b.area / 2),
                    });
                    finalGridBoxes.push({
                        minX: Math.min(b.maxX - 10, splitX + 2),
                        minY: b.minY,
                        maxX: b.maxX,
                        maxY: b.maxY,
                        area: Math.floor(b.area / 2),
                    });
                    continue;
                }
            }

            finalGridBoxes.push(b);
        }

        if (finalGridBoxes.length === 0) {
            return [{ ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 }];
        }

        // Sort left-to-right, top-to-bottom and convert to 0..1000 coordinates with 2% padding
        finalGridBoxes.sort((a, b) => {
            if (Math.abs(a.minY - b.minY) > H * 0.35) {
                return a.minY - b.minY;
            }
            return a.minX - b.minX;
        });

        const PAD = 18; // 1.8% padding around receipt edges
        return finalGridBoxes.map(b => ({
            ymin: Math.max(0, Math.round((b.minY / H) * 1000) - PAD),
            xmin: Math.max(0, Math.round((b.minX / W) * 1000) - PAD),
            ymax: Math.min(1000, Math.round((b.maxY / H) * 1000) + PAD),
            xmax: Math.min(1000, Math.round((b.maxX / W) * 1000) + PAD),
        }));
    } catch (error) {
        console.error('CV Receipt Detection Error:', error);
        return [{ ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 }];
    }
}

/**
 * Rechnet eine normierte Box [0..1000] in Pixel des *gedrehten* Bildes um.
 *
 * sharp().metadata() liefert immer die Maße der gespeicherten Pixel – also vor
 * der EXIF-Drehung. iPhone-Hochformatfotos sind oft quer gespeichert mit
 * Orientation 6 oder 8; dann sind Breite und Höhe nach .rotate() vertauscht.
 * Vorher wurde mit den ungedrehten Maßen gerechnet → falscher Ausschnitt oder
 * "extract_area: bad extract area".
 */
export function computeCropRect(
    rawWidth: number,
    rawHeight: number,
    orientation: number | undefined,
    box: NormalizedBox
): { left: number; top: number; width: number; height: number } {
    const swapped = (orientation ?? 1) >= 5; // 5–8 = um 90°/270° gedreht
    const W = swapped ? rawHeight : rawWidth;
    const H = swapped ? rawWidth : rawHeight;

    const top = Math.min(H - 1, Math.max(0, Math.floor((box.ymin / 1000) * H)));
    const left = Math.min(W - 1, Math.max(0, Math.floor((box.xmin / 1000) * W)));
    const bottom = Math.min(H, Math.ceil((box.ymax / 1000) * H));
    const right = Math.min(W, Math.ceil((box.xmax / 1000) * W));

    // Mindestgröße 32 px, aber nie über den Bildrand hinaus
    const width = Math.min(W - left, Math.max(32, right - left));
    const height = Math.min(H - top, Math.max(32, bottom - top));

    return { left, top, width, height };
}

/**
 * Crops a normalized box [0..1000] from the image buffer, optimizes contrast & sharpness for OCR,
 * saves it to /public/uploads/, and returns both its public URL and the cropped Buffer.
 */
export async function cropBoxFromBuffer(
    buffer: Buffer,
    box: NormalizedBox,
    prefix: string = 'crop'
): Promise<{ fileUrl: string; croppedBuffer: Buffer; fileSize: number }> {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadDir, { recursive: true });

    const metadata = await sharp(buffer).metadata();

    if (!metadata.width || !metadata.height) {
        throw new Error('Bild-Metadaten konnten nicht gelesen werden.');
    }

    const { left, top, width, height } = computeCropRect(
        metadata.width,
        metadata.height,
        metadata.orientation,
        box
    );

    const filename = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const outputPath = path.join(uploadDir, filename);

    const croppedBuffer = await sharp(buffer)
        .rotate()
        .extract({ left, top, width, height })
        .linear(1.06, -3)
        .sharpen()
        .jpeg({ quality: 90 })
        .toBuffer();

    await sharp(croppedBuffer).toFile(outputPath);

    return {
        fileUrl: `/uploads/${filename}`,
        croppedBuffer,
        fileSize: croppedBuffer.length,
    };
}
