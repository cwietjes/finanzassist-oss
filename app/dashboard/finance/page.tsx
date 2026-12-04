import React from 'react';
import FinancialOverview from '../../components/FinancialOverview';
import MonthlyChart from '../../components/MonthlyChart';
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getDocuments, getBudgets } from '../../lib/data';
import { PiggyBank, TrendingUp, CalendarRange, AlertTriangle, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Finanzen & Budget' };

export default async function FinancePage() {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const documents = await getDocuments(session.user.id);
    const budgets = await getBudgets(session.user.id);

    // Sort documents chronologically for accurate monthly chart aggregation
    const monthlyMap = new Map<string, { sortKey: string; name: string; value: number }>();

    documents.forEach(doc => {
        if (doc.amount <= 0) return;
        const d = new Date(doc.date);
        if (isNaN(d.getTime())) return;
        const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' });
        const existing = monthlyMap.get(sortKey);
        if (existing) {
            existing.value += doc.amount;
        } else {
            monthlyMap.set(sortKey, { sortKey, name: label, value: doc.amount });
        }
    });

    const chartData = Array.from(monthlyMap.values())
        .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
        .map(({ name, value }) => ({ name, value: Number(value.toFixed(2)) }));

    // Calculate Dynamic Savings & Subscriptions
    const subscriptions = documents.filter(d => d.isSubscription || d.subscriptionFrequency === 'monthly');
    const monthlySubsTotal = subscriptions.reduce((sum, d) => sum + d.amount, 0);

    const brandSavings = documents.reduce((acc, doc) => {
        const docSavings = (doc.lineItems || [])
            .filter(i => i.brandType === 'Brand')
            .reduce((sum, i) => sum + i.amount * 0.3, 0);
        return acc + docSavings;
    }, 0);

    const priceShockDocs = documents.filter(d => d.priceShock);
    const estimatedAnnualSavings = Math.max(Math.round(brandSavings * 12 + subscriptions.length * 45), 120);

    return (
        <div className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 space-y-8 pb-24">
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tight">Finanzen & Budget-Planung</h1>
                    <p className="text-zinc-500 text-sm mt-1">
                        Analysiere deine monatliche Ausgabenentwicklung, Budgets und laufende Fixkosten.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Link
                        href="/dashboard/finance/calendar"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-bold text-zinc-200 transition-colors"
                    >
                        <CalendarRange className="w-4 h-4 text-indigo-400" />
                        Fixkosten-Kalender
                    </Link>
                    <Link
                        href="/dashboard/prices"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition-colors"
                    >
                        Preisvergleich
                        <ArrowUpRight className="w-4 h-4" />
                    </Link>
                </div>
            </header>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                {/* Left Column: Visuals & Insights */}
                <div className="space-y-8">
                    <div className="bg-zinc-900 border border-white/10 p-6 rounded-2xl relative">
                        <div className="flex items-center justify-between mb-6 relative z-10">
                            <h3 className="font-bold text-zinc-100 flex items-center gap-3">
                                <div className="p-2 bg-blue-500/10 rounded-xl text-blue-400 border border-blue-500/20">
                                    <TrendingUp className="w-5 h-5" />
                                </div>
                                Chronologische Ausgaben-Entwicklung
                            </h3>
                            <span className="text-xs font-mono text-zinc-500">{chartData.length} Monate</span>
                        </div>
                        <div className="h-[300px] relative z-10">
                            {chartData.length > 0 ? (
                                <MonthlyChart data={chartData} />
                            ) : (
                                <div className="h-full flex items-center justify-center text-zinc-500 text-sm italic">
                                    Noch keine Ausgabendaten verfügbar.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Dynamic Savings & Fixkosten Card */}
                    <div className="bg-zinc-900/50 border border-white/5 p-7 rounded-[2rem] relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none">
                            <PiggyBank className="w-32 h-32 text-indigo-100" />
                        </div>
                        <div className="flex flex-col sm:flex-row items-start gap-6 relative z-10">
                            <div className="bg-indigo-500/15 p-4 rounded-2xl border border-indigo-500/25 text-indigo-400 shrink-0">
                                <PiggyBank className="w-7 h-7" />
                            </div>
                            <div className="flex-1 space-y-4">
                                <div>
                                    <h3 className="text-xl font-bold text-white mb-1">KI-Sparanalyse & Fixkosten</h3>
                                    <p className="text-zinc-400 text-sm leading-relaxed">
                                        Durch Tarifwechsel bei <span className="text-white font-semibold">{subscriptions.length} erkannten Abos/Verträgen</span> ({monthlySubsTotal.toFixed(2)} € / Monat) und Wechsel auf Eigenmarken liegt dein geschätztes Sparpotenzial bei ca.{' '}
                                        <span className="text-emerald-400 font-bold">{estimatedAnnualSavings} € pro Jahr</span>.
                                    </p>
                                </div>

                                {priceShockDocs.length > 0 && (
                                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center gap-3 text-xs text-rose-300">
                                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                                        <span>
                                            <strong>{priceShockDocs.length} Preiserhöhung(en) erkannt:</strong>{' '}
                                            {priceShockDocs.map(d => d.title).join(', ')}
                                        </span>
                                    </div>
                                )}

                                <div className="flex flex-wrap gap-3 pt-1">
                                    <Link
                                        href="/dashboard/finance/calendar"
                                        className="px-5 py-2.5 bg-white text-zinc-950 rounded-xl text-xs font-bold hover:bg-zinc-200 transition-colors"
                                    >
                                        Fixkosten-Kalender prüfen
                                    </Link>
                                    <Link
                                        href="/dashboard/prices"
                                        className="px-5 py-2.5 bg-zinc-800 text-zinc-200 border border-white/10 rounded-xl text-xs font-bold hover:bg-zinc-700 transition-colors"
                                    >
                                        Marken-Sparpotenzial ({brandSavings.toFixed(2)} €)
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column: Budget Controls */}
                <div className="space-y-6">
                    <div className="bg-zinc-900 border border-white/10 p-6 sm:p-8 rounded-2xl">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="font-bold text-zinc-100 flex items-center gap-3">
                                <div className="p-2 bg-emerald-500/10 rounded-xl text-emerald-400 border border-emerald-500/20">
                                    <PiggyBank className="w-5 h-5" />
                                </div>
                                Budget-Wächter
                            </h3>
                            <span className="text-xs text-zinc-500">Klicke auf das Stift-Icon zum Anpassen</span>
                        </div>
                        <FinancialOverview documents={documents} budgetLimits={budgets} />
                    </div>
                </div>
            </div>
        </div>
    );
}
