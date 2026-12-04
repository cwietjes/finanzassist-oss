import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/app/lib/prisma';
import fs from 'fs/promises';
import { resolveUploadPath } from '@/app/lib/upload-path';

export async function GET(request: NextRequest) {
    // Ohne gesetztes CRON_SECRET ist der Endpunkt gesperrt (fail closed).
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

        const demoUsersToDelete = await prisma.user.findMany({
            where: {
                isDemo: true,
                createdAt: {
                    lt: twentyFourHoursAgo
                }
            },
            include: {
                receipts: true
            }
        });

        const deletedUsers: string[] = [];
        const errors: { userId: string, error: unknown }[] = [];

        for (const user of demoUsersToDelete) {
            try {
                for (const receipt of user.receipts) {
                    const filePath = resolveUploadPath(receipt.fileUrl);
                    if (filePath) {
                        try {
                            await fs.unlink(filePath);
                        } catch {
                            // Ignore missing files
                        }
                    }
                }

                await prisma.user.delete({
                    where: { id: user.id }
                });
                deletedUsers.push(user.id);
            } catch (err) {
                console.error(`Failed to cleanup user ${user.id}:`, err);
                errors.push({ userId: user.id, error: String(err) });
            }
        }

        return NextResponse.json({
            success: true,
            deletedCount: deletedUsers.length,
            deletedUsers,
            errors
        });
    } catch (error) {
        console.error('Cleanup Cron Failed:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}
