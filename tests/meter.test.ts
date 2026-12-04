import { describe, expect, it } from 'vitest';
import { meterKind, normalizeMeterUnit, formatMeterValue } from '@/app/lib/meter';

describe('Zählerstände (K2)', () => {
    it('erkennt Wasser, das mit "m3" gespeichert wurde (Eingabemaske)', () => {
        expect(meterKind({ title: 'Wasser', meterReading: { type: 'water', value: 123, unit: 'm3' } })).toBe('water');
    });
    it('ordnet Alt-Einträge ohne type über die Einheit ein', () => {
        expect(meterKind({ title: 'Stadtwerke', meterReading: { value: 1, unit: 'm3' } })).toBe('water');
        expect(meterKind({ title: 'Stadtwerke', meterReading: { value: 1, unit: 'm³' } })).toBe('water');
        expect(meterKind({ title: 'Stromabschlag', meterReading: { value: 1, unit: 'kWh' } })).toBe('electricity');
        expect(meterKind({ title: 'Gas Abschlag', meterReading: { value: 1, unit: 'kWh' } })).toBe('gas');
        expect(meterKind({ title: 'Gasrechnung', meterReading: { value: 1, unit: 'm3' } })).toBe('gas');
    });
    it('type hat Vorrang vor dem Titel', () => {
        expect(meterKind({ title: 'Gas & Strom Paket', meterReading: { type: 'electricity', value: 1, unit: 'kWh' } })).toBe('electricity');
    });
    it('liefert null ohne Zählerstand', () => {
        expect(meterKind({ title: 'x', meterReading: null })).toBeNull();
        expect(meterKind({ title: 'x' })).toBeNull();
    });
    it('vereinheitlicht Einheiten und formatiert deutsch', () => {
        expect(normalizeMeterUnit('m3')).toBe('m³');
        expect(normalizeMeterUnit('KWH')).toBe('kWh');
        expect(formatMeterValue({ value: 1234.5, unit: 'm3' }, 'm³')).toBe('1.234,5 m³');
        expect(formatMeterValue({ value: 2480, unit: '' }, 'kWh')).toBe('2.480 kWh');
    });
});
