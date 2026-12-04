import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import prisma from '@/app/lib/prisma';
import { auth } from '@/auth';
import { getStorageUsage } from '@/app/lib/data';
import { validatePhoto, photoKind, isHeic } from '@/app/lib/photo-upload';
import { errMsg } from '@/app/lib/errors';

/**
 * Foto oder PDF zu einem bestehenden Beleg hinzufügen (z. B. bei Einträgen ohne Bild).
 * Speichert die Datei wie der normale Upload (HEIC → JPEG, Drehung nach EXIF), startet
 * aber keine KI-Auswertung – die Daten des Eintrags bleiben unverändert.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ ok: false, error: 'Nicht angemeldet' }, { status: 401 });
    }

    const { id } = await params;
    const receipt = await prisma.receipt.findFirst({ where: { id, userId: session.user.id } });
    if (!receipt) {
        return NextResponse.json({ ok: false, error: 'Beleg nicht gefunden' }, { status: 404 });
    }

    try {
        const data = await request.formData();
        const file = data.get('file') as unknown as File | null;
        if (!file || typeof file === 'string') {
            return NextResponse.json({ ok: false, error: 'Keine Datei gefunden' }, { status: 400 });
        }
        const problem = validatePhoto(file);
        if (problem) return NextResponse.json({ ok: false, error: problem }, { status: 400 });

        let buffer: Buffer = Buffer.from(await file.arrayBuffer());
        const kind = photoKind(file.name, file.type)!;

        const MAX_STORAGE = 2 * 1024 * 1024 * 1024;
        if ((await getStorageUsage(session.user.id)) + buffer.length > MAX_STORAGE) {
            return NextResponse.json({ ok: false, error: 'Speicher voll (2 GB)' }, { status: 400 });
        }

        const uploadDir = join(process.cwd(), 'public', 'uploads');
        await mkdir(uploadDir, { recursive: true });
        const base = `foto-${Date.now()}-${Math.round(Math.random() * 1e9)}`;

        let filename: string;
        if (kind === 'pdf') {
            filename = `${base}.pdf`;
            await writeFile(join(uploadDir, filename), buffer);
        } else {
            if (isHeic(file.name, file.type, buffer)) {
                const heicConvert = (await import('heic-convert')).default;
                buffer = Buffer.from(await heicConvert({ buffer, format: 'JPEG', quality: 0.9 }));
            }
            filename = `${base}.jpg`;
            await sharp(buffer).rotate().jpeg({ quality: 90 }).toFile(join(uploadDir, filename));
        }

        const fileUrl = `/uploads/${filename}`;
        await prisma.receipt.update({
            where: { id },
            data: { fileUrl, fileSize: buffer.length },
        });
        return NextResponse.json({ ok: true, fileUrl });
    } catch (error) {
        console.error('Foto hinzufügen fehlgeschlagen:', error);
        return NextResponse.json({ ok: false, error: errMsg(error) || 'Speichern fehlgeschlagen' }, { status: 500 });
    }
}
