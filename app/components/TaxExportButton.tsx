'use client';

import React, { useState } from 'react';
import { DownloadIcon, Loader2Icon, AlertCircle } from 'lucide-react';
import { errMsg } from '@/app/lib/errors';

export default function TaxExportButton() {
    const [isLoading, setIsLoading] = useState(false);
    const [year, setYear] = useState<string>('all');
    const [quarter, setQuarter] = useState<string>('all');
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleExport = async () => {
        setIsLoading(true);
        setErrorMsg(null);
        try {
            const params = new URLSearchParams();
            if (year !== 'all') params.set('year', year);
            if (quarter !== 'all') params.set('quarter', quarter);

            const response = await fetch(`/api/export/tax?${params.toString()}`);
            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.error || 'Keine Belege für diesen Zeitraum gefunden.');
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const label = `${year === 'all' ? 'Alle_Jahre' : year}${quarter !== 'all' ? `_Q${quarter}` : ''}`;
            a.download = `Steuer_Export_${label}.zip`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        } catch (error: unknown) {
            setErrorMsg(errMsg(error) || 'Export fehlgeschlagen.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 p-5 bg-zinc-950/60 rounded-2xl border border-white/10">
                <div className="flex-1 grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-bold uppercase tracking-widest text-zinc-500 mb-1">
                            Steuerjahr
                        </label>
                        <select
                            aria-label="Jahr"
                            value={year}
                            onChange={(e) => setYear(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 text-white text-xs font-bold rounded-xl p-2.5 focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                        >
                            <option value="all">Alle Jahre</option>
                            {[2026, 2025, 2024, 2023].map(y => (
                                <option key={y} value={y.toString()}>{y}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase tracking-widest text-zinc-500 mb-1">
                            Quartal
                        </label>
                        <select
                            aria-label="Zeitraum (Quartal)"
                            value={quarter}
                            onChange={(e) => setQuarter(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 text-white text-xs font-bold rounded-xl p-2.5 focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                        >
                            <option value="all">Ganzes Jahr</option>
                            <option value="1">Q1 (Jan – Mär)</option>
                            <option value="2">Q2 (Apr – Jun)</option>
                            <option value="3">Q3 (Jul – Sep)</option>
                            <option value="4">Q4 (Okt – Dez)</option>
                        </select>
                    </div>
                </div>

                <button
                    onClick={handleExport}
                    disabled={isLoading}
                    className="sm:self-end flex items-center justify-center gap-2 px-6 py-2.5 bg-white text-zinc-950 rounded-xl hover:bg-zinc-200 transition-all disabled:opacity-50 font-black text-xs uppercase tracking-wider h-[38px]"
                >
                    {isLoading ? <Loader2Icon className="w-4 h-4 animate-spin" /> : <DownloadIcon className="w-4 h-4" />}
                    ZIP + Excel Export
                </button>
            </div>

            {errorMsg && (
                <div className="flex items-center gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 px-4 py-2.5 rounded-xl font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}
        </div>
    );
}
