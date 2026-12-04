import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { getDocuments } from '@/app/lib/data';
import { taxSummary } from '@/app/lib/analytics';

export const dynamic = 'force-dynamic';

const fmt = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

export const metadata = { title: 'Steuer-Vorprüfung' };

export default async function TaxPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
    const session = await auth();
    if (!session?.user?.id) redirect('/');

    const { year: y } = await searchParams;
    const year = y && /^\d{4}$/.test(y) ? y : String(new Date().getFullYear());
    const docs = await getDocuments(session.user.id);
    const groups = taxSummary(docs, year);
    const total = groups.reduce((s, g) => s + g.total, 0);

    return (
        <main className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24 space-y-8 max-w-4xl mx-auto">
            <div className="border-b border-white/5 pb-6">
                <h1 className="text-3xl font-bold text-white tracking-tight">Steuer-Vorprüfung {year}</h1>
                <p className="text-zinc-500 text-sm mt-1">Belege nach Steuerthemen sortiert, damit du im Frühjahr weniger suchen musst.</p>
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 text-xs text-amber-200">
                Das ist eine <strong>Vorprüfung zum Sortieren</strong>, keine steuerliche Beurteilung. Welche Ausgaben absetzbar sind und wie hoch der Betrag ist, entscheidet dein Steuerberater bzw. das Finanzamt.
            </div>

            <section className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-4">
                <div className="flex justify-between text-sm font-bold">
                    <span className="text-zinc-400 uppercase tracking-widest">Steuerthema</span>
                    <span className="text-zinc-400 uppercase tracking-widest">Summe</span>
                </div>
                {groups.length === 0 && <p className="text-sm text-zinc-500">Keine Belege für {year}.</p>}
                {groups.map((g) => (
                    <div key={g.group} className="flex justify-between border-t border-white/5 pt-3 text-sm">
                        <span className="text-zinc-300">{g.group} <span className="text-zinc-400">· {g.count} Belege</span></span>
                        <span className="font-mono text-zinc-200">{fmt(g.total)}</span>
                    </div>
                ))}
                {groups.length > 0 && (
                    <div className="flex justify-between border-t border-white/10 pt-3 font-bold">
                        <span>Gesamt</span><span className="font-mono">{fmt(total)}</span>
                    </div>
                )}
            </section>
        </main>
    );
}
