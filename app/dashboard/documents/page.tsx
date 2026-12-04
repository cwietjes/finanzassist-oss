import React from 'react';
import { getDocuments, searchDocuments } from '../../lib/data';
import DocumentList from '../../components/DocumentList';
import FileUploader from '../../components/FileUploader';
import WarrantyList from '../../components/WarrantyList';
import { SearchIcon, SlidersHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

const FILTER_CATEGORIES = [
    'all',
    'Lebensmittel',
    'Wohnen',
    'Energie',
    'Mobilität',
    'Gastronomie',
    'Freizeit',
    'Gesundheit',
    'Finanzen',
    'Steuern',
    'Abfall',
    'Inventar',
    'Sonstiges',
];

export const metadata = { title: 'Dokumente' };

export default async function DocumentsPage(props: {
    searchParams: Promise<{ q?: string; category?: string; status?: string; open?: string }>;
}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const searchParams = await props.searchParams;
    const query = searchParams?.q || '';
    const category = searchParams?.category || 'all';
    const statusFilter = searchParams?.status || 'all';
    const openDocId = searchParams?.open;

    const allDocuments = await getDocuments(session.user.id);

    let filteredDocs = query ? await searchDocuments(session.user.id, query) : allDocuments;

    if (category !== 'all') {
        filteredDocs = filteredDocs.filter(doc => doc.category.toLowerCase() === category.toLowerCase());
    }

    if (statusFilter !== 'all') {
        filteredDocs = filteredDocs.filter(doc => doc.status === statusFilter);
    }

    const buildFilterHref = (nextCat: string, nextStatus: string = statusFilter, nextQuery: string = query) => {
        const params = new URLSearchParams();
        if (nextCat && nextCat !== 'all') params.set('category', nextCat);
        if (nextStatus && nextStatus !== 'all') params.set('status', nextStatus);
        if (nextQuery) params.set('q', nextQuery);
        const qs = params.toString();
        return `/dashboard/documents${qs ? `?${qs}` : ''}`;
    };

    return (
        <div className="flex flex-col min-h-screen bg-[#09090b] text-zinc-100 pb-24">
            {/* Sticky Header with Search & Filter */}
            <div className="sticky top-0 z-20 bg-zinc-950/85 backdrop-blur-xl border-b border-white/5 py-4 px-4 lg:px-8">
                <div className="max-w-7xl mx-auto space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight text-white">Dokumente & Archiv</h1>
                            <p className="text-xs text-zinc-500 mt-0.5">
                                {filteredDocs.length} von {allDocuments.length} Dokumenten angezeigt
                                {query && ` • Suche nach "${query}"`}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <form action="/dashboard/documents" method="GET" className="relative group flex-1 sm:flex-initial">
                                <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-indigo-400 transition-colors" />
                                <input
                                    name="q"
                                    defaultValue={query}
                                    type="text"
                                    placeholder="Titel, Artikel, Betrag, Arzt..."
                                    className="w-full sm:w-72 pl-10 pr-8 py-2 bg-zinc-900 border border-white/10 rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-zinc-400"
                                />
                                {category !== 'all' && <input type="hidden" name="category" value={category} />}
                                {statusFilter !== 'all' && <input type="hidden" name="status" value={statusFilter} />}
                                {query && (
                                    <Link
                                        href={buildFilterHref(category, statusFilter, '')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                                        title="Suche zurücksetzen"
                                    >
                                        <X className="w-4 h-4" />
                                    </Link>
                                )}
                            </form>

                            {/* Payment Status Filter */}
                            <div className="flex items-center gap-1 bg-zinc-900/70 p-1 rounded-xl border border-white/5">
                                {[
                                    { id: 'all', label: 'Alle Status' },
                                    { id: 'pending', label: 'Offen' },
                                    { id: 'paid', label: 'Bezahlt' },
                                ].map(st => (
                                    <Link
                                        key={st.id}
                                        href={buildFilterHref(category, st.id, query)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                                            statusFilter === st.id
                                                ? 'bg-indigo-500 text-white'
                                                : 'text-zinc-500 hover:text-zinc-200'
                                        }`}
                                    >
                                        {st.label}
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Category Filter Bar */}
                    <div className="flex items-center gap-1.5 bg-zinc-900/50 p-1.5 rounded-2xl border border-white/5 overflow-x-auto no-scrollbar">
                        {FILTER_CATEGORIES.map(cat => (
                            <Link
                                key={cat}
                                href={buildFilterHref(cat, statusFilter, query)}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold tracking-wide transition-all whitespace-nowrap ${
                                    category.toLowerCase() === cat.toLowerCase()
                                        ? 'bg-white text-zinc-950 shadow-sm'
                                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                                }`}
                            >
                                {cat === 'all' ? 'Alle Kategorien' : cat}
                            </Link>
                        ))}
                    </div>
                </div>
            </div>

            <div className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full space-y-10">
                {/* Upload Area */}
                <div className="bg-zinc-900/30 border border-dashed border-white/10 rounded-3xl p-4 sm:p-6 hover:border-white/20 transition-colors">
                    <FileUploader />
                </div>

                {/* Warranties Snapshot */}
                <section>
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <div className="w-1.5 h-4 bg-amber-500 rounded-full"></div>
                            <h3 className="font-bold text-lg text-zinc-200">Garantie-Radar</h3>
                        </div>
                        <Link
                            href="/dashboard/categories/Garantien"
                            className="text-xs font-bold text-zinc-400 hover:text-white transition-colors"
                        >
                            Alle Garantien →
                        </Link>
                    </div>
                    <WarrantyList documents={allDocuments} />
                </section>

                {/* Main List */}
                <section className="space-y-6">
                    <div className="flex items-center justify-between border-b border-white/5 pb-4">
                        <h3 className="font-bold text-zinc-400 text-xs uppercase tracking-widest flex items-center gap-2">
                            <SlidersHorizontal className="w-4 h-4" />
                            Dokumenten-Archiv ({filteredDocs.length})
                        </h3>
                        {(category !== 'all' || statusFilter !== 'all' || query) && (
                            <Link
                                href="/dashboard/documents"
                                className="text-xs font-bold text-indigo-400 hover:text-indigo-300"
                            >
                                Alle Filter zurücksetzen
                            </Link>
                        )}
                    </div>
                    <DocumentList documents={filteredDocs} openDocumentId={openDocId} />
                </section>
            </div>
        </div>
    );
}
