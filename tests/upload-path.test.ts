import path from 'path';
import { describe, expect, it } from 'vitest';
import { isSafeUploadUrl, resolveUploadPath, sanitizeFileUrl, PLACEHOLDER_FILE_URL } from '@/app/lib/upload-path';

const uploadDir = path.join(process.cwd(), 'public', 'uploads');

describe('upload-path: Schutz vor Pfad-Traversal (S3)', () => {
    it.each([
        '/uploads/1770750193679-598090534-test-receipt.txt',
        '/uploads/telegram-1-2.jpg',
        '/uploads/ingest-1770-42.jpg',
        '/uploads/scan.pdf',
    ])('erlaubt normalen Dateinamen %s', (url) => {
        expect(isSafeUploadUrl(url)).toBe(true);
        expect(path.dirname(resolveUploadPath(url)!)).toBe(uploadDir);
    });

    it.each([
        '/uploads/../prisma/dev.db',
        '/uploads/..',
        '/uploads/sub/x.jpg',
        '/uploads/',
        '/uploads/.env',
        '/uploads/a b.jpg',
        '/uploads/..\\x',
        '/uploads/x.jpg\0',
        '/etc/passwd',
        '../uploads/x.jpg',
        'uploads/x.jpg',
    ])('blockiert %j', (url) => {
        expect(isSafeUploadUrl(url)).toBe(false);
        expect(resolveUploadPath(url)).toBeNull();
    });

    it.each([42, null, undefined, {}, ['/uploads/a.jpg']])('blockiert Nicht-Strings (%j)', (value) => {
        expect(isSafeUploadUrl(value)).toBe(false);
        expect(resolveUploadPath(value)).toBeNull();
    });

    it('sanitizeFileUrl lässt nur Upload-Dateien und den Platzhalter durch', () => {
        expect(sanitizeFileUrl(PLACEHOLDER_FILE_URL)).toBe(PLACEHOLDER_FILE_URL);
        expect(sanitizeFileUrl('/uploads/a.jpg')).toBe('/uploads/a.jpg');
        expect(sanitizeFileUrl('/uploads/../x')).toBeUndefined();
        expect(sanitizeFileUrl('https://example.com/a.jpg')).toBeUndefined();
        expect(sanitizeFileUrl('')).toBeUndefined();
    });
});
