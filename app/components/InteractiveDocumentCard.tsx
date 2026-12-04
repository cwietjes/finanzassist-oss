'use client';

import React, { useState, useRef } from 'react';
import { Document } from '../lib/document-model';
import {
    FileText,
    ShoppingCart,
    Car,
    Utensils,
    Home,
    Ghost,
    Wallet,
    Stethoscope,
    Trash2,
    Zap,
    Calendar,
    AlertTriangle,
    ShieldCheck,
    Repeat,
    Eye,
    Layers,
    CopyCheck,
    Check,
    RefreshCw,
    Scissors,
  Image as ImageIcon,
  ImagePlus,
} from 'lucide-react';
import DigitalReceiptModal from './DigitalReceiptModal';
import { togglePaymentStatus, dismissDuplicateAction, rescanDocumentAction, cropAndSplitDocumentAction } from '../lib/actions';
import { useRouter } from 'next/navigation';
import { useAiModelName } from './AiModelContext';
import { useHydrated } from './useHydrated';

interface InteractiveDocumentCardProps {
    doc: Document;
    index: number;
    defaultOpen?: boolean;
    isSelected?: boolean;
    onToggleSelect?: (id: string) => void;
    highlightTerm?: string;
}

const downloadIcs = (title: string, dateStr: string) => {
    const date = new Date(dateStr);
    const endDate = new Date(date.getTime() + 60 * 60 * 1000);
    const formatDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
SUMMARY:${title}
DTSTART:${formatDate(date)}
DTEND:${formatDate(endDate)}
DESCRIPTION:Erstellt von FinanzAssist
END:VEVENT
END:VCALENDAR`;

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', `${title.replace(/\s+/g, '_')}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

const getCategoryConfig = (cat: string) => {
    switch (cat.toLowerCase()) {
        case 'lebensmittel':
        case 'einkäufe':
            return { icon: ShoppingCart, color: 'text-emerald-400', bg: 'bg-emerald-400/10', border: 'border-emerald-400/20' };
        case 'mobilität':
            return { icon: Car, color: 'text-blue-400', bg: 'bg-blue-400/10', border: 'border-blue-400/20' };
        case 'gastronomie':
            return { icon: Utensils, color: 'text-amber-400', bg: 'bg-amber-400/10', border: 'border-amber-400/20' };
        case 'wohnen':
            return { icon: Home, color: 'text-purple-400', bg: 'bg-purple-400/10', border: 'border-purple-400/20' };
        case 'freizeit':
            return { icon: Ghost, color: 'text-pink-400', bg: 'bg-pink-400/10', border: 'border-pink-400/20' };
        case 'finanzen':
            return { icon: Wallet, color: 'text-indigo-400', bg: 'bg-indigo-400/10', border: 'border-indigo-400/20' };
        case 'steuern':
            return { icon: FileText, color: 'text-orange-400', bg: 'bg-orange-400/10', border: 'border-orange-400/20' };
        case 'gesundheit':
            return { icon: Stethoscope, color: 'text-rose-400', bg: 'bg-rose-400/10', border: 'border-rose-400/20' };
        case 'abfall':
            return { icon: Trash2, color: 'text-lime-400', bg: 'bg-lime-400/10', border: 'border-lime-400/20' };
        case 'energie':
            return { icon: Zap, color: 'text-yellow-400', bg: 'bg-yellow-400/10', border: 'border-yellow-400/20' };
        case 'inventar':
            return { icon: Home, color: 'text-cyan-400', bg: 'bg-cyan-400/10', border: 'border-cyan-400/20' };
        default:
            return { icon: FileText, color: 'text-zinc-400', bg: 'bg-zinc-500/10', border: 'border-zinc-500/20' };
    }
};

export default function InteractiveDocumentCard({
    doc,
    index,
    defaultOpen = false,
    isSelected = false,
    onToggleSelect,
    highlightTerm = '',
}: InteractiveDocumentCardProps) {
    const aiModel = useAiModelName();
    // Zeitpunkt einmal pro Anzeige festhalten (reine Render-Funktion, kein Date.now() im Render)
    const [nowMs] = useState(() => Date.now());
    const isMounted = useHydrated();
    const [isModalOpen, setIsModalOpen] = useState(defaultOpen);
    const [isTogglingStatus, setIsTogglingStatus] = useState(false);
    const [isDismissingDup, setIsDismissingDup] = useState(false);
    const [isRescanning, setIsRescanning] = useState(false);
    const [isCropping, setIsCropping] = useState(false);
    const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const hasPhoto = Boolean(doc.fileUrl) && !doc.fileUrl.includes('placeholder-receipt');

    const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setIsUploadingPhoto(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await fetch(`/api/documents/${doc.id}/photo`, { method: 'POST', body: fd });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) alert(data.error || 'Foto konnte nicht gespeichert werden.');
            router.refresh();
        } catch {
            alert('Foto konnte nicht gespeichert werden.');
        } finally {
            setIsUploadingPhoto(false);
        }
    };
    const router = useRouter();

    const config = getCategoryConfig(doc.category);
    const Icon = config.icon;

    // defaultOpen wechselt auf true (z. B. Link auf einen Beleg) → Dialog öffnen
    const [lastDefaultOpen, setLastDefaultOpen] = useState(defaultOpen);
    if (lastDefaultOpen !== defaultOpen) {
        setLastDefaultOpen(defaultOpen);
        if (defaultOpen) setIsModalOpen(true);
    }

    const handleStatusToggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        setIsTogglingStatus(true);
        await togglePaymentStatus(doc.id);
        setIsTogglingStatus(false);
        router.refresh();
    };

    const handleDismissDuplicate = async (e: React.MouseEvent) => {
        e.stopPropagation();
        setIsDismissingDup(true);
        await dismissDuplicateAction(doc.id);
        setIsDismissingDup(false);
        router.refresh();
    };

    const handleRescanCard = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isRescanning) return;
        setIsRescanning(true);
        await rescanDocumentAction(doc.id);
        setIsRescanning(false);
        router.refresh();
    };

    const handleCropCard = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isCropping) return;
        setIsCropping(true);
        await cropAndSplitDocumentAction(doc.id);
        setIsCropping(false);
        router.refresh();
    };

    const needsOcrRescan =
        !doc.fileUrl?.includes('placeholder-receipt') &&
        ((doc.amount === 0 && !doc.healthData && !doc.disposalData && !doc.meterReading) ||
            /nicht verfügbar|nicht erreichbar|manuelle prüfung|api_key_invalid|offline-modus/i.test(
                doc.aiSummary || ''
            ));

    // Multi-page count detection
    const pageCount = (doc.rawTextLabels || []).filter(l => l.startsWith('page:')).length;
    const isMerged =
        pageCount > 1 ||
        (doc.ocrSearchTags || []).some(t => t.includes('Mehrseitig') || t.includes('Merge') || t.includes('Zusammengefügt'));

    // Due Date Countdown for Ampelsystem
    let dueBadgeText = '';
    if (isMounted && doc.dueDate && doc.status !== 'paid') {
        const diffDays = Math.ceil((new Date(doc.dueDate).getTime() - nowMs) / (1000 * 3600 * 24));
        if (diffDays < 0) {
            dueBadgeText = `${Math.abs(diffDays)} T. überfällig`;
        } else if (diffDays === 0) {
            dueBadgeText = 'Heute fällig';
        } else {
            dueBadgeText = `Fällig in ${diffDays} T.`;
        }
    }

    // OCR Match snippet if user searched for a term inside OCR text or line items
    let ocrSnippet = '';
    if (highlightTerm && highlightTerm.trim().length >= 2) {
        const term = highlightTerm.toLowerCase();
        const matchedItem = (doc.lineItems || []).find(li => li.productName.toLowerCase().includes(term));
        if (matchedItem) {
            ocrSnippet = `Gefunden in Artikel: "${matchedItem.productName}" (${matchedItem.amount.toFixed(2)} €)`;
        } else if (doc.ocrText && doc.ocrText.toLowerCase().includes(term)) {
            const idx = doc.ocrText.toLowerCase().indexOf(term);
            const start = Math.max(0, idx - 20);
            const end = Math.min(doc.ocrText.length, idx + term.length + 35);
            ocrSnippet = `OCR-Treffer: "...${doc.ocrText.slice(start, end).replace(/\s+/g, ' ')}..."`;
        }
    }

    return (
        <>
            <div
                onClick={() => setIsModalOpen(true)}
                className="relative group cursor-pointer"
                style={{ animationDelay: `${index * 30}ms` }}
            >
                <div
                    className={`relative z-10 p-5 rounded-2xl border transition-all duration-200 ${
                        isSelected
                            ? 'bg-indigo-950/30 border-indigo-500 ring-1 ring-indigo-500/50'
                            : doc.isPossibleDuplicate
                            ? 'bg-zinc-900/70 border-amber-500/40 hover:border-amber-400/60'
                            : doc.status === 'overdue'
                            ? 'bg-zinc-900/70 border-rose-500/35 hover:border-rose-500/60'
                            : 'bg-zinc-900/50 border-white/5 hover:bg-zinc-900 hover:border-white/15'
                    }`}
                >
                    {/* Duplicate Warning Banner */}
                    {doc.isPossibleDuplicate && (
                        <div className="mb-3 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[11px] font-bold text-amber-300">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>Duplikat-Verdacht (Händler, Betrag & Datum gleich)</span>
                            </div>
                            <button
                                type="button"
                                onClick={handleDismissDuplicate}
                                disabled={isDismissingDup}
                                className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-xs font-bold text-amber-200 shrink-0 transition-colors"
                                title="Warnung bestätigen / ausblenden"
                            >
                                <CopyCheck className="w-3 h-3 inline mr-1" />
                                Behalten
                            </button>
                        </div>
                    )}

                    {/* OCR Failed / Incomplete Banner with 1-Click Rescan */}
                    {needsOcrRescan && (
                        <div className="mb-3 px-3 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/35 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[11px] font-bold text-indigo-200 truncate">
                                <RefreshCw className={`w-3.5 h-3.5 text-indigo-400 shrink-0 ${isRescanning ? 'animate-spin' : ''}`} />
                                <span className="truncate">
                                    {isRescanning ? `${aiModel} analysiert Beleg...` : 'OCR unvollständig – Neu mit lokaler KI scannen?'}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={handleRescanCard}
                                disabled={isRescanning}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                {isRescanning ? 'Scannt...' : 'Jetzt scannen'}
                            </button>
                        </div>
                    )}

                    <div className="flex justify-between items-start gap-3.5">
                        {/* Selection Checkbox + Category Icon */}
                        <div className="flex items-center gap-2.5 shrink-0">
                            {onToggleSelect && (
                                <button
                                    type="button"
                                    onClick={e => {
                                        e.stopPropagation();
                                        onToggleSelect(doc.id);
                                    }}
                                    title="Für Zusammenfügen (Merge) oder Massenaktion auswählen"
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                                        isSelected
                                            ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm shadow-indigo-500/30'
                                            : 'bg-zinc-950/80 border-white/20 text-transparent hover:border-indigo-400'
                                    }`}
                                >
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </button>
                            )}

                            <div
                                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${config.bg} ${config.color} border ${config.border}`}
                            >
                                <Icon className="w-5 h-5" />
                            </div>
                        </div>

                        {/* Main Info */}
                        <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start gap-2">
                                <h4 className="font-bold text-zinc-100 truncate group-hover:text-white transition-colors">
                                    {doc.title}
                                </h4>
                                <span className="font-mono text-zinc-100 font-black whitespace-nowrap">
                                    {doc.amount > 0 ? `${doc.amount.toFixed(2)} ${doc.currency}` : 'Termin / Info'}
                                </span>
                            </div>

                            {/* Subline: Date, Category & Traffic Light Payment Status Pill */}
                            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-zinc-400">
                                <span>{isMounted ? new Date(doc.date).toLocaleDateString('de-DE') : '...'}</span>
                                <span>•</span>
                                <span className="text-zinc-300 font-medium">{doc.category}</span>

                                {/* Traffic-Light (Ampel) Payment Status Pill */}
                                <button
                                    type="button"
                                    onClick={handleStatusToggle}
                                    disabled={isTogglingStatus}
                                    title="Klicken, um Zahlungsstatus umzuschalten (Ampelsystem)"
                                    className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors ${
                                        doc.status === 'paid'
                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                                            : doc.status === 'overdue'
                                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30 animate-pulse'
                                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                                    }`}
                                >
                                    <span
                                        className={`w-2 h-2 rounded-full ${
                                            doc.status === 'paid'
                                                ? 'bg-emerald-400'
                                                : doc.status === 'overdue'
                                                ? 'bg-rose-400'
                                                : 'bg-amber-400'
                                        }`}
                                    />
                                    {doc.status === 'paid' ? (
                                        <>Bezahlt</>
                                    ) : doc.status === 'overdue' ? (
                                        <>{dueBadgeText || 'Überfällig'}</>
                                    ) : (
                                        <>{dueBadgeText || 'Offen'}</>
                                    )}
                                </button>
                            </div>

                            {/* OCR Match Highlight Snippet */}
                            {ocrSnippet && (
                                <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-[11px] text-indigo-200 truncate">
                                    🔍 {ocrSnippet}
                                </div>
                            )}

                            {/* Extra Badges (Merged, Price Shock, Subscription, Warranty, Meter, Smart Tags) */}
                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                {isMerged && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                        <Layers className="w-3 h-3" />
                                        {pageCount > 1 ? `${pageCount} Seiten (Merged)` : 'Zusammengefügt'}
                                    </span>
                                )}
                                {doc.priceShock && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                        <AlertTriangle className="w-3 h-3" /> Preisschock
                                    </span>
                                )}
                                {doc.isSubscription && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                        <Repeat className="w-3 h-3" /> Abo
                                    </span>
                                )}
                                {doc.warrantyEndDate && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                        <ShieldCheck className="w-3 h-3" />
                                        Garantie bis{' '}
                                        {isMounted ? new Date(doc.warrantyEndDate).toLocaleDateString('de-DE') : '...'}
                                    </span>
                                )}
                                {doc.meterReading && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-yellow-500/15 text-yellow-300 border border-yellow-500/30">
                                        <Zap className="w-3 h-3" />
                                        {doc.meterReading.value} {doc.meterReading.unit}
                                    </span>
                                )}
                                {(doc.ocrSearchTags || [])
                                    .filter(t => t.startsWith('#') && !t.includes('Mehrseitig') && !t.includes('Merge'))
                                    .slice(0, 3)
                                    .map(tag => (
                                        <span
                                            key={tag}
                                            className="text-xs font-semibold px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 border border-white/10"
                                        >
                                            {tag}
                                        </span>
                                    ))}
                            </div>

                            {/* Line Items Preview & Actions */}
                            <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-white/5">
                                <div className="text-xs text-zinc-400 truncate">
                                    {doc.lineItems && doc.lineItems.length > 0 ? (
                                        <>
                                            {doc.lineItems
                                                .slice(0, 3)
                                                .map(i => i.productName)
                                                .join(', ')}
                                            {doc.lineItems.length > 3 && ` (+${doc.lineItems.length - 3})`}
                                        </>
                                    ) : (
                                        <span className="italic text-zinc-500">
                                            {doc.aiSummary || 'Details im Digitalen Twin ansehen'}
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    {hasPhoto ? (
                                        <a
                                            href={doc.fileUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={e => e.stopPropagation()}
                                            className="flex items-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-sky-500/20 border border-white/10 hover:border-sky-500/30 rounded-lg text-[10px] font-bold text-zinc-300 hover:text-sky-200 transition-colors"
                                            title="Foto bzw. PDF des Belegs öffnen"
                                        >
                                            <ImageIcon className="w-3 h-3" />
                                            Foto
                                        </a>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={e => { e.stopPropagation(); photoInputRef.current?.click(); }}
                                                disabled={isUploadingPhoto}
                                                className="flex items-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-sky-500/20 border border-white/10 hover:border-sky-500/30 rounded-lg text-[10px] font-bold text-zinc-300 hover:text-sky-200 transition-colors disabled:opacity-50"
                                                title="Foto oder PDF zu diesem Beleg hinzufügen"
                                            >
                                                <ImagePlus className="w-3 h-3" />
                                                {isUploadingPhoto ? 'Lädt...' : 'Foto hinzufügen'}
                                            </button>
                                            <input
                                                ref={photoInputRef}
                                                type="file"
                                                accept="image/*,application/pdf"
                                                className="hidden"
                                                onChange={handlePhotoPick}
                                            />
                                        </>
                                    )}
                                    {!doc.fileUrl?.includes('placeholder-receipt') && !doc.fileUrl?.toLowerCase().endsWith('.pdf') && (
                                        <button
                                            type="button"
                                            onClick={handleCropCard}
                                            disabled={isCropping || isRescanning}
                                            className="flex items-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/30 rounded-lg text-xs font-bold text-zinc-300 hover:text-emerald-200 transition-colors cursor-pointer disabled:opacity-50"
                                            title="Kassenzettel automatisch ausschneiden oder mehrere Belege auf diesem Foto trennen"
                                        >
                                            <Scissors className={`w-3 h-3 ${isCropping ? 'animate-pulse text-emerald-400' : ''}`} />
                                            {isCropping ? 'Schneidet...' : 'Zuschneiden'}
                                        </button>
                                    )}
                                    {!doc.fileUrl?.includes('placeholder-receipt') && (
                                        <button
                                            type="button"
                                            onClick={handleRescanCard}
                                            disabled={isRescanning || isCropping}
                                            className="flex items-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-500/30 rounded-lg text-xs font-bold text-zinc-300 hover:text-indigo-200 transition-colors cursor-pointer disabled:opacity-50"
                                            title={`Beleg erneut per KI (${aiModel} OCR) scannen`}
                                        >
                                            <RefreshCw className={`w-3 h-3 ${isRescanning ? 'animate-spin text-indigo-400' : ''}`} />
                                            {isRescanning ? 'Scannt...' : 'Neu scannen'}
                                        </button>
                                    )}
                                    {(doc.healthData?.appointmentDate || doc.disposalData?.nextPickup || doc.dueDate) && (
                                        <button
                                            type="button"
                                            onClick={e => {
                                                e.stopPropagation();
                                                const title = doc.healthData?.doctorName
                                                    ? `Arzt: ${doc.healthData.doctorName}`
                                                    : doc.disposalData?.wasteType
                                                    ? `Abfuhr: ${doc.disposalData.wasteType}`
                                                    : `Fälligkeit: ${doc.title} (${doc.amount.toFixed(2)} €)`;
                                                const date =
                                                    doc.healthData?.appointmentDate ||
                                                    doc.disposalData?.nextPickup ||
                                                    doc.dueDate;
                                                if (date) downloadIcs(title, date);
                                            }}
                                            className="flex items-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-bold text-zinc-300 transition-colors"
                                            title="Als Kalender-Erinnerung (.ics) speichern"
                                        >
                                            <Calendar className="w-3 h-3" />
                                            .ics
                                        </button>
                                    )}
                                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-zinc-400 group-hover:text-indigo-400 transition-colors">
                                        <Eye className="w-3 h-3" />
                                        Öffnen
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {isModalOpen && (
                <DigitalReceiptModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    document={doc}
                    initialLineItems={doc.lineItems || []}
                />
            )}
        </>
    );
}
