'use client';

import React, { useId, useState } from 'react';
import {
    X,
    Settings,
    PlusCircle,
    CheckCircle2,
    Download,
    Zap,
    Receipt,
    Globe,
    ShieldCheck
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ALL_CATEGORIES, DocumentCategory } from '../lib/document-model';
import { createManualDocumentAction, updateSettingsAction } from '../lib/actions';
import { useDialogA11y } from './ui/useDialogA11y';
import { todayDateInputValue, fromDateInputValue } from '../lib/date-input';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialTab?: 'settings' | 'manual';
}

export default function SettingsModal({ isOpen, onClose, initialTab = 'settings' }: SettingsModalProps) {
    const [activeTab, setActiveTab] = useState<'settings' | 'manual'>(initialTab);
    const [currency, setCurrency] = useState('EUR');
    const [savedMsg, setSavedMsg] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Manual Document Entry State
    const [title, setTitle] = useState('');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState<DocumentCategory>('Lebensmittel');
    const [date, setDate] = useState(() => todayDateInputValue());
    const [status, setStatus] = useState<'paid' | 'pending'>('paid');
    const [isSubscription, setIsSubscription] = useState(false);
    const [warrantyEndDate, setWarrantyEndDate] = useState('');
    const [meterType, setMeterType] = useState<'none' | 'electricity' | 'water' | 'gas'>('none');
    const [meterValue, setMeterValue] = useState('');

    const router = useRouter();
    const titleId = useId();
    const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose);

    // Beim Öffnen (oder neuem Start-Tab) auf den gewünschten Tab springen –
    // als Zustandsanpassung während des Renderns statt per useEffect
    const [lastOpenState, setLastOpenState] = useState({ initialTab, isOpen });
    if (lastOpenState.initialTab !== initialTab || lastOpenState.isOpen !== isOpen) {
        setLastOpenState({ initialTab, isOpen });
        setActiveTab(initialTab);
    }

    if (!isOpen) return null;

    const handleSaveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        await updateSettingsAction({ currency, theme: 'dark' });
        setIsSubmitting(false);
        setSavedMsg('Einstellungen gespeichert');
        setTimeout(() => setSavedMsg(''), 3500);
        router.refresh();
    };

    const handleCreateManual = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        setIsSubmitting(true);

        const meterReading = meterType !== 'none' && meterValue
            ? {
                type: meterType,
                value: parseFloat(meterValue) || 0,
                unit: meterType === 'water' ? 'm3' : 'kWh'
            }
            : undefined;

        await createManualDocumentAction({
            title: title.trim(),
            amount: parseFloat(amount) || 0,
            currency,
            category,
            date: fromDateInputValue(date) || new Date().toISOString(),
            status,
            isSubscription,
            subscriptionFrequency: isSubscription ? 'monthly' : null,
            warrantyEndDate: fromDateInputValue(warrantyEndDate),
            meterReading,
        });

        setIsSubmitting(false);
        setTitle('');
        setAmount('');
        setWarrantyEndDate('');
        setMeterValue('');
        setMeterType('none');
        onClose();
        router.refresh();
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="w-full max-w-xl bg-zinc-950 border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] focus:outline-none"
            >
                {/* Header */}
                <div className="p-6 border-b border-white/5 flex items-center justify-between bg-zinc-900/50">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                            {activeTab === 'settings' ? <Settings className="w-5 h-5" /> : <PlusCircle className="w-5 h-5" />}
                        </div>
                        <div>
                            <h2 id={titleId} className="text-lg font-bold text-white">Einstellungen</h2>
                            <p className="text-xs text-zinc-500">Währung, Backup und manuelle Erfassung</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Schließen"
                        className="p-2 rounded-xl bg-zinc-900 border border-white/5 text-zinc-400 hover:text-white transition-colors"
                    >
                        <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="px-6 pt-4 flex gap-2 border-b border-white/5 bg-zinc-900/20">
                    <button
                        type="button"
                        onClick={() => setActiveTab('manual')}
                        className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
                            activeTab === 'manual'
                                ? 'border-indigo-500 text-white'
                                : 'border-transparent text-zinc-500 hover:text-zinc-300'
                        }`}
                    >
                        <Receipt className="w-4 h-4" />
                        Manuell erfassen
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className={`pb-3 px-4 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
                            activeTab === 'settings'
                                ? 'border-indigo-500 text-white'
                                : 'border-transparent text-zinc-500 hover:text-zinc-300'
                        }`}
                    >
                        <Settings className="w-4 h-4" />
                        Einstellungen
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-6 flex-1">
                    {activeTab === 'manual' ? (
                        <form onSubmit={handleCreateManual} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="sm:col-span-2">
                                    <label htmlFor={`${titleId}-title`} className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                                        Titel / Händler *
                                    </label>
                                    <input
                                        id={`${titleId}-title`}
                                        type="text"
                                        required
                                        value={title}
                                        onChange={e => setTitle(e.target.value)}
                                        placeholder="z.B. REWE Einkauf, Stromzähler, Netflix..."
                                        className="w-full px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    />
                                </div>

                                <div>
                                    <label htmlFor={`${titleId}-amount`} className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                                        Betrag ({currency})
                                    </label>
                                    <input
                                        id={`${titleId}-amount`}
                                        type="number"
                                        step="0.01"
                                        value={amount}
                                        onChange={e => setAmount(e.target.value)}
                                        placeholder="0.00"
                                        className="w-full px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    />
                                </div>

                                <div>
                                    <label htmlFor={`${titleId}-category`} className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                                        Kategorie
                                    </label>
                                    <select
                                        id={`${titleId}-category`}
                                        value={category}
                                        onChange={e => setCategory(e.target.value as DocumentCategory)}
                                        className="w-full px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    >
                                        {ALL_CATEGORIES.map(cat => (
                                            <option key={cat} value={cat}>{cat}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor={`${titleId}-date`} className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                                        Belegdatum
                                    </label>
                                    <input
                                        id={`${titleId}-date`}
                                        type="date"
                                        value={date}
                                        onChange={e => setDate(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    />
                                </div>

                                <div>
                                    <label htmlFor={`${titleId}-status`} className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                                        Zahlungsstatus
                                    </label>
                                    <select
                                        id={`${titleId}-status`}
                                        value={status}
                                        onChange={e => setStatus(e.target.value as 'paid' | 'pending')}
                                        className="w-full px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    >
                                        <option value="paid">Bezahlt</option>
                                        <option value="pending">Offen / Ausstehend</option>
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor={`${titleId}-warranty`} className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                                        Garantie bis (Optional)
                                    </label>
                                    <input
                                        id={`${titleId}-warranty`}
                                        type="date"
                                        value={warrantyEndDate}
                                        onChange={e => setWarrantyEndDate(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    />
                                </div>

                                <div className="flex items-center pt-5">
                                    <label className="flex items-center gap-3 cursor-pointer text-sm text-zinc-300">
                                        <input
                                            type="checkbox"
                                            checked={isSubscription}
                                            onChange={e => setIsSubscription(e.target.checked)}
                                            className="w-4 h-4 rounded border-white/20 bg-zinc-900 text-indigo-600 focus:ring-indigo-500"
                                        />
                                        <span>Monatliches Abo / Fixkosten</span>
                                    </label>
                                </div>
                            </div>

                            {/* Optional Meter Reading */}
                            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-white/5 space-y-3">
                                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
                                    <Zap className="w-3.5 h-3.5" />
                                    Zählerstand anhängen (Optional für Wohnen & Energie)
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <select
                                        aria-label="Zählerart"
                                        value={meterType}
                                        onChange={e => setMeterType(e.target.value as typeof meterType)}
                                        className="px-3 py-2 bg-zinc-950 border border-white/10 rounded-xl text-xs text-zinc-200"
                                    >
                                        <option value="none">Kein Zählerstand</option>
                                        <option value="electricity">Strom (kWh)</option>
                                        <option value="water">Wasser (m³)</option>
                                        <option value="gas">Gas (kWh)</option>
                                    </select>
                                    {meterType !== 'none' && (
                                        <input
                                            aria-label="Zählerstand"
                                            type="number"
                                            step="0.1"
                                            value={meterValue}
                                            onChange={e => setMeterValue(e.target.value)}
                                            placeholder="Zählerstand..."
                                            className="px-3 py-2 bg-zinc-950 border border-white/10 rounded-xl text-xs text-white font-mono"
                                        />
                                    )}
                                </div>
                            </div>

                            <div className="pt-2 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
                                >
                                    Abbrechen
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-indigo-600 hover:bg-indigo-500 text-white transition-all disabled:opacity-50"
                                >
                                    {isSubmitting ? 'Speichere...' : 'Eintrag speichern'}
                                </button>
                            </div>
                        </form>
                    ) : (
                        <form onSubmit={handleSaveSettings} className="space-y-6">
                            <div className="p-4 rounded-2xl bg-zinc-900/50 border border-white/5 space-y-4">
                                <div className="flex items-center gap-3">
                                    <Globe className="w-5 h-5 text-indigo-400" />
                                    <div>
                                        <div className="text-sm font-bold text-white">Standard-Währung</div>
                                        <div className="text-xs text-zinc-500">Wird für neue Belege und Übersichten verwendet</div>
                                    </div>
                                </div>
                                <select
                                    aria-label="Standard-Währung"
                                    value={currency}
                                    onChange={e => setCurrency(e.target.value)}
                                    className="w-full px-4 py-2.5 bg-zinc-950 border border-white/10 rounded-xl text-sm text-white"
                                >
                                    <option value="EUR">EUR (€) – Euro</option>
                                    <option value="CHF">CHF (Fr.) – Schweizer Franken</option>
                                    <option value="USD">USD ($) – US-Dollar</option>
                                </select>
                            </div>

                            <div className="p-4 rounded-2xl bg-zinc-900/50 border border-white/5 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <Download className="w-5 h-5 text-emerald-400" />
                                    <div>
                                        <div className="text-sm font-bold text-white">JSON Voll-Backup</div>
                                        <div className="text-xs text-zinc-500">Alle Dokumente & Budgets als JSON herunterladen</div>
                                    </div>
                                </div>
                                <a
                                    href="/api/export/tax?format=json"
                                    download
                                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white transition-colors"
                                >
                                    Download
                                </a>
                            </div>

                            <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-center gap-3">
                                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                                <div className="text-xs text-emerald-200/80">
                                    Belege werden automatisch erkannt. Preisanstiege über 10 % und Garantien werden markiert.
                                </div>
                            </div>

                            {savedMsg && (
                                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                                    <CheckCircle2 className="w-4 h-4" />
                                    {savedMsg}
                                </div>
                            )}

                            <div className="flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-zinc-400 hover:text-white"
                                >
                                    Schließen
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-white text-zinc-950 hover:bg-zinc-200 transition-colors"
                                >
                                    Speichern
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
