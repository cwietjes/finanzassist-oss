import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import prisma from '../../lib/prisma';
import { addDocument, getDocuments, getStorageUsage, updateDocument } from '../../lib/data';
import { processDocument } from '../../lib/document-processor';
import { processPdf } from '../../lib/pdf-processor';
import { shouldAutoMerge, mergeDocumentsData, enrichDocumentIntelligence } from '../../lib/smart-merge';
import { triggerWebhook } from '../../lib/webhook';
import { auth } from "@/auth";


export async function POST(request: NextRequest) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
        }

        const dbUser = await prisma.user.findUnique({
            where: { id: session.user.id }
        });

        if (!dbUser) {
            return NextResponse.json(
                { success: false, message: 'Benutzer existiert nicht mehr in der Datenbank. Bitte neu anmelden.' },
                { status: 401 }
            );
        }

        const data = await request.formData();
        const file: File | null = data.get('file') as unknown as File;

        if (!file) {
            return NextResponse.json({ success: false, message: 'Keine Datei gefunden' }, { status: 400 });
        }

        const bytes = await file.arrayBuffer();
        let buffer: Buffer = Buffer.from(bytes);

        // -- 1. Check Storage Limit (2GB) --
        const isDemo = Boolean(session.user.isDemo);
        const MAX_STORAGE = 2 * 1024 * 1024 * 1024;
        const currentStorage = await getStorageUsage(session.user.id);

        if (currentStorage + buffer.length > MAX_STORAGE) {
            return NextResponse.json({
                success: false,
                message: isDemo ? 'Demo-Speicher voll (2GB). Bitte registriere dich!' : 'Speicher voll (2GB Limit erreicht)'
            }, { status: 400 });
        }

        // -- 2. Save File to Disk --
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const extension = isPdf ? 'pdf' : 'jpg';

        const sanitizedBase = (file.name.split('.')[0] || 'document').replace(/[^a-zA-Z0-9_-]/g, '');
        const filename = `${uniqueSuffix}-${sanitizedBase}.${extension}`;

        const uploadDir = join(process.cwd(), 'public', 'uploads');
        await mkdir(uploadDir, { recursive: true });

        const filePath = join(uploadDir, filename);
        const fileUrl = `/uploads/${filename}`;

        if (isPdf) {
            await writeFile(filePath, buffer);
        } else {
            // iPhone-Fotos (HEIC/HEIF) – am Inhalt erkannt, nicht nur am Namen. sharp kann HEVC im Docker-Image nicht
            // dekodieren, daher Umwandlung in reinem JavaScript (heic-convert), danach normaler JPEG-Weg.
            const brand = buffer.subarray(4, 12).toString('latin1');
            const isHeic = /^ftyp(heic|heix|hevc|hevx|mif1|msf1)/.test(brand) || /\.hei[cf]$/i.test(file.name) || /image\/hei[cf]/.test(file.type);

            if (isHeic) {
                const heicConvert = (await import('heic-convert')).default;
                try {
                    buffer = Buffer.from(await heicConvert({ buffer, format: 'JPEG', quality: 0.9 }));
                } catch (e) {
                    throw new Error(`HEIC konnte nicht umgewandelt werden: ${(e as Error).message}`);
                }
                await sharp(buffer).rotate().jpeg({ quality: 90 }).toFile(filePath);
            } else {
                await sharp(buffer)
                    .rotate() // Auto-orient based on EXIF
                    .jpeg({ quality: 90 })
                    .toFile(filePath);
            }
        }

        // -- 3. Process with AI --
        const extractedDocs = isPdf
            ? await processPdf(buffer, fileUrl)
            : await processDocument(buffer, 'image/jpeg', fileUrl);

        // -- 4. Smart Logic: Auto-Merge, Duplicate Detection, Auto-Tagging & Price Shock --
        const existingDocs = await getDocuments(session.user.id);
        // Sort by upload timestamp (createdAt) descending for Auto-Merge proximity checks
        const recentUploads = [...existingDocs].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        // Sort by invoice date descending for Price Shock comparison
        existingDocs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        const savedDocuments = [];
        let autoMergedCount = 0;
        let autoMergeReason = '';

        for (let doc of extractedDocs) {
            if (!doc.fileUrl) {
                doc.fileUrl = fileUrl;
            }
            doc.fileSize = Math.round(buffer.length / Math.max(1, extractedDocs.length));
            doc.createdAt = new Date().toISOString();

            // Enrich with Auto-Categorization, Smart Tagging, Duplicate Detection & Overdue Ampel
            doc = enrichDocumentIntelligence(doc, existingDocs);

            if (doc.lineItems && doc.lineItems.length > 0) {
                doc.lineItems = doc.lineItems.map(item => {
                    let lastPrice = 0;
                    for (const oldDoc of existingDocs) {
                        const match = oldDoc.lineItems?.find(
                            i => i.productName.trim().toLowerCase() === item.productName.trim().toLowerCase()
                        );
                        if (match) {
                            lastPrice = match.amount / (match.quantity || 1);
                            break;
                        }
                    }

                    if (lastPrice > 0) {
                        const currentUnitPrice = item.amount / (item.quantity || 1);
                        if (currentUnitPrice > lastPrice * 1.10) {
                            item.priceShock = true;
                            doc.priceShock = true;
                        }
                    }
                    return item;
                });
            }

            // Check Auto-Merge ONLY when a single document/page was uploaded (never merge separate receipts cropped from a multi-receipt photo!)
            let mergedTargetDoc = null;
            if (extractedDocs.length === 1) {
                for (const candidate of recentUploads.slice(0, 5)) {
                    const check = shouldAutoMerge(doc, candidate);
                    if (check.shouldMerge) {
                        const mergedPayload = await mergeDocumentsData([candidate, doc], 'auto', check.reason);
                        mergedTargetDoc = await updateDocument(session.user.id, candidate.id, mergedPayload);
                        if (mergedTargetDoc) {
                            autoMergedCount++;
                            autoMergeReason = check.reason;
                            const idx = recentUploads.findIndex(r => r.id === candidate.id);
                            if (idx >= 0) recentUploads[idx] = mergedTargetDoc;
                        }
                        break;
                    }
                }
            }

            if (mergedTargetDoc) {
                savedDocuments.push(mergedTargetDoc);
                triggerWebhook(mergedTargetDoc).catch(err => console.error('Webhook Error', err));
            } else {
                const savedDoc = await addDocument(session.user.id, doc);
                savedDocuments.push(savedDoc);
                if (extractedDocs.length === 1) {
                    recentUploads.unshift(savedDoc);
                }
                triggerWebhook(savedDoc).catch(err => console.error('Webhook Error', err));
            }
        }

        return NextResponse.json({
            success: true,
            autoMerged: autoMergedCount > 0,
            multiCropped: extractedDocs.length > 1,
            message:
                autoMergedCount > 0
                    ? `⚡ Mehrseitiger Beleg automatisch zusammengefügt (${autoMergeReason})`
                    : savedDocuments.length > 1
                    ? `✂️ ${savedDocuments.length} Kassenzettel auf dem Bild erkannt, einzeln ausgeschnitten & verarbeitet!`
                    : 'Beleg erfolgreich verarbeitet',
            documents: savedDocuments,
            document: savedDocuments[0],
        });
    } catch (error) {
        console.error('Upload error:', error);
        return NextResponse.json({ success: false, message: explainUploadError(error) }, { status: 500 });
    }
}

/**
 * Übersetzt technische Fehler in eine Meldung mit Grund und nächstem Schritt.
 * So ist die Ursache in der App sichtbar, auch ohne Zugriff auf die Server-Logs.
 */
function explainUploadError(error: unknown): string {
    const e = error as { code?: string; name?: string; message?: string };
    const msg = String(e?.message || error || '');
    if (e?.code === 'EACCES' || e?.code === 'EROFS' || /permission denied/i.test(msg))
        return 'Upload fehlgeschlagen: Der Server darf den Upload-Ordner nicht beschreiben (Rechteproblem im Docker-Volume /app/public/uploads).';
    if (e?.code === 'ENOSPC')
        return 'Upload fehlgeschlagen: Auf dem Server ist kein Speicherplatz mehr frei.';
    if (/heif|heic|unsupported image format|Input buffer contains unsupported/i.test(msg))
        return 'Upload fehlgeschlagen: Dieses Bildformat (vermutlich iPhone-HEIC) kann der Server nicht lesen. Bitte als JPG hochladen oder am iPhone unter Einstellungen → Kamera → Formate „Maximale Kompatibilität“ wählen.';
    if (e?.name === 'TimeoutError' || /aborted|timeout/i.test(msg))
        return 'Upload fehlgeschlagen: Die lokale KI hat nicht rechtzeitig geantwortet. Läuft der Ollama-Rechner? Bitte gleich noch einmal versuchen.';
    if (/ECONNREFUSED|EHOSTUNREACH|ENOTFOUND|fetch failed/i.test(msg))
        return 'Upload fehlgeschlagen: Die lokale KI ist nicht erreichbar. Läuft der Ollama-Rechner?';
    if (/pdftoppm|pdf/i.test(msg))
        return `Upload fehlgeschlagen: Das PDF konnte nicht gelesen werden (${msg.slice(0, 120)}).`;
    if (/prisma|database|SQLITE/i.test(msg))
        return 'Upload fehlgeschlagen: Die Datenbank hat den Beleg nicht gespeichert. Bitte noch einmal versuchen.';
    return `Upload fehlgeschlagen: ${msg.replace(/\/(app|opt|home)\/[^\s'"]+/g, '…').slice(0, 160) || 'unbekannter Fehler'}`;
}
