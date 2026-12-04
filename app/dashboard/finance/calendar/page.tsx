import React from 'react';
import { getDocuments } from '@/lib/data';
import {
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    format,
    isSameDay,
    addMonths,
    subMonths,
    getDay
} from 'date-fns';
import { de } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, AlertTriangle, Repeat, CalendarCheck } from 'lucide-react';
import Link from 'next/link';
import BackButton from '@/components/ui/BackButton';
import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Finanzkalender' };

export default async function CalendarPage(props: {
    searchParams: Promise<{ month?: string }>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const searchParams = await props.searchParams;
    const today = new Date();

    // Parse ?month=YYYY-MM if provided
    let selectedMonthDate = today;
    if (searchParams?.month && /^\d{4}-\d{2}$/.test(searchParams.month)) {
        const [y, m] = searchParams.month.split('-').map(Number);
        selectedMonthDate = new Date(y, m - 1, 1);
    }

    const currentMonthStart = startOfMonth(selectedMonthDate);
    const currentMonthEnd = endOfMonth(selectedMonthDate);
    const daysInMonth = eachDayOfInterval({ start: currentMonthStart, end: currentMonthEnd });

    // Calculate Monday-first offset padding: getDay() returns 0 for Sunday, 1 for Monday ... 6 for Saturday
    const leadingEmptyCells = (getDay(currentMonthStart) + 6) % 7;

    const prevMonthParam = format(subMonths(currentMonthStart, 1), 'yyyy-MM');
    const nextMonthParam = format(addMonths(currentMonthStart, 1), 'yyyy-MM');

    const documents = await getDocuments(session.user.id);

    // Recurring subscriptions projected to this month + bills due in this month
    const subscriptions = documents.filter(
        doc => doc.isSubscription || doc.subscriptionFrequency === 'monthly'
    );

    const projectedExpenses: {
        id: string;
        docId: string;
        title: string;
        amount: number;
        projectedDate: Date;
        kind: 'subscription' | 'due';
    }[] = [];

    const maxDayInMonth = currentMonthEnd.getDate();

    subscriptions.forEach(sub => {
        const sourceDate = new Date(sub.dueDate || sub.date);
        const dayOfMonth = Math.min(sourceDate.getDate() || 1, maxDayInMonth);
        projectedExpenses.push({
            id: `sub-${sub.id}`,
            docId: sub.id,
            title: sub.title,
            amount: sub.amount,
            projectedDate: new Date(
                currentMonthStart.getFullYear(),
                currentMonthStart.getMonth(),
                dayOfMonth
            ),
            kind: 'subscription',
        });
    });

    // Also add non-subscription bills with explicit dueDate in the selected month
    documents.forEach(doc => {
        if (doc.isSubscription || doc.subscriptionFrequency === 'monthly') return;
        if (!doc.dueDate) return;
        const due = new Date(doc.dueDate);
        if (
            due.getFullYear() === currentMonthStart.getFullYear() &&
            due.getMonth() === currentMonthStart.getMonth()
        ) {
            projectedExpenses.push({
                id: `due-${doc.id}`,
                docId: doc.id,
                title: doc.title,
                amount: doc.amount,
                projectedDate: due,
                kind: 'due',
            });
        }
    });

    // Calculate real weekly breakdown (Woche 1..4)
    const weekRanges = [
        { label: 'Woche 1 (1.–7.)', minDay: 1, maxDay: 7 },
        { label: 'Woche 2 (8.–14.)', minDay: 8, maxDay: 14 },
        { label: 'Woche 3 (15.–21.)', minDay: 15, maxDay: 21 },
        { label: `Woche 4 (22.–${maxDayInMonth}.)`, minDay: 22, maxDay: 31 },
    ];

    const weeklyStats = weekRanges.map(range => {
        const items = projectedExpenses.filter(exp => {
            const d = exp.projectedDate.getDate();
            return d >= range.minDay && d <= range.maxDay;
        });
        const total = items.reduce((sum, i) => sum + i.amount, 0);
        return {
            ...range,
            items,
            total,
        };
    });

    const maxWeekTotal = Math.max(...weeklyStats.map(w => w.total), 0);
    const totalMonthlyFixed = projectedExpenses.reduce((sum, e) => sum + e.amount, 0);

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-4">
                    <div className="hidden lg:block">
                        <BackButton />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Fixkosten- & Fälligkeits-Kalender
                        </h1>
                        <p className="text-zinc-500 text-sm">
                            Monatliche Abos, Verträge und Zahlungsziele nach Kalendertag
                        </p>
                    </div>
                </div>

                <Link
                    href="/dashboard/finance/calendar"
                    className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-bold text-zinc-300 transition-colors"
                >
                    Aktueller Monat
                </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Calendar Grid */}
                <div className="lg:col-span-2 bg-zinc-900 border border-white/10 rounded-2xl p-5 sm:p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="font-black text-xl text-white capitalize">
                            {format(currentMonthStart, 'MMMM yyyy', { locale: de })}
                        </h2>
                        <div className="flex items-center gap-2">
                            <Link
                                href={`/dashboard/finance/calendar?month=${prevMonthParam}`}
                                className="p-2 bg-zinc-800/70 hover:bg-zinc-800 border border-white/5 rounded-xl text-zinc-300 transition-colors"
                                title="Vorheriger Monat"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </Link>
                            <Link
                                href={`/dashboard/finance/calendar?month=${nextMonthParam}`}
                                className="p-2 bg-zinc-800/70 hover:bg-zinc-800 border border-white/5 rounded-xl text-zinc-300 transition-colors"
                                title="Nächster Monat"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </Link>
                        </div>
                    </div>

                    <div className="grid grid-cols-7 gap-px bg-zinc-800/60 rounded-2xl overflow-hidden border border-white/5">
                        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(day => (
                            <div
                                key={day}
                                className="py-3 px-2 text-center text-xs font-bold uppercase tracking-wider text-zinc-400 bg-zinc-950/80"
                            >
                                {day}
                            </div>
                        ))}

                        {/* Weekday Alignment Offset Cells */}
                        {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
                            <div key={`empty-${idx}`} className="min-h-[100px] bg-zinc-950/30" />
                        ))}

                        {daysInMonth.map(day => {
                            const dayExpenses = projectedExpenses.filter(e =>
                                isSameDay(e.projectedDate, day)
                            );
                            const dayTotal = dayExpenses.reduce((sum, e) => sum + e.amount, 0);
                            const hasExpenses = dayTotal > 0;
                            const isToday = isSameDay(day, today);

                            return (
                                <div
                                    key={day.toISOString()}
                                    className={`min-h-[105px] p-2.5 bg-zinc-900/60 hover:bg-zinc-900 transition-colors flex flex-col justify-between ${
                                        isToday ? 'ring-1 ring-inset ring-indigo-500 bg-indigo-500/5' : ''
                                    }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span
                                            className={`text-xs font-bold ${
                                                isToday
                                                    ? 'w-6 h-6 rounded-full bg-indigo-500 text-white flex items-center justify-center'
                                                    : 'text-zinc-400'
                                            }`}
                                        >
                                            {format(day, 'd')}
                                        </span>
                                        {hasExpenses && (
                                            <span className="text-xs font-mono font-bold text-rose-400">
                                                -{dayTotal.toFixed(0)}€
                                            </span>
                                        )}
                                    </div>

                                    {hasExpenses && (
                                        <div className="space-y-1 mt-2">
                                            {dayExpenses.map(exp => (
                                                <Link
                                                    key={exp.id}
                                                    href={`/dashboard/documents?open=${exp.docId}`}
                                                    className={`block text-xs px-1.5 py-1 rounded border truncate transition-colors ${
                                                        exp.kind === 'subscription'
                                                            ? 'bg-indigo-500/15 text-indigo-200 border-indigo-500/30 hover:bg-indigo-500/25'
                                                            : 'bg-rose-500/15 text-rose-200 border-rose-500/30 hover:bg-rose-500/25'
                                                    }`}
                                                    title={`${exp.title} (${exp.amount.toFixed(2)} €)`}
                                                >
                                                    {exp.title}
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Sidebar: Real Weekly Danger Zones & Stats */}
                <div className="space-y-6">
                    <div className="bg-zinc-900 border border-white/10 rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="font-bold text-indigo-200 text-sm uppercase tracking-wider">
                                Fixkosten & Fälligkeiten
                            </h3>
                            <Repeat className="w-4 h-4 text-indigo-400" />
                        </div>
                        <div className="text-3xl font-black text-white mb-1 font-mono">
                            {totalMonthlyFixed.toLocaleString('de-DE', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}{' '}
                            €
                        </div>
                        <p className="text-xs text-indigo-300/70">
                            {projectedExpenses.length} Abbuchungen im{' '}
                            {format(currentMonthStart, 'MMMM yyyy', { locale: de })}
                        </p>
                    </div>

                    <div className="bg-zinc-900 border border-white/10 rounded-2xl p-6">
                        <h3 className="font-bold text-zinc-100 mb-1 flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5 text-amber-400" />
                            Wochen-Belastung (Danger Zones)
                        </h3>
                        <p className="text-xs text-zinc-500 mb-5">
                            Automatische Auswertung deiner Abbuchungswochen.
                        </p>

                        <div className="space-y-3">
                            {weeklyStats.map(week => {
                                const isHighest = week.total > 0 && week.total === maxWeekTotal;
                                return (
                                    <div
                                        key={week.label}
                                        className={`p-4 rounded-2xl border transition-all ${
                                            isHighest
                                                ? 'bg-amber-500/10 border-amber-500/25'
                                                : 'bg-zinc-950/40 border-white/5'
                                        }`}
                                    >
                                        <div className="flex justify-between items-center mb-1">
                                            <span
                                                className={`font-bold text-xs ${
                                                    isHighest ? 'text-amber-300' : 'text-zinc-300'
                                                }`}
                                            >
                                                {week.label}
                                            </span>
                                            <span
                                                className={`font-mono font-bold text-sm ${
                                                    isHighest ? 'text-amber-200' : 'text-zinc-200'
                                                }`}
                                            >
                                                {week.total.toFixed(2)} €
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-zinc-500 truncate">
                                            {week.items.length > 0
                                                ? week.items.map(i => i.title).join(', ')
                                                : 'Keine geplanten Abbuchungen'}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Active Subscriptions List */}
                    <div className="bg-zinc-900 border border-white/10 rounded-2xl p-6">
                        <h3 className="font-bold text-zinc-100 mb-4 flex items-center gap-2 text-sm">
                            <CalendarCheck className="w-4 h-4 text-emerald-400" />
                            Erkannte Abos & Verträge ({subscriptions.length})
                        </h3>
                        <div className="space-y-2.5 max-h-60 overflow-y-auto no-scrollbar">
                            {subscriptions.length > 0 ? (
                                subscriptions.map(sub => (
                                    <Link
                                        key={sub.id}
                                        href={`/dashboard/documents?open=${sub.id}`}
                                        className="flex items-center justify-between p-3 rounded-xl bg-zinc-950/50 border border-white/5 hover:border-indigo-500/30 transition-colors"
                                    >
                                        <div className="min-w-0 pr-3">
                                            <div className="text-xs font-bold text-zinc-200 truncate">
                                                {sub.title}
                                            </div>
                                            <div className="text-xs text-zinc-500">
                                                Jeweils am {new Date(sub.date).getDate()}. des Monats
                                            </div>
                                        </div>
                                        <span className="text-xs font-mono font-bold text-indigo-300 shrink-0">
                                            {sub.amount.toFixed(2)} €
                                        </span>
                                    </Link>
                                ))
                            ) : (
                                <p className="text-xs text-zinc-500 italic">
                                    Markiere Belege im Digital-Beleg als „Laufendes Abo“, damit sie hier erscheinen.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
