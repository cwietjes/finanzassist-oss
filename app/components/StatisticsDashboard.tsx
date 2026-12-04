
'use client';

import React, { useState, useMemo } from 'react';
import { Document, LineItem } from '../lib/document-model';
import { SearchIcon, ShoppingBagIcon, TagIcon, TrendingDownIcon } from 'lucide-react';
import { Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from 'recharts';

interface StatisticsDashboardProps {
    initialLineItems: LineItem[];
    documents: Document[];
}

type TimeFilter = 'all' | 'month' | 'year';

const COLORS = ['#3b82f6', '#10b981', '#94a3b8']; // Blue (Brand), Emerald (StoreBrand), Slate (Unknown)

export default function StatisticsDashboard({ initialLineItems, documents }: StatisticsDashboardProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');

    // Helper to get date from document
    const getDateForLineItem = (item: LineItem) => {
        const doc = documents.find(d => d.id === item.documentId);
        return doc ? new Date(doc.date) : new Date(0); // Default to epoch if not found
    };

    // Filter Logic
    const filteredItems = useMemo(() => {
        let items = initialLineItems;
        const now = new Date();

        // 1. Text Search
        if (searchTerm) {
            const lowerTerm = searchTerm.toLowerCase();
            items = items.filter(item =>
                item.productName.toLowerCase().includes(lowerTerm) ||
                (item.category && item.category.toLowerCase().includes(lowerTerm))
            );
        }

        // 2. Time Filter
        if (timeFilter !== 'all') {
            items = items.filter(item => {
                const date = getDateForLineItem(item);
                if (timeFilter === 'month') {
                    return date && date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
                } else if (timeFilter === 'year') {
                    return date && date.getFullYear() === now.getFullYear();
                }
                return true;
            });
        }

        return items;
    }, [initialLineItems, searchTerm, timeFilter, documents]);

    // Brand Analysis
    const brandStats = useMemo(() => {
        let brandCount = 0;
        let storeBrandCount = 0;
        let unknownCount = 0;

        filteredItems.forEach(item => {
            if (item.brandType === 'Brand') brandCount++;
            else if (item.brandType === 'StoreBrand') storeBrandCount++;
            else unknownCount++;
        });

        return [
            { name: 'Markenprodukt', value: brandCount },
            { name: 'Eigenmarke', value: storeBrandCount },
            { name: 'Unbekannt', value: unknownCount },
        ].filter(x => x.value > 0);
    }, [filteredItems]);

    // Savings Potential (assuming 30% saving on Brands)
    const savingsPotential = useMemo(() => {
        const brandTotal = filteredItems
            .filter(i => i.brandType === 'Brand')
            .reduce((acc, i) => acc + i.amount, 0);

        return brandTotal * 0.30;
    }, [filteredItems]);

    // Top 5 Calculation
    const topProducts = useMemo(() => {
        const productSums: Record<string, number> = {};

        filteredItems.forEach(item => {
            const name = item.productName.trim();
            const key = name;
            productSums[key] = (productSums[key] || 0) + item.amount;
        });

        const sorted = Object.entries(productSums)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([name, value]) => ({ name, value }));

        return sorted;
    }, [filteredItems]);

    const totalSpent = useMemo(() => {
        return filteredItems.reduce((acc, item) => acc + item.amount, 0);
    }, [filteredItems]);

    return (
        <div className="space-y-10">
            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-6 justify-between bg-zinc-900 p-6 rounded-2xl border border-white/10">
                <div className="relative w-full md:w-96 group">
                    <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 group-focus-within:text-zinc-300 transition-colors" />
                    <input
                        type="text"
                        aria-label="Produkte durchsuchen"
                        placeholder="Produkte durchsuchen..."
                        className="w-full pl-12 pr-4 py-3 rounded-2xl bg-zinc-950 border border-white/5 focus:outline-none focus:ring-2 focus:ring-zinc-700 transition-all text-sm placeholder:text-zinc-400"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="flex items-center gap-1.5 bg-zinc-950 p-1.5 rounded-2xl border border-white/5">
                    {[
                        { id: 'month', label: 'Monat' },
                        { id: 'year', label: 'Jahr' },
                        { id: 'all', label: 'Gesamt' }
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setTimeFilter(tab.id as TimeFilter)}
                            className={`px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${timeFilter === tab.id
                                ? 'bg-white text-zinc-950'
                                : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Dashboard Content */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Stats Card */}
                <div className="bg-zinc-900 p-8 rounded-2xl border border-white/10 relative">
                    <h3 className="text-zinc-500 text-xs font-black uppercase tracking-[0.2em] mb-2 relative z-10">
                        Ausgaben ({timeFilter === 'all' ? 'Gesamt' : timeFilter === 'month' ? 'Monat' : 'Jahr'})
                    </h3>
                    <p className="text-4xl font-black text-white tracking-tighter relative z-10">
                        {new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(totalSpent)}
                    </p>
                    <div className="mt-4 text-xs font-bold text-zinc-400 relative z-10">
                        {filteredItems.length} Produkte analysiert
                    </div>
                </div>

                {/* Savings Tip */}
                <div className="bg-zinc-900 p-8 rounded-2xl border border-emerald-500/20 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-6 opacity-10">
                        <TrendingDownIcon className="w-24 h-24 text-emerald-400" />
                    </div>
                    <h3 className="text-emerald-500/80 text-xs font-black uppercase tracking-[0.2em] mb-2 flex items-center gap-2">
                        Spar-Potential
                    </h3>
                    <p className="text-4xl font-black text-emerald-50 tracking-tighter">
                        {new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(savingsPotential)}
                    </p>
                    <div className="mt-4 text-xs font-medium text-emerald-500/60 leading-relaxed">
                        Mögliche Ersparnis durch Wechsel zu Eigenmarken (ca. 30%).
                    </div>
                </div>

                {/* Brand Pie Chart */}
                <div className="bg-zinc-900 p-8 rounded-2xl border border-white/10">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500 mb-6 flex items-center gap-2">
                        <TagIcon className="w-3.5 h-3.5" />
                        Marken-Check
                    </h3>
                    <div className="h-44">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={brandStats}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={45}
                                    outerRadius={65}
                                    paddingAngle={8}
                                    dataKey="value"
                                    stroke="none"
                                >
                                    {brandStats.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#18181b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                                    itemStyle={{ color: '#f4f4f5', fontSize: '12px' }}
                                />
                                <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#71717a' }} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Top 5 Chart */}
                <div className="bg-zinc-900 p-10 rounded-2xl border border-white/10 lg:col-span-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500 mb-10 flex items-center gap-2">
                        <ShoppingBagIcon className="w-3.5 h-3.5" />
                        Top 5 Produkte
                    </h3>

                    {topProducts.length > 0 ? (
                        <div className="space-y-8">
                            {topProducts.map((product, index) => (
                                <div key={product.name} className="relative group">
                                    <div className="flex justify-between items-end text-sm mb-3">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-xs text-zinc-500 font-bold uppercase tracking-widest">Platz {index + 1}</span>
                                            <span className="font-bold text-zinc-100 text-lg truncate max-w-[300px]">{product.name}</span>
                                        </div>
                                        <span className="font-black text-white text-xl">
                                            {new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(product.value)}
                                        </span>
                                    </div>
                                    <div className="w-full bg-zinc-800/50 rounded-full h-1.5 overflow-hidden border border-white/5">
                                        <div
                                            className="bg-blue-500 h-full rounded-full transition-all duration-1000"
                                            style={{ width: `${(product.value / topProducts[0].value) * 100}%` }}
                                        ></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="h-40 flex items-center justify-center text-zinc-400 italic text-sm">
                            Keine Daten für diesen Zeitraum.
                        </div>
                    )}
                </div>

                {/* Product List */}
                <div className="bg-zinc-900 rounded-2xl border border-white/10 lg:col-span-3 overflow-hidden">
                    <div className="p-8 border-b border-white/5">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500">Detaillierte Produktliste</h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="text-xs text-zinc-500 uppercase font-black tracking-widest bg-zinc-950/50 border-b border-white/5">
                                <tr>
                                    <th className="px-8 py-5">Produkt</th>
                                    <th className="px-8 py-5">Typ</th>
                                    <th className="px-8 py-5">Kategorie</th>
                                    <th className="px-8 py-5 text-right">Menge</th>
                                    <th className="px-8 py-5 text-right">Preis</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {filteredItems.slice(0, 50).map((item) => (
                                    <tr key={item.id} className="hover:bg-white/5 transition-all group">
                                        <td className="px-8 py-5 font-bold text-zinc-200 group-hover:text-white transition-colors">{item.productName}</td>
                                        <td className="px-8 py-5">
                                            {item.brandType === 'StoreBrand' && <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-black uppercase tracking-tighter bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Eigenmarke</span>}
                                            {item.brandType === 'Brand' && <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-black uppercase tracking-tighter bg-blue-500/10 text-blue-400 border border-blue-500/20">Marke</span>}
                                            {item.brandName && <span className="ml-2 text-xs text-zinc-400 italic">{item.brandName}</span>}
                                        </td>
                                        <td className="px-8 py-5 text-zinc-500 font-medium">{item.category || '-'}</td>
                                        <td className="px-8 py-5 text-zinc-400 text-right font-bold">{item.quantity}</td>
                                        <td className="px-8 py-5 font-black text-white text-right">
                                            {new Intl.NumberFormat('de-DE', { style: 'currency', currency: item.currency }).format(item.amount)}
                                        </td>
                                    </tr>
                                ))}
                                {filteredItems.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="px-8 py-20 text-center text-zinc-400 italic">
                                            Keine Produkte gefunden.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    {filteredItems.length > 50 && (
                        <div className="p-6 text-center text-xs font-black uppercase tracking-widest text-zinc-400 bg-zinc-950/50 border-t border-white/5">
                            Zeige 50 von {filteredItems.length} Einträgen.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
