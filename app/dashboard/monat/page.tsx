import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { getDocuments } from '@/app/lib/data';
import { buildMonthlyReport, monthKey, shiftMonth } from '@/app/lib/analytics';

export const dynamic = 'force-dynamic';

const fmt = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

export const metadata = { title: 'Monatsabschluss' };

export default async function MonthPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
    const session = await auth();
    if (!session?.user?.id) redirect('/');

    const { m } = await searchParams;
    const current = monthKey(new Date().toISOString());
    const month = m && /^\d{4}-\d{2}$/.test(m) ? m : current;
    const docs = await getDocuments(session.user.id);
    const r = buildMonthlyReport(docs, month, new Date());
    const nextMonth = shiftMonth(month, 1);

    return (
        <main className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24 space-y-8 max-w-5xl mx-auto">
            <div className="flex items-center justify-between border-b border-white/5 pb-6">
                <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">Monatsabschluss</h1>
                    <p className="text-zinc-500 text-sm mt-1">{r.label}</p>
                </div>
                <div className="flex gap-3 text-xs font-bold uppercase tracking-widest">
                    <Link href={`/dashboard/monat?m=${shiftMonth(month, -1)}`} className="px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 hover:text-white text-zinc-400">← Vormonat</Link>
                    {month < current && (
                        <Link href={`/dashboard/monat?m=${nextMonth}`} className="px-3 py-2 rounded-xl bg-zinc-900 border border-white/10 hover:text-white text-zinc-400">Nächster →</Link>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-zinc-900/50 border border-white/5 rounded-3xl p-6">
                    <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Ausgaben</p>
                    <p className="text-3xl font-black text-white mt-2">{fmt(r.total)}</p>
                    <p className="text-xs text-zinc-500 mt-1">{r.count} Belege</p>
                </div>
                <div className="bg-zinc-900/50 border border-white/5 rounded-3xl p-6">
                    <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Vormonat</p>
                    <p className="text-3xl font-black text-white mt-2">{fmt(r.previousTotal)}</p>
                    <p className={`text-xs mt-1 ${r.changePercent === null ? 'text-zinc-500' : r.changePercent > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {r.changePercent === null ? 'kein Vergleich möglich' : `${r.changePercent > 0 ? '+' : ''}${r.changePercent.toLocaleString('de-DE')} % zum Vormonat`}
                    </p>
                </div>
                <div className="bg-zinc-900/50 border border-white/5 rounded-3xl p-6">
                    <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Offen</p>
                    <p className="text-3xl font-black text-white mt-2">{r.open.length}</p>
                    <p className="text-xs text-zinc-500 mt-1">Rechnungen mit Fälligkeit in diesem Monat</p>
                </div>
            </div>

            <section className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Nach Kategorie</h2>
                {r.byCategory.length === 0 && <p className="text-sm text-zinc-500">Keine Belege in diesem Monat.</p>}
                {r.byCategory.map((c) => (
                    <div key={c.category} className="flex items-center gap-4">
                        <span className="w-32 text-sm text-zinc-300">{c.category}</span>
                        <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-500" style={{ width: `${r.total > 0 ? (c.amount / r.total) * 100 : 0}%` }} />
                        </div>
                        <span className="w-28 text-right text-sm font-mono text-zinc-200">{fmt(c.amount)}</span>
                    </div>
                ))}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-3">
                    <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Größte Ausgaben</h2>
                    {r.topDocuments.map((t, i) => (
                        <div key={i} className="flex justify-between text-sm">
                            <span className="text-zinc-300 truncate pr-4">{t.title} <span className="text-zinc-400">· {t.date}</span></span>
                            <span className="font-mono text-zinc-200 shrink-0">{fmt(t.amount)}</span>
                        </div>
                    ))}
                    {r.topDocuments.length === 0 && <p className="text-sm text-zinc-500">–</p>}
                </div>
                <div className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-3">
                    <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Offene Rechnungen</h2>
                    {r.open.map((o, i) => (
                        <div key={i} className="flex justify-between text-sm">
                            <span className={o.overdue ? 'text-rose-300' : 'text-zinc-300'}>{o.title} <span className="text-zinc-400">· fällig {o.dueDate}</span></span>
                            <span className="font-mono text-zinc-200 shrink-0">{fmt(o.amount)}</span>
                        </div>
                    ))}
                    {r.open.length === 0 && <p className="text-sm text-zinc-500">Nichts offen.</p>}
                </div>
            </section>
        </main>
    );
}
