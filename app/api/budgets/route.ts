import { NextResponse } from 'next/server';
import { getBudgets, saveBudgets } from '../../lib/data';
import { auth } from "@/auth";

export async function GET() {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const budgets = await getBudgets(session.user.id);
    return NextResponse.json(budgets);
}

export async function POST(request: Request) {
    try {
        const session = await auth();
        if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const body = await request.json();
        await saveBudgets(session.user.id, body);
        return NextResponse.json({ success: true, budgets: body });
    } catch (error) {
        return NextResponse.json({ success: false, message: 'Invalid JSON' }, { status: 400 });
    }
}
