'use client';

import React, { useState, useMemo } from 'react';
import { Document } from '../lib/document-model';
import InteractiveDocumentCard from './InteractiveDocumentCard';
import {
    FileQuestion,
    ArrowUpDown,
    Layers,
    Trash2,
    CheckSquare,
    Square,
    Search,
    BellRing,
    AlertTriangle,
    CheckCircle2,
    Loader2,
    RefreshCw,
    X
} from 'lucide-react';
import { mergeDocumentsAction, bulkDeleteDocumentsAction, bulkRescanDocumentsAction } from '../lib/actions';
import { useRouter } from 'next/navigation';
import { useAiModelName } from './AiModelContext';

interface DocumentListProps {
    documents: Document[];
    openDocumentId?: string;
}

type SortOption =
    | 'date_desc'
    | 'date_asc'
    | 'created_desc'
    | 'created_asc'
    | 'amount_desc'
    | 'amount_asc'
    | 'merchant_asc'
    | 'merchant_desc'
    | 'status_priority'
    | 'status_paid';

type QuickFilter = 'all' | 'overdue' | 'pending' | 'paid' | 'duplicates' | 'merged';

const STATUS_WEIGHT: Record<string, number> = {
    overdue: 0,
    pending: 1,
    paid: 2,
};

export default function DocumentList({ documents, openDocumentId }: DocumentListProps) {
    const aiModel = useAiModelName();
    const [sortBy, setSortBy] = useState<SortOption>('date_desc');
    const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
    const [ocrQuery, setOcrQuery] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [isMerging, setIsMerging] = useState(false);
    const [isRescanningBulk, setIsRescanningBulk] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [actionFeedback, setActionFeedback] = useState<{
        type: 'success' | 'info' | 'warning';
        text: string;
    } | null>(null);
    const [mergedOpenDocId, setMergedOpenDocId] = useState<string | undefined>(openDocumentId);

    const router = useRouter();

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    };

    // Counts for Ampelsystem & Duplicate Badges
    const counts = useMemo(() => {
        let overdue = 0;
        let pending = 0;
        let paid = 0;
        let duplicates = 0;
        let merged = 0;

        documents.forEach(d => {
            if (d.status === 'overdue') overdue++;
            else if (d.status === 'pending') pending++;
            else if (d.status === 'paid') paid++;

            if (d.isPossibleDuplicate) duplicates++;
            const pageCount = (d.rawTextLabels || []).filter(l => l.startsWith('page:')).length;
            if (
                pageCount > 1 ||
                (d.ocrSearchTags || []).some(
                    t => t.includes('Mehrseitig') || t.includes('Merge') || t.includes('Zusammengefügt')
                )
            ) {
                merged++;
            }
        });

        return { overdue, pending, paid, duplicates, merged };
    }, [documents]);

    // Filter + Sort Pipeline
    const processedDocs = useMemo(() => {
        let list = [...documents];

        // 1. Quick Filter (Ampel, Duplikate, Merged)
        if (quickFilter === 'overdue') {
            list = list.filter(d => d.status === 'overdue');
        } else if (quickFilter === 'pending') {
            list = list.filter(d => d.status === 'pending' || d.status === 'overdue');
        } else if (quickFilter === 'paid') {
            list = list.filter(d => d.status === 'paid');
        } else if (quickFilter === 'duplicates') {
            list = list.filter(d => d.isPossibleDuplicate);
        } else if (quickFilter === 'merged') {
            list = list.filter(d => {
                const pageCount = (d.rawTextLabels || []).filter(l => l.startsWith('page:')).length;
                return (
                    pageCount > 1 ||
                    (d.ocrSearchTags || []).some(
                        t => t.includes('Mehrseitig') || t.includes('Merge') || t.includes('Zusammengefügt')
                    )
                );
            });
        }

        // 2. OCR Full-Text & Line-Item Live Filter
        if (ocrQuery.trim()) {
            const terms = ocrQuery.toLowerCase().trim().split(/\s+/);
            list = list.filter(doc => {
                const haystack = [
                    doc.title,
                    doc.category,
                    doc.internalId || '',
                    doc.ocrText || '',
                    doc.aiSummary || '',
                    doc.amount.toFixed(2),
                    ...(doc.ocrSearchTags || []),
                    ...(doc.rawTextLabels || []),
                    ...(doc.lineItems || []).map(li => `${li.productName} ${li.brandName || ''}`),
                ]
                    .join(' ')
                    .toLowerCase();

                return terms.every(t => haystack.includes(t));
            });
        }

        // 3. Flexible Sorting
        list.sort((a, b) => {
            switch (sortBy) {
                case 'date_desc':
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
                case 'date_asc':
                    return new Date(a.date).getTime() - new Date(b.date).getTime();
                case 'created_desc':
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                case 'created_asc':
                    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                case 'amount_desc':
                    return (b.amount || 0) - (a.amount || 0);
                case 'amount_asc':
                    return (a.amount || 0) - (b.amount || 0);
                case 'merchant_asc':
                    return (a.title || '').localeCompare(b.title || '', 'de');
                case 'merchant_desc':
                    return (b.title || '').localeCompare(a.title || '', 'de');
                case 'status_priority': {
                    const diff = (STATUS_WEIGHT[a.status] ?? 1) - (STATUS_WEIGHT[b.status] ?? 1);
                    if (diff !== 0) return diff;
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
                }
                case 'status_paid': {
                    const diff = (STATUS_WEIGHT[b.status] ?? 1) - (STATUS_WEIGHT[a.status] ?? 1);
                    if (diff !== 0) return diff;
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
                }
                default:
                    return 0;
            }
        });

        return list;
    }, [documents, quickFilter, ocrQuery, sortBy]);

    const handleMergeSelected = async () => {
        if (selectedIds.length < 2) return;
        setIsMerging(true);
        setActionFeedback(null);

        try {
            const res = await mergeDocumentsAction(selectedIds);
            if (res.success && res.document) {
                setActionFeedback({
                    type: 'success',
                    text: `🔗 ${selectedIds.length} Belege erfolgreich zu „${res.document.title}“ (${res.document.amount.toFixed(
                        2
                    )} €) zusammengefügt!`,
                });
                setSelectedIds([]);
                setMergedOpenDocId(res.document.id);
                router.refresh();
            } else {
                setActionFeedback({
                    type: 'warning',
                    text: res.error || 'Zusammenfügen fehlgeschlagen.',
                });
            }
        } finally {
            setIsMerging(false);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedIds.length === 0) return;
        setIsDeleting(true);
        await bulkDeleteDocumentsAction(selectedIds);
        setIsDeleting(false);
        setActionFeedback({
            type: 'info',
            text: `${selectedIds.length} ausgewählte Dokumente gelöscht.`,
        });
        setSelectedIds([]);
        router.refresh();
    };

    const handleBulkRescan = async () => {
        if (selectedIds.length === 0) return;
        setIsRescanningBulk(true);
        setActionFeedback(null);
        const res = await bulkRescanDocumentsAction(selectedIds);
        setIsRescanningBulk(false);
        setActionFeedback({
            type: res.success ? 'success' : 'warning',
            text: res.success
                ? `🔄 ${res.count} Beleg(e) erfolgreich per KI (${aiModel}) neu gescannt!`
                : 'Erneutes Scannen konnte nicht durchgeführt werden.',
        });
        setSelectedIds([]);
        router.refresh();
    };

    const handleSendReminder = async () => {
        const unpaidDocs = documents.filter(d => d.status === 'overdue' || d.status === 'pending');
        const unpaidSum = unpaidDocs.reduce((sum, d) => sum + (d.amount || 0), 0);

        if (unpaidDocs.length === 0) {
            setActionFeedback({
                type: 'success',
                text: '🟢 Alles bezahlt! Du hast aktuell keine offenen oder überfälligen Rechnungen.',
            });
            return;
        }

        const msg = `${unpaidDocs.length} offene/überfällige Rechnung(en) über insgesamt ${unpaidSum.toFixed(
            2
        )} € (${unpaidDocs
            .slice(0, 3)
            .map(d => d.title)
            .join(', ')})`;

        if (typeof window !== 'undefined' && 'Notification' in window) {
            if (Notification.permission === 'granted') {
                new Notification('Fälligkeiten', { body: msg });
            } else if (Notification.permission !== 'denied') {
                const perm = await Notification.requestPermission();
                if (perm === 'granted') {
                    new Notification('Fälligkeiten', { body: msg });
                }
            }
        }

        setQuickFilter('pending');
        setSortBy('status_priority');
        setActionFeedback({
            type: 'warning',
            text: `🔔 Fälligkeits-Alarm: ${msg}`,
        });
    };

    const selectedSum = useMemo(() => {
        return documents
            .filter(d => selectedIds.includes(d.id))
            .reduce((sum, d) => sum + (d.amount || 0), 0);
    }, [documents, selectedIds]);

    return (
        <div className="space-y-6">
            {/* Control Bar: OCR Fulltext Filter, Sort Dropdown, Ampel Filters & Multi-Select */}
            <div className="bg-zinc-900 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Instant OCR Full-Text Search Input */}
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                        <input
                            type="text"
                            aria-label="OCR-Volltextsuche"
                            value={ocrQuery}
                            onChange={e => setOcrQuery(e.target.value)}
                            placeholder="OCR-Volltextsuche (Artikelnamen, Rechnungsnr., Händler, Tags)..."
                            className="w-full pl-10 pr-8 py-2.5 bg-zinc-950 border border-white/10 rounded-xl text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
                        />
                        {ocrQuery && (
                            <button
                                type="button"
                                onClick={() => setOcrQuery('')}
                                aria-label="Suche zurücksetzen"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>

                    {/* Flexible Sort Selector */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-2 bg-zinc-950 border border-white/10 rounded-xl px-3 py-2">
                            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                                Sortierung:
                            </span>
                            <select
                                aria-label="Sortierung"
                                value={sortBy}
                                onChange={e => setSortBy(e.target.value as SortOption)}
                                className="bg-transparent text-xs font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded cursor-pointer pr-1"
                            >
                                <option value="date_desc" className="bg-zinc-900 text-white">
                                    Rechnungsdatum (Neueste zuerst)
                                </option>
                                <option value="date_asc" className="bg-zinc-900 text-white">
                                    Rechnungsdatum (Älteste zuerst)
                                </option>
                                <option value="created_desc" className="bg-zinc-900 text-white">
                                    Hochladedatum (Zuletzt hochgeladen)
                                </option>
                                <option value="created_asc" className="bg-zinc-900 text-white">
                                    Hochladedatum (Zuerst hochgeladen)
                                </option>
                                <option value="amount_desc" className="bg-zinc-900 text-white">
                                    Betrag (Absteigend: Hoch → Niedrig)
                                </option>
                                <option value="amount_asc" className="bg-zinc-900 text-white">
                                    Betrag (Aufsteigend: Niedrig → Hoch)
                                </option>
                                <option value="merchant_asc" className="bg-zinc-900 text-white">
                                    Händlername (A – Z)
                                </option>
                                <option value="merchant_desc" className="bg-zinc-900 text-white">
                                    Händlername (Z – A)
                                </option>
                                <option value="status_priority" className="bg-zinc-900 text-white">
                                    Bezahlstatus (Überfällig → Offen → Bezahlt)
                                </option>
                                <option value="status_paid" className="bg-zinc-900 text-white">
                                    Bezahlstatus (Bezahlt → Offen → Überfällig)
                                </option>
                            </select>
                        </div>

                        {/* Reminder Button for Due-Date Tracker */}
                        <button
                            type="button"
                            onClick={handleSendReminder}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors cursor-pointer"
                            title="Push-Erinnerung & Filter für noch offene/überfällige Rechnungen"
                        >
                            <BellRing className="w-3.5 h-3.5" />
                            <span>Fälligkeits-Check</span>
                        </button>
                    </div>
                </div>

                {/* Second Row: Ampel Filter Pills & Select All for Merging */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/5">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        <button
                            type="button"
                            onClick={() => setQuickFilter('all')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                quickFilter === 'all'
                                    ? 'bg-white text-zinc-950'
                                    : 'bg-zinc-950 text-zinc-400 hover:text-white border border-white/5'
                            }`}
                        >
                            Alle ({documents.length})
                        </button>

                        <button
                            type="button"
                            onClick={() => setQuickFilter('overdue')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                quickFilter === 'overdue'
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-rose-500/10 text-rose-300 border border-rose-500/20 hover:bg-rose-500/20'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-rose-400" />
                            Überfällig ({counts.overdue})
                        </button>

                        <button
                            type="button"
                            onClick={() => setQuickFilter('pending')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                quickFilter === 'pending'
                                    ? 'bg-amber-500 text-zinc-950'
                                    : 'bg-amber-500/10 text-amber-300 border border-amber-500/20 hover:bg-amber-500/20'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-amber-400" />
                            Offen ({counts.pending + counts.overdue})
                        </button>

                        <button
                            type="button"
                            onClick={() => setQuickFilter('paid')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                quickFilter === 'paid'
                                    ? 'bg-emerald-500 text-zinc-950'
                                    : 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-emerald-400" />
                            Bezahlt ({counts.paid})
                        </button>

                        {counts.duplicates > 0 && (
                            <button
                                type="button"
                                onClick={() => setQuickFilter('duplicates')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                    quickFilter === 'duplicates'
                                        ? 'bg-amber-400 text-zinc-950'
                                        : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                                }`}
                            >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Duplikate ({counts.duplicates})
                            </button>
                        )}

                        {counts.merged > 0 && (
                            <button
                                type="button"
                                onClick={() => setQuickFilter('merged')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                    quickFilter === 'merged'
                                        ? 'bg-purple-500 text-white'
                                        : 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                                }`}
                            >
                                <Layers className="w-3.5 h-3.5" />
                                Mehrseitig ({counts.merged})
                            </button>
                        )}
                    </div>

                    {/* Multi-Select Helper for Manual Merging */}
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                if (selectedIds.length === processedDocs.length) {
                                    setSelectedIds([]);
                                } else {
                                    setSelectedIds(processedDocs.map(d => d.id));
                                }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-white/10 text-xs font-bold text-zinc-300 transition-colors cursor-pointer"
                        >
                            {selectedIds.length > 0 && selectedIds.length === processedDocs.length ? (
                                <>
                                    <CheckSquare className="w-3.5 h-3.5 text-indigo-400" />
                                    Auswahl aufheben
                                </>
                            ) : (
                                <>
                                    <Square className="w-3.5 h-3.5 text-zinc-400" />
                                    Belege zum Zusammenfügen markieren
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Feedback Banner */}
                {actionFeedback && (
                    <div
                        className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
                            actionFeedback.type === 'success'
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                                : actionFeedback.type === 'warning'
                                ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                                : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-200'
                        }`}
                    >
                        <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{actionFeedback.text}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setActionFeedback(null)}
                            aria-label="Meldung schließen"
                            className="text-zinc-400 hover:text-white"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}
            </div>

            {/* Sticky Manual Merge Action Bar when documents are selected */}
            {selectedIds.length > 0 && (
                <div className="sticky top-20 z-30 p-4 rounded-2xl bg-indigo-950/95 border border-indigo-500/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center text-indigo-200 font-black">
                            {selectedIds.length}
                        </div>
                        <div>
                            <div className="text-sm font-black text-white">
                                {selectedIds.length}{' '}
                                {selectedIds.length === 1 ? 'Beleg ausgewählt' : 'Belege zum Zusammenfügen ausgewählt'}
                            </div>
                            <div className="text-xs text-indigo-200/80">
                                {selectedIds.length < 2
                                    ? 'Wähle mindestens noch 1 weiteren Beleg per Checkbox aus, um sie zu einem mehrseitigen Beleg zu verschmelzen.'
                                    : `Kombinierte Summe: ${selectedSum.toFixed(
                                          2
                                      )} € • Einzelposten, OCR-Text & Fotos werden automatisch zusammengefügt.`}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            onClick={handleMergeSelected}
                            disabled={selectedIds.length < 2 || isMerging}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
                        >
                            {isMerging ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Füge zusammen...
                                </>
                            ) : (
                                <>
                                    <Layers className="w-4 h-4" />
                                    Zusammenfügen ({selectedIds.length})
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={handleBulkRescan}
                            disabled={isRescanningBulk || isMerging}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold text-xs transition-all cursor-pointer disabled:opacity-40"
                            title={`Ausgewählte Belege erneut per KI (${aiModel}) scannen`}
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRescanningBulk ? 'animate-spin' : ''}`} />
                            {isRescanningBulk ? 'KI scannt...' : `Erneut scannen (${selectedIds.length})`}
                        </button>

                        <button
                            type="button"
                            onClick={handleBulkDelete}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-bold text-xs transition-colors cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Löschen
                        </button>

                        <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 font-bold text-xs transition-colors cursor-pointer"
                        >
                            Abbrechen
                        </button>
                    </div>
                </div>
            )}

            {/* Document Cards Grid */}
            {processedDocs.length === 0 ? (
                <div className="p-12 text-center text-zinc-400 border border-dashed border-white/10 rounded-3xl bg-zinc-900/30 flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-500">
                        <FileQuestion className="w-6 h-6" />
                    </div>
                    <div className="font-bold text-zinc-200 text-sm">Keine passenden Dokumente gefunden</div>
                    <p className="text-xs text-zinc-400 max-w-sm">
                        Lade oben einen Beleg hoch oder setze den Such- bzw. Ampelfilter zurück.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {processedDocs.map((doc, index) => (
                        <InteractiveDocumentCard
                            key={doc.id}
                            doc={doc}
                            index={index}
                            defaultOpen={mergedOpenDocId === doc.id}
                            isSelected={selectedIds.includes(doc.id)}
                            onToggleSelect={toggleSelect}
                            highlightTerm={ocrQuery}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
