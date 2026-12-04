import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { getDocuments } from '@/app/lib/data';
import { detectSubscriptions, findCheaperElsewhere } from '@/app/lib/analytics';

export const dynamic = 'force-dynamic';

const fmt = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

export const metadata = { title: 'Abos & Angebote' };

export default async function SubscriptionsPage() {
    const session = await auth();
    if (!session?.user?.id) redirect('/');

    const docs = await getDocuments(session.user.id);
    const subs = detectSubscriptions(docs, new Date());
    const monthly = subs.reduce((s, x) => s + x.monthlyCost, 0);

    const items = docs.flatMap((d) => (d.lineItems ?? []).map((li) => ({
        productName: li.productName,
        amount: li.amount,
        quantity: li.quantity || 1,
        store: d.title,
        date: d.date,
    })));
    const offers = findCheaperElsewhere(items);

    return (
        <main className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24 space-y-8 max-w-5xl mx-auto">
            <div className="border-b border-white/5 pb-6">
                <h1 className="text-3xl font-bold text-white tracking-tight">Abos & Angebote</h1>
                <p className="text-zinc-500 text-sm mt-1">Wiederkehrende Abbuchungen erkennen und Preise zwischen Läden vergleichen.</p>
            </div>

            <section className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-4">
                <div className="flex items-baseline justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Erkannte Abos</h2>
                    {subs.length > 0 && <span className="text-sm text-zinc-300">ca. {fmt(monthly)} pro Monat</span>}
                </div>
                <p className="text-xs text-zinc-400">Erkannt aus gleichartigen Abbuchungen im Monats- oder Jahresrhythmus mit ähnlichem Betrag. Ein Hinweis, keine Garantie.</p>
                {subs.length === 0 && <p className="text-sm text-zinc-500">Noch keine regelmäßigen Abbuchungen gefunden.</p>}
                {subs.map((s) => (
                    <div key={s.title} className="flex items-center justify-between border-t border-white/5 pt-3 text-sm">
                        <div>
                            <p className="text-zinc-200">{s.title}</p>
                            <p className="text-xs text-zinc-500">{s.frequency === 'monthly' ? 'monatlich' : 'jährlich'} · {s.occurrences}× gesehen · letzte am {s.lastDate} · nächste ca. {s.nextExpected}</p>
                        </div>
                        <span className="font-mono text-zinc-200">{fmt(s.lastAmount)}</span>
                    </div>
                ))}
            </section>

            <section className="bg-zinc-900/30 border border-white/5 rounded-3xl p-6 space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Günstiger woanders</h2>
                <p className="text-xs text-zinc-400">Nur Artikel, die du schon in mehreren Läden gekauft hast; Vergleich mit dem letzten Preis je Laden.</p>
                {offers.length === 0 && <p className="text-sm text-zinc-500">Noch keine Vergleiche möglich oder kein deutlicher Preisunterschied.</p>}
                {offers.map((o) => (
                    <div key={o.product} className="flex items-center justify-between border-t border-white/5 pt-3 text-sm">
                        <div>
                            <p className="text-zinc-200">{o.product}</p>
                            <p className="text-xs text-zinc-500">zuletzt bei {o.latestStore} für {fmt(o.latestUnitPrice)} · günstiger bei {o.cheapestStore} für {fmt(o.cheapestUnitPrice)}</p>
                        </div>
                        <span className="text-emerald-400 font-bold">−{o.savingPercent} %</span>
                    </div>
                ))}
            </section>
        </main>
    );
}
