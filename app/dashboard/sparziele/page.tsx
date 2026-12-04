import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { listGoals, createGoalAction, depositAction, deleteGoalAction } from '@/app/lib/goals';
import { goalProgress } from '@/app/lib/analytics';

export const dynamic = 'force-dynamic';

const fmt = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

export const metadata = { title: 'Sparziele' };

export default async function GoalsPage() {
    const session = await auth();
    if (!session?.user?.id) redirect('/');

    const goals = await listGoals(session.user.id);
    const now = new Date();

    return (
        <main className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24 space-y-8 max-w-4xl mx-auto">
            <div className="border-b border-white/5 pb-6">
                <h1 className="text-3xl font-bold text-white tracking-tight">Sparziele</h1>
                <p className="text-zinc-500 text-sm mt-1">Lege ein Ziel fest und trage ein, was du gespart hast.</p>
            </div>

            <section className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-6">
                {goals.length === 0 && <p className="text-sm text-zinc-500">Noch keine Sparziele.</p>}
                {goals.map((g) => {
                    const p = goalProgress(g.targetAmount, g.savedAmount, g.deadline, now);
                    return (
                        <div key={g.id} className="border-t border-white/5 pt-5 first:border-t-0 first:pt-0 space-y-3">
                            <div className="flex justify-between items-baseline">
                                <p className="text-zinc-200 font-bold">{g.name}</p>
                                <p className="text-sm font-mono text-zinc-300">{fmt(g.savedAmount)} / {fmt(g.targetAmount)}</p>
                            </div>
                            <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                                <div className={`h-full ${p.reached ? 'bg-emerald-500' : 'bg-indigo-500'}`} style={{ width: `${p.percent}%` }} />
                            </div>
                            <p className="text-xs text-zinc-500">
                                {p.reached ? 'Ziel erreicht.' : `Noch ${fmt(p.remaining)} (${p.percent} %)`}
                                {p.monthlyNeeded !== null && ` · ca. ${fmt(p.monthlyNeeded)} pro Monat bis ${g.deadline?.slice(0, 10)}`}
                                {p.overdue && ' · Frist abgelaufen'}
                            </p>
                            <div className="flex flex-wrap gap-3">
                                <form action={depositAction} className="flex gap-2">
                                    <input type="hidden" name="id" value={g.id} />
                                    <input name="amount" inputMode="decimal" placeholder="Betrag €" className="w-28 bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm" />
                                    <button className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold uppercase tracking-widest">Einzahlen</button>
                                </form>
                                <form action={deleteGoalAction}>
                                    <input type="hidden" name="id" value={g.id} />
                                    <button className="px-3 py-2 rounded-xl border border-white/10 text-zinc-400 text-xs font-bold uppercase tracking-widest hover:text-rose-300">Löschen</button>
                                </form>
                            </div>
                        </div>
                    );
                })}
            </section>

            <section className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Neues Ziel</h2>
                <form action={createGoalAction} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input name="name" required placeholder="z. B. Urlaub" className="sm:col-span-2 bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm" />
                    <input name="target" required inputMode="decimal" placeholder="Zielbetrag €" className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm" />
                    <input name="deadline" type="date" className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm" />
                    <button className="sm:col-span-4 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold uppercase tracking-widest">Ziel anlegen</button>
                </form>
            </section>
        </main>
    );
}
