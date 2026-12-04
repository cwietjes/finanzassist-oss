import fs from 'fs';
import os from 'os';
import path from 'path';
import { PassThrough } from 'stream';
import archiver from 'archiver';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

// Steuer-Export: archiver und exceljs laufen mit angehobenen Unterpaketen
// (glob 14 unter archiver-utils, uuid 11 unter exceljs – siehe "overrides" in package.json)

async function zipToBuffer(build: (a: archiver.Archiver) => void): Promise<Buffer> {
    const archive = archiver('zip', { zlib: { level: 9 } });
    const out = new PassThrough();
    const chunks: Buffer[] = [];
    out.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<void>((resolve, reject) => {
        out.on('end', () => resolve());
        archive.on('error', reject);
    });
    archive.pipe(out);
    build(archive);
    await archive.finalize();
    await done;
    return Buffer.concat(chunks);
}

describe('Steuer-Export-Bibliotheken', () => {
    it('exceljs schreibt eine Excel-Datei, die sich wieder einlesen lässt (inkl. bedingter Formatierung → uuid)', async () => {
        const wb = new ExcelJS.Workbook();
        const sheet = wb.addWorksheet('Steuer-Übersicht');
        sheet.columns = [
            { header: 'Händler / Titel', key: 'title' },
            { header: 'Betrag', key: 'amount' },
        ];
        sheet.addRow({ title: 'EDEKA', amount: 48.65 });
        sheet.addConditionalFormatting({
            ref: 'B2:B10',
            rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'min' }, { type: 'max' }] } as ExcelJS.ConditionalFormattingRule],
        });
        const buf = await wb.xlsx.writeBuffer();

        const back = new ExcelJS.Workbook();
        await back.xlsx.load(buf);
        const s = back.getWorksheet('Steuer-Übersicht')!;
        expect(s.getCell('A2').value).toBe('EDEKA');
        expect(s.getCell('B2').value).toBe(48.65);
    });

    it('archiver erzeugt ein ZIP mit Datei, Buffer und glob-Treffern', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-zip-'));
        fs.writeFileSync(path.join(dir, 'beleg-1.jpg'), 'bild-1');
        fs.writeFileSync(path.join(dir, 'beleg-2.jpg'), 'bild-2');

        const zip = await zipToBuffer((a) => {
            a.file(path.join(dir, 'beleg-1.jpg'), { name: 'Lebensmittel/2026-11-04_EDEKA.jpg' });
            a.append(Buffer.from('xlsx-inhalt'), { name: 'Finanzuebersicht_2026.xlsx' });
            a.glob('*.jpg', { cwd: dir }, { prefix: 'alle' });
        });
        fs.rmSync(dir, { recursive: true, force: true });

        expect(zip.subarray(0, 2).toString()).toBe('PK');
        const names = zip.toString('latin1');
        expect(names).toContain('Lebensmittel/2026-11-04_EDEKA.jpg');
        expect(names).toContain('Finanzuebersicht_2026.xlsx');
        expect(names).toContain('alle/beleg-1.jpg');
        expect(names).toContain('alle/beleg-2.jpg');
    });
});
