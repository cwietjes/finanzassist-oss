import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { auth } from '@/auth';

/**
 * Belegfotos und PDFs ausliefern – nur für angemeldete Nutzer.
 * Warum eine Route statt public/: Next.js liefert Dateien aus public/, die erst nach dem
 * Start hinzukommen, im Produktionsbetrieb nicht aus. Neue Uploads wären sonst unsichtbar.
 * next.config.ts leitet /uploads/* hierher um.
 */
const TYPES: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    pdf: 'application/pdf',
};

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { name } = await params;
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    if (!SAFE_NAME.test(name) || name.includes('..') || !TYPES[ext]) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    try {
        const data = await readFile(join(process.cwd(), 'public', 'uploads', name));
        return new NextResponse(new Uint8Array(data), {
            status: 200,
            headers: {
                'Content-Type': TYPES[ext],
                'Cache-Control': 'private, max-age=3600',
                'Content-Disposition': 'inline',
                'X-Content-Type-Options': 'nosniff',
            },
        });
    } catch {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
}
