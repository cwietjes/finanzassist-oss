// pdf-parse (pdfjs) wird erst beim ersten PDF geladen: Scheitert das Laden (z. B. fehlendes
// DOMMatrix/@napi-rs/canvas), dürfen Bild-Uploads und Server Actions nicht mit ausfallen.
import { Document } from './document-model';
import { v4 as uuidv4 } from 'uuid';
import { callOllamaChat, OLLAMA_DISPLAY_NAME } from './ollama';
import { extractHeuristicDocumentData } from './gemini-key';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { errMsg } from './errors';
import type { RawAiJson } from './ai-json';

const execFileAsync = promisify(execFile);

// Erste PDF-Seite als JPEG fuer die Vision-Analyse: macOS nutzt sips, Linux/Docker pdftoppm (poppler-utils)
async function renderFirstPageToJpeg(pdfPath: string, jpgPath: string): Promise<void> {
    if (process.platform === 'darwin') {
        await execFileAsync('sips', ['-s', 'format', 'jpeg', '-Z', '1280', pdfPath, '--out', jpgPath]);
        return;
    }
    // pdftoppm haengt die Endung selbst an, daher ohne ".jpg" uebergeben
    const outPrefix = jpgPath.replace(/\.jpg$/i, '');
    await execFileAsync('pdftoppm', ['-jpeg', '-f', '1', '-l', '1', '-singlefile', '-scale-to', '1280', pdfPath, outPrefix]);
}

function cleanJson(text: string): string {
    return text.replace(/```json/gi, '').replace(/```/g, '').trim();
}

const PDF_EXTRACTION_PROMPT = `Du bist eine präzise Finanz- und Dokumenten-KI. Analysiere dieses PDF-Dokument und extrahiere die Daten im folgenden JSON-Format:
{
  "documents": [
    {
      "title": "Händler oder Absender Name",
      "date": "YYYY-MM-DD",
      "dueDate": "YYYY-MM-DD oder null",
      "warrantyEndDate": "YYYY-MM-DD oder null",
      "amount": 0.00,
      "currency": "EUR",
      "status": "paid" | "pending" | "overdue",
      "category": "EINE von: Lebensmittel, Mobilität, Gastronomie, Wohnen, Freizeit, Finanzen, Steuern, Gesundheit, Abfall, Energie, Inventar, Einkäufe, Sonstiges",
      "aiSummary": "Kurze deutsche Zusammenfassung in 1 Satz",
      "isSubscription": false,
      "subscriptionFrequency": "monthly" | "yearly" | null,
      "healthData": { "doctorName": "...", "specialty": "...", "diagnosis": "...", "appointmentDate": "YYYY-MM-DD" } | null,
      "disposalData": { "wasteType": "...", "nextPickup": "YYYY-MM-DD" } | null,
      "meterReading": { "type": "electricity" | "water" | "gas", "value": 0, "unit": "kWh" } | null,
      "lineItems": [
        {
          "productName": "Artikel oder Rechnungsposition",
          "amount": 0.00,
          "currency": "EUR",
          "quantity": 1,
          "brandName": null,
          "brandType": "Brand" | "StoreBrand" | "Unknown",
          "category": "Sonstiges",
          "expiryDate": null
        }
      ]
    }
  ]
}
Gib NUR valides JSON aus.`;

function mapExtractedPdfDocs(
    rawDocs: RawAiJson[],
    url: string,
    tokenBadge: string,
    rawText?: string
): Document[] {
    const heuristic = extractHeuristicDocumentData(rawText || '', url);
    return rawDocs.map((doc: RawAiJson) => ({
        id: uuidv4(),
        internalId: `DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        title: doc.title || heuristic.title || 'PDF Dokument',
        category: doc.category || heuristic.category || 'Sonstiges',
        fileUrl: url,
        date: doc.date || heuristic.date || new Date().toISOString(),
        dueDate: doc.dueDate || undefined,
        warrantyEndDate: doc.warrantyEndDate || undefined,
        amount: typeof doc.amount === 'number' ? doc.amount : Number(doc.amount) || heuristic.amount || 0,
        currency: doc.currency || 'EUR',
        status: doc.status === 'paid' || doc.status === 'overdue' ? doc.status : 'pending',
        ocrText: rawText ? rawText.slice(0, 5000) : doc.ocrText || undefined,
        aiSummary: `${doc.aiSummary || 'Automatisch verarbeitetes PDF-Dokument.'} ${tokenBadge}`,
        isSubscription: Boolean(doc.isSubscription),
        subscriptionFrequency: doc.subscriptionFrequency || null,
        healthData: doc.healthData || undefined,
        disposalData: doc.disposalData || undefined,
        meterReading: doc.meterReading || undefined,
        lineItems: Array.isArray(doc.lineItems)
            ? doc.lineItems.map((li: RawAiJson) => ({
                productName: li.productName || 'Position',
                amount: typeof li.amount === 'number' ? li.amount : Number(li.price || li.amount) || 0,
                currency: li.currency || doc.currency || 'EUR',
                quantity: Number(li.quantity) > 0 ? Number(li.quantity) : 1,
                brandName: li.brandName || undefined,
                brandType: li.brandType === 'Brand' || li.brandType === 'StoreBrand' ? li.brandType : 'Unknown',
                category: li.category || doc.category || 'Sonstiges',
                expiryDate: li.expiryDate || undefined,
            }))
            : [],
        createdAt: new Date().toISOString(),
    }));
}

export async function processPdf(
    fileBuffer: Buffer,
    originalUrl: string
): Promise<Document[]> {
    let textContent = '';
    try {
        // pdf-parse v2: Klassen-API (v1-Aufruf pdf(buffer) wirft „$ is not a function“)
        const { PDFParse } = await import('pdf-parse');
        const parser = new PDFParse({ data: fileBuffer });
        try {
            textContent = (await parser.getText())?.text || '';
        } finally {
            await parser.destroy().catch(() => {});
        }
    } catch (error) {
        console.warn('PDF Text Extraction failed, falling back to Vision.', error);
    }

    const isScanned = textContent.trim().length < 40;

    if (!isScanned) {
        return processPdfText(textContent, originalUrl);
    } else {
        return processPdfVision(fileBuffer, originalUrl, textContent);
    }
}

async function processPdfText(text: string, url: string): Promise<Document[]> {
    const heuristic = extractHeuristicDocumentData(text, url);
    try {
        const ollamaRes = await callOllamaChat({
            taskName: 'PDF-Textanalyse',
            format: 'json',
            temperature: 0.1,
            messages: [
                {
                    role: 'user',
                    content: `${PDF_EXTRACTION_PROMPT}\n\nPDF Textinhalt:\n${text.slice(0, 14000)}`,
                },
            ],
        });

        const jsonStr = cleanJson(ollamaRes.content);
        const parsed = JSON.parse(jsonStr);
        const docs = Array.isArray(parsed.documents) ? parsed.documents : [parsed];
        const tokenBadge = `[${ollamaRes.displayName} • ${ollamaRes.totalTokens} Tokens • ${ollamaRes.tokensPerSec} tok/s]`;
        return mapExtractedPdfDocs(docs, url, tokenBadge, text);
    } catch (e: unknown) {
        console.error('Ollama PDF Text Parse Error:', errMsg(e) || e);
        return [{
            id: uuidv4(),
            internalId: `DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            title: heuristic.title,
            category: heuristic.category,
            fileUrl: url,
            date: heuristic.date,
            amount: heuristic.amount,
            currency: 'EUR',
            status: 'pending',
            ocrText: text.slice(0, 5000),
            aiSummary: `Lokale PDF-Heuristik (${OLLAMA_DISPLAY_NAME} Fehler: ${errMsg(e) || 'Timeout'}).`,
            createdAt: new Date().toISOString(),
        }];
    }
}

async function processPdfVision(buffer: Buffer, url: string, fallbackText: string): Promise<Document[]> {
    const heuristic = extractHeuristicDocumentData(fallbackText, url);
    const tmpPdf = path.join(os.tmpdir(), `pdf-${Date.now()}.pdf`);
    const tmpJpg = path.join(os.tmpdir(), `pdf-${Date.now()}.jpg`);

    try {
        await fs.writeFile(tmpPdf, buffer);
        await renderFirstPageToJpeg(tmpPdf, tmpJpg);
        const jpgBuffer = await fs.readFile(tmpJpg);
        const base64Image = jpgBuffer.toString('base64');

        const ollamaRes = await callOllamaChat({
            taskName: 'PDF-Vision-Scan',
            format: 'json',
            temperature: 0.1,
            messages: [
                {
                    role: 'user',
                    content: PDF_EXTRACTION_PROMPT,
                    images: [base64Image],
                },
            ],
        });

        const jsonStr = cleanJson(ollamaRes.content);
        const parsed = JSON.parse(jsonStr);
        const docs = Array.isArray(parsed.documents) ? parsed.documents : [parsed];
        const tokenBadge = `[${ollamaRes.displayName} • ${ollamaRes.totalTokens} Tokens • ${ollamaRes.tokensPerSec} tok/s]`;
        return mapExtractedPdfDocs(docs, url, tokenBadge);
    } catch (e: unknown) {
        console.error('Ollama PDF Vision Parse Error:', errMsg(e) || e);
        return [{
            id: uuidv4(),
            internalId: `DOC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            title: heuristic.title,
            category: heuristic.category,
            fileUrl: url,
            date: heuristic.date,
            amount: heuristic.amount,
            currency: 'EUR',
            status: 'pending',
            aiSummary: `Gescanntes PDF gespeichert. Bitte Details im Digital-Beleg prüfen.`,
            createdAt: new Date().toISOString(),
        }];
    } finally {
        await fs.unlink(tmpPdf).catch(() => {});
        await fs.unlink(tmpJpg).catch(() => {});
    }
}
