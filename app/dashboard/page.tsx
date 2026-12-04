import React from 'react';
import { getDocuments, getBudgets } from '../lib/data';
import FileUploader from '../components/FileUploader';
import SearchBar from '../components/SearchBar';
import {
    CalendarRange,
    TrendingUp,
    FileText,
    AlertTriangle,
    Droplets,
    Zap,
    Trash2,
    Stethoscope,
    ShieldAlert,
    Flame,
    ArrowUpRight,
    Home as HomeIcon
} from 'lucide-react';
import Link from 'next/link';
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { meterKind, formatMeterValue } from '@/app/lib/meter';

export const dynamic = 'force-dynamic';

const DEFAULT_BUDGET_FALLBACK: Record<string, number> = {
    Lebensmittel: 400,
    Wohnen: 850,
    Mobilität: 200,
    Energie: 150,
    Gastronomie: 150,
    Freizeit: 150,
    Gesundheit: 100,
    Finanzen: 150,
    Sonstiges: 100,
};

export const metadata = { title: 'Übersicht' };

export default async function Home() {
    const session = await auth();

    if (!session || !session.user) {
        redirect('/');
    }

    const documents = await getDocuments(session.user.id);
    const dbBudgets = await getBudgets(session.user.id);
    const budgets: Record<string, number> = {
        ...DEFAULT_BUDGET_FALLBACK,
        ...dbBudgets,
    };

    // -- 1. "Next Up" Logic (Life OS Appointments) --
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const upcomingEvents = documents
        .flatMap(doc => {
            const events = [];

            // A) Bill Due Date
            if (doc.dueDate && (doc.status === 'pending' || doc.status === 'overdue')) {
                events.push({
                    id: `bill-${doc.id}`,
                    docId: doc.id,
                    title: `Rechnung fällig: ${doc.title}`,
                    subtitle: `${doc.amount.toFixed(2)} ${doc.currency}`,
                    date: new Date(doc.dueDate),
                    type: 'bill' as const,
                });
            }

            // B) Health Appointment
            if (doc.healthData?.appointmentDate) {
                events.push({
                    id: `health-${doc.id}`,
                    docId: doc.id,
                    title: `Dr. ${doc.healthData.doctorName} (${doc.healthData.specialty})`,
                    subtitle: doc.title,
                    date: new Date(doc.healthData.appointmentDate),
                    type: 'health' as const,
                });
            }

            // C) Waste Pickup
            if (doc.disposalData?.nextPickup) {
                events.push({
                    id: `waste-${doc.id}`,
                    docId: doc.id,
                    title: `Müllabfuhr: ${doc.disposalData.wasteType}`,
                    subtitle: doc.disposalData.street || doc.title,
                    date: new Date(doc.disposalData.nextPickup),
                    type: 'waste' as const,
                });
            }

            return events;
        })
        .filter(e => !isNaN(e.date.getTime()) && e.date >= todayStart)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 5);

    // -- 2. Budget & Category Spend Logic --
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    // Check if user has documents in the current month; if not (e.g. historical archive), aggregate latest available month
    const hasCurrentMonthDocs = documents.some(doc => {
        const d = new Date(doc.date);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear && doc.amount > 0;
    });

    let targetMonth = currentMonth;
    let targetYear = currentYear;
    if (!hasCurrentMonthDocs && documents.length > 0) {
        const firstWithAmount = documents.find(d => d.amount > 0);
        if (firstWithAmount) {
            const latestDate = new Date(firstWithAmount.date);
            targetMonth = latestDate.getMonth();
            targetYear = latestDate.getFullYear();
        }
    }

    let totalSpent = 0;
    const totalLimit = Object.values(budgets).reduce((sum, val) => sum + val, 0);
    const categorySpend: Record<string, number> = {};

    documents.forEach(doc => {
        const d = new Date(doc.date);
        if (d.getMonth() === targetMonth && d.getFullYear() === targetYear && doc.amount > 0) {
            const cat = doc.category || 'Sonstiges';
            categorySpend[cat] = (categorySpend[cat] || 0) + doc.amount;
            totalSpent += doc.amount;
        }
    });

    const totalPercent = Math.min((totalSpent / (totalLimit || 1)) * 100, 100);
    const topCategories = Object.entries(categorySpend)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);

    // -- 3. Recent Docs --
    const recentDocuments = documents.slice(0, 7);

    // -- 4. Warranty Logic --
    const expiringWarranties = documents
        .filter(doc => doc.warrantyEndDate)
        .map(doc => {
            const daysLeft = Math.ceil((new Date(doc.warrantyEndDate!).getTime() - now.getTime()) / (1000 * 3600 * 24));
            return { ...doc, daysLeft };
        })
        .filter(doc => doc.daysLeft > 0)
        .sort((a, b) => a.daysLeft - b.daysLeft)
        .slice(0, 4);

    // -- 5. Savings Logic --
    const savingsPotential = documents.reduce((acc, doc) => {
        const docSavings = (doc.lineItems || [])
            .filter(i => i.brandType === 'Brand')
            .reduce((sum, i) => sum + i.amount * 0.3, 0);
        return acc + docSavings;
    }, 0);

    // -- 6. Energy & Housing Aggregation --
    const housingDocs = documents.filter(d => d.category === 'Wohnen' || d.category === 'Energie' || d.meterReading);
    const housingTotal = housingDocs.reduce((sum, d) => sum + (d.amount || 0), 0);

    const latestElectricity = documents.find(d => meterKind(d) === 'electricity');
    const latestWater = documents.find(d => meterKind(d) === 'water');
    const latestGas = documents.find(d => meterKind(d) === 'gas');

    const monthLabel = new Date(targetYear, targetMonth, 1).toLocaleDateString('de-DE', {
        month: 'short',
        year: 'numeric',
    });

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-6 pb-32">
            {/* Header & Global Search / Upload */}
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
                <div>
                    <h1 className="text-2xl font-bold text-white tracking-tight">
                        Übersicht
                    </h1>
                    <p className="text-zinc-500 text-sm mt-1">
                        Finanzen, Dokumente, Garantien und Haushaltsdaten.
                    </p>
                </div>

                {/* Working Search & Voice Bar */}
                <div className="flex-1 max-w-xl w-full">
                    <SearchBar />
                </div>

                {/* Compact Quick Upload */}
                <div className="w-full lg:w-auto flex items-center justify-end">
                    <FileUploader compact />
                </div>
            </header>

            {/* Hero-Card: Savings Potential */}
            {savingsPotential > 0 && (
                <div className="mb-4 bg-zinc-900 p-4 rounded-2xl border border-white/10">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-zinc-400 text-xs font-bold uppercase tracking-wider mb-1">
                                Eigenmarken-Sparpotenzial
                            </h3>
                            <p className="text-2xl font-bold text-white tabular-nums">
                                {new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(savingsPotential)}
                            </p>
                            <p className="mt-1 text-sm text-zinc-400 max-w-xl">
                                Geschätzte Ersparnis (~30%) durch Wechsel von Markenprodukten zu Eigenmarken basierend auf deinen gescannten Kassenbons.
                            </p>
                        </div>
                        <Link
                            href="/dashboard/prices"
                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-all shrink-0 self-start sm:self-center"
                        >
                            Preise & Marken vergleichen
                            <ArrowUpRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>
            )}

            {/* Bento Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-[minmax(160px,auto)]">
                {/* Tile 1: Next Up (Appointments & Bills) */}
                <div className="bg-zinc-900 p-5 rounded-2xl border border-white/10 flex flex-col max-h-72 overflow-hidden">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                                <CalendarRange className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-zinc-100">Nächste Termine</h3>
                                <p className="text-[11px] text-zinc-500">Fälligkeiten, Arzt & Abfuhr</p>
                            </div>
                        </div>
                        <Link
                            href="/dashboard/finance/calendar"
                            className="text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                        >
                            Kalender →
                        </Link>
                    </div>

                    <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar">
                        {upcomingEvents.length > 0 ? (
                            upcomingEvents.map(event => {
                                const Icon = {
                                    bill: AlertTriangle,
                                    health: Stethoscope,
                                    waste: Trash2,
                                }[event.type] || FileText;

                                const colorClass = {
                                    bill: 'text-amber-300 bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/15',
                                    health: 'text-rose-300 bg-rose-500/10 border-rose-500/20 hover:bg-rose-500/15',
                                    waste: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/15',
                                }[event.type];

                                return (
                                    <Link
                                        key={event.id}
                                        href={`/dashboard/documents?open=${event.docId}`}
                                        className={`flex items-center gap-3.5 p-3.5 rounded-2xl border ${colorClass} transition-all`}
                                    >
                                        <Icon className="w-5 h-5 shrink-0" />
                                        <div className="min-w-0 flex-1">
                                            <div className="font-bold text-sm truncate">{event.title}</div>
                                            <div className="text-xs opacity-75 flex items-center justify-between mt-0.5">
                                                <span>
                                                    {event.date.toLocaleDateString('de-DE', {
                                                        weekday: 'short',
                                                        day: 'numeric',
                                                        month: 'short',
                                                    })}
                                                </span>
                                                <span className="font-mono text-[11px]">{event.subtitle}</span>
                                            </div>
                                        </div>
                                    </Link>
                                );
                            })
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-zinc-500 text-sm py-8 text-center">
                                Keine offenen Fälligkeiten oder Termine.
                            </div>
                        )}
                    </div>
                </div>

                {/* Tile 2: Financial Health */}
                <div className="bg-zinc-900 p-5 rounded-2xl border border-white/10 flex flex-col max-h-72 overflow-hidden">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                                <TrendingUp className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-zinc-100">Budget Status</h3>
                                <p className="text-[11px] text-zinc-500">Zeitraum: {monthLabel}</p>
                            </div>
                        </div>
                        <Link
                            href="/dashboard/finance"
                            className="p-2 bg-white/5 rounded-xl hover:bg-white/10 text-zinc-300 transition-colors"
                            title="Finanzen & Budgets öffnen"
                        >
                            <ArrowUpRight className="w-4 h-4" />
                        </Link>
                    </div>

                    <div className="flex-1 flex flex-col justify-between gap-5">
                        <div>
                            <div className="flex justify-between items-end mb-2">
                                <span className="text-3xl font-black text-white">
                                    {totalSpent.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                                </span>
                                <span className="text-xs font-medium text-zinc-500 mb-1">
                                    von {totalLimit.toFixed(0)} € Gesamtbudget
                                </span>
                            </div>
                            <div className="h-2.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-700 ${
                                        totalPercent > 90
                                            ? 'bg-rose-500'
                                            : totalPercent > 75
                                            ? 'bg-amber-500'
                                            : 'bg-emerald-500'
                                    }`}
                                    style={{ width: `${totalPercent}%` }}
                                />
                            </div>
                        </div>

                        <div className="space-y-2.5 pt-2 border-t border-white/5">
                            {topCategories.length > 0 ? (
                                topCategories.map(([cat, amount]) => {
                                    const catLimit = budgets[cat] || 200;
                                    const catPct = Math.min((amount / catLimit) * 100, 100);
                                    return (
                                        <div key={cat} className="space-y-1">
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-zinc-400 font-medium">{cat}</span>
                                                <span className="font-bold text-zinc-200 font-mono">
                                                    {amount.toFixed(2)} € <span className="text-zinc-400">/ {catLimit} €</span>
                                                </span>
                                            </div>
                                            <div className="h-1 w-full bg-zinc-800/80 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full bg-indigo-500 rounded-full"
                                                    style={{ width: `${catPct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <p className="text-xs text-zinc-500 italic">Noch keine Ausgaben erfasst.</p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Tile 3: Recent Activity (Tall) */}
                <div className="bg-zinc-900 p-5 rounded-2xl border border-white/10 md:row-span-2 lg:col-span-1 lg:row-span-2 flex flex-col max-h-[36rem] overflow-hidden">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                                <FileText className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-zinc-100">Letzte Dokumente</h3>
                                <p className="text-[11px] text-zinc-500">{documents.length} Belege gespeichert</p>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 space-y-2.5 overflow-y-auto no-scrollbar">
                        {recentDocuments.length > 0 ? (
                            recentDocuments.map(doc => (
                                <Link
                                    key={doc.id}
                                    href={`/dashboard/documents?open=${doc.id}`}
                                    className="block group p-3.5 rounded-2xl bg-zinc-950/40 border border-white/5 hover:border-indigo-500/30 hover:bg-zinc-900 transition-all"
                                >
                                    <div className="flex justify-between items-start mb-1.5">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-xs font-black uppercase tracking-wider text-zinc-400 bg-white/5 px-2 py-0.5 rounded-md">
                                                {doc.category}
                                            </span>
                                            {doc.priceShock && (
                                                <span className="text-xs bg-rose-500/10 text-rose-400 px-1.5 py-0.5 rounded border border-rose-500/20 font-bold">
                                                    +PREIS
                                                </span>
                                            )}
                                            {doc.status === 'pending' && (
                                                <span className="text-xs bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded border border-amber-500/20 font-bold">
                                                    OFFEN
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-[11px] text-zinc-500">
                                            {new Date(doc.date).toLocaleDateString('de-DE')}
                                        </span>
                                    </div>
                                    <h4 className="font-bold text-sm text-zinc-200 truncate group-hover:text-white transition-colors">
                                        {doc.title}
                                    </h4>
                                    <div className="flex justify-between items-center mt-2">
                                        <span className="font-mono text-zinc-300 text-xs font-bold">
                                            {doc.amount.toFixed(2)} {doc.currency}
                                        </span>
                                        <span className="opacity-0 group-hover:opacity-100 transition-opacity text-xs text-indigo-400 font-bold uppercase tracking-wider">
                                            Beleg öffnen →
                                        </span>
                                    </div>
                                </Link>
                            ))
                        ) : (
                            <div className="flex flex-col items-center justify-center h-48 text-zinc-500 text-sm italic">
                                Noch keine Dokumente vorhanden.
                            </div>
                        )}
                    </div>

                    <Link
                        href="/dashboard/documents"
                        className="mt-5 w-full py-3 rounded-xl bg-zinc-800/80 border border-white/5 text-zinc-200 text-center text-xs font-bold hover:bg-zinc-800 transition-colors"
                    >
                        Alle Dokumente & Archiv ansehen
                    </Link>
                </div>

                {/* Tile 4: Energy & Housing Real Metrics */}
                <Link
                    href="/dashboard/housing"
                    className="bg-zinc-900 p-5 rounded-2xl border border-white/10 hover:border-white/20 md:col-span-2 transition-colors group flex flex-col justify-between gap-4"
                >
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                                <HomeIcon className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-indigo-100 group-hover:text-white transition-colors">
                                    Wohnen & Energie
                                </h3>
                                <p className="text-xs text-indigo-300/60">
                                    Erfasste Zählerstände & Nebenkosten ({housingDocs.length} Belege • {housingTotal.toFixed(2)} €)
                                </p>
                            </div>
                        </div>
                        <span className="text-xs font-bold text-indigo-300 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                            Details <ArrowUpRight className="w-4 h-4" />
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3.5 bg-zinc-950/50 rounded-2xl border border-white/5 flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400">
                                <Zap className="w-4 h-4" />
                            </div>
                            <div>
                                <div className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Stromzähler</div>
                                <div className="text-sm font-black text-zinc-100">
                                    {latestElectricity?.meterReading
                                        ? formatMeterValue(latestElectricity.meterReading, 'kWh')
                                        : 'Nicht erfasst'}
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 bg-zinc-950/50 rounded-2xl border border-white/5 flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400">
                                <Droplets className="w-4 h-4" />
                            </div>
                            <div>
                                <div className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Wasserzähler</div>
                                <div className="text-sm font-black text-zinc-100">
                                    {latestWater?.meterReading
                                        ? formatMeterValue(latestWater.meterReading, 'm³')
                                        : 'Nicht erfasst'}
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 bg-zinc-950/50 rounded-2xl border border-white/5 flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-orange-500/10 text-orange-400">
                                <Flame className="w-4 h-4" />
                            </div>
                            <div>
                                <div className="text-xs uppercase tracking-wider text-zinc-500 font-bold">Gas / Heizung</div>
                                <div className="text-sm font-black text-zinc-100">
                                    {latestGas?.meterReading
                                        ? formatMeterValue(latestGas.meterReading, 'kWh')
                                        : `${housingTotal.toFixed(0)} € Ausgaben`}
                                </div>
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Tile 5: Ablaufende Garantien */}
                <div className="bg-zinc-900 p-5 rounded-2xl border border-white/10 flex flex-col max-h-72 overflow-hidden">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                                <ShieldAlert className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-bold text-zinc-100">Garantie-Radar</h3>
                                <p className="text-[11px] text-zinc-500">Aktive Herstellergarantien</p>
                            </div>
                        </div>
                        <Link
                            href="/dashboard/categories/Garantien"
                            className="text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                        >
                            Alle →
                        </Link>
                    </div>

                    <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar">
                        {expiringWarranties.length > 0 ? (
                            expiringWarranties.map(doc => {
                                const isRed = doc.daysLeft <= 30;
                                const isYellow = doc.daysLeft > 30 && doc.daysLeft <= 90;
                                const colorClass = isRed
                                    ? 'text-rose-400 bg-rose-500/10 border-rose-500/20'
                                    : isYellow
                                    ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                                    : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';

                                return (
                                    <Link
                                        key={doc.id}
                                        href={`/dashboard/documents?open=${doc.id}`}
                                        className={`flex items-center justify-between p-3.5 rounded-2xl border ${colorClass} transition-transform hover:scale-[1.01]`}
                                    >
                                        <div className="min-w-0 flex-1 pr-4">
                                            <div className="font-bold text-sm truncate">{doc.title}</div>
                                            <div className="text-xs opacity-80 mt-0.5">
                                                Bis {new Date(doc.warrantyEndDate!).toLocaleDateString('de-DE')}
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <div className="text-lg font-black leading-none">{doc.daysLeft}</div>
                                            <div className="text-xs font-bold uppercase mt-0.5">Tage</div>
                                        </div>
                                    </Link>
                                );
                            })
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-zinc-500 text-sm py-8 text-center">
                                Keine ablaufenden Garantien gefunden.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
