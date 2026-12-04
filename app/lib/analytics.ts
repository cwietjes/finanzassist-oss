/**
 * Auswertungen über die Belege – reine Funktionen ohne Datenbank und ohne KI.
 * Monatsabschluss, Abo-Erkennung, günstigere Angebote, Vorprüfung für die Steuer
 * und Antworten auf einfache Fragen im Chat. Alles deterministisch und testbar.
 */
import type { Document, DocumentCategory } from './document-model';

export type Dated = Pick<Document, 'date' | 'amount' | 'category' | 'title'> & { status?: string };

const DE_MONTHS = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

/** "2026-11-04T12:00:00Z" → "2026-11" (Kalendermonat) */
export function monthKey(iso: string): string {
    return iso.slice(0, 7);
}

export function monthLabel(key: string): string {
    const [y, m] = key.split('-').map(Number);
    return `${DE_MONTHS[m - 1]} ${y}`;
}

export function shiftMonth(key: string, delta: number): string {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Markierung für Belege, die du prüfen solltest (siehe reviewReasons). */
export const REVIEW_TAG = 'Zu prüfen';

// ---------------------------------------------------------------------------
// 1. Monatsabschluss
// ---------------------------------------------------------------------------

export interface MonthlyReport {
    month: string;
    label: string;
    total: number;
    count: number;
    previousMonth: string;
    previousTotal: number;
    changePercent: number | null;
    byCategory: { category: string; amount: number; count: number }[];
    topDocuments: { title: string; amount: number; date: string; category: string }[];
    open: { title: string; amount: number; dueDate?: string; overdue: boolean }[];
}

export function buildMonthlyReport(docs: Dated[], month: string, now: Date = new Date()): MonthlyReport {
    const inMonth = (key: string) => docs.filter((d) => monthKey(d.date) === key);
    const current = inMonth(month);
    const prevKey = shiftMonth(month, -1);
    const prev = inMonth(prevKey);

    const total = round2(current.reduce((s, d) => s + (d.amount || 0), 0));
    const previousTotal = round2(prev.reduce((s, d) => s + (d.amount || 0), 0));

    const cats = new Map<string, { amount: number; count: number }>();
    for (const d of current) {
        const c = cats.get(d.category) ?? { amount: 0, count: 0 };
        c.amount += d.amount || 0;
        c.count += 1;
        cats.set(d.category, c);
    }

    const today = now.toISOString().slice(0, 10);
    const open = docs
        .filter((d) => d.status !== 'paid' && (d as { dueDate?: string }).dueDate && monthKey((d as { dueDate?: string }).dueDate!) === month)
        .map((d) => {
            const due = (d as { dueDate?: string }).dueDate!.slice(0, 10);
            return { title: d.title, amount: round2(d.amount || 0), dueDate: due, overdue: due < today };
        });

    return {
        month,
        label: monthLabel(month),
        total,
        count: current.length,
        previousMonth: prevKey,
        previousTotal,
        changePercent: previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 1000) / 10 : null,
        byCategory: [...cats.entries()]
            .map(([category, v]) => ({ category, amount: round2(v.amount), count: v.count }))
            .sort((a, b) => b.amount - a.amount),
        topDocuments: [...current]
            .sort((a, b) => (b.amount || 0) - (a.amount || 0))
            .slice(0, 5)
            .map((d) => ({ title: d.title, amount: round2(d.amount || 0), date: d.date.slice(0, 10), category: d.category })),
        open,
    };
}

// ---------------------------------------------------------------------------
// 2. Abo-Erkennung
// ---------------------------------------------------------------------------

export interface DetectedSubscription {
    title: string;
    frequency: 'monthly' | 'yearly';
    lastAmount: number;
    lastDate: string;
    nextExpected: string;
    occurrences: number;
    monthlyCost: number;
}

const DAY = 86400000;

/** Händlername ohne Zahlen, Satzzeichen und Zusätze wie Rechnungsnummern. */
export function normalizeMerchant(title: string): string {
    return title
        .toLowerCase()
        .replace(/[0-9#]+/g, ' ')
        .replace(/[^a-zäöüß\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function detectSubscriptions(docs: Dated[], now: Date = new Date()): DetectedSubscription[] {
    const groups = new Map<string, Dated[]>();
    for (const d of docs) {
        const key = normalizeMerchant(d.title);
        if (!key || key.length < 3) continue;
        groups.set(key, [...(groups.get(key) ?? []), d]);
    }

    const result: DetectedSubscription[] = [];
    for (const [, list] of groups) {
        if (list.length < 2) continue;
        const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
        const gaps: number[] = [];
        for (let i = 1; i < sorted.length; i++) {
            gaps.push((Date.parse(sorted[i].date) - Date.parse(sorted[i - 1].date)) / DAY);
        }
        const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];

        let frequency: 'monthly' | 'yearly' | null = null;
        if (median >= 26 && median <= 35) frequency = 'monthly';
        else if (median >= 355 && median <= 375) frequency = 'yearly';
        if (!frequency) continue;

        // Beträge müssen ähnlich sein (Abo-Preise ändern sich selten sprunghaft)
        const amounts = sorted.map((d) => d.amount || 0);
        const max = Math.max(...amounts);
        const min = Math.min(...amounts);
        if (min <= 0 || (max - min) / max > 0.1) continue;

        const last = sorted[sorted.length - 1];
        const lastAmount = round2(last.amount || 0);
        const stepDays = frequency === 'monthly' ? 30 : 365;
        const next = new Date(Date.parse(last.date) + stepDays * DAY);
        // Ein Abo, das schon länger nicht mehr abgebucht wurde, gilt nicht als aktiv
        if (next.getTime() < now.getTime() - 2 * stepDays * DAY) continue;

        result.push({
            title: last.title,
            frequency,
            lastAmount,
            lastDate: last.date.slice(0, 10),
            nextExpected: next.toISOString().slice(0, 10),
            occurrences: sorted.length,
            monthlyCost: round2(frequency === 'monthly' ? lastAmount : lastAmount / 12),
        });
    }
    return result.sort((a, b) => b.monthlyCost - a.monthlyCost);
}

// ---------------------------------------------------------------------------
// 3. Günstiger woanders (Preisvergleich)
// ---------------------------------------------------------------------------

export interface CheaperOffer {
    product: string;
    latestStore: string;
    latestUnitPrice: number;
    cheapestStore: string;
    cheapestUnitPrice: number;
    savingPercent: number;
}

type PricedItem = { productName: string; amount: number; quantity: number; store: string; date: string };

/** Stückpreis pro Artikel und Laden: letzter Preis je Laden, dann günstigster vs. zuletzt gekauft. */
export function findCheaperElsewhere(items: PricedItem[], minSavingPercent = 5): CheaperOffer[] {
    const byProduct = new Map<string, PricedItem[]>();
    for (const i of items) {
        const key = i.productName.toLowerCase().replace(/\s+/g, ' ').trim();
        if (!key || !i.store || !(i.quantity > 0) || !(i.amount > 0)) continue;
        byProduct.set(key, [...(byProduct.get(key) ?? []), i]);
    }

    const offers: CheaperOffer[] = [];
    for (const [product, list] of byProduct) {
        // letzter Preis je Laden
        const lastPerStore = new Map<string, PricedItem>();
        for (const i of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
            lastPerStore.set(i.store, i);
        }
        if (lastPerStore.size < 2) continue;

        const priced = [...lastPerStore.values()].map((i) => ({
            store: i.store,
            unit: i.amount / i.quantity,
            date: i.date,
        }));
        const cheapest = priced.reduce((a, b) => (b.unit < a.unit ? b : a));
        const latest = priced.reduce((a, b) => (b.date > a.date ? b : a));
        if (latest.store === cheapest.store) continue;

        const saving = ((latest.unit - cheapest.unit) / latest.unit) * 100;
        if (saving < minSavingPercent) continue;

        offers.push({
            product: list[0].productName,
            latestStore: latest.store,
            latestUnitPrice: round2(latest.unit),
            cheapestStore: cheapest.store,
            cheapestUnitPrice: round2(cheapest.unit),
            savingPercent: Math.round(saving),
        });
    }
    return offers.sort((a, b) => b.savingPercent - a.savingPercent);
}

// ---------------------------------------------------------------------------
// 4. Vorprüfung für die Steuererklärung
// ---------------------------------------------------------------------------

/**
 * Grobe Zuordnung zu Steuerthemen. Das ist eine VORPRÜFUNG zum Sortieren,
 * keine steuerliche Beurteilung – die Entscheidung trifft der Steuerberater bzw. das Finanzamt.
 */
export const TAX_GROUPS: Record<DocumentCategory, string> = {
    Mobilität: 'Fahrtkosten (Werbungskosten prüfen)',
    Wohnen: 'Haushaltsnahe Ausgaben (prüfen)',
    Energie: 'Haushaltsnahe Ausgaben (prüfen)',
    Gesundheit: 'Krankheitskosten (außergewöhnliche Belastungen prüfen)',
    Steuern: 'Steuern und Abgaben',
    Finanzen: 'Versicherungen und Finanzen (prüfen)',
    Inventar: 'Arbeitsmittel / Ausstattung (prüfen)',
    Freizeit: 'Nicht absetzbar (vorläufig)',
    Lebensmittel: 'Nicht absetzbar (vorläufig)',
    Gastronomie: 'Nicht absetzbar (vorläufig)',
    Abfall: 'Haushaltsnahe Ausgaben (prüfen)',
    Einkäufe: 'Nicht absetzbar (vorläufig)',
    Sonstiges: 'Nicht zugeordnet – bitte prüfen',
};

export function taxGroupFor(category: string): string {
    return TAX_GROUPS[category as DocumentCategory] ?? TAX_GROUPS.Sonstiges;
}

export function taxSummary(docs: Dated[], year: string): { group: string; total: number; count: number }[] {
    const map = new Map<string, { total: number; count: number }>();
    for (const d of docs) {
        if (!d.date.startsWith(year)) continue;
        const g = taxGroupFor(d.category);
        const v = map.get(g) ?? { total: 0, count: 0 };
        v.total += d.amount || 0;
        v.count += 1;
        map.set(g, v);
    }
    return [...map.entries()]
        .map(([group, v]) => ({ group, total: round2(v.total), count: v.count }))
        .sort((a, b) => b.total - a.total);
}

// ---------------------------------------------------------------------------
// 5. Fragen im Chat – deterministisch beantwortet, ohne KI-Rechnung
// ---------------------------------------------------------------------------

const CATEGORY_WORDS: [RegExp, DocumentCategory][] = [
    [/\b(essen|lebensmittel|einkauf|einkäufe|supermarkt|lebensmittelkosten)\b/i, 'Lebensmittel'],
    [/\b(tanken|tankstelle|auto|benzin|mobilität|fahrt|bahn)\b/i, 'Mobilität'],
    [/\b(restaurant|gastronomie|essen gehen|cafe|café|lieferando)\b/i, 'Gastronomie'],
    [/\b(strom|gas|energie|stadtwerke)\b/i, 'Energie'],
    [/\b(miete|wohnen|nebenkosten)\b/i, 'Wohnen'],
    [/\b(arzt|gesundheit|apotheke|medizin)\b/i, 'Gesundheit'],
    [/\b(freizeit|kino|unterhaltung)\b/i, 'Freizeit'],
    [/\b(versicherung|bank|finanzen)\b/i, 'Finanzen'],
];

export interface FinanceAnswer {
    text: string;
}

/**
 * Beantwortet einfache Fragen zu den Ausgaben direkt aus den Daten.
 * Gibt null zurück, wenn die Frage nicht erkannt wird – dann fragt der Chat die KI.
 */
export function answerFinanceQuestion(question: string, docs: Dated[], now: Date = new Date()): FinanceAnswer | null {
    const q = question.trim();
    if (!q) return null;

    // Abos
    if (/\babo|abos|abonnement|wiederkehrend/i.test(q)) {
        const subs = detectSubscriptions(docs, now);
        if (!subs.length) return { text: 'Ich habe keine regelmäßigen Abbuchungen gefunden, die wie Abos aussehen.' };
        const lines = subs.slice(0, 8).map((s) =>
            `- ${s.title}: ${s.lastAmount.toFixed(2)} € (${s.frequency === 'monthly' ? 'monatlich' : 'jährlich'}, nächste Abbuchung ca. ${s.nextExpected})`
        );
        const monthly = round2(subs.reduce((s, x) => s + x.monthlyCost, 0));
        return { text: `Ich habe ${subs.length} regelmäßige Zahlungen gefunden, zusammen etwa ${monthly.toFixed(2)} € pro Monat:\n${lines.join('\n')}` };
    }

    // Ausgaben in Kategorie / Monat
    if (!/ausgegeben|ausgaben|gekostet|kosten|bezahlt|summe|wieviel|wie viel|insgesamt/i.test(q)) return null;

    const category = CATEGORY_WORDS.find(([re]) => re.test(q))?.[1]
        ?? (ALL_CATEGORY_NAMES.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(q)) as DocumentCategory | undefined);

    let month = monthKey(now.toISOString());
    let label = 'diesen Monat';
    if (/letzten monat|vormonat/i.test(q)) {
        month = shiftMonth(month, -1);
        label = 'letzten Monat';
    } else if (/gesamt|insgesamt|überhaupt|alle/i.test(q) && !/monat/i.test(q)) {
        month = '';
        label = 'insgesamt';
    } else {
        const named = DE_MONTHS.findIndex((m) => new RegExp(`\\b${m}\\b`, 'i').test(q));
        if (named >= 0) {
            const y = (q.match(/\b(20\d{2})\b/) ?? [])[1] ?? String(now.getUTCFullYear());
            month = `${y}-${String(named + 1).padStart(2, '0')}`;
            label = `im ${DE_MONTHS[named]} ${y}`;
        }
    }

    const matched = docs.filter((d) =>
        (!month || monthKey(d.date) === month) && (!category || d.category === category)
    );
    const total = round2(matched.reduce((s, d) => s + (d.amount || 0), 0));
    const catText = category ? ` für ${category}` : '';
    if (!matched.length) return { text: `Für ${label}${catText} habe ich keine Belege gefunden.` };

    const top = [...matched].sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 3)
        .map((d) => `${d.title} (${(d.amount || 0).toFixed(2)} €)`).join(', ');
    return {
        text: `${label[0].toUpperCase()}${label.slice(1)}${catText} hast du ${total.toFixed(2)} € ausgegeben, verteilt auf ${matched.length} Belege. Die größten: ${top}.`,
    };
}

const ALL_CATEGORY_NAMES = ['Lebensmittel', 'Mobilität', 'Gastronomie', 'Wohnen', 'Freizeit', 'Finanzen', 'Steuern', 'Gesundheit', 'Abfall', 'Energie', 'Inventar', 'Einkäufe', 'Sonstiges'];

// ---------------------------------------------------------------------------
// 6. Erinnerungen (fällige Zahlungen, ablaufende Garantien)
// ---------------------------------------------------------------------------

export interface ReminderDoc {
    title: string;
    amount: number;
    currency?: string;
    status: string;
    dueDate?: string;
    warrantyEndDate?: string;
}

/** Text für eine Erinnerung – leer, wenn nichts ansteht. */
export function buildReminderText(docs: ReminderDoc[], now: Date = new Date(), dueWithinDays = 3, warrantyWithinDays = 30): string {
    const day = 86400000;
    // Kalendertage (nicht 24-Stunden-Blöcke), sonst ergibt „morgen 12 Uhr“ abends schon zwei Tage
    const dayNumber = (iso: string) => Math.floor(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / day);
    const today = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / day);
    const dueLines: string[] = [];
    const warrantyLines: string[] = [];

    for (const d of docs) {
        if (d.status !== 'paid' && d.dueDate) {
            const days = dayNumber(d.dueDate) - today;
            if (days <= dueWithinDays) {
                const when = days < 0 ? `seit ${-days} Tag(en) überfällig` : days === 0 ? 'heute fällig' : `in ${days} Tag(en) fällig`;
                dueLines.push(`• ${d.title}: ${(d.amount || 0).toFixed(2)} € – ${when}`);
            }
        }
        if (d.warrantyEndDate) {
            const days = dayNumber(d.warrantyEndDate) - today;
            if (days >= 0 && days <= warrantyWithinDays) {
                warrantyLines.push(`• ${d.title}: Garantie endet in ${days} Tag(en)`);
            }
        }
    }

    const parts: string[] = [];
    if (dueLines.length) parts.push(`Offene Zahlungen:\n${dueLines.join('\n')}`);
    if (warrantyLines.length) parts.push(`Garantien:\n${warrantyLines.join('\n')}`);
    return parts.length ? `FinanzAssist – Erinnerung\n\n${parts.join('\n\n')}` : '';
}

// ---------------------------------------------------------------------------
// 7. Beleg-Prüfung vor dem Speichern (unsichere Erkennung)
// ---------------------------------------------------------------------------

/** Gründe, warum ein frisch erkannter Beleg von dir geprüft werden sollte. Leer = unauffällig. */
export function reviewReasons(doc: {
    title?: string;
    amount?: number;
    date?: string;
    category?: string;
    healthData?: unknown;
    disposalData?: unknown;
    meterReading?: unknown;
    lineItems?: unknown[];
}): string[] {
    const reasons: string[] = [];
    const structured = Boolean(doc.healthData || doc.disposalData || doc.meterReading);
    if (!(doc.amount && doc.amount > 0) && !structured && !(doc.lineItems && doc.lineItems.length)) {
        reasons.push('Betrag nicht erkannt');
    }
    if (!doc.date || Number.isNaN(Date.parse(doc.date))) reasons.push('Datum nicht erkannt');
    if (!doc.title || /^(erfasster beleg|unbenanntes dokument|produkt)/i.test(doc.title) || doc.title.trim().length < 3) {
        reasons.push('Händler nicht erkannt');
    }
    if (doc.category === 'Sonstiges' && !structured) reasons.push('Kategorie unklar');
    return reasons;
}

// ---------------------------------------------------------------------------
// 8. Sparziele
// ---------------------------------------------------------------------------

export interface GoalProgress {
    percent: number;
    remaining: number;
    monthlyNeeded: number | null;
    reached: boolean;
    overdue: boolean;
}

export function goalProgress(target: number, saved: number, deadline: string | null | undefined, now: Date = new Date()): GoalProgress {
    const t = Math.max(0, target);
    const s = Math.max(0, saved);
    const remaining = round2(Math.max(0, t - s));
    const percent = t > 0 ? Math.min(100, Math.round((s / t) * 100)) : 0;
    const reached = t > 0 && s >= t;
    let monthlyNeeded: number | null = null;
    let overdue = false;
    if (deadline && !reached) {
        const end = Date.parse(deadline);
        const months = (end - now.getTime()) / (30.44 * 86400000);
        if (months <= 0) overdue = true;
        else monthlyNeeded = round2(remaining / Math.max(1, Math.ceil(months)));
    }
    return { percent, remaining, monthlyNeeded, reached, overdue };
}
