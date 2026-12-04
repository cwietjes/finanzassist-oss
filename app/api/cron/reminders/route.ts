import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/app/lib/prisma';
import { getDocuments } from '@/app/lib/data';
import { buildReminderText } from '@/app/lib/analytics';
import { errMsg } from '@/app/lib/errors';

/**
 * Tägliche Erinnerung per Telegram: fällige Zahlungen und ablaufende Garantien.
 * Aufruf durch einen Timer auf der VM mit "Authorization: Bearer <CRON_SECRET>".
 * Ohne TELEGRAM_BOT_TOKEN und TELEGRAM_REMINDER_CHAT_ID wird nur eine Vorschau geliefert.
 */
export async function GET(request: NextRequest) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const user = await prisma.user.findFirst({ where: { isDemo: false }, orderBy: { createdAt: 'asc' } });
        if (!user) return NextResponse.json({ sent: false, reason: 'Kein Nutzer vorhanden' });

        const docs = await getDocuments(user.id);
        const text = buildReminderText(docs, new Date());
        if (!text) return NextResponse.json({ sent: false, reason: 'Nichts zu melden' });

        const token = process.env.TELEGRAM_BOT_TOKEN;
        const chatId = process.env.TELEGRAM_REMINDER_CHAT_ID;
        if (!token || !chatId) {
            return NextResponse.json({ sent: false, reason: 'Telegram nicht eingerichtet', preview: text });
        }

        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text }),
            signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
            return NextResponse.json({ sent: false, reason: `Telegram antwortet mit HTTP ${res.status}` }, { status: 502 });
        }
        return NextResponse.json({ sent: true });
    } catch (error) {
        console.error('Erinnerung fehlgeschlagen:', error);
        return NextResponse.json({ sent: false, reason: errMsg(error) || 'Fehler' }, { status: 500 });
    }
}
