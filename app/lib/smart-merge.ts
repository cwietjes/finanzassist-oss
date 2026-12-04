import sharp, { type OverlayOptions } from 'sharp';
import path from 'path';
import fs from 'fs/promises';
import { Document, DocumentCategory, LineItem } from './document-model';
import { resolveUploadPath } from './upload-path';

export function normalizeMerchant(title: string): string {
    return (title || '')
        .toLowerCase()
        .replace(/\b(gmbh|ag|kg|ohg|se|co|inc|ltd|filiale|center|markt|stadt|dr|med)\b/g, '')
        .replace(/seite\s*\d+(\s*von\s*\d+)?/gi, '')
        .replace(/teil\s*\d+/gi, '')
        .replace(/[^a-z0-9äöüß]/g, '')
        .trim();
}

export function hasMultiPageIndicator(doc: Document): boolean {
    const combined = `${doc.title || ''} ${doc.ocrText || ''} ${doc.aiSummary || ''} ${(doc.rawTextLabels || []).join(' ')}`;
    return /seite\s*\d+\s*(von|\/)\s*\d+|blatt\s*\d+|page\s*\d+\s*of\s*\d+|fortsetzung|übertrag|zwischensumme|teil\s*[123]/i.test(
        combined
    );
}

/**
 * Vertically stitches multiple local receipt images (/uploads/*.jpg|png) into a single combined image.
 */
export async function stitchReceiptImages(fileUrls: string[]): Promise<string> {
    const validImagePaths: string[] = [];
    const publicDir = path.join(process.cwd(), 'public');

    for (const url of fileUrls) {
        if (!url || url.toLowerCase().endsWith('.pdf')) continue;
        const fullPath = resolveUploadPath(url);
        if (!fullPath) continue;
        try {
            await fs.access(fullPath);
            validImagePaths.push(fullPath);
        } catch {
            // Skip missing file
        }
    }

    if (validImagePaths.length < 2) {
        return fileUrls[0] || '/placeholder-receipt.svg';
    }

    try {
        const targetWidth = 1100;
        const resizedBuffers: { buffer: Buffer; height: number }[] = [];

        for (const imgPath of validImagePaths) {
            const resized = await sharp(imgPath)
                .rotate()
                .resize({ width: targetWidth, withoutEnlargement: false })
                .jpeg({ quality: 88 })
                .toBuffer({ resolveWithObject: true });

            resizedBuffers.push({
                buffer: resized.data,
                height: resized.info.height,
            });
        }

        const dividerHeight = 6;
        const totalHeight =
            resizedBuffers.reduce((sum, item) => sum + item.height, 0) +
            dividerHeight * (resizedBuffers.length - 1);

        const composites: OverlayOptions[] = [];
        let currentTop = 0;

        for (let i = 0; i < resizedBuffers.length; i++) {
            composites.push({
                input: resizedBuffers[i].buffer,
                top: currentTop,
                left: 0,
            });
            currentTop += resizedBuffers[i].height + dividerHeight;
        }

        const mergedFilename = `merged-${Date.now()}-${Math.round(Math.random() * 10000)}.jpg`;
        const mergedFullPath = path.join(publicDir, 'uploads', mergedFilename);

        await sharp({
            create: {
                width: targetWidth,
                height: totalHeight,
                channels: 3,
                background: { r: 24, g: 24, b: 27 },
            },
        })
            .composite(composites)
            .jpeg({ quality: 88 })
            .toFile(mergedFullPath);

        return `/uploads/${mergedFilename}`;
    } catch (error) {
        console.error('Error stitching images:', error);
        return fileUrls[0] || '/placeholder-receipt.svg';
    }
}

/**
 * Determines whether a newly uploaded document should be auto-merged with a recent existing document.
 */
export function shouldAutoMerge(
    newDoc: Document,
    candidate: Document
): { shouldMerge: boolean; reason: string } {
    const newCreated = new Date(newDoc.createdAt || Date.now()).getTime();
    const candCreated = new Date(candidate.createdAt || Date.now()).getTime();
    const diffMs = Math.abs(newCreated - candCreated);

    // Must be uploaded within 4 minutes of each other
    if (diffMs > 4 * 60 * 1000) {
        return { shouldMerge: false, reason: '' };
    }

    const m1 = normalizeMerchant(newDoc.title);
    const m2 = normalizeMerchant(candidate.title);
    const sameMerchant =
        m1.length >= 3 && m2.length >= 3 && (m1 === m2 || m1.includes(m2) || m2.includes(m1));

    const multiPageHint = hasMultiPageIndicator(newDoc) || hasMultiPageIndicator(candidate);

    // Case 1: Explicit "Seite 1 von 2" / "Fortsetzung" / "Übertrag" within 4 minutes
    if (multiPageHint && (sameMerchant || diffMs <= 90 * 1000)) {
        return {
            shouldMerge: true,
            reason: 'Mehrseitiger Beleg erkannt (Seiten-/Fortsetzungs-Hinweis)',
        };
    }

    // Case 2: Same merchant uploaded within 2.5 minutes where one photo had no total amount (0€) or complementary line items
    if (sameMerchant && diffMs <= 150 * 1000) {
        const oneHasZeroAmount =
            (newDoc.amount === 0 && candidate.amount > 0) ||
            (candidate.amount === 0 && newDoc.amount > 0);

        if (oneHasZeroAmount) {
            return {
                shouldMerge: true,
                reason: 'Mehrteiliger Beleg desselben Händlers (Positionen + Endbetrag)',
            };
        }

        // Check if both were uploaded within 60 seconds for the exact same merchant with different line items
        if (diffMs <= 60 * 1000) {
            const items1 = (newDoc.lineItems || []).map(i => i.productName.toLowerCase()).join('|');
            const items2 = (candidate.lineItems || []).map(i => i.productName.toLowerCase()).join('|');
            const isExactDuplicate =
                Math.abs(newDoc.amount - candidate.amount) < 0.01 && items1 === items2;

            if (!isExactDuplicate) {
                return {
                    shouldMerge: true,
                    reason: 'Folgeseite desselben Händlers innerhalb von 60s erkannt',
                };
            }
        }
    }

    return { shouldMerge: false, reason: '' };
}

/**
 * Merges 2 or more Document objects into a single unified Document (stitching images, deduplicating line items, combining OCR).
 */
export async function mergeDocumentsData(
    docs: Document[],
    mode: 'auto' | 'manual',
    reason?: string
): Promise<Document> {
    // Sort chronologically by createdAt so Page 1 comes before Page 2
    const sorted = [...docs].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const primary = sorted[0];

    // Collect all image/file URLs across the merged documents
    const allFileUrls: string[] = [];
    sorted.forEach(d => {
        const existingPages = (d.rawTextLabels || [])
            .filter(l => l.startsWith('page:'))
            .map(l => l.replace(/^page:/, ''));
        if (existingPages.length > 0) {
            existingPages.forEach(u => {
                if (!allFileUrls.includes(u)) allFileUrls.push(u);
            });
        } else if (d.fileUrl && !allFileUrls.includes(d.fileUrl)) {
            allFileUrls.push(d.fileUrl);
        }
    });

    const stitchedUrl = await stitchReceiptImages(allFileUrls);

    // Combine & deduplicate line items (if two overlapping photos caught the same middle line item)
    const mergedLineItems: LineItem[] = [];
    const seenKeys = new Set<string>();

    sorted.forEach(d => {
        (d.lineItems || []).forEach(item => {
            const key = `${item.productName.trim().toLowerCase()}_${item.amount.toFixed(2)}_${item.quantity}`;
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                mergedLineItems.push({ ...item });
            }
        });
    });

    const lineItemsSum = Number(
        mergedLineItems.reduce((sum, item) => sum + (item.amount || 0), 0).toFixed(2)
    );
    const maxDocAmount = Math.max(...sorted.map(d => d.amount || 0));
    const sumDocAmounts = Number(sorted.reduce((sum, d) => sum + (d.amount || 0), 0).toFixed(2));

    // Determine best total amount:
    // If lineItemsSum is close to or greater than maxDocAmount, prefer lineItemsSum or maxDocAmount;
    // If manual merge of separate receipts with no line items, sum their amounts.
    let finalAmount = maxDocAmount;
    if (lineItemsSum > maxDocAmount) {
        finalAmount = lineItemsSum;
    } else if (mode === 'manual' && mergedLineItems.length === 0) {
        finalAmount = sumDocAmounts;
    }

    // Combine OCR text with page separators
    const combinedOcr = sorted
        .map((d, idx) => {
            const text = d.ocrText || d.aiSummary || d.title;
            return `--- Seite ${idx + 1} (${d.title}) ---\n${text}`;
        })
        .join('\n\n');

    // Combine tags & page labels
    const tagSet = new Set<string>();
    sorted.forEach(d => (d.ocrSearchTags || []).forEach(t => tagSet.add(t)));
    tagSet.add(`#Mehrseitig (${allFileUrls.length} S.)`);
    tagSet.add(mode === 'auto' ? '#Auto-Merge' : '#Zusammengefügt');

    const rawLabels = new Set<string>();
    sorted.forEach(d =>
        (d.rawTextLabels || [])
            .filter(l => !l.startsWith('page:'))
            .forEach(l => rawLabels.add(l))
    );
    allFileUrls.forEach(u => rawLabels.add(`page:${u}`));

    const cleanTitle = primary.title
        .replace(/\s*\(seite\s*\d+.*?\)/gi, '')
        .replace(/\s*-\s*seite\s*\d+/gi, '')
        .trim();

    const mergeNote =
        mode === 'auto'
            ? `⚡ Automatisch zusammengefügt (${allFileUrls.length} Seiten: ${reason || 'Mehrseitiger Beleg'}).`
            : `🔗 Manuell zusammengefügt aus ${ sorted.length } Einzeldokumenten (${allFileUrls.length} Seiten).`;

    const totalFileSize = sorted.reduce((sum, d) => sum + (d.fileSize || 0), 0);

    return {
        ...primary,
        title: cleanTitle || primary.title,
        fileUrl: stitchedUrl,
        amount: finalAmount,
        ocrText: combinedOcr.slice(0, 10000),
        aiSummary: `${mergeNote} ${primary.aiSummary || ''}`.trim(),
        lineItems: mergedLineItems,
        ocrSearchTags: Array.from(tagSet),
        rawTextLabels: Array.from(rawLabels),
        priceShock: sorted.some(d => d.priceShock),
        isSubscription: sorted.some(d => d.isSubscription),
        warrantyEndDate: sorted.find(d => d.warrantyEndDate)?.warrantyEndDate,
        dueDate: sorted.find(d => d.dueDate)?.dueDate,
        healthData: sorted.find(d => d.healthData)?.healthData,
        disposalData: sorted.find(d => d.disposalData)?.disposalData,
        meterReading: sorted.find(d => d.meterReading)?.meterReading,
        fileSize: totalFileSize,
    };
}

/**
 * Enriches a Document with:
 * 1. Auto-Kategorisierung & Smart Tagging (#Tanken, #Büromaterial, #Software, #Steuerrelevant, etc.)
 * 2. Duplikats-Erkennung (same merchant, amount, and date)
 * 3. Fälligkeits-Ampel (automatically marks overdue bills as 'overdue')
 */
export function enrichDocumentIntelligence(doc: Document, existingDocs: Document[]): Document {
    const combinedText = `${doc.title || ''} ${doc.ocrText || ''} ${doc.aiSummary || ''} ${(doc.lineItems || [])
        .map(i => i.productName)
        .join(' ')}`.toLowerCase();

    const tags = new Set<string>(doc.ocrSearchTags || []);

    // 1. Auto-Tagging & Category Refinement
    const autoRules: {
        regex: RegExp;
        tag: string;
        fallbackCategory?: DocumentCategory;
    }[] = [
        { regex: /aral|shell|total|esso|jet|tankstelle|super e10|diesel|benzin|adac/, tag: '#Tanken', fallbackCategory: 'Mobilität' },
        { regex: /db bahn|deutsche bahn|ticket|bvg|mvv|hvv|ryanair|lufthansa|uber/, tag: '#Reise & ÖPNV', fallbackCategory: 'Mobilität' },
        { regex: /staples|büro|papier|drucker|patrone|toner|briefmarke|post|dhl|hermes/, tag: '#Büromaterial', fallbackCategory: 'Steuern' },
        { regex: /github|openai|apple|google|microsoft|adobe|notion|slack|hosting|domain|hetzner|aws|vercel|software/, tag: '#Software & IT', fallbackCategory: 'Freizeit' },
        { regex: /rewe|edeka|aldi|lidl|kaufland|netto|penny|alnatura|biomarkt/, tag: '#Supermarkt', fallbackCategory: 'Lebensmittel' },
        { regex: /dm-drogerie|rossmann|müller|apotheke|medikament/, tag: '#Drogerie & Gesundheit' },
        { regex: /stadtwerke|vattenfall|eon|e\.on|enbw|strom|gas|wasser|heizung/, tag: '#Versorger', fallbackCategory: 'Energie' },
        { regex: /miete|nebenkosten|hausverwaltung|handwerker|schornsteinfeger|ikea|obi|bauhaus|hornbach/, tag: '#Wohnen & Haus', fallbackCategory: 'Wohnen' },
        { regex: /finanzamt|steuer|elster|spendenquittung|handwerkerleistung|fachliteratur/, tag: '#Steuerrelevant', fallbackCategory: 'Steuern' },
        { regex: /allianz|huk|ergo|axa|versicherung|haftpflicht|kasko|sparkasse|ing|dkb/, tag: '#Versicherung & Bank', fallbackCategory: 'Finanzen' },
    ];

    for (const rule of autoRules) {
        if (rule.regex.test(combinedText)) {
            tags.add(rule.tag);
            if ((!doc.category || doc.category === 'Sonstiges') && rule.fallbackCategory) {
                doc.category = rule.fallbackCategory;
            }
        }
    }

    if (doc.category === 'Steuern' || tags.has('#Büromaterial') || tags.has('#Software & IT')) {
        tags.add('#Steuerrelevant');
    }

    if (doc.warrantyEndDate) {
        tags.add('#Garantie');
    }

    // 2. Duplicate Detection (same merchant + same non-zero amount + same calendar date)
    const normTitle = normalizeMerchant(doc.title);
    const docDateStr = new Date(doc.date).toISOString().split('T')[0];

    const duplicateMatch = existingDocs.find(existing => {
        if (existing.id === doc.id) return false;
        const exTitle = normalizeMerchant(existing.title);
        const exDateStr = new Date(existing.date).toISOString().split('T')[0];
        const sameDay = docDateStr === exDateStr;
        const sameAmount = doc.amount > 0 && Math.abs(existing.amount - doc.amount) < 0.01;
        const sameMerchant =
            normTitle.length >= 3 &&
            exTitle.length >= 3 &&
            (normTitle === exTitle || normTitle.includes(exTitle) || exTitle.includes(normTitle));

        return sameDay && sameAmount && sameMerchant;
    });

    if (duplicateMatch) {
        doc.isPossibleDuplicate = true;
        tags.add('#Duplikat-Verdacht');
    }

    // 3. Due-Date Tracker & Payment Traffic Light (Ampelsystem)
    if (doc.status !== 'paid' && doc.dueDate) {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const due = new Date(doc.dueDate);
        if (!isNaN(due.getTime()) && due < todayStart) {
            doc.status = 'overdue';
            tags.add('#Überfällig');
        }
    }

    doc.ocrSearchTags = Array.from(tags);
    return doc;
}
