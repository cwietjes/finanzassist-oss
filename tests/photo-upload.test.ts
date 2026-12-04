import { describe, expect, it } from 'vitest';
import { isHeic, photoKind, validatePhoto, MAX_PHOTO_BYTES } from '@/app/lib/photo-upload';

describe('Foto zu einem Beleg hinzufügen', () => {
    it('erkennt Fotos und PDF', () => {
        expect(photoKind('kassenbon.jpg', 'image/jpeg')).toBe('image');
        expect(photoKind('IMG_0001.HEIC', '')).toBe('image');
        expect(photoKind('rechnung.pdf', '')).toBe('pdf');
        expect(photoKind('notiz.txt', 'text/plain')).toBeNull();
    });
    it('lehnt leere, zu große und fremde Dateien ab', () => {
        expect(validatePhoto({ name: 'a.jpg', type: 'image/jpeg', size: 0 })).toMatch(/leer/);
        expect(validatePhoto({ name: 'a.jpg', type: 'image/jpeg', size: MAX_PHOTO_BYTES + 1 })).toMatch(/25 MB/);
        expect(validatePhoto({ name: 'a.exe', type: 'application/x-msdownload', size: 10 })).toMatch(/Erlaubt/);
        expect(validatePhoto({ name: 'a.jpg', type: 'image/jpeg', size: 1000 })).toBeNull();
    });
    it('erkennt HEIC am Inhalt, nicht nur am Namen', () => {
        const head = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic', 'latin1')]);
        expect(isHeic('foto.bin', '', head)).toBe(true);
        expect(isHeic('foto.jpg', 'image/jpeg', Buffer.from('0000001cftypmp42', 'latin1'))).toBe(false);
    });
});
