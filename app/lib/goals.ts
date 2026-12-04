'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import prisma from '@/app/lib/prisma';
import { errMsg } from '@/app/lib/errors';

export interface GoalRow {
    id: string;
    name: string;
    targetAmount: number;
    savedAmount: number;
    deadline: string | null;
}

export async function listGoals(userId: string): Promise<GoalRow[]> {
    const rows = await prisma.savingsGoal.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => ({
        id: r.id,
        name: r.name,
        targetAmount: r.targetAmount,
        savedAmount: r.savedAmount,
        deadline: r.deadline ? r.deadline.toISOString() : null,
    }));
}

async function requireUser(): Promise<string | null> {
    const session = await auth();
    return session?.user?.id ?? null;
}

const toAmount = (v: FormDataEntryValue | null) => {
    const n = Number(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
};

export async function createGoalAction(formData: FormData): Promise<void> {
    const userId = await requireUser();
    if (!userId) throw new Error('Nicht angemeldet');

    const name = String(formData.get('name') ?? '').trim().slice(0, 80);
    const target = toAmount(formData.get('target'));
    const deadlineRaw = String(formData.get('deadline') ?? '');
    if (name.length < 2) throw new Error('Bitte einen Namen eingeben.');
    if (!(target > 0)) throw new Error('Der Zielbetrag muss größer als 0 sein.');

    const deadline = /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw) ? new Date(`${deadlineRaw}T12:00:00Z`) : null;
    try {
        await prisma.savingsGoal.create({ data: { userId, name, targetAmount: target, deadline } });
        revalidatePath('/dashboard/sparziele');
    } catch (error) {
        throw new Error(errMsg(error) || 'Speichern fehlgeschlagen');
    }
}

export async function depositAction(formData: FormData): Promise<void> {
    const userId = await requireUser();
    if (!userId) throw new Error('Nicht angemeldet');

    const id = String(formData.get('id') ?? '');
    const amount = toAmount(formData.get('amount'));
    if (!(amount > 0) || amount > 1_000_000) throw new Error('Bitte einen Betrag über 0 eingeben.');

    // Nur eigene Ziele – updateMany mit userId verhindert fremde Zugriffe
    const res = await prisma.savingsGoal.updateMany({
        where: { id, userId },
        data: { savedAmount: { increment: amount } },
    });
    if (res.count === 0) throw new Error('Ziel nicht gefunden');
    revalidatePath('/dashboard/sparziele');
}

export async function deleteGoalAction(formData: FormData): Promise<void> {
    const userId = await requireUser();
    if (!userId) throw new Error('Nicht angemeldet');

    const id = String(formData.get('id') ?? '');
    const res = await prisma.savingsGoal.deleteMany({ where: { id, userId } });
    if (res.count === 0) throw new Error('Ziel nicht gefunden');
    revalidatePath('/dashboard/sparziele');
}
