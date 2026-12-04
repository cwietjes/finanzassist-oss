import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { computeCropRect } from '@/app/lib/receipt-cropper';

const full = { ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 };

describe('Belegzuschnitt bei gedrehten Fotos (K3)', () => {
    it('ohne Drehung: Maße bleiben', () => {
        expect(computeCropRect(400, 300, 1, full)).toEqual({ left: 0, top: 0, width: 400, height: 300 });
    });
    it('iPhone-Hochformat (Orientation 6): Breite und Höhe werden getauscht', () => {
        expect(computeCropRect(400, 300, 6, full)).toEqual({ left: 0, top: 0, width: 300, height: 400 });
        expect(computeCropRect(400, 300, 8, { ymin: 500, xmin: 0, ymax: 1000, xmax: 1000 }))
            .toEqual({ left: 0, top: 200, width: 300, height: 200 });
    });
    it('bleibt auch bei winzigen Boxen am Rand innerhalb des Bildes', () => {
        const r = computeCropRect(100, 100, 1, { ymin: 990, xmin: 990, ymax: 1000, xmax: 1000 });
        expect(r.left + r.width).toBeLessThanOrEqual(100);
        expect(r.top + r.height).toBeLessThanOrEqual(100);
        expect(r.width).toBeGreaterThan(0);
    });
    it('echtes JPEG mit EXIF-Orientation 6 lässt sich ausschneiden', async () => {
        // gespeichert quer 400x300, angezeigt hochkant 300x400
        const img = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#fff' } })
            .withMetadata({ orientation: 6 })
            .jpeg()
            .toBuffer();
        const meta = await sharp(img).metadata();
        const rect = computeCropRect(meta.width!, meta.height!, meta.orientation, { ymin: 0, xmin: 0, ymax: 1000, xmax: 500 });
        const out = await sharp(img).rotate().extract(rect).toBuffer({ resolveWithObject: true });
        expect(out.info.width).toBe(150);
        expect(out.info.height).toBe(400);
    });
});
