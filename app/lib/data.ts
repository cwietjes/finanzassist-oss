import prisma from './prisma';
import { Document, LineItem, PaymentStatus, UserSettings } from './document-model';
import { mergeDocumentsData } from './smart-merge';
import fs from 'fs/promises';
import { resolveUploadPath, sanitizeFileUrl, keepFileOnDelete, PLACEHOLDER_FILE_URL } from './upload-path';
import type { Prisma } from '@prisma/client';

function safeJsonParse<T>(value: string | null | undefined): T | undefined {
    if (!value) return undefined;
    try {
        return JSON.parse(value) as T;
    } catch {
        return undefined;
    }
}

function normalizeStatus(status?: string | null, dueDate?: Date | string | null): PaymentStatus {
    if (status === 'paid' || status === 'completed' || status === 'processed') return 'paid';
    if (status === 'overdue') return 'overdue';
    if (dueDate) {
        const due = dueDate instanceof Date ? dueDate : new Date(dueDate);
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        if (!isNaN(due.getTime()) && due < todayStart) {
            return 'overdue';
        }
    }
    return 'pending';
}

type ReceiptWithItems = Prisma.ReceiptGetPayload<{ include: { lineItems: true } }>;

function mapPrismaReceiptToDocument(doc: ReceiptWithItems): Document {
    return {
        ...doc,
        date: doc.date instanceof Date ? doc.date.toISOString() : new Date(doc.date).toISOString(),
        dueDate: doc.dueDate ? (doc.dueDate instanceof Date ? doc.dueDate.toISOString() : new Date(doc.dueDate).toISOString()) : undefined,
        createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date(doc.createdAt).toISOString(),
        originalDate: doc.date,

        internalId: doc.internalId || undefined,
        aiSummary: doc.aiSummary || undefined,
        ocrText: doc.ocrText || undefined,

        healthData: safeJsonParse(doc.healthData),
        disposalData: safeJsonParse(doc.disposalData),
        meterReading: safeJsonParse(doc.meterReading),
        inventory: safeJsonParse(doc.inventory),
        rawTextLabels: safeJsonParse(doc.rawTextLabels),
        ocrSearchTags: safeJsonParse(doc.ocrSearchTags),

        category: doc.category as Document['category'],
        status: normalizeStatus(doc.status, doc.dueDate),
        subscriptionFrequency: doc.subscriptionFrequency as Document['subscriptionFrequency'],

        isSubscription: Boolean(doc.isSubscription),
        isPossibleDuplicate: Boolean(doc.isPossibleDuplicate),
        priceShock: Boolean(doc.priceShock),

        warrantyEndDate: doc.warrantyEndDate
            ? (doc.warrantyEndDate instanceof Date ? doc.warrantyEndDate.toISOString() : new Date(doc.warrantyEndDate).toISOString())
            : undefined,

        lineItems: (doc.lineItems || []).map((li) => ({
            ...li,
            id: li.id,
            documentId: li.receiptId,
            category: li.category || undefined,
            brandName: li.brandName || undefined,
            brandType: (li.brandType as LineItem['brandType']) || undefined,
            expiryDate: li.expiryDate
                ? (li.expiryDate instanceof Date ? li.expiryDate.toISOString() : new Date(li.expiryDate).toISOString())
                : undefined,
            priceShock: Boolean(li.priceShock),
        })),
    };
}

export async function getDocuments(userId: string): Promise<Document[]> {
    try {
        const docs = await prisma.receipt.findMany({
            where: { userId },
            include: { lineItems: true },
            orderBy: { date: 'desc' }
        });

        return docs.map(mapPrismaReceiptToDocument);
    } catch (error) {
        console.error('Error fetching documents:', error);
        return [];
    }
}

export async function getStorageUsage(userId: string): Promise<number> {
    try {
        const result = await prisma.receipt.aggregate({
            where: { userId },
            _sum: { fileSize: true }
        });
        return result._sum.fileSize || 0;
    } catch (error) {
        console.error('Error fetching storage usage:', error);
        return 0;
    }
}

export async function getDocument(userId: string, id: string): Promise<Document | null> {
    try {
        const doc = await prisma.receipt.findFirst({
            where: { id, userId },
            include: { lineItems: true }
        });

        if (!doc) return null;
        return mapPrismaReceiptToDocument(doc);
    } catch (error) {
        console.error('Error fetching document:', error);
        return null;
    }
}

export async function addDocument(userId: string, data: Document): Promise<Document> {
    try {
        const { lineItems, id, originalDate, createdAt, ...rest } = data;

        const prismaData: Prisma.ReceiptUncheckedCreateInput = {
            userId,
            internalId: rest.internalId || `DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            title: rest.title || 'Unbenanntes Dokument',
            category: rest.category || 'Sonstiges',
            fileUrl: sanitizeFileUrl(rest.fileUrl) || PLACEHOLDER_FILE_URL,
            fileSize: rest.fileSize || 0,
            date: rest.date ? new Date(rest.date) : new Date(),
            dueDate: rest.dueDate ? new Date(rest.dueDate) : null,
            warrantyEndDate: rest.warrantyEndDate ? new Date(rest.warrantyEndDate) : null,
            amount: typeof rest.amount === 'number' && !isNaN(rest.amount) ? rest.amount : 0,
            currency: rest.currency || 'EUR',
            status: normalizeStatus(rest.status),
            ocrText: rest.ocrText || null,
            aiSummary: rest.aiSummary || null,
            isSubscription: Boolean(rest.isSubscription),
            subscriptionFrequency: rest.subscriptionFrequency || null,
            isPossibleDuplicate: Boolean(rest.isPossibleDuplicate),
            priceShock: Boolean(rest.priceShock),

            healthData: rest.healthData ? JSON.stringify(rest.healthData) : null,
            disposalData: rest.disposalData ? JSON.stringify(rest.disposalData) : null,
            meterReading: rest.meterReading ? JSON.stringify(rest.meterReading) : null,
            inventory: rest.inventory ? JSON.stringify(rest.inventory) : null,
            rawTextLabels: rest.rawTextLabels ? JSON.stringify(rest.rawTextLabels) : null,
            ocrSearchTags: rest.ocrSearchTags ? JSON.stringify(rest.ocrSearchTags) : null,

            lineItems: {
                // `price` ist ein Altfeld, das manche Aufrufer noch statt `amount` liefern
                create: (lineItems || []).map((li: LineItem & { price?: number }) => ({
                    productName: li.productName || 'Artikel',
                    amount: typeof li.amount === 'number' ? li.amount : (typeof li.price === 'number' ? li.price : 0),
                    currency: li.currency || rest.currency || 'EUR',
                    quantity: typeof li.quantity === 'number' && li.quantity > 0 ? Math.round(li.quantity) : 1,
                    category: li.category || rest.category || null,
                    brandName: li.brandName || null,
                    brandType: li.brandType || 'Unknown',
                    expiryDate: li.expiryDate ? new Date(li.expiryDate) : null,
                    priceShock: Boolean(li.priceShock),
                }))
            }
        };

        const created = await prisma.receipt.create({
            data: prismaData,
            include: { lineItems: true }
        });

        return mapPrismaReceiptToDocument(created);
    } catch (error) {
        console.error('Error adding document:', error);
        throw error;
    }
}

export async function updateDocument(userId: string, id: string, data: Partial<Document>) {
    try {
        const existing = await prisma.receipt.findFirst({ where: { id, userId } });
        if (!existing) return null;

        const updateData: Prisma.ReceiptUncheckedUpdateInput = {};

        if (data.title !== undefined) updateData.title = data.title;
        if (data.category !== undefined) updateData.category = data.category;
        if (data.fileUrl !== undefined) {
            const safeUrl = sanitizeFileUrl(data.fileUrl);
            if (safeUrl) updateData.fileUrl = safeUrl;
        }
        if (data.fileSize !== undefined) updateData.fileSize = Number(data.fileSize) || 0;
        if (data.amount !== undefined) updateData.amount = Number(data.amount) || 0;
        if (data.currency !== undefined) updateData.currency = data.currency;
        if (data.status !== undefined) updateData.status = normalizeStatus(data.status, data.dueDate ?? existing.dueDate);
        if (data.ocrText !== undefined) updateData.ocrText = data.ocrText;
        if (data.aiSummary !== undefined) updateData.aiSummary = data.aiSummary;
        if (data.isSubscription !== undefined) updateData.isSubscription = Boolean(data.isSubscription);
        if (data.subscriptionFrequency !== undefined) updateData.subscriptionFrequency = data.subscriptionFrequency;
        if (data.isPossibleDuplicate !== undefined) updateData.isPossibleDuplicate = Boolean(data.isPossibleDuplicate);
        if (data.priceShock !== undefined) updateData.priceShock = Boolean(data.priceShock);

        if (data.date !== undefined) updateData.date = data.date ? new Date(data.date) : existing.date;
        if (data.dueDate !== undefined) updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;
        if (data.warrantyEndDate !== undefined) updateData.warrantyEndDate = data.warrantyEndDate ? new Date(data.warrantyEndDate) : null;

        if (data.healthData !== undefined) updateData.healthData = data.healthData ? JSON.stringify(data.healthData) : null;
        if (data.disposalData !== undefined) updateData.disposalData = data.disposalData ? JSON.stringify(data.disposalData) : null;
        if (data.meterReading !== undefined) updateData.meterReading = data.meterReading ? JSON.stringify(data.meterReading) : null;
        if (data.inventory !== undefined) updateData.inventory = data.inventory ? JSON.stringify(data.inventory) : null;
        if (data.rawTextLabels !== undefined) updateData.rawTextLabels = data.rawTextLabels ? JSON.stringify(data.rawTextLabels) : null;
        if (data.ocrSearchTags !== undefined) updateData.ocrSearchTags = data.ocrSearchTags ? JSON.stringify(data.ocrSearchTags) : null;

        if (data.lineItems !== undefined) {
            updateData.lineItems = {
                deleteMany: {},
                create: data.lineItems.map(li => ({
                    productName: li.productName || 'Artikel',
                    amount: typeof li.amount === 'number' ? li.amount : Number(li.amount) || 0,
                    currency: li.currency || data.currency || existing.currency || 'EUR',
                    quantity: typeof li.quantity === 'number' && li.quantity > 0 ? Math.round(li.quantity) : 1,
                    category: li.category || data.category || existing.category || 'Sonstiges',
                    brandName: li.brandName || null,
                    brandType: li.brandType || 'Unknown',
                    expiryDate: li.expiryDate ? new Date(li.expiryDate) : null,
                    priceShock: Boolean(li.priceShock),
                })),
            };
        }

        const updated = await prisma.receipt.update({
            where: { id },
            data: updateData,
            include: { lineItems: true }
        });

        return mapPrismaReceiptToDocument(updated);
    } catch (error) {
        console.error("Error updating document:", error);
        return null;
    }
}

export async function getBudgets(userId: string): Promise<Record<string, number>> {
    try {
        const budgets = await prisma.budget.findMany({ where: { userId } });
        const budgetMap: Record<string, number> = {};
        budgets.forEach((b) => {
            budgetMap[b.category] = b.amount;
        });
        return budgetMap;
    } catch (error) {
        return {};
    }
}

export async function saveBudgets(userId: string, budgets: Record<string, number>) {
    try {
        for (const [category, amount] of Object.entries(budgets)) {
            const numericAmount = Number(amount) || 0;
            const existing = await prisma.budget.findFirst({
                where: { userId, category }
            });

            if (existing) {
                await prisma.budget.update({
                    where: { id: existing.id },
                    data: { amount: numericAmount }
                });
            } else {
                await prisma.budget.create({
                    data: { userId, category, amount: numericAmount }
                });
            }
        }
    } catch (error) {
        console.error("Error saving budgets", error);
    }
}

export async function searchDocuments(userId: string, query: string): Promise<Document[]> {
    const all = await getDocuments(userId);
    if (!query || !query.trim()) return all;

    const terms = query.toLowerCase().trim().split(/\s+/);

    return all.filter(doc => {
        const searchableParts: string[] = [
            doc.title,
            doc.category,
            doc.internalId || '',
            doc.ocrText || '',
            doc.aiSummary || '',
            doc.amount.toString(),
            doc.amount.toFixed(2).replace('.', ','),
            new Date(doc.date).toLocaleDateString('de-DE'),
            new Date(doc.date).getFullYear().toString(),
            doc.healthData?.doctorName || '',
            doc.healthData?.specialty || '',
            doc.healthData?.diagnosis || '',
            doc.disposalData?.wasteType || '',
            ...(doc.ocrSearchTags || []),
            ...(doc.rawTextLabels || []),
            ...(doc.lineItems || []).flatMap(li => [
                li.productName,
                li.brandName || '',
                li.category || ''
            ])
        ];

        const haystack = searchableParts.join(' ').toLowerCase();
        return terms.every(term => haystack.includes(term));
    });
}

export async function deleteDocument(userId: string, id: string) {
    try {
        const existing = await prisma.receipt.findFirst({ where: { id, userId } });
        if (!existing) return false;

        // Beleg-Foto bleibt erhalten, solange ein Garantiedatum hängt – im Garantiefall ist es die digitale Kopie
        const filePath = keepFileOnDelete(existing) ? null : resolveUploadPath(existing.fileUrl);
        if (filePath) {
            try {
                await fs.unlink(filePath);
            } catch {
                // File may already be deleted or missing
            }
        }

        await prisma.receipt.delete({ where: { id } });
        return true;
    } catch (error) {
        console.error("Error deleting document", error);
        return false;
    }
}

export async function mergeDocumentsByIds(
    userId: string,
    docIds: string[],
    mode: 'auto' | 'manual' = 'manual',
    reason?: string
): Promise<Document | null> {
    if (!docIds || docIds.length < 2) return null;

    const allDocs = await getDocuments(userId);
    const selectedDocs = allDocs.filter(d => docIds.includes(d.id));
    if (selectedDocs.length < 2) return null;

    // Sort chronologically by createdAt so the earliest document is kept as primary
    selectedDocs.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const primaryDoc = selectedDocs[0];
    const secondaryIds = selectedDocs.slice(1).map(d => d.id);

    const mergedPayload = await mergeDocumentsData(selectedDocs, mode, reason);
    const updatedPrimary = await updateDocument(userId, primaryDoc.id, mergedPayload);

    // Delete secondary DB records (keep image files so multi-page references stay valid)
    await prisma.receipt.deleteMany({
        where: {
            userId,
            id: { in: secondaryIds },
        },
    });

    return updatedPrimary;
}

export async function updateLineItem(userId: string, id: string, data: Partial<LineItem>) {
    try {
        const item = await prisma.lineItem.findUnique({
            where: { id },
            include: { receipt: true }
        });

        if (!item || item.receipt.userId !== userId) return null;

        await prisma.lineItem.update({
            where: { id },
            data: {
                productName: data.productName,
                amount: typeof data.amount === 'number' ? data.amount : item.amount,
                brandType: data.brandType,
                brandName: data.brandName,
                category: data.category,
                quantity: typeof data.quantity === 'number' && data.quantity > 0 ? Math.round(data.quantity) : item.quantity
            }
        });
        return true;
    } catch (error) {
        console.error("Error updating line item", error);
        return false;
    }
}

export async function addLineItem(userId: string, receiptId: string, data: Partial<LineItem>) {
    try {
        const receipt = await prisma.receipt.findFirst({
            where: { id: receiptId, userId }
        });
        if (!receipt) return null;

        const created = await prisma.lineItem.create({
            data: {
                receiptId,
                productName: data.productName || 'Neuer Artikel',
                amount: typeof data.amount === 'number' ? data.amount : 0,
                currency: data.currency || receipt.currency || 'EUR',
                quantity: typeof data.quantity === 'number' && data.quantity > 0 ? Math.round(data.quantity) : 1,
                category: data.category || receipt.category,
                brandName: data.brandName || null,
                brandType: data.brandType || 'Unknown',
            }
        });

        return {
            id: created.id,
            documentId: created.receiptId,
            productName: created.productName,
            amount: created.amount,
            currency: created.currency,
            quantity: created.quantity,
            category: created.category || undefined,
            brandName: created.brandName || undefined,
            brandType: (created.brandType as LineItem['brandType']) || 'Unknown',
            expiryDate: created.expiryDate?.toISOString() || undefined,
            priceShock: created.priceShock,
        };
    } catch (error) {
        console.error("Error adding line item", error);
        return null;
    }
}

export async function deleteLineItem(userId: string, id: string) {
    try {
        const item = await prisma.lineItem.findUnique({
            where: { id },
            include: { receipt: true }
        });

        if (!item || item.receipt.userId !== userId) return false;

        await prisma.lineItem.delete({ where: { id } });
        return true;
    } catch (error) {
        console.error("Error deleting line item", error);
        return false;
    }
}

export async function getUserSettings(userId: string): Promise<UserSettings> {
    try {
        const settings = await prisma.settings.findUnique({ where: { userId } });
        if (settings) return settings;
        return { theme: 'dark', currency: 'EUR' };
    } catch {
        return { theme: 'dark', currency: 'EUR' };
    }
}

export async function saveUserSettings(userId: string, data: Partial<UserSettings>) {
    try {
        return await prisma.settings.upsert({
            where: { userId },
            update: {
                theme: data.theme || 'dark',
                currency: data.currency || 'EUR',
            },
            create: {
                userId,
                theme: data.theme || 'dark',
                currency: data.currency || 'EUR',
            }
        });
    } catch (error) {
        console.error('Error saving user settings:', error);
        return null;
    }
}
