import React from 'react';
import { getDocuments } from '../../lib/data';
import StatisticsDashboard from '../../components/StatisticsDashboard';
import Link from 'next/link';
import { auth } from "@/auth";
import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Statistik' };

export default async function StatisticsPage() {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/');
    }

    const documents = await getDocuments(session.user.id);
    const lineItems = documents.flatMap(d => d.lineItems || []);

    return (
        <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
            <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto space-y-10">
                <div className="flex items-center justify-between border-b border-white/5 pb-6">
                    <div>
                        <h1 className="text-3xl font-bold text-white tracking-tight">Einkaufs-Statistik</h1>
                        <p className="text-zinc-500 text-sm mt-1">Detaillierte Analyse deiner Konsumgewohnheiten.</p>
                    </div>
                    <Link href="/dashboard" className="text-xs font-bold uppercase tracking-widest text-zinc-400 hover:text-white transition-colors">
                        ← Dashboard
                    </Link>
                </div>

                <div className="bg-zinc-900/30 p-6 rounded-[2rem] border border-white/5">
                    <StatisticsDashboard initialLineItems={lineItems} documents={documents} />
                </div>
            </main>
        </div>
    );
}
