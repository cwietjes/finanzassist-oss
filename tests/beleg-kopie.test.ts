import { describe, expect, it } from 'vitest';
import { keepFileOnDelete } from '@/app/lib/upload-path';

describe('Beleg-Kopie für den Garantiefall', () => {
    it('behält die Datei, wenn ein Garantiedatum hinterlegt ist', () => {
        expect(keepFileOnDelete({ warrantyEndDate: '2028-11-05T12:00:00.000Z' })).toBe(true);
        expect(keepFileOnDelete({ warrantyEndDate: new Date('2028-11-05') })).toBe(true);
    });
    it('darf ohne Garantie gelöscht werden', () => {
        expect(keepFileOnDelete({ warrantyEndDate: null })).toBe(false);
        expect(keepFileOnDelete({})).toBe(false);
    });
});
