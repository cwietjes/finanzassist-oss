'use client';

import React, { useState, useMemo } from 'react';
import { Document } from '../lib/document-model';
import { SearchIcon, TrendingDownIcon, ShoppingCartIcon, Tag, Sparkles } from 'lucide-react';
import { useHydrated } from './useHydrated';

interface PriceHistoryProps {
    documents: Document[];
}

export default function PriceHistory({ documents }: PriceHistoryProps) {
    const isMounted = useHydrated();

    const [searchTerm, setSearchTerm] = useState('');
    const [brandFilter, setBrandFilter] = useState<'all' | 'Brand' | 'StoreBrand'>('all');

    const allItems = useMemo(() => {
        const items: {
            date: string;
            store: string;
            price: number;
            productName: string;
            brandType?: 'Brand' | 'StoreBrand' | 'Unknown';
        }[] = [];

        documents.forEach(doc => {
            if (!doc.lineItems) return;
            doc.lineItems.forEach(item => {
                items.push({
                    date: doc.date,
                    store: doc.title,
                    price: item.amount / (item.quantity || 1),
                    productName: item.productName,
                    brandType: item.brandType,
                });
            });
        });

        return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [documents]);

    const popularChips = useMemo(() => {
        const unique = Array.from(new Set(allItems.map(i => i.productName)));
        return unique.slice(0, 8);
    }, [allItems]);

    const filteredHistory = useMemo(() => {
        return allItems.filter(item => {
            const matchesSearch =
                !searchTerm || item.productName.toLowerCase().includes(searchTerm.toLowerCase()) || item.store.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesBrand = brandFilter === 'all' || item.brandType === brandFilter;
            return matchesSearch && matchesBrand;
        });
    }, [allItems, searchTerm, brandFilter]);

    const bestPrice = useMemo(() => {
        if (!searchTerm || filteredHistory.length === 0) return null;
        return filteredHistory.reduce((min, p) => (p.price < min.price ? p : min), filteredHistory[0]);
    }, [filteredHistory, searchTerm]);

    const totalBrandSavings = useMemo(() => {
        return allItems
            .filter(i => i.brandType === 'Brand')
            .reduce((sum, i) => sum + i.price * 0.3, 0);
    }, [allItems]);

    return (
        <div className="space-y-6">
            {/* Search & Brand Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative group flex-1">
                    <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 group-focus-within:text-indigo-400 transition-colors" />
                    <input
                        type="text"
                        aria-label="Produkt oder Händler suchen"
                        placeholder="Produkt oder Händler suchen (z.B. Hafermilch, Butter, REWE)..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full pl-11 pr-4 py-3 bg-zinc-950 border border-white/10 rounded-2xl focus:outline-none focus:border-indigo-500/50 focus-visible:ring-2 focus-visible:ring-indigo-400 transition-all placeholder:text-zinc-400 text-sm text-zinc-100"
                    />
                </div>

                <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-2xl border border-white/5">
                    {[
                        { id: 'all', label: 'Alle Artikel' },
                        { id: 'Brand', label: 'Marke' },
                        { id: 'StoreBrand', label: 'Eigenmarke' },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setBrandFilter(tab.id as 'all' | 'Brand' | 'StoreBrand')}
                            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                                brandFilter === tab.id
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Quick Product Chips */}
            {popularChips.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                        <Tag className="w-3 h-3" /> Schnellwahl:
                    </span>
                    {popularChips.map(chip => (
                        <button
                            key={chip}
                            type="button"
                            onClick={() => setSearchTerm(searchTerm === chip ? '' : chip)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                                searchTerm === chip
                                    ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200'
                                    : 'bg-zinc-950/60 border-white/5 text-zinc-400 hover:text-zinc-200 hover:border-white/15'
                            }`}
                        >
                            {chip}
                        </button>
                    ))}
                </div>
            )}

            {/* Savings Summary Banner */}
            {totalBrandSavings > 0 && !searchTerm && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-emerald-500/20 rounded-xl text-emerald-400">
                            <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="text-xs font-bold text-emerald-300">
                                Eigenmarken-Potenzial: ~{totalBrandSavings.toFixed(2)} € Ersparnis auf deine erfassten Markenartikel
                            </div>
                            <div className="text-[11px] text-emerald-400/70">
                                Klicke oben auf „Marke“, um alle Produkte mit günstigeren Eigenmarken-Alternativen zu filtern.
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {filteredHistory.length > 0 ? (
                <div className="space-y-4">
                    {bestPrice && (
                        <div className="p-5 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-4 relative overflow-hidden">
                            <div className="p-3 bg-emerald-500/20 rounded-xl text-emerald-400">
                                <TrendingDownIcon className="w-6 h-6" />
                            </div>
                            <div>
                                <div className="text-xs text-emerald-400 font-black uppercase tracking-widest mb-0.5">
                                    Bester gefundener Stückpreis
                                </div>
                                <div className="text-emerald-50 font-bold text-lg">
                                    {bestPrice.price.toFixed(2)} €{' '}
                                    <span className="text-zinc-400 text-xs font-medium">bei {bestPrice.store}</span>
                                </div>
                                <div className="text-[11px] text-emerald-400/80">
                                    {isMounted ? new Date(bestPrice.date).toLocaleDateString('de-DE') : '...'}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-2">
                        {filteredHistory.map((item, idx) => (
                            <div
                                key={`${item.productName}-${item.date}-${idx}`}
                                className="flex justify-between items-center p-3.5 bg-zinc-950/40 hover:bg-zinc-950/80 rounded-2xl transition-all border border-white/5"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-zinc-800/80 flex items-center justify-center text-zinc-400 shrink-0">
                                        <ShoppingCartIcon className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-zinc-100 text-sm truncate">
                                                {item.productName}
                                            </span>
                                            {item.brandType === 'Brand' && (
                                                <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                                                    Marke
                                                </span>
                                            )}
                                            {item.brandType === 'StoreBrand' && (
                                                <span className="text-xs px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                                                    Eigenmarke
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-zinc-500 mt-0.5">
                                            {item.store} •{' '}
                                            {isMounted ? new Date(item.date).toLocaleDateString('de-DE') : '...'}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right shrink-0 pl-3">
                                    <div className="font-black text-white font-mono">{item.price.toFixed(2)} €</div>
                                    {item.brandType === 'Brand' && (
                                        <div className="text-xs text-emerald-400">
                                            Eigenmarke ~{(item.price * 0.7).toFixed(2)} €
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="text-center py-12 bg-zinc-900/30 rounded-[2rem] border border-dashed border-white/5">
                    <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                        Keine passenden Einzelposten gefunden
                    </p>
                </div>
            )}
        </div>
    );
}
