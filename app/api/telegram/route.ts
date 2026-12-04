import { NextRequest, NextResponse } from 'next/server';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import prisma from '../../lib/prisma';
import { processDocument } from '../../lib/document-processor';
import { addDocument } from '../../lib/data';

/**
 * Telegram Webhook Handler
 * Receives updates from Telegram Bot API.
 */
export async function POST(request: NextRequest) {
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    const secret = request.headers.get('x-telegram-bot-api-secret-token');

    // Ohne gesetztes TELEGRAM_WEBHOOK_SECRET ist der Webhook gesperrt (fail closed).
    if (!webhookSecret || secret !== webhookSecret) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
        return NextResponse.json({ ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' }, { status: 500 });
    }

    try {
        const update = await request.json();

        if (update.message && update.message.photo) {
            const photos = update.message.photo;
            const fileId = photos[photos.length - 1].file_id;

            // 1. Get file path from Telegram API
            const fileRes = await fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`);
            const fileJson = await fileRes.json();
            const tgFilePath = fileJson?.result?.file_path;

            if (!tgFilePath) {
                return NextResponse.json({ ok: false, error: 'Could not resolve Telegram file path' }, { status: 400 });
            }

            // 2. Download photo
            const downloadRes = await fetch(`https://api.telegram.org/file/bot${botToken}/${tgFilePath}`);
            const buffer = Buffer.from(await downloadRes.arrayBuffer());

            // 3. Save locally
            const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
            const filename = `telegram-${uniqueSuffix}.jpg`;
            const uploadDir = join(process.cwd(), 'public', 'uploads');
            await mkdir(uploadDir, { recursive: true });
            const localPath = join(uploadDir, filename);
            const fileUrl = `/uploads/${filename}`;

            await sharp(buffer).rotate().jpeg({ quality: 90 }).toFile(localPath);

            // 4. Process with AI
            const documents = await processDocument(buffer, 'image/jpeg', fileUrl);

            // 5. Find target user (configured TELEGRAM_DEFAULT_USER_ID or primary non-demo user)
            let targetUser = process.env.TELEGRAM_DEFAULT_USER_ID
                ? await prisma.user.findUnique({ where: { id: process.env.TELEGRAM_DEFAULT_USER_ID } })
                : null;

            if (!targetUser) {
                targetUser = await prisma.user.findFirst({
                    where: { isDemo: false },
                    orderBy: { createdAt: 'asc' }
                });
            }

            if (targetUser) {
                for (const doc of documents) {
                    doc.fileSize = buffer.length;
                    await addDocument(targetUser.id, doc);
                }
            }
        }

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Telegram Webhook Error:', error);
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}
