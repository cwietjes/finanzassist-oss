import { describe, expect, it } from 'vitest';
import {
    answerFinanceQuestion, buildMonthlyReport, detectSubscriptions, findCheaperElsewhere,
    normalizeMerchant, shiftMonth, taxGroupFor, taxSummary, type Dated,
} from '@/app/lib/analytics';

const NOW = new Date('2026-11-15T10:00:00Z');
const d = (date: string, title: string, amount: number, category: Dated['category'] = 'Sonstiges', status = 'paid'): Dated & { dueDate?: string } =>
    ({ date: `${date}T12:00:00.000Z`, title, amount, category, status });

describe('Monatsabschluss', () => {
    const docs = [
        d('2026-10-03', 'REWE', 60, 'Lebensmittel'),
        d('2026-10-20', 'Aral', 70, 'Mobilität'),
        d('2026-11-02', 'REWE', 40, 'Lebensmittel'),
        d('2026-11-09', 'EDEKA', 20, 'Lebensmittel'),
    ];

    it('summiert den Monat und vergleicht mit dem Vormonat', () => {
        const r = buildMonthlyReport(docs, '2026-11', NOW);
        expect(r.total).toBe(60);
        expect(r.previousTotal).toBe(130);
        expect(r.changePercent).toBe(-53.8);
        expect(r.label).toBe('November 2026');
    });

    it('gruppiert nach Kategorie, absteigend', () => {
        const r = buildMonthlyReport(docs, '2026-10', NOW);
        expect(r.byCategory.map((c) => c.category)).toEqual(['Mobilität', 'Lebensmittel']);
        expect(r.byCategory[0].amount).toBe(70);
    });

    it('zeigt offene Rechnungen mit Fälligkeit im Monat und markiert überfällige', () => {
        const withDue = [{ ...d('2026-11-01', 'Stadtwerke', 95, 'Energie', 'pending'), dueDate: '2026-11-20T12:00:00.000Z' }];
        const r = buildMonthlyReport(withDue, '2026-11', NOW);
        expect(r.open).toEqual([{ title: 'Stadtwerke', amount: 95, dueDate: '2026-11-20', overdue: false }]);
    });

    it('Vormonat ohne Umsatz → kein Prozentwert', () => {
        expect(buildMonthlyReport([d('2026-11-01', 'X', 5)], '2026-11', NOW).changePercent).toBeNull();
    });

    it('Monatsrechnung über den Jahreswechsel', () => {
        expect(shiftMonth('2026-01', -1)).toBe('2025-12');
        expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    });
});

describe('Abo-Erkennung', () => {
    it('findet monatliche Abbuchungen mit ähnlichem Betrag', () => {
        const docs = [
            d('2026-08-05', 'Stadtwerke Stromabschlag', 95),
            d('2026-09-05', 'Stadtwerke Stromabschlag', 95),
            d('2026-10-06', 'Stadtwerke Stromabschlag', 96),
            d('2026-11-05', 'Stadtwerke Stromabschlag', 95),
        ];
        const [s] = detectSubscriptions(docs, NOW);
        expect(s.frequency).toBe('monthly');
        expect(s.occurrences).toBe(4);
        expect(s.lastAmount).toBe(95);
        expect(s.monthlyCost).toBe(95);
    });

    it('erkennt jährliche Zahlungen', () => {
        const docs = [d('2024-03-01', 'Versicherung Hausrat', 120), d('2025-03-02', 'Versicherung Hausrat', 120)];
        expect(detectSubscriptions(docs, new Date('2025-04-01T00:00:00Z'))[0]).toMatchObject({ frequency: 'yearly', monthlyCost: 10 });
    });

    it('ignoriert einmalige Käufe und stark schwankende Beträge', () => {
        const docs = [d('2026-08-05', 'REWE', 30), d('2026-09-05', 'REWE', 80), d('2026-10-05', 'REWE', 20)];
        expect(detectSubscriptions(docs, NOW)).toEqual([]);
    });

    it('zeigt ein Abo nicht mehr, wenn es länger nicht abgebucht wurde', () => {
        const docs = [d('2025-01-05', 'Fitnessstudio', 30), d('2025-02-05', 'Fitnessstudio', 30)];
        expect(detectSubscriptions(docs, NOW)).toEqual([]);
    });

    it('normalisiert Händlernamen mit Zahlen und Zusätzen', () => {
        expect(normalizeMerchant('Netflix #4421')).toBe('netflix');
        expect(normalizeMerchant('  Stadtwerke  Strom ')).toBe('stadtwerke strom');
    });
});

describe('Günstiger woanders', () => {
    const item = (product: string, amount: number, quantity: number, store: string, date: string) =>
        ({ productName: product, amount, quantity, store, date });

    it('meldet, wenn der zuletzt genutzte Laden teurer ist als ein anderer', () => {
        const items = [
            item('Bio Vollmilch 1l', 1.19, 1, 'Aldi', '2026-10-01'),
            item('Bio Vollmilch 1l', 1.49, 1, 'Rewe', '2026-11-01'),
        ];
        const [o] = findCheaperElsewhere(items);
        expect(o).toMatchObject({ latestStore: 'Rewe', cheapestStore: 'Aldi', cheapestUnitPrice: 1.19, savingPercent: 20 });
    });

    it('rechnet Mengen auf den Stückpreis um', () => {
        const items = [
            item('Eier 10er', 4.00, 2, 'Aldi', '2026-10-01'),
            item('Eier 10er', 2.60, 1, 'Lidl', '2026-11-01'),
        ];
        const [o] = findCheaperElsewhere(items);
        expect(o.cheapestUnitPrice).toBe(2);
        expect(o.latestUnitPrice).toBe(2.6);
    });

    it('meldet nichts bei kleinen Unterschieden oder wenn der letzte Laden der günstigste ist', () => {
        expect(findCheaperElsewhere([item('Brot', 2.0, 1, 'A', '2026-10-01'), item('Brot', 2.05, 1, 'B', '2026-11-01')])).toEqual([]);
        expect(findCheaperElsewhere([item('Brot', 2.5, 1, 'A', '2026-10-01'), item('Brot', 2.0, 1, 'B', '2026-11-01')])).toEqual([]);
    });
});

describe('Vorprüfung Steuer', () => {
    it('ordnet Kategorien Steuerthemen zu, unbekannte landen bei „Sonstiges“', () => {
        expect(taxGroupFor('Gesundheit')).toMatch(/Krankheitskosten/);
        expect(taxGroupFor('Irgendwas')).toMatch(/Nicht zugeordnet/);
    });

    it('summiert nur das gewählte Jahr je Gruppe', () => {
        const docs = [d('2026-03-01', 'Apotheke', 25, 'Gesundheit'), d('2026-06-01', 'Arzt', 10, 'Gesundheit'), d('2025-06-01', 'Arzt', 99, 'Gesundheit')];
        const [g] = taxSummary(docs, '2026');
        expect(g).toMatchObject({ total: 35, count: 2 });
    });
});

describe('Fragen im Chat', () => {
    const docs = [
        d('2026-10-03', 'REWE', 60, 'Lebensmittel'),
        d('2026-10-12', 'EDEKA', 25.5, 'Lebensmittel'),
        d('2026-10-20', 'Aral', 70, 'Mobilität'),
        d('2026-11-02', 'REWE', 40, 'Lebensmittel'),
        d('2026-08-05', 'Spotify', 10.99),
        d('2026-09-05', 'Spotify', 10.99),
        d('2026-10-05', 'Spotify', 10.99),
        d('2026-11-05', 'Spotify', 10.99),
    ];

    it('beantwortet Ausgaben je Kategorie und Monat aus den Daten (ohne KI)', () => {
        const a = answerFinanceQuestion('Wieviel habe ich im Oktober für Essen ausgegeben?', docs, NOW);
        expect(a?.text).toContain('Im Oktober 2026 für Lebensmittel hast du 85.50 € ausgegeben');
        expect(a?.text).toContain('2 Belege');
    });

    it('„letzten Monat“ und Gesamtzahlen', () => {
        expect(answerFinanceQuestion('Was habe ich letzten Monat für Tanken ausgegeben?', docs, NOW)?.text).toContain('70.00 €');
        expect(answerFinanceQuestion('Wie viel habe ich insgesamt für Lebensmittel ausgegeben?', docs, NOW)?.text).toContain('125.50 €');
    });

    it('ohne passende Belege sagt die Antwort das ehrlich', () => {
        expect(answerFinanceQuestion('Wieviel habe ich im Mai für Freizeit ausgegeben?', docs, NOW)?.text).toMatch(/keine Belege/);
    });

    it('listet Abos', () => {
        const a = answerFinanceQuestion('Welche Abos habe ich?', docs, NOW);
        expect(a?.text).toContain('Spotify');
        expect(a?.text).toContain('10.99 € pro Monat');
    });

    it('unbekannte Fragen gehen an die KI (null)', () => {
        expect(answerFinanceQuestion('Wie wird das Wetter morgen?', docs, NOW)).toBeNull();
        expect(answerFinanceQuestion('', docs, NOW)).toBeNull();
    });
});

import { buildReminderText, goalProgress, reviewReasons } from '@/app/lib/analytics';

describe('Erinnerungen', () => {
    const base = new Date('2026-11-15T10:00:00Z');
    it('meldet Zahlungen in den nächsten 3 Tagen und überfällige', () => {
        const text = buildReminderText([
            { title: 'Stadtwerke', amount: 95, status: 'pending', dueDate: '2026-11-17T12:00:00Z' },
            { title: 'Versicherung', amount: 40, status: 'pending', dueDate: '2026-11-10T12:00:00Z' },
            { title: 'Später', amount: 10, status: 'pending', dueDate: '2026-12-20T12:00:00Z' },
            { title: 'Bezahlt', amount: 10, status: 'paid', dueDate: '2026-11-16T12:00:00Z' },
        ], base);
        expect(text).toContain('Stadtwerke: 95.00 € – in 2 Tag(en) fällig');
        expect(text).toContain('Versicherung: 40.00 € – seit 5 Tag(en) überfällig');
        expect(text).not.toContain('Später');
        expect(text).not.toContain('Bezahlt');
    });
    it('meldet Garantien, die in 30 Tagen enden', () => {
        const text = buildReminderText([{ title: 'Kopfhörer', amount: 249, status: 'paid', warrantyEndDate: '2026-12-01T12:00:00Z' }], base);
        expect(text).toContain('Kopfhörer: Garantie endet in 16 Tag(en)');
    });
    it('ist leer, wenn nichts ansteht', () => {
        expect(buildReminderText([{ title: 'X', amount: 1, status: 'paid' }], base)).toBe('');
    });
});

describe('Beleg-Prüfung vor dem Speichern', () => {
    it('unauffälliger Beleg hat keine Gründe', () => {
        expect(reviewReasons({ title: 'REWE Markt', amount: 12.3, date: '2026-11-04', category: 'Lebensmittel' })).toEqual([]);
    });
    it('fehlender Betrag und Datum werden gemeldet', () => {
        expect(reviewReasons({ title: 'REWE', amount: 0, date: 'kaputt', category: 'Lebensmittel' })).toEqual(['Betrag nicht erkannt', 'Datum nicht erkannt']);
    });
    it('Termin- oder Abfallbelege brauchen keinen Betrag', () => {
        expect(reviewReasons({ title: 'Praxis Stein', amount: 0, date: '2026-11-04', category: 'Gesundheit', healthData: { doctorName: 'x' } })).toEqual([]);
    });
    it('erfasster Platzhalter-Titel und Kategorie Sonstiges werden markiert', () => {
        expect(reviewReasons({ title: 'Erfasster Beleg', amount: 5, date: '2026-11-04', category: 'Sonstiges' })).toEqual(['Händler nicht erkannt', 'Kategorie unklar']);
    });
});

describe('Sparziele', () => {
    const now = new Date('2026-11-15T10:00:00Z');
    it('berechnet Fortschritt und Rest', () => {
        expect(goalProgress(1500, 300, null, now)).toMatchObject({ percent: 20, remaining: 1200, reached: false, monthlyNeeded: null });
    });
    it('rechnet die nötige Monatsrate bis zum Ziel', () => {
        const g = goalProgress(1200, 0, '2027-11-15T00:00:00Z', now);
        expect(g.monthlyNeeded).toBe(100);
    });
    it('erreicht und überfällige Ziele', () => {
        expect(goalProgress(100, 150, null, now)).toMatchObject({ percent: 100, reached: true, remaining: 0 });
        expect(goalProgress(100, 10, '2026-10-01T00:00:00Z', now).overdue).toBe(true);
    });
});
