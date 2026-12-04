import React from 'react';
import TaxExportButton from '../../components/TaxExportButton';
import { FileJson, Download, ShieldCheck, CheckCircle2 } from 'lucide-react';

export const metadata = { title: 'Export & Datensicherung' };

export default function ExportPage() {
    return (
        <main className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 space-y-10 pb-24">
            <div className="space-y-2">
                <h1 className="text-3xl font-black text-white tracking-tight">Export, Steuern & Datensicherung</h1>
                <p className="text-zinc-500 text-sm">
                    Exportiere deine Belege inkl. Excel-Finanzübersicht für das Finanzamt oder sichere deine gesamte Datenbank als JSON-Backup.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Tax Export Card */}
                <div className="bg-zinc-900 p-8 rounded-2xl border border-white/10 space-y-8 relative flex flex-col justify-between">
                    <div className="space-y-6 relative z-10">
                        <div className="flex items-center gap-5">
                            <div className="w-14 h-14 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-center text-blue-400 shrink-0">
                                <Download className="w-7 h-7" />
                            </div>
                            <div>
                                <h3 className="font-bold text-xl text-white">Steuer- & Beleg-Export (ZIP + Excel)</h3>
                                <p className="text-xs text-zinc-500">Sortiertes Archiv nach Jahr oder Quartal</p>
                            </div>
                        </div>

                        <p className="text-sm text-zinc-400 leading-relaxed">
                            Erstellt ein vollständiges ZIP-Archiv aller Belege für den gewählten Zeitraum.
                            Enthält alle Original-PDFs und Belegbilder mit korrekter Dateiendung sowie eine formatierte Excel-Finanzübersicht (`.xlsx`).
                        </p>

                        <ul className="space-y-2 text-xs text-zinc-400">
                            <li className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
                                Automatische Excel-Aufstellung (Datum, Kategorie, Betrag, Status)
                            </li>
                            <li className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
                                Filterbar nach Steuerjahr, Quartal (Q1–Q4) oder Gesamtarchiv
                            </li>
                        </ul>
                    </div>

                    <div className="pt-4 relative z-10">
                        <TaxExportButton />
                    </div>
                </div>

                {/* Full JSON Backup Card */}
                <div className="bg-zinc-900 p-8 rounded-2xl border border-white/10 space-y-8 relative flex flex-col justify-between">
                    <div className="space-y-6 relative z-10">
                        <div className="flex items-center gap-5">
                            <div className="w-14 h-14 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-center text-emerald-400 shrink-0">
                                <FileJson className="w-7 h-7" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="font-bold text-xl text-white">Vollständiges JSON-Backup</h3>
                                    <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                        Aktiv
                                    </span>
                                </div>
                                <p className="text-xs text-zinc-500">Kompletter Datenbank-Abzug deiner Nutzerdaten</p>
                            </div>
                        </div>

                        <p className="text-sm text-zinc-400 leading-relaxed">
                            Exportiert deine gesamte Datenbank strukturiert im JSON-Format – inklusive aller Dokumente, Einzelposten, Garantien, Zählerstände, Termine und OCR-Suchtags.
                        </p>

                        <ul className="space-y-2 text-xs text-zinc-400">
                            <li className="flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                                Alle Beleg-Metadaten und Einzelposten enthalten
                            </li>
                            <li className="flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                                Ideal für lokale Backups oder Weiterverarbeitung
                            </li>
                        </ul>
                    </div>

                    <div className="pt-4 relative z-10">
                        <a
                            href="/api/export/tax?format=json"
                            download
                            className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-sm transition-colors"
                        >
                            <Download className="w-4 h-4" />
                            Vollständiges JSON-Backup herunterladen
                        </a>
                    </div>
                </div>
            </div>
        </main>
    );
}
