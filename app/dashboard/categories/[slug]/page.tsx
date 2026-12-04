import React from 'react';
import { getDocuments } from '@/lib/data';
import DocumentList from '@/components/DocumentList';
import {
    ShoppingCart,
    Car,
    Utensils,
    Home,
    Ghost,
    Wallet,
    FileText,
    ShieldCheck,
    Stethoscope,
    Trash2,
    Zap,
    Package
} from 'lucide-react';
import BackButton from '@/components/ui/BackButton';
import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

const getCategoryConfig = (cat: string) => {
    switch (cat.toLowerCase()) {
        case 'lebensmittel':
            return { icon: ShoppingCart, label: 'Lebensmittel & Supermarkt', desc: 'Einkäufe, Kassenbons & Einzelposten' };
        case 'mobilität':
            return { icon: Car, label: 'Mobilität & Tanken', desc: 'Tankbelege, ÖPNV, Werkstatt & KFZ' };
        case 'gastronomie':
            return { icon: Utensils, label: 'Gastronomie & Lieferdienste', desc: 'Restaurants, Cafés & Bestellungen' };
        case 'wohnen':
            return { icon: Home, label: 'Wohnen & Nebenkosten', desc: 'Miete, Hausverwaltung & Handwerker' };
        case 'energie':
            return { icon: Zap, label: 'Energie, Strom & Wasser', desc: 'Versorgerabrechnungen & Zählerstände' };
        case 'freizeit':
            return { icon: Ghost, label: 'Freizeit, Medien & Technik', desc: 'Elektronik, Streaming & Hobbys' };
        case 'gesundheit':
            return { icon: Stethoscope, label: 'Gesundheit & Arzttermine', desc: 'Arztrechnungen, Rezepte & Vorsorge' };
        case 'finanzen':
            return { icon: Wallet, label: 'Finanzen & Versicherungen', desc: 'Bankbelege, Verträge & Policen' };
        case 'steuern':
            return { icon: FileText, label: 'Steuern & Behörden', desc: 'Steuerrelevante Nachweise & Bescheide' };
        case 'abfall':
            return { icon: Trash2, label: 'Abfall & Entsorgung', desc: 'Müllabfuhrkalender & Gebührenbescheide' };
        case 'inventar':
            return { icon: Package, label: 'Inventar & Produktscanner', desc: 'Gescannte Barcodes & Haushaltsinventar' };
        case 'garantien':
            return { icon: ShieldCheck, label: 'Garantien & Gewährleistung', desc: 'Alle Kaufbelege mit hinterlegtem Garantie-Ablaufdatum' };
        default:
            return { icon: FileText, label: cat, desc: `Alle Dokumente in der Kategorie ${cat}` };
    }
};

function getCategoryBadgeStyles(cat: string) {
    switch (cat.toLowerCase()) {
        case 'lebensmittel':
            return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-emerald-500/10';
        case 'mobilität':
            return 'bg-sky-500/10 text-sky-400 border-sky-500/20 shadow-sky-500/10';
        case 'gastronomie':
            return 'bg-amber-500/10 text-amber-400 border-amber-500/20 shadow-amber-500/10';
        case 'wohnen':
        case 'energie':
            return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20 shadow-indigo-500/10';
        case 'freizeit':
            return 'bg-pink-500/10 text-pink-400 border-pink-500/20 shadow-pink-500/10';
        case 'gesundheit':
            return 'bg-rose-500/10 text-rose-400 border-rose-500/20 shadow-rose-500/10';
        case 'garantien':
            return 'bg-amber-500/10 text-amber-400 border-amber-500/20 shadow-amber-500/10';
        default:
            return 'bg-zinc-800 text-zinc-300 border-zinc-700';
    }
}

export const metadata = { title: 'Kategorie' };

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const { slug } = await params;
    const decodedSlug = decodeURIComponent(slug);

    const allDocuments = await getDocuments(session.user.id);

    const isWarrantiesView = decodedSlug.toLowerCase() === 'garantien';

    const filteredDocs = isWarrantiesView
        ? allDocuments.filter(doc => Boolean(doc.warrantyEndDate))
        : allDocuments.filter(doc => doc.category.toLowerCase() === decodedSlug.toLowerCase());

    const totalAmount = filteredDocs.reduce((sum, doc) => sum + doc.amount, 0);
    const count = filteredDocs.length;

    const config = getCategoryConfig(decodedSlug);
    const Icon = config.icon;

    return (
        <div className="flex-1 min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 space-y-8 pb-20">
            <div className="hidden lg:block">
                <BackButton />
            </div>

            <header className="flex flex-col md:flex-row md:items-center gap-6 border-b border-white/5 pb-8">
                <div
                    className={`w-20 h-20 rounded-3xl flex items-center justify-center border ${getCategoryBadgeStyles(
                        decodedSlug
                    )}`}
                >
                    <Icon className="w-10 h-10" />
                </div>
                <div>
                    <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight mb-1">{config.label}</h1>
                    <p className="text-sm text-zinc-500 mb-2">{config.desc}</p>
                    <div className="flex items-center gap-3 text-sm">
                        <span className="text-zinc-300 font-bold">{count} Dokumente</span>
                        <span className="w-1 h-1 bg-zinc-700 rounded-full"></span>
                        <span className="text-zinc-300 font-bold font-mono">
                            Gesamt {totalAmount.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}
                        </span>
                    </div>
                </div>
            </header>

            <section className="space-y-4">
                <div className="flex items-center gap-2 mb-4 bg-zinc-900 p-4 rounded-2xl border border-white/10">
                    <div className="w-1.5 h-4 bg-indigo-500 rounded-full"></div>
                    <h3 className="font-bold text-base text-zinc-200">
                        {isWarrantiesView ? 'Hinterlegte Garantiebelege' : 'Kategorie-Archiv'}
                    </h3>
                </div>

                <DocumentList documents={filteredDocs} />
            </section>
        </div>
    );
}
