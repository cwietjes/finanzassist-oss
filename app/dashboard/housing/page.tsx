import React from 'react';
import { getDocuments } from '../../lib/data';
import DocumentList from '../../components/DocumentList';
import FileUploader from '../../components/FileUploader';
import { Home as HomeIcon, Zap, Droplets, Flame, Trash2, Calendar } from 'lucide-react';
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { meterKind, formatMeterValue } from '@/app/lib/meter';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Wohnen & Energie' };

export default async function HousingPage() {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const allDocuments = await getDocuments(session.user.id);

    const housingDocs = allDocuments.filter(
        doc =>
            doc.category === 'Wohnen' ||
            doc.category === 'Energie' ||
            doc.category === 'Abfall' ||
            Boolean(doc.meterReading) ||
            Boolean(doc.disposalData)
    );

    const electricityDocs = allDocuments.filter(d => meterKind(d) === 'electricity');
    const waterDocs = allDocuments.filter(d => meterKind(d) === 'water');
    const gasDocs = allDocuments.filter(d => meterKind(d) === 'gas');

    const latestElectricity = electricityDocs[0];
    const latestWater = waterDocs[0];
    const latestGas = gasDocs[0];

    const totalHousingSpend = housingDocs.reduce((sum, d) => sum + (d.amount || 0), 0);

    const upcomingWaste = allDocuments
        .filter(d => d.disposalData?.nextPickup)
        .sort(
            (a, b) =>
                new Date(a.disposalData!.nextPickup!).getTime() -
                new Date(b.disposalData!.nextPickup!).getTime()
        )[0];

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24 space-y-8">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tight">Wohnen, Energie & Zähler</h1>
                    <p className="text-zinc-500 text-sm mt-1">
                        Überwache Strom-, Wasser- und Gaszählerstände, Miet- & Nebenkosten sowie Entsorgungstermine.
                    </p>
                </div>
                <FileUploader compact />
            </header>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* Electricity */}
                <div className="bg-zinc-900 border border-white/10 p-6 rounded-2xl flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-4">
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">Stromzähler</span>
                        <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <Zap className="w-5 h-5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-2xl font-black text-white font-mono">
                            {latestElectricity?.meterReading
                                ? formatMeterValue(latestElectricity.meterReading, 'kWh')
                                : 'Kein Stand'}
                        </div>
                        <p className="text-xs text-zinc-500 mt-1">
                            {latestElectricity
                                ? `Abgelesen am ${new Date(latestElectricity.date).toLocaleDateString('de-DE')}`
                                : 'Zählerfoto hochladen oder manuell erfassen'}
                        </p>
                    </div>
                </div>

                {/* Water */}
                <div className="bg-zinc-900 border border-white/10 p-6 rounded-2xl flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-4">
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">Wasserzähler</span>
                        <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                            <Droplets className="w-5 h-5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-2xl font-black text-white font-mono">
                            {latestWater?.meterReading
                                ? formatMeterValue(latestWater.meterReading, 'm³')
                                : 'Kein Stand'}
                        </div>
                        <p className="text-xs text-zinc-500 mt-1">
                            {latestWater
                                ? `Abgelesen am ${new Date(latestWater.date).toLocaleDateString('de-DE')}`
                                : 'Zählerfoto hochladen oder manuell erfassen'}
                        </p>
                    </div>
                </div>

                {/* Gas / Heating */}
                <div className="bg-zinc-900 border border-white/10 p-6 rounded-2xl flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-4">
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">Gas & Heizung</span>
                        <div className="p-2.5 rounded-xl bg-orange-500/10 text-orange-400 border border-orange-500/20">
                            <Flame className="w-5 h-5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-2xl font-black text-white font-mono">
                            {latestGas?.meterReading
                                ? formatMeterValue(latestGas.meterReading, 'kWh')
                                : 'Kein Stand'}
                        </div>
                        <p className="text-xs text-zinc-500 mt-1">
                            {latestGas
                                ? `Abgelesen am ${new Date(latestGas.date).toLocaleDateString('de-DE')}`
                                : 'Über "+ Beleg / Zähler erfassen" eintragen'}
                        </p>
                    </div>
                </div>

                {/* Total Housing & Waste */}
                <div className="bg-zinc-900 border border-white/10 p-6 rounded-2xl flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-4">
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                            Wohn- & Energiekosten
                        </span>
                        <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            <HomeIcon className="w-5 h-5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-2xl font-black text-white font-mono">
                            {totalHousingSpend.toLocaleString('de-DE', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}{' '}
                            €
                        </div>
                        <p className="text-xs text-indigo-200/70 mt-1">
                            {upcomingWaste?.disposalData ? (
                                <span className="inline-flex items-center gap-1">
                                    <Trash2 className="w-3 h-3" /> Nächste Abfuhr: {upcomingWaste.disposalData.wasteType} (
                                    {new Date(upcomingWaste.disposalData.nextPickup!).toLocaleDateString('de-DE')})
                                </span>
                            ) : (
                                `Aus ${housingDocs.length} erfassten Belegen`
                            )}
                        </p>
                    </div>
                </div>
            </div>

            {/* Document List for Housing & Energy */}
            <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                    <h2 className="font-bold text-lg text-zinc-200 flex items-center gap-2">
                        <Calendar className="w-5 h-5 text-indigo-400" />
                        Wohn-, Energie- & Zählerbelege ({housingDocs.length})
                    </h2>
                </div>
                <DocumentList documents={housingDocs} />
            </section>
        </div>
    );
}
