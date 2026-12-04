import { NextRequest, NextResponse } from 'next/server';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import prisma from '../../lib/prisma';
import { processDocument } from '../../lib/document-processor';
import { addDocument } from '../../lib/data';
import { errMsg } from '@/app/lib/errors';
import { reviewReasons, REVIEW_TAG } from '@/app/lib/analytics';

/**
 * Beleg-Eingang fuer Automationen (z.B. n8n Telegram-Bot).
 * Erwartet multipart/form-data mit einem oder mehreren Feldern "file" (Bilder) und
 * Header "Authorization: Bearer <API_SECRET>". Mehrere Fotos werden nacheinander verarbeitet.
 * Unsichere Erkennungen werden mit der Markierung "Zu prüfen" gespeichert und in "review" gemeldet,
 * damit der Bot nachfragen kann.
 */
export async function POST(request: NextRequest) {
    const apiSecret = process.env.API_SECRET;
    if (!apiSecret || request.headers.get('authorization') !== `Bearer ${apiSecret}`) {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const data = await request.formData();
        const files = data.getAll('file').filter((f): f is File => typeof f !== 'string' && f.size > 0);
        if (!files.length) {
            return NextResponse.json({ ok: false, error: 'Keine Datei gefunden' }, { status: 400 });
        }

        // Gleiche Nutzer-Zuordnung wie beim Telegram-Webhook
        let targetUser = process.env.TELEGRAM_DEFAULT_USER_ID
            ? await prisma.user.findUnique({ where: { id: process.env.TELEGRAM_DEFAULT_USER_ID } })
            : null;

        if (!targetUser) {
            targetUser = await prisma.user.findFirst({
                where: { isDemo: false },
                orderBy: { createdAt: 'asc' }
            });
        }

        if (!targetUser) {
            return NextResponse.json({ ok: false, error: 'Kein Nutzer in FinanzAssist vorhanden' }, { status: 409 });
        }

        const saved: { title: string; amount: number; currency: string; date: string; category: string; aiSummary?: string }[] = [];
        const review: { title: string; reasons: string[] }[] = [];

        await mkdir(join(process.cwd(), 'public', 'uploads'), { recursive: true });

        for (const file of files) {
            const buffer = Buffer.from(await file.arrayBuffer());
            const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
            const filename = `ingest-${uniqueSuffix}.jpg`;
            const uploadDir = join(process.cwd(), 'public', 'uploads');
            const fileUrl = `/uploads/${filename}`;

            await sharp(buffer).rotate().jpeg({ quality: 90 }).toFile(join(uploadDir, filename));

            const documents = await processDocument(buffer, 'image/jpeg', fileUrl);

            for (const doc of documents) {
                doc.fileSize = buffer.length;
                const reasons = reviewReasons(doc);
                if (reasons.length) {
                    doc.ocrSearchTags = [...(doc.ocrSearchTags ?? []), REVIEW_TAG];
                    review.push({ title: doc.title, reasons });
                }
                await addDocument(targetUser.id, doc);
                saved.push({
                    title: doc.title,
                    amount: doc.amount,
                    currency: doc.currency,
                    date: doc.date,
                    category: doc.category,
                    aiSummary: doc.aiSummary,
                });
            }
        }

        return NextResponse.json({ ok: true, count: saved.length, documents: saved, review });
    } catch (error) {
        console.error('Ingest Error:', error);
        return NextResponse.json({ ok: false, error: errMsg(error) || 'Verarbeitung fehlgeschlagen' }, { status: 500 });
    }
}
