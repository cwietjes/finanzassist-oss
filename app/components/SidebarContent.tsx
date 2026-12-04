'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { LayoutDashboard, Files, PiggyBank, Home, BarChart3, ShoppingCart, Settings, LogOut, Download, Car, Utensils, Ghost, CalendarRange, HeartPulse, Shield, TrendingDown, Target, PlusCircle, CalendarClock, CalendarDays, Repeat, Receipt } from 'lucide-react';
import SettingsModal from './SettingsModal';

interface SidebarContentProps {
    storageUsage?: number;
    onNavigate?: () => void;
}

export default function SidebarContent({ storageUsage = 0, onNavigate }: SidebarContentProps) {
    const pathname = usePathname();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState<'settings' | 'manual'>('settings');

    const isActive = (path: string) => {
        if (path === '/dashboard') return pathname === '/dashboard';
        if (path === '/dashboard/finance') return pathname === '/dashboard/finance';
        return pathname.startsWith(path);
    };

    const MAX_STORAGE = 2 * 1024 * 1024 * 1024; // 2GB
    const usagePercent = Math.min((storageUsage / MAX_STORAGE) * 100, 100);
    const usageColor = usagePercent > 90 ? 'bg-red-500' : usagePercent > 70 ? 'bg-amber-500' : 'bg-emerald-500';

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const navGroups = [
        {
            title: 'Übersicht',
            items: [
                { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
                { path: '/dashboard/documents', label: 'Alle Dokumente', icon: Files },
                { path: '/dashboard/finance', label: 'Budget & Finanzen', icon: PiggyBank },
                { path: '/dashboard/finance/calendar', label: 'Fixkosten-Kalender', icon: CalendarClock },
            ]
        },
        {
            title: 'Kategorien',
            items: [
                { path: '/dashboard/categories/Lebensmittel', label: 'Lebensmittel', icon: ShoppingCart },
                { path: '/dashboard/categories/Mobilität', label: 'Mobilität & Tanken', icon: Car },
                { path: '/dashboard/categories/Gastronomie', label: 'Gastronomie', icon: Utensils },
                { path: '/dashboard/housing', label: 'Wohnen & Energie', icon: Home },
                { path: '/dashboard/categories/Gesundheit', label: 'Gesundheit', icon: HeartPulse },
                { path: '/dashboard/categories/Freizeit', label: 'Freizeit & Technik', icon: Ghost },
                { path: '/dashboard/categories/Garantien', label: 'Garantien', icon: Shield },
                { path: '/dashboard/categories/Abfall', label: 'Kalender & Abfuhr', icon: CalendarRange },
            ]
        },
        {
            title: 'Auswertung',
            items: [
                { path: '/dashboard/statistics', label: 'Statistik & Reports', icon: BarChart3 },
                { path: '/dashboard/prices', label: 'Preisvergleich', icon: TrendingDown },
                { path: '/dashboard/monat', label: 'Monatsabschluss', icon: CalendarDays },
                { path: '/dashboard/abos', label: 'Abos & Angebote', icon: Repeat },
                { path: '/dashboard/steuer', label: 'Steuer-Vorprüfung', icon: Receipt },
                { path: '/dashboard/sparziele', label: 'Sparziele', icon: Target },
                { path: '/dashboard/export', label: 'Export & Steuern', icon: Download }
            ]
        }
    ];

    return (
        <>
            <div className="flex flex-col h-full bg-[#09090b] text-zinc-100">
                {/* Logo Area */}
                <div className="p-6 pb-4 flex items-center justify-between">
                    <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-zinc-100 rounded-lg flex items-center justify-center">
                            <span className="text-zinc-950 font-bold text-lg">F</span>
                        </div>
                        <h1 className="text-base font-bold text-zinc-100 tracking-tight leading-none">
                            FinanzAssist
                        </h1>
                    </Link>
                </div>

                {/* Quick Action: Manual Entry */}
                <div className="px-4 mb-2">
                    <button
                        type="button"
                        onClick={() => {
                            setSettingsTab('manual');
                            setSettingsOpen(true);
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-indigo-300 hover:text-white text-xs font-bold flex items-center justify-center gap-2 transition-all"
                    >
                        <PlusCircle className="w-4 h-4" />
                        Beleg / Zähler erfassen
                    </button>
                </div>

                {/* Main Navigation */}
                <nav aria-label="Hauptnavigation" className="flex-1 px-3 py-4 space-y-6 overflow-y-auto thin-scrollbar">
                    {navGroups.map((group, idx) => (
                        <div key={idx}>
                            <h3 className="px-4 text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">
                                {group.title}
                            </h3>
                            <div className="space-y-1">
                                {group.items.map((item) => {
                                    const active = isActive(item.path);
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.path}
                                            href={item.path}
                                            onClick={onNavigate}
                                            aria-current={active ? 'page' : undefined}
                                            className={`group flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 font-medium text-sm border ${
                                                active
                                                    ? 'bg-zinc-800 border-transparent text-white'
                                                    : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
                                            }`}
                                        >
                                            <Icon className={`w-4 h-4 transition-colors ${active ? 'text-zinc-100' :'text-zinc-500 group-hover:text-zinc-300'}`} />
                                            <span className="truncate">{item.label}</span>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Bottom User Area / Settings */}
                <div className="p-4 border-t border-white/5 space-y-1.5 bg-[#09090b]">
                    {/* Storage Bar */}
                    <div className="px-3 py-2 mb-1 bg-zinc-900/40 rounded-xl border border-white/5">
                        <div className="flex justify-between gap-2 text-xs text-zinc-400 mb-1.5">
                            <span className="font-bold uppercase tracking-wider whitespace-nowrap">Belegspeicher</span>
                            <span className="font-mono whitespace-nowrap">{formatBytes(storageUsage)} / 2 GB</span>
                        </div>
                        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                            <div
                                className={`h-full ${usageColor} transition-all duration-500`}
                                style={{ width: `${Math.max(usagePercent, storageUsage > 0 ? 1 : 0)}%` }}
                            />
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setSettingsTab('settings');
                            setSettingsOpen(true);
                        }}
                        className="group flex items-center gap-3 w-full px-3 py-2.5 rounded-xl hover:bg-white/5 transition-all text-left"
                    >
                        <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-white/5 flex items-center justify-center text-zinc-400 group-hover:text-zinc-200 group-hover:border-white/10 transition-colors">
                            <Settings className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-zinc-200 text-xs font-bold group-hover:text-white transition-colors">Einstellungen</div>
                            <div className="text-xs text-zinc-500 truncate">Währung, Backup & System</div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => signOut({ callbackUrl: '/' })}
                        className="group flex items-center gap-3 w-full px-3 py-2 rounded-xl hover:bg-rose-500/10 transition-all text-left"
                    >
                        <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-white/5 flex items-center justify-center text-zinc-400 group-hover:text-rose-400 group-hover:border-rose-500/20 transition-colors">
                            <LogOut className="w-4 h-4" />
                        </div>
                        <div className="text-zinc-400 text-xs font-bold group-hover:text-rose-300 transition-colors">Abmelden</div>
                    </button>
                </div>
            </div>

            <SettingsModal
                isOpen={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                initialTab={settingsTab}
            />
        </>
    );
}
