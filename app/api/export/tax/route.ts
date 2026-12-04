import { NextRequest, NextResponse } from 'next/server';
import { getDocuments, getBudgets } from '../../../lib/data';
import archiver from 'archiver';
import ExcelJS from 'exceljs';
import { extname } from 'path';
import fs from 'fs';
import { Readable } from 'stream';
import { auth } from "@/auth";
import { resolveUploadPath } from '../../../lib/upload-path';

export async function GET(request: NextRequest) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const format = searchParams.get('format'); // 'json' | 'csv' | null (default zip)
    const yearParam = searchParams.get('year');
    const year = yearParam && yearParam !== 'all' ? parseInt(yearParam) : null;
    const quarter = searchParams.get('quarter') ? parseInt(searchParams.get('quarter')!) : null;

    const allDocs = await getDocuments(session.user.id);

    // Full JSON Backup support
    if (format === 'json') {
        const budgets = await getBudgets(session.user.id);
        const payload = {
            exportedAt: new Date().toISOString(),
            user: { id: session.user.id, email: session.user.email },
            budgets,
            documentsCount: allDocs.length,
            documents: allDocs,
        };
        return new NextResponse(JSON.stringify(payload, null, 2), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Disposition': `attachment; filename="FinanzAssist_Backup_${new Date().toISOString().split('T')[0]}.json"`
            }
        });
    }

    // Filter by date for tax export
    const filteredDocs = allDocs.filter(doc => {
        const date = new Date(doc.date);
        if (year && date.getFullYear() !== year) return false;
        if (quarter && quarter >= 1 && quarter <= 4) {
            const q = Math.floor(date.getMonth() / 3) + 1;
            if (q !== quarter) return false;
        }
        return true;
    });

    if (filteredDocs.length === 0) {
        return NextResponse.json(
            { error: 'Keine Belege für den gewählten Zeitraum gefunden.' },
            { status: 404 }
        );
    }

    const archive = archiver('zip', {
        zlib: { level: 9 }
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Steuer-Übersicht');

    sheet.columns = [
        { header: 'Beleg-Nr.', key: 'id', width: 16 },
        { header: 'Datum', key: 'date', width: 14 },
        { header: 'Händler / Titel', key: 'title', width: 32 },
        { header: 'Kategorie', key: 'category', width: 20 },
        { header: 'Betrag', key: 'amount', width: 15 },
        { header: 'Währung', key: 'currency', width: 10 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'KI-Zusammenfassung', key: 'summary', width: 40 },
    ];

    sheet.getRow(1).font = { bold: true };

    filteredDocs.forEach(doc => {
        sheet.addRow({
            id: doc.internalId || doc.id,
            date: new Date(doc.date).toLocaleDateString('de-DE'),
            title: doc.title,
            category: doc.category,
            amount: doc.amount,
            currency: doc.currency || 'EUR',
            status: doc.status === 'paid' ? 'Bezahlt' : doc.status === 'overdue' ? 'Überfällig' : 'Offen',
            summary: doc.aiSummary || ''
        });

        // Add original file to ZIP with its real file extension
        const filePath = resolveUploadPath(doc.fileUrl);
        if (filePath) {
            if (fs.existsSync(filePath)) {
                const ext = extname(filePath) || '.jpg';
                const datePrefix = doc.date.split('T')[0];
                const safeTitle = doc.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
                archive.file(filePath, {
                    name: `${doc.category}/${datePrefix}_${safeTitle}_${doc.id.slice(0, 6)}${ext}`
                });
            }
        }
    });

    const total = filteredDocs.reduce((acc, doc) => acc + doc.amount, 0);
    sheet.addRow({});
    const totalRow = sheet.addRow({ title: 'GESAMTSUMME', amount: total, currency: 'EUR' });
    totalRow.font = { bold: true };

    const periodLabel = `${year || 'Alle'}${quarter ? `_Q${quarter}` : ''}`;
    const excelBuffer = await workbook.xlsx.writeBuffer();
    archive.append(Buffer.from(excelBuffer), { name: `Finanzuebersicht_${periodLabel}.xlsx` });

    // Vorher: `await archive.finalize()` VOR dem Anhängen des Streams. archiver
    // erzeugt die Daten aber erst, wenn jemand liest – der Export brach mit
    // "failed to pipe response / Premature close" ab. Jetzt: Stream sofort
    // als Antwort zurückgeben, finalize() läuft parallel.
    archive.on('error', (err) => {
        console.error('Steuer-Export: ZIP-Fehler', err);
    });
    void archive.finalize();

    const headers = new Headers();
    headers.set('Content-Type', 'application/zip');
    headers.set('Content-Disposition', `attachment; filename="Steuer_Export_${periodLabel}.zip"`);

    return new NextResponse(Readable.toWeb(archive) as ReadableStream<Uint8Array>, { status: 200, headers });
}
