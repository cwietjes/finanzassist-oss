import { Document } from './document-model';
import sharp from 'sharp';
import { callOllamaChat, OLLAMA_DISPLAY_NAME } from './ollama';
import { extractHeuristicDocumentData } from './gemini-key';
import { detectReceiptBoxesCV, cropBoxFromBuffer, NormalizedBox } from './receipt-cropper';
import { normalizeLineItemTotals } from './line-items';
import { errMsg } from './errors';
import type { RawAiJson } from './ai-json';

const SINGLE_RECEIPT_PROMPT = `Du bist eine präzise Beleg- und Dokumenten-KI. Analysiere das Bild.
Falls mehrere separate Kassenzettel/Belege auf dem Bild nebeneinander liegen, gib für JEDEN Beleg ein eigenes Objekt im "documents"-Array zurück (inkl. "boundingBox": [ymin, xmin, ymax, xmax] von 0 bis 1000).
Falls es ein einzelner Beleg ist, gib 1 Objekt im "documents"-Array zurück.

Format:
{
  "documents": [
    {
      "title": "Händler oder Dokumenttitel (z.B. REWE, EDEKA, Aral, Stadtwerke)",
      "category": "EINE von: Lebensmittel, Mobilität, Gastronomie, Wohnen, Freizeit, Finanzen, Steuern, Gesundheit, Abfall, Energie, Inventar, Einkäufe, Sonstiges",
      "date": "YYYY-MM-DD",
      "dueDate": "YYYY-MM-DD oder null",
      "warrantyEndDate": "YYYY-MM-DD (bei Elektronik/Geräten +2 Jahre ab Kaufdatum, sonst null)",
      "amount": 0.00,
      "currency": "EUR",
      "status": "paid" (bei Kassenbons) oder "pending" (bei offenen Rechnungen),
      "aiSummary": "Kurze deutsche Zusammenfassung in 1 Satz",
      "ocrText": "Wichtigster erkannter Text",
      "isSubscription": false,
      "subscriptionFrequency": "monthly" | "yearly" | null,
      "healthData": { "doctorName": "...", "specialty": "...", "diagnosis": "...", "appointmentDate": "YYYY-MM-DD" } | null,
      "disposalData": { "wasteType": "...", "nextPickup": "YYYY-MM-DD" } | null,
      "meterReading": { "type": "electricity" | "water" | "gas", "value": 0, "unit": "kWh" | "m3" } | null,
      "lineItems": [
        {
          "productName": "Artikelname",
          "amount": 0.00 (GESAMTPREIS der Zeile = Menge × Einzelpreis, wie rechts auf dem Bon),
          "currency": "EUR",
          "quantity": 1,
          "brandName": null,
          "brandType": "Brand" | "StoreBrand" | "Unknown",
          "category": "Lebensmittel"
        }
      ],
      "boundingBox": [0, 0, 1000, 1000]
    }
  ]
}
Gib NUR valides JSON zurück.`;

function mapAiDataToDocument(
    data: RawAiJson | null | undefined,
    fileUrl: string,
    fileSize: number,
    tokenBadge: string,
    cropNote?: string,
    originalSourceUrl?: string
): Document {
    const docId = Math.random().toString(36).slice(2, 11);
    const heuristic = extractHeuristicDocumentData(data?.ocrText || '', fileUrl);

    const baseSummary = data?.aiSummary || 'Automatisch per lokaler KI analysiert.';
    const fullSummary = `${cropNote ? `${cropNote} ` : ''}${baseSummary} ${tokenBadge}`.trim();

    const tags: string[] = Array.isArray(data?.ocrSearchTags) ? [...data.ocrSearchTags] : [];
    if (cropNote && !tags.includes('#Zugeschnitten')) {
        tags.push('#Zugeschnitten');
    }

    const rawLabels: string[] = Array.isArray(data?.rawTextLabels) ? [...data.rawTextLabels] : [];
    if (originalSourceUrl && originalSourceUrl !== fileUrl) {
        rawLabels.push(`source:${originalSourceUrl}`);
    }

    return {
        id: docId,
        internalId: `DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        title: data?.title || heuristic.title || 'Erfasster Beleg',
        category: data?.category || heuristic.category || 'Sonstiges',
        fileUrl,
        fileSize,
        date: data?.date || heuristic.date || new Date().toISOString(),
        dueDate: data?.dueDate || undefined,
        warrantyEndDate: data?.warrantyEndDate || undefined,
        amount:
            typeof data?.amount === 'number'
                ? data.amount
                : Number(data?.amount) || heuristic.amount || 0,
        currency: data?.currency || 'EUR',
        status: data?.status === 'paid' || data?.status === 'overdue' ? data.status : 'paid',
        ocrText: data?.ocrText || undefined,
        aiSummary: fullSummary,
        lineItems: normalizeLineItemTotals(Array.isArray(data?.lineItems)
            ? data.lineItems.map((li: RawAiJson) => ({
                  productName: li.productName || 'Artikel',
                  amount:
                      typeof li.amount === 'number'
                          ? li.amount
                          : Number(li.price || li.amount) || 0,
                  currency: li.currency || data?.currency || 'EUR',
                  quantity: Number(li.quantity) > 0 ? Number(li.quantity) : 1,
                  brandName: li.brandName || undefined,
                  brandType:
                      li.brandType === 'Brand' || li.brandType === 'StoreBrand'
                          ? li.brandType
                          : 'Unknown',
                  category: li.category || data?.category || 'Sonstiges',
                  expiryDate: li.expiryDate || undefined,
              }))
            : [], Number(data?.amount) || 0),
        healthData: data?.healthData || undefined,
        disposalData: data?.disposalData || undefined,
        meterReading: data?.meterReading || undefined,
        inventory: data?.inventory || undefined,
        isSubscription: Boolean(data?.isSubscription),
        subscriptionFrequency: data?.subscriptionFrequency || null,
        ocrSearchTags: tags,
        rawTextLabels: rawLabels,
        createdAt: new Date().toISOString(),
    };
}

async function analyzeBufferWithOllama(
    buffer: Buffer,
    taskLabel: string
): Promise<{ rawDocs: RawAiJson[]; tokenBadge: string }> {
    const optimizedVisionBuffer = await sharp(buffer)
        .rotate()
        .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();

    const base64Image = optimizedVisionBuffer.toString('base64');

    const ollamaRes = await callOllamaChat({
        taskName: taskLabel,
        format: 'json',
        temperature: 0.1,
        messages: [
            {
                role: 'user',
                content: SINGLE_RECEIPT_PROMPT,
                images: [base64Image],
            },
        ],
    });

    const jsonStr = ollamaRes.content.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(jsonStr);
    const rawDocs = Array.isArray(parsed.documents) ? parsed.documents : [parsed];
    const tokenBadge = `[${ollamaRes.displayName} • ${ollamaRes.totalTokens} Tokens • ${ollamaRes.tokensPerSec} tok/s]`;

    return { rawDocs, tokenBadge };
}

/**
 * Processes an uploaded image with automatic Multi-Receipt CV Detection + Cropping + AI OCR.
 */
export async function processDocument(
    fileBuffer: Buffer,
    _mimeType: string,
    originalUrl: string
): Promise<Document[]> {
    const heuristic = extractHeuristicDocumentData('', originalUrl);

    try {
        // 1. Computer Vision Multi-Receipt & Edge Detection
        const cvBoxes = await detectReceiptBoxesCV(fileBuffer);

        // Case A: CV clearly detected multiple distinct receipts on the photo (e.g. 2, 3, or 4 receipts side-by-side)
        if (cvBoxes.length > 1) {
            const results: Document[] = [];
            for (let i = 0; i < cvBoxes.length; i++) {
                const { fileUrl: croppedUrl, croppedBuffer, fileSize } = await cropBoxFromBuffer(
                    fileBuffer,
                    cvBoxes[i],
                    `beleg-${i + 1}v${cvBoxes.length}`
                );

                const { rawDocs, tokenBadge } = await analyzeBufferWithOllama(
                    croppedBuffer,
                    `Kassenzettel ${i + 1}/${cvBoxes.length} Scan`
                );
                const data = rawDocs[0] || {};
                results.push(
                    mapAiDataToDocument(
                        data,
                        croppedUrl,
                        fileSize,
                        tokenBadge,
                        `✂️ Kassenzettel ${i + 1} von ${cvBoxes.length} automatisch ausgeschnitten.`,
                        originalUrl
                    )
                );
            }
            return results;
        }

        // Case B: Single CV region -> check if it needs background trimming (e.g. receipt covers < 82% of photo)
        let workingUrl = originalUrl;
        let workingBuffer = fileBuffer;
        let workingSize = fileBuffer.length;
        let wasAutoTrimmed = false;

        if (cvBoxes.length === 1) {
            const b = cvBoxes[0];
            const areaRatio = ((b.xmax - b.xmin) * (b.ymax - b.ymin)) / (1000 * 1000);
            if (areaRatio < 0.82 && areaRatio > 0.05) {
                const cropped = await cropBoxFromBuffer(fileBuffer, b, 'autocrop');
                workingUrl = cropped.fileUrl;
                workingBuffer = cropped.croppedBuffer;
                workingSize = cropped.fileSize;
                wasAutoTrimmed = true;
            }
        }

        // 2. Run Ollama Vision on the image
        const { rawDocs, tokenBadge } = await analyzeBufferWithOllama(
            workingBuffer,
            'Beleg-Scan (Vision)'
        );

        // If Ollama itself found multiple receipts in the image (rawDocs.length > 1), crop each one out!
        if (rawDocs.length > 1) {
            const multiDocs: Document[] = [];
            const meta = await sharp(workingBuffer).rotate().metadata();
            const isLandscape = (meta.width || 1000) >= (meta.height || 1000);

            for (let i = 0; i < rawDocs.length; i++) {
                const data = rawDocs[i];
                let box: NormalizedBox | null = null;

                if (Array.isArray(data.boundingBox) && data.boundingBox.length === 4) {
                    const [ymin, xmin, ymax, xmax] = data.boundingBox.map(Number);
                    const isFullBox = ymin <= 20 && xmin <= 20 && ymax >= 980 && xmax >= 980;
                    if (!isFullBox && xmax > xmin + 50 && ymax > ymin + 50) {
                        box = { ymin, xmin, ymax, xmax };
                    }
                }

                // Fallback proportional split if the LLM recognized N receipts but didn't return distinct pixel coordinates
                if (!box) {
                    const step = 1000 / rawDocs.length;
                    const overlap = 25;
                    if (isLandscape) {
                        box = {
                            ymin: 0,
                            xmin: Math.max(0, Math.round(i * step - overlap)),
                            ymax: 1000,
                            xmax: Math.min(1000, Math.round((i + 1) * step + overlap)),
                        };
                    } else {
                        box = {
                            ymin: Math.max(0, Math.round(i * step - overlap)),
                            xmin: 0,
                            ymax: Math.min(1000, Math.round((i + 1) * step + overlap)),
                            xmax: 1000,
                        };
                    }
                }

                const cropped = await cropBoxFromBuffer(
                    workingBuffer,
                    box,
                    `split-${i + 1}v${rawDocs.length}`
                );

                multiDocs.push(
                    mapAiDataToDocument(
                        data,
                        cropped.fileUrl,
                        cropped.fileSize,
                        tokenBadge,
                        `✂️ Kassenzettel ${i + 1} von ${rawDocs.length} ausgeschnitten.`,
                        originalUrl
                    )
                );
            }

            return multiDocs;
        }

        // Single receipt result
        return [
            mapAiDataToDocument(
                rawDocs[0] || {},
                workingUrl,
                workingSize,
                tokenBadge,
                wasAutoTrimmed ? '✂️ Automatisch freigestellt.' : undefined,
                originalUrl
            ),
        ];
    } catch (error: unknown) {
        console.error('❌ Local Ollama Vision Error:', errMsg(error) || error);

        return [
            {
                id: 'fallback-' + Date.now(),
                internalId: `DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
                title: heuristic.title,
                category: heuristic.category,
                fileUrl: originalUrl,
                date: heuristic.date,
                amount: heuristic.amount,
                currency: 'EUR',
                status: 'pending',
                aiSummary: `Lokale KI (${OLLAMA_DISPLAY_NAME}) nicht erreichbar (${errMsg(error) || 'Timeout'}). Bitte sicherstellen, dass Ollama auf Port 11434 läuft.`,
                createdAt: new Date().toISOString(),
            },
        ];
    }
}

/**
 * Crops specific user-defined or auto-detected boxes from an existing image buffer and runs OCR on each cropped receipt.
 */
export async function processCustomCropBoxes(
    fileBuffer: Buffer,
    boxes: NormalizedBox[],
    originalUrl: string
): Promise<Document[]> {
    const results: Document[] = [];
    for (let i = 0; i < boxes.length; i++) {
        const { fileUrl: croppedUrl, croppedBuffer, fileSize } = await cropBoxFromBuffer(
            fileBuffer,
            boxes[i],
            `crop-${i + 1}v${boxes.length}`
        );

        try {
            const { rawDocs, tokenBadge } = await analyzeBufferWithOllama(
                croppedBuffer,
                `Ausschnitt ${i + 1}/${boxes.length} Scan`
            );
            results.push(
                mapAiDataToDocument(
                    rawDocs[0] || {},
                    croppedUrl,
                    fileSize,
                    tokenBadge,
                    boxes.length > 1
                        ? `✂️ Kassenzettel ${i + 1} von ${boxes.length} ausgeschnitten.`
                        : '✂️ Kassenzettel zugeschnitten.',
                    originalUrl
                )
            );
        } catch {
            results.push(
                mapAiDataToDocument(
                    { title: `Ausgeschnittener Beleg ${i + 1}` },
                    croppedUrl,
                    fileSize,
                    `[${OLLAMA_DISPLAY_NAME}]`,
                    '✂️ Kassenzettel ausgeschnitten.',
                    originalUrl
                )
            );
        }
    }
    return results;
}
