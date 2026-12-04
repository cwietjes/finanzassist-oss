'use client';

import React from 'react';
import { Document } from '../lib/document-model';
import { ShieldCheck, DownloadIcon, AlertTriangleIcon, FileTextIcon } from 'lucide-react';
import { generateIcsContent } from '../lib/calendar';
import { useHydrated } from './useHydrated';

interface WarrantyListProps {
    documents: Document[];
}

export default function WarrantyList({ documents }: WarrantyListProps) {
    const isClient = useHydrated();

    const now = new Date();
    const warrantyDocs = documents
        .filter(doc => doc.warrantyEndDate && new Date(doc.warrantyEndDate) > now)
        .sort((a, b) => new Date(a.warrantyEndDate!).getTime() - new Date(b.warrantyEndDate!).getTime());

    const ninetyDaysFromNow = new Date(now.getTime() + 90 * 86400000);
    const expiringSoon = warrantyDocs.filter(doc => new Date(doc.warrantyEndDate!) <= ninetyDaysFromNow);

    // Foto oder PDF vorhanden (nicht der Platzhalter)
    const hasCopy = (doc: Document) => Boolean(doc.fileUrl) && !doc.fileUrl.includes('placeholder-receipt');

    const handleDownloadIcs = (doc: Document) => {
        const content = generateIcsContent(
            `Garantie: ${doc.title}`,
            doc.warrantyEndDate!,
            `Garantie läuft ab für ${doc.title}. Beleg ID: ${doc.internalId || doc.id}`
        );

        const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `warranty-${doc.id}.ics`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (warrantyDocs.length === 0) return null;

    return (
        <div className="bg-zinc-900 rounded-2xl border border-white/10 overflow-hidden">
            <div className="p-5 border-b border-white/5 bg-zinc-950/40 flex items-center justify-between">
                <h3 className="font-bold text-zinc-100 flex items-center gap-2.5 text-sm">
                    <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                        <ShieldCheck className="w-4 h-4" />
                    </div>
                    Aktive Herstellergarantien ({warrantyDocs.length})
                </h3>
                {expiringSoon.length > 0 && (
                    <span className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5">
                        <AlertTriangleIcon className="w-3.5 h-3.5" />
                        {expiringSoon.length} läuft in &lt;90 Tagen ab
                    </span>
                )}
            </div>

            <div className="divide-y divide-white/5">
                {warrantyDocs.slice(0, 5).map(doc => {
                    const expiryDate = new Date(doc.warrantyEndDate!);
                    const daysLeft = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
                    const isExpiringSoon = daysLeft <= 90;

                    return (
                        <div key={doc.id} className="p-4 px-5 flex items-center justify-between hover:bg-white/5 transition-colors">
                            <div className="flex-1 min-w-0 pr-4">
                                <div className="flex items-center gap-2">
                                    <h4 className="text-sm font-bold text-zinc-100 truncate">{doc.title}</h4>
                                    <span className="text-xs font-mono text-zinc-500">{doc.amount.toFixed(2)} {doc.currency}</span>
                                </div>
                                <p className="text-xs text-zinc-500 mt-0.5">
                                    Gültig bis:{' '}
                                    <span className={isExpiringSoon ? 'text-amber-400 font-bold' : 'text-zinc-300 font-medium'}>
                                        {isClient ? expiryDate.toLocaleDateString('de-DE') : '...'}
                                    </span>{' '}
                                    <span className="text-zinc-400">({daysLeft} Tage verbleibend)</span>
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                {hasCopy(doc) ? (
                                    <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 text-xs font-bold border border-indigo-500/20" title="Digitale Kopie des Belegs öffnen">
                                        <FileTextIcon className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Beleg öffnen</span>
                                    </a>
                                ) : (
                                    <span className="text-xs text-zinc-600 px-2" title="Für diesen Eintrag ist keine Beleg-Datei hinterlegt">kein Foto</span>
                                )}
                                <button
                                onClick={() => handleDownloadIcs(doc)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-bold transition-colors border border-white/5"
                                title="Erinnerung in Kalender speichern (.ics)"
                            >
                                <DownloadIcon className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Kalender (.ics)</span>
                            </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
