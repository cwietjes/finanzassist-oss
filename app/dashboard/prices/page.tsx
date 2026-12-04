import React from 'react';
import { getDocuments } from '../../lib/data';
import PriceHistory from '../../components/PriceHistory';
import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Preisvergleich' };

export default async function PricesPage() {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const documents = await getDocuments(session.user.id);

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 p-4 lg:p-8 pb-24 space-y-8">
            <div className="max-w-5xl mx-auto space-y-8">
                <div className="flex items-center gap-5">
                    <Link
                        href="/dashboard"
                        className="p-3 bg-zinc-900 border border-white/5 rounded-2xl text-zinc-400 hover:text-white hover:border-white/10 transition-colors"
                    >
                        <ArrowLeftIcon className="w-5 h-5" />
                    </Link>
                    <div>
                        <h1 className="text-3xl font-black text-white tracking-tight">Preisvergleich & Marken-Radar</h1>
                        <p className="text-zinc-500 text-sm mt-1">
                            Überwache die Preisentwicklung deiner Einkäufe und vergleiche Markenprodukte mit Eigenmarken.
                        </p>
                    </div>
                </div>

                <div className="bg-zinc-900 border border-white/10 p-6 sm:p-8 rounded-2xl">
                    <PriceHistory documents={documents} />
                </div>
            </div>
        </div>
    );
}
