import fs from 'fs';
import path from 'path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { DocumentCategory } from './document-model';
import { errMsg } from './errors';

export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';

/**
 * Dynamically resolves the latest GOOGLE_API_KEY or GEMINI_API_KEY from .env.local or process.env
 * so updates take effect immediately without restarting the dev server.
 */
export function getActiveGeminiApiKey(): string {
    try {
        const envPath = path.join(process.cwd(), '.env.local');
        if (fs.existsSync(envPath)) {
            const content = fs.readFileSync(envPath, 'utf8');
            const googleMatch = content.match(/^GOOGLE_API_KEY=(.+)$/m);
            if (googleMatch && googleMatch[1].trim()) {
                const cleaned = googleMatch[1].trim().replace(/^["']|["']$/g, '');
                process.env.GOOGLE_API_KEY = cleaned;
                return cleaned;
            }
            const geminiMatch = content.match(/^GEMINI_API_KEY=(.+)$/m);
            if (geminiMatch && geminiMatch[1].trim()) {
                const cleaned = geminiMatch[1].trim().replace(/^["']|["']$/g, '');
                process.env.GOOGLE_API_KEY = cleaned;
                return cleaned;
            }
        }
    } catch {
        // Ignore fs read errors in restricted environments
    }

    return (process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || '').trim();
}

export function getGeminiModel(modelName: string = GEMINI_MODEL) {
    const key = getActiveGeminiApiKey();
    if (!key) return null;
    const genAI = new GoogleGenerativeAI(key);
    return genAI.getGenerativeModel({ model: modelName });
}

export function formatGeminiErrorMessage(error: unknown): string {
    const raw = errMsg(error) || String(error || '');
    if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid')) {
        return 'Der hinterlegte GOOGLE_API_KEY in .env.local ist ungültig oder abgelaufen. Bitte unter „Einstellungen → System & Backup“ (oder im Terminal) einen gültigen Google Gemini API-Key hinterlegen.';
    }
    if (raw.includes('429') || raw.includes('quota')) {
        return 'Gemini API-Limit erreicht (429 Quota Exceeded). Bitte kurz warten oder Tarif prüfen.';
    }
    return `KI-Analyse aktuell nicht verfügbar. Daten können direkt im Digital-Beleg bearbeitet werden.`;
}

/**
 * Local heuristic fallback when Gemini API is unavailable or key is invalid.
 */
export function extractHeuristicDocumentData(rawText: string, fallbackTitle: string): {
    title: string;
    category: DocumentCategory;
    amount: number;
    date: string;
} {
    const combined = `${fallbackTitle}\n${rawText || ''}`;
    const lower = combined.toLowerCase();

    // 1. Detect Category & Merchant
    let category: DocumentCategory = 'Sonstiges';
    let detectedTitle = fallbackTitle
        .replace(/^\/uploads\//, '')
        // Upload-Namen beginnen mit "<Zeitstempel>-<Zufallszahl>-" – beide Zahlen entfernen
        .replace(/^(\d+-)+/, '')
        .replace(/\.[a-zA-Z0-9]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();

    if (/rewe|edeka|aldi|lidl|netto|kaufland|penny|alnatura|dm-drogerie|rossmann|supermarkt/i.test(lower)) {
        category = 'Lebensmittel';
    } else if (/shell|aral|total|esso|jet|tankstelle|db bahn|deutsche bahn|uber|adac|werkstatt/i.test(lower)) {
        category = 'Mobilität';
    } else if (/stadtwerke|strom|wasser|gas|vattenfall|eon|e\.on|enbw|zähler/i.test(lower)) {
        category = 'Energie';
    } else if (/miete|hausverwaltung|nebenkosten|wohnung|ikea|obi|bauhaus|hornbach/i.test(lower)) {
        category = 'Wohnen';
    } else if (/arzt|praxis|apotheke|klinik|krankenhaus|rezept|gesundheit|zahnarzt/i.test(lower)) {
        category = 'Gesundheit';
    } else if (/finanzamt|steuer|elster|bescheid/i.test(lower)) {
        category = 'Steuern';
    } else if (/versicherung|allianz|huk|sparkasse|ing|dkb|bank|telekom|vodafone|o2/i.test(lower)) {
        category = 'Finanzen';
    } else if (/restaurant|lieferando|wolt|uber eats|cafe|bäckerei|pizza|burger/i.test(lower)) {
        category = 'Gastronomie';
    } else if (/mediamarkt|saturn|apple|amazon|netflix|spotify|kino/i.test(lower)) {
        category = 'Freizeit';
    }

    // Extract first meaningful line from rawText if filename is generic
    if ((!detectedTitle || /^scan|img|image|photo|beleg|receipt|document/i.test(detectedTitle)) && rawText) {
        const firstLine = rawText
            .split(/\r?\n/)
            .map(l => l.trim())
            .find(l => l.length >= 3 && l.length <= 50 && !/^\d+$/.test(l));
        if (firstLine) detectedTitle = firstLine;
    }

    // 2. Extract Amount (e.g. Summe / Betrag / Gesamt 12,34 or largest currency number)
    let amount = 0;
    if (rawText) {
        const totalRegex = /(?:summe|gesamt|betrag|zu zahlen|total|eur|€)[^\d\n]{0,20}(\d{1,5}[.,]\d{2})/gi;
        const matches: number[] = [];
        let m: RegExpExecArray | null;
        while ((m = totalRegex.exec(rawText)) !== null) {
            const val = parseFloat(m[1].replace(',', '.'));
            if (!isNaN(val) && val > 0 && val < 100000) matches.push(val);
        }
        if (matches.length > 0) {
            amount = Math.max(...matches);
        }
    }

    // 3. Extract Date (DD.MM.YYYY or YYYY-MM-DD)
    let date = new Date().toISOString();
    if (rawText) {
        const deDate = rawText.match(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/);
        if (deDate) {
            const parsed = new Date(`${deDate[3]}-${deDate[2]}-${deDate[1]}T12:00:00Z`);
            if (!isNaN(parsed.getTime())) date = parsed.toISOString();
        }
    }

    return {
        title: detectedTitle || 'Erfasster Beleg',
        category,
        amount,
        date,
    };
}
