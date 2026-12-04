import { describe, expect, it } from 'vitest';
import { normalizeLineItemTotals } from '@/app/lib/line-items';

describe('Positionsbeträge vereinheitlichen (K6)', () => {
    it('lässt Gesamtpreise unverändert, wenn sie zur Belegsumme passen', () => {
        const items = [{ amount: 2.9, quantity: 2 }, { amount: 3.99, quantity: 1 }];
        expect(normalizeLineItemTotals(items, 6.89)).toEqual(items);
    });
    it('rechnet Einzelpreise in Gesamtpreise um, wenn nur das zur Summe passt', () => {
        const items = [{ amount: 1.45, quantity: 2 }, { amount: 2.99, quantity: 3 }, { amount: 3.99, quantity: 1 }];
        // 2,90 + 8,97 + 3,99 = 15,86
        expect(normalizeLineItemTotals(items, 15.86).map((i) => i.amount)).toEqual([2.9, 8.97, 3.99]);
    });
    it('ändert nichts, wenn alle Mengen 1 sind', () => {
        const items = [{ amount: 5, quantity: 1 }];
        expect(normalizeLineItemTotals(items, 99)).toBe(items);
    });
    it('ändert nichts ohne Belegsumme oder bei unklarer Lage', () => {
        const items = [{ amount: 1, quantity: 2 }];
        expect(normalizeLineItemTotals(items, 0)).toBe(items);
        expect(normalizeLineItemTotals(items, 50)).toEqual(items); // passt zu keiner Deutung
    });
    it('Einzelpreis für den Preisalarm bleibt amount / quantity', () => {
        const [milk] = normalizeLineItemTotals([{ amount: 1.45, quantity: 2 }, { amount: 1, quantity: 1 }], 3.9);
        expect(milk.amount / milk.quantity).toBeCloseTo(1.45);
    });
});
