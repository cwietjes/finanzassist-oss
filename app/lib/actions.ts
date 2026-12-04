'use server';

import { revalidatePath } from 'next/cache';
import {
    updateDocument,
    deleteDocument as deleteDocumentData,
    updateLineItem,
    addLineItem,
    deleteLineItem,
    getDocument,
    getDocuments,
    addDocument,
    saveUserSettings,
    mergeDocumentsByIds
} from './data';
import { Document, LineItem, UserSettings } from './document-model';
import { processDocument, processCustomCropBoxes } from './document-processor';
import { detectReceiptBoxesCV, NormalizedBox } from './receipt-cropper';
import { processPdf } from './pdf-processor';
import { enrichDocumentIntelligence } from './smart-merge';
import { auth } from "@/auth";
import fs from 'fs/promises';
import { resolveUploadPath, sanitizeFileUrl, PLACEHOLDER_FILE_URL } from './upload-path';
import { errMsg } from './errors';

function revalidateAllDashboardPaths() {
    revalidatePath('/');
    revalidatePath('/dashboard');
    revalidatePath('/dashboard/documents');
    revalidatePath('/dashboard/finance');
    revalidatePath('/dashboard/finance/calendar');
    revalidatePath('/dashboard/statistics');
    revalidatePath('/dashboard/prices');
    revalidatePath('/dashboard/housing');
    revalidatePath('/dashboard/export');
}

export async function togglePaymentStatus(documentId: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const doc = await getDocument(session.user.id, documentId);
    if (!doc) return { success: false, error: 'Not found' };

    const newStatus = doc.status === 'paid' ? 'pending' : 'paid';
    await updateDocument(session.user.id, documentId, { status: newStatus });

    revalidateAllDashboardPaths();
    return { success: true, status: newStatus };
}

export async function deleteDocument(documentId: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const ok = await deleteDocumentData(session.user.id, documentId);
    revalidateAllDashboardPaths();
    return { success: ok };
}

export async function updateDocumentAction(id: string, data: Partial<Document>) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const updated = await updateDocument(session.user.id, id, data);
    revalidateAllDashboardPaths();
    return { success: Boolean(updated), document: updated };
}

export async function updateLineItemAction(id: string, data: Partial<LineItem>) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    await updateLineItem(session.user.id, id, data);
    revalidateAllDashboardPaths();
    return { success: true };
}

export async function addLineItemAction(receiptId: string, data: Partial<LineItem>) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const item = await addLineItem(session.user.id, receiptId, data);
    revalidateAllDashboardPaths();
    return { success: Boolean(item), item };
}

export async function deleteLineItemAction(id: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const ok = await deleteLineItem(session.user.id, id);
    revalidateAllDashboardPaths();
    return { success: ok };
}

export async function createManualDocumentAction(data: Partial<Document>) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const newDoc: Document = {
        id: '',
        title: data.title || 'Manueller Eintrag',
        category: data.category || 'Sonstiges',
        fileUrl: sanitizeFileUrl(data.fileUrl) || PLACEHOLDER_FILE_URL,
        date: data.date || new Date().toISOString(),
        dueDate: data.dueDate,
        warrantyEndDate: data.warrantyEndDate,
        amount: Number(data.amount) || 0,
        currency: data.currency || 'EUR',
        status: data.status || 'paid',
        aiSummary: data.aiSummary || 'Manuell erfasster Beleg / Eintrag.',
        isSubscription: Boolean(data.isSubscription),
        subscriptionFrequency: data.subscriptionFrequency || null,
        meterReading: data.meterReading,
        healthData: data.healthData,
        disposalData: data.disposalData,
        lineItems: data.lineItems || [],
        createdAt: new Date().toISOString(),
    };

    const created = await addDocument(session.user.id, newDoc);
    revalidateAllDashboardPaths();
    return { success: true, document: created };
}

export async function updateSettingsAction(data: Partial<UserSettings>) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    await saveUserSettings(session.user.id, data);
    revalidateAllDashboardPaths();
    return { success: true };
}

export async function mergeDocumentsAction(docIds: string[]) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Nicht angemeldet' };
    if (!docIds || docIds.length < 2) {
        return { success: false, error: 'Bitte mindestens 2 Dokumente zum Zusammenfügen auswählen.' };
    }

    const merged = await mergeDocumentsByIds(session.user.id, docIds, 'manual');
    if (!merged) {
        return { success: false, error: 'Zusammenfügen fehlgeschlagen.' };
    }

    revalidateAllDashboardPaths();
    return { success: true, document: merged };
}

export async function dismissDuplicateAction(documentId: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    const doc = await getDocument(session.user.id, documentId);
    if (!doc) return { success: false, error: 'Not found' };

    const cleanedTags = (doc.ocrSearchTags || []).filter(t => t !== '#Duplikat-Verdacht');
    await updateDocument(session.user.id, documentId, {
        isPossibleDuplicate: false,
        ocrSearchTags: cleanedTags,
    });

    revalidateAllDashboardPaths();
    return { success: true };
}

export async function bulkDeleteDocumentsAction(docIds: string[]) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Unauthorized' };

    for (const id of docIds) {
        await deleteDocumentData(session.user.id, id);
    }

    revalidateAllDashboardPaths();
    return { success: true };
}

export async function rescanDocumentAction(documentId: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Nicht angemeldet' };

    const existing = await getDocument(session.user.id, documentId);
    if (!existing) return { success: false, error: 'Dokument nicht gefunden' };

    if (!existing.fileUrl || existing.fileUrl.includes('placeholder-receipt')) {
        return {
            success: false,
            error: 'Dieser Eintrag besitzt keine hochgeladene Bild- oder PDF-Datei zum Scannen.',
        };
    }

    try {
        const filePath = resolveUploadPath(existing.fileUrl);
        if (!filePath) throw new Error('Ungültiger Dateipfad für diesen Beleg.');
        const fileBuffer = await fs.readFile(filePath);
        const isPdf = existing.fileUrl.toLowerCase().endsWith('.pdf');

        const extractedList = isPdf
            ? await processPdf(fileBuffer, existing.fileUrl)
            : await processDocument(fileBuffer, 'image/jpeg', existing.fileUrl);

        if (!extractedList || extractedList.length === 0) {
            return { success: false, error: 'Keine Daten aus der Datei extrahiert.' };
        }

        const primary = extractedList[0];
        // Combine line items if multiple blocks were returned on the same receipt
        const combinedLineItems = extractedList.flatMap(d => d.lineItems || []);
        const totalExtractedAmount =
            extractedList.reduce((sum, d) => sum + (d.amount || 0), 0) || existing.amount;

        const allDocs = await getDocuments(session.user.id);
        const otherDocs = allDocs.filter(d => d.id !== existing.id);

        const enriched = enrichDocumentIntelligence(
            {
                ...existing,
                title: primary.title || existing.title,
                category: primary.category || existing.category,
                date: primary.date || existing.date,
                dueDate: primary.dueDate || existing.dueDate,
                warrantyEndDate: primary.warrantyEndDate || existing.warrantyEndDate,
                amount: totalExtractedAmount,
                currency: primary.currency || existing.currency || 'EUR',
                status: primary.status || existing.status,
                ocrText: extractedList.map(d => d.ocrText || '').filter(Boolean).join('\n\n') || existing.ocrText,
                aiSummary: primary.aiSummary || existing.aiSummary,
                lineItems: combinedLineItems.length > 0 ? combinedLineItems : existing.lineItems,
                healthData: primary.healthData || existing.healthData,
                disposalData: primary.disposalData || existing.disposalData,
                meterReading: primary.meterReading || existing.meterReading,
                isSubscription: primary.isSubscription ?? existing.isSubscription,
                subscriptionFrequency: primary.subscriptionFrequency ?? existing.subscriptionFrequency,
                ocrSearchTags: primary.ocrSearchTags || existing.ocrSearchTags,
            },
            otherDocs
        );

        // Run Price-Shock check against other existing documents
        if (enriched.lineItems && enriched.lineItems.length > 0) {
            let hasPriceShock = false;
            enriched.lineItems = enriched.lineItems.map(item => {
                let lastPrice = 0;
                for (const oldDoc of otherDocs) {
                    const match = oldDoc.lineItems?.find(
                        i => i.productName.trim().toLowerCase() === item.productName.trim().toLowerCase()
                    );
                    if (match) {
                        lastPrice = match.amount / (match.quantity || 1);
                        break;
                    }
                }
                const currentUnitPrice = item.amount / (item.quantity || 1);
                if (lastPrice > 0 && currentUnitPrice > lastPrice * 1.10) {
                    hasPriceShock = true;
                    return { ...item, priceShock: true };
                }
                return item;
            });
            enriched.priceShock = hasPriceShock;
        }

        const updated = await updateDocument(session.user.id, existing.id, enriched);
        revalidateAllDashboardPaths();

        return {
            success: true,
            document: updated,
        };
    } catch (error: unknown) {
        console.error('Rescan error:', error);
        return {
            success: false,
            error: `Erneutes Scannen fehlgeschlagen: ${errMsg(error) || 'Dateifehler'}`,
        };
    }
}

export async function bulkRescanDocumentsAction(docIds: string[]) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Nicht angemeldet' };

    let successCount = 0;
    for (const id of docIds) {
        const res = await rescanDocumentAction(id);
        if (res.success) successCount++;
    }

    revalidateAllDashboardPaths();
    return { success: successCount > 0, count: successCount };
}

export async function detectCropBoxesAction(documentId: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Nicht angemeldet', boxes: [] as NormalizedBox[] };

    const existing = await getDocument(session.user.id, documentId);
    if (!existing || !existing.fileUrl || existing.fileUrl.includes('placeholder-receipt')) {
        return { success: false, error: 'Kein gültiges Belegbild vorhanden.', boxes: [] as NormalizedBox[] };
    }

    try {
        const filePath = resolveUploadPath(existing.fileUrl);
        if (!filePath) throw new Error('Ungültiger Dateipfad für diesen Beleg.');
        const fileBuffer = await fs.readFile(filePath);
        const boxes = await detectReceiptBoxesCV(fileBuffer);
        return { success: true, boxes };
    } catch (error: unknown) {
        return {
            success: false,
            error: errMsg(error) || 'Fehler bei der automatischen Kassenzettel-Erkennung.',
            boxes: [{ ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 }],
        };
    }
}

export async function cropAndSplitDocumentAction(
    documentId: string,
    customBoxes?: NormalizedBox[]
) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Nicht angemeldet' };

    const existing = await getDocument(session.user.id, documentId);
    if (!existing || !existing.fileUrl || existing.fileUrl.includes('placeholder-receipt')) {
        return {
            success: false,
            error: 'Dieser Eintrag besitzt keine Bilddatei zum Ausschneiden.',
        };
    }

    if (existing.fileUrl.toLowerCase().endsWith('.pdf')) {
        return {
            success: false,
            error: 'PDF-Dateien benötigen keinen Bildzuschnitt.',
        };
    }

    try {
        const filePath = resolveUploadPath(existing.fileUrl);
        if (!filePath) throw new Error('Ungültiger Dateipfad für diesen Beleg.');
        const fileBuffer = await fs.readFile(filePath);

        let extractedDocs: Document[] = [];

        if (customBoxes && customBoxes.length > 0) {
            extractedDocs = await processCustomCropBoxes(fileBuffer, customBoxes, existing.fileUrl);
        } else {
            // Automatic CV + AI multi-receipt crop & split
            extractedDocs = await processDocument(fileBuffer, 'image/jpeg', existing.fileUrl);
        }

        if (!extractedDocs || extractedDocs.length === 0) {
            return { success: false, error: 'Kein Kassenzettel zum Ausschneiden erkannt.' };
        }

        const allDocs = await getDocuments(session.user.id);
        const otherDocs = allDocs.filter(d => d.id !== existing.id);
        const savedResults: Document[] = [];

        for (let i = 0; i < extractedDocs.length; i++) {
            const enriched = enrichDocumentIntelligence(extractedDocs[i], otherDocs);

            if (i === 0) {
                const updatedPrimary = await updateDocument(session.user.id, existing.id, {
                    title: enriched.title,
                    category: enriched.category,
                    fileUrl: enriched.fileUrl,
                    fileSize: enriched.fileSize,
                    date: enriched.date,
                    dueDate: enriched.dueDate,
                    warrantyEndDate: enriched.warrantyEndDate,
                    amount: enriched.amount,
                    currency: enriched.currency,
                    status: enriched.status,
                    ocrText: enriched.ocrText,
                    aiSummary: enriched.aiSummary,
                    lineItems: enriched.lineItems,
                    ocrSearchTags: enriched.ocrSearchTags,
                    rawTextLabels: enriched.rawTextLabels,
                });
                if (updatedPrimary) savedResults.push(updatedPrimary);
            } else {
                const createdExtra = await addDocument(session.user.id, enriched);
                savedResults.push(createdExtra);
            }
        }

        revalidateAllDashboardPaths();
        return {
            success: true,
            count: savedResults.length,
            primaryDocument: savedResults[0],
            documents: savedResults,
        };
    } catch (error: unknown) {
        console.error('Crop and split error:', error);
        return {
            success: false,
            error: `Ausschneiden fehlgeschlagen: ${errMsg(error) || 'Unbekannter Fehler'}`,
        };
    }
}

export async function saveGeminiApiKeyAction(rawKey: string) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: 'Nicht angemeldet' };
    // Der Schlüssel gilt serverweit – Demo-Nutzer dürfen ihn nicht ändern.
    if (session.user.isDemo) return { success: false, error: 'Im Demo-Modus nicht erlaubt' };

    const cleanedKey = (rawKey || '').trim().replace(/^["']|["']$/g, '');
    if (!cleanedKey || cleanedKey.length < 20) {
        return { success: false, error: 'Bitte einen gültigen Google Gemini API-Key eingeben.' };
    }

    try {
        const testRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanedKey)}`
        );
        if (!testRes.ok) {
            return {
                success: false,
                error: 'Google hat diesen API-Key abgelehnt (API_KEY_INVALID). Bitte erstelle unter aistudio.google.com/apikey einen neuen Key.',
            };
        }

        process.env.GOOGLE_API_KEY = cleanedKey;

        const fs = await import('fs/promises');
        const path = await import('path');
        const envPath = path.join(process.cwd(), '.env.local');
        let envContent = '';
        try {
            envContent = await fs.readFile(envPath, 'utf8');
        } catch {
            envContent = '';
        }

        if (/^GOOGLE_API_KEY=.*$/m.test(envContent)) {
            envContent = envContent.replace(/^GOOGLE_API_KEY=.*$/m, `GOOGLE_API_KEY=${cleanedKey}`);
        } else {
            envContent = `${envContent.trimEnd()}\nGOOGLE_API_KEY=${cleanedKey}\n`;
        }

        await fs.writeFile(envPath, envContent, 'utf8');
        revalidateAllDashboardPaths();
        return { success: true };
    } catch (e: unknown) {
        return { success: false, error: errMsg(e) || 'Fehler beim Prüfen des API-Keys.' };
    }
}
