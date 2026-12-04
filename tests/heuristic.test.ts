import { describe, expect, it } from 'vitest';
import { extractHeuristicDocumentData } from '@/app/lib/gemini-key';

describe('Offline-Heuristik ohne KI', () => {
    it('erkennt Supermarkt, Summe und deutsches Datum', () => {
        const r = extractHeuristicDocumentData('REWE Markt\nMilch 1,19\nSUMME EUR 23,45\n04.11.2026', '/uploads/123-456-scan.jpg');
        expect(r.category).toBe('Lebensmittel');
        expect(r.amount).toBe(23.45);
        expect(r.date.startsWith('2026-11-04')).toBe(true);
    });
    it('nimmt bei mehreren Beträgen den größten (Gesamtsumme)', () => {
        const r = extractHeuristicDocumentData('Zwischensumme 10,00\nGesamt 12,50\nGegeben EUR 20,00', 'beleg');
        expect(r.amount).toBe(20);
    });
    it('liefert 0 und "Sonstiges", wenn nichts erkannt wird', () => {
        const r = extractHeuristicDocumentData('', '/uploads/1-2-xyz.jpg');
        expect(r.amount).toBe(0);
        expect(r.category).toBe('Sonstiges');
        expect(r.title).toBe('xyz');
    });
    it('entfernt Zeitstempel und Zufallszahl aus echten Upload-Namen', () => {
        const r = extractHeuristicDocumentData('', '/uploads/1770750193679-598090534-Tankquittung_Aral.jpg');
        expect(r.title).toBe('Tankquittung Aral');
    });
});
