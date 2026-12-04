import { NextRequest, NextResponse } from 'next/server';
import { getDocuments } from '../../../lib/data';
import { auth } from '@/auth';

export async function GET(req: NextRequest) {
    const session = await auth();
    const apiSecret = process.env.API_SECRET;
    const authHeader = req.headers.get('authorization');

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'all';
    const queryUserId = searchParams.get('userId');

    let userId = session?.user?.id;

    if (!userId && apiSecret && authHeader === `Bearer ${apiSecret}` && queryUserId) {
        userId = queryUserId;
    }

    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const docs = await getDocuments(userId);
    let result: unknown[] = docs;

    if (type === 'appointments') {
        result = docs
            .filter(d =>
                (d.category === 'Gesundheit' && d.healthData?.appointmentDate) ||
                (d.category === 'Abfall' && d.disposalData?.nextPickup) ||
                (d.dueDate && d.status !== 'paid')
            )
            .map(d => ({
                id: d.id,
                title: d.title,
                date: d.healthData?.appointmentDate || d.disposalData?.nextPickup || d.dueDate,
                type: d.category === 'Gesundheit' ? 'Doctor' : d.category === 'Abfall' ? 'Waste' : 'Bill'
            }));
    } else if (type === 'finance') {
        result = docs
            .filter(d => d.amount > 0)
            .map(d => ({
                id: d.id,
                title: d.title,
                amount: d.amount,
                currency: d.currency,
                date: d.date,
                category: d.category,
                status: d.status
            }));
    }

    return NextResponse.json({
        data: result,
        count: result.length,
        timestamp: new Date().toISOString()
    });
}
