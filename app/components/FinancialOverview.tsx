'use client';

import React, { useMemo, useState } from 'react';
import { Document } from '../lib/document-model';
import {
    CreditCardIcon,
    ShoppingCart,
    Car,
    Utensils,
    Home,
    Ghost,
    Wallet,
    FileText,
    Stethoscope,
    Trash2,
    Zap,
    HelpCircle,
    Check,
    Pencil
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { useHydrated } from './useHydrated';

interface FinancialOverviewProps {
    documents: Document[];
    budgetLimits?: Record<string, number>;
}

const DEFAULT_BUDGETS: Record<string, number> = {
    'Lebensmittel': 450,
    'Wohnen': 1100,
    'Mobilität': 200,
    'Energie': 180,
    'Gastronomie': 150,
    'Freizeit': 200,
    'Gesundheit': 100,
    'Finanzen': 250,
    'Sonstiges': 150
};

const categoryConfig: Record<string, { icon: LucideIcon, color: string }> = {
    'Lebensmittel': { icon: ShoppingCart, color: 'text-emerald-400' },
    'Einkäufe': { icon: ShoppingCart, color: 'text-emerald-400' },
    'Mobilität': { icon: Car, color: 'text-blue-400' },
    'Gastronomie': { icon: Utensils, color: 'text-amber-400' },
    'Wohnen': { icon: Home, color: 'text-purple-400' },
    'Freizeit': { icon: Ghost, color: 'text-pink-400' },
    'Finanzen': { icon: Wallet, color: 'text-indigo-400' },
    'Steuern': { icon: FileText, color: 'text-orange-400' },
    'Gesundheit': { icon: Stethoscope, color: 'text-rose-400' },
    'Abfall': { icon: Trash2, color: 'text-lime-400' },
    'Energie': { icon: Zap, color: 'text-yellow-400' },
    'Inventar': { icon: Home, color: 'text-cyan-400' },
    'Sonstiges': { icon: HelpCircle, color: 'text-zinc-400' }
};

export default function FinancialOverview({ documents, budgetLimits = {} }: FinancialOverviewProps) {
    const isClient = useHydrated();
    const router = useRouter();

    const mergedInitialBudgets = useMemo(() => ({
        ...DEFAULT_BUDGETS,
        ...budgetLimits
    }), [budgetLimits]);

    const [isEditing, setIsEditing] = useState(false);
    const [budgets, setBudgets] = useState<Record<string, number>>(mergedInitialBudgets);
    const [isSaving, setIsSaving] = useState(false);

    // Neue Budget-Vorgaben vom Server → lokale Werte übernehmen (Zustandsanpassung beim Rendern)
    const [lastBudgetLimits, setLastBudgetLimits] = useState(budgetLimits);
    if (lastBudgetLimits !== budgetLimits) {
        setLastBudgetLimits(budgetLimits);
        setBudgets({ ...DEFAULT_BUDGETS, ...budgetLimits });
    }

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    // 1. Subscription Radar
    const potentialSubscriptions = useMemo(() => {
        const groups: Record<string, Document[]> = {};
        documents.forEach(doc => {
            const key = `${doc.title.trim().toLowerCase()}-${doc.amount}`;
            if (!groups[key]) groups[key] = [];
            groups[key].push(doc);
        });

        const subs: { id: string; title: string; amount: number; frequency: string; lastDate: string }[] = [];

        Object.values(groups).forEach(group => {
            const isFlagged = group.some(d => d.isSubscription);
            if (isFlagged || group.length > 1) {
                const doc = group[0];
                subs.push({
                    id: doc.id,
                    title: doc.title,
                    amount: doc.amount,
                    frequency: doc.subscriptionFrequency === 'yearly' ? 'Jährlich' : 'Monatlich',
                    lastDate: doc.date
                });
            }
        });

        return subs;
    }, [documents]);

    // 2. Budget Watcher
    const budgetStats = useMemo(() => {
        const stats: Record<string, { spent: number; limit: number }> = {};

        Object.entries(budgets).forEach(([cat, limit]) => {
            stats[cat] = { spent: 0, limit };
        });

        documents.forEach(doc => {
            const d = new Date(doc.date);
            if (d.getMonth() === currentMonth && d.getFullYear() === currentYear && doc.category) {
                if (!stats[doc.category]) {
                    stats[doc.category] = { spent: 0, limit: budgets[doc.category] || 200 };
                }
                stats[doc.category].spent += doc.amount;
            }
        });

        return Object.entries(stats).map(([cat, data]) => ({ category: cat, ...data }));
    }, [documents, budgets, currentMonth, currentYear]);

    const handleBudgetChange = (category: string, value: string) => {
        setBudgets(prev => ({
            ...prev,
            [category]: Math.max(0, parseInt(value) || 0)
        }));
    };

    const saveBudgets = async () => {
        setIsSaving(true);
        try {
            await fetch('/api/budgets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(budgets)
            });
            setIsEditing(false);
            router.refresh();
        } catch (error) {
            console.error('Failed to save budgets', error);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-10">
            {/* Budget Watcher */}
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-500">Monatliche Budgets</h4>
                    <button
                        onClick={() => isEditing ? saveBudgets() : setIsEditing(true)}
                        disabled={isSaving}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                            isEditing
                                ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                                : 'bg-zinc-800 text-zinc-300 hover:text-white border border-white/5'
                        }`}
                    >
                        {isEditing ? (
                            <><Check className="w-3.5 h-3.5" /> {isSaving ? 'Speichere...' : 'Budgets speichern'}</>
                        ) : (
                            <><Pencil className="w-3.5 h-3.5" /> Budgets anpassen</>
                        )}
                    </button>
                </div>

                <div className="space-y-5">
                    {budgetStats.map(stat => {
                        const limit = isEditing ? (budgets[stat.category] ?? stat.limit) : stat.limit;
                        const percent = limit > 0 ? Math.min((stat.spent / limit) * 100, 100) : 0;
                        const isCritical = percent >= 85;

                        const Icon = categoryConfig[stat.category]?.icon || HelpCircle;
                        const iconColor = categoryConfig[stat.category]?.color || 'text-zinc-400';

                        return (
                            <div key={stat.category} className="group p-3.5 rounded-2xl bg-zinc-950/40 border border-white/5">
                                <div className="flex justify-between items-center text-sm mb-2.5">
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-xl bg-zinc-900 border border-white/5 ${iconColor}`}>
                                            <Icon className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <span className="font-bold text-zinc-100 block leading-tight">{stat.category}</span>
                                            <span className="text-xs text-zinc-500 uppercase font-bold tracking-wider">
                                                Limit: {limit} €
                                            </span>
                                        </div>
                                    </div>

                                    {isEditing ? (
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                aria-label={`Budget-Limit für ${stat.category}`}
                                                value={limit}
                                                onChange={(e) => handleBudgetChange(stat.category, e.target.value)}
                                                className="w-24 bg-zinc-900 border border-indigo-500/40 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-right text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                                            />
                                            <span className="text-xs text-zinc-400 font-bold">€</span>
                                        </div>
                                    ) : (
                                        <div className="text-right">
                                            <span className={`font-black text-base font-mono ${isCritical ? 'text-rose-400' : 'text-emerald-400'}`}>
                                                {stat.spent.toFixed(2)} €
                                            </span>
                                            <span className="block text-xs text-zinc-500 font-bold uppercase">
                                                {percent.toFixed(0)}% ausgeschöpft
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="w-full bg-zinc-800/70 rounded-full h-1.5 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-700 ease-out ${
                                            isCritical ? 'bg-rose-500' : percent > 65 ? 'bg-amber-400' : 'bg-emerald-500'
                                        }`}
                                        style={{ width: `${percent}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Subscription Radar */}
            <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-500">Erkannte Abos & Fixkosten</h4>
                {potentialSubscriptions.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3">
                        {potentialSubscriptions.map((sub, idx) => (
                            <div
                                key={`${sub.id}-${idx}`}
                                className="flex items-center justify-between p-4 bg-zinc-950/50 hover:bg-zinc-900 rounded-2xl border border-white/5 transition-all"
                            >
                                <div className="flex items-center gap-3.5">
                                    <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center text-indigo-400">
                                        <CreditCardIcon className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="font-bold text-zinc-100 text-sm">{sub.title}</div>
                                        <div className="text-xs text-zinc-500 uppercase font-bold tracking-wider">
                                            {sub.frequency} • Zuletzt: {isClient ? new Date(sub.lastDate).toLocaleDateString('de-DE') : '...'}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="font-mono font-black text-white text-sm">{sub.amount.toFixed(2)} €</span>
                                    <span className="block text-xs text-indigo-400 font-bold uppercase">Wiederkehrend</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-8 border border-dashed border-white/5 rounded-2xl flex items-center justify-center">
                        <span className="text-xs text-zinc-500 italic">Noch keine wiederkehrenden Abos erkannt.</span>
                    </div>
                )}
            </div>
        </div>
    );
}
