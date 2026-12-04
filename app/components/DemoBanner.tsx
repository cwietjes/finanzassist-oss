'use client';

import { useSession, signIn } from 'next-auth/react';

export default function DemoBanner() {
    const { data: session } = useSession();
    const isDemo = session?.user?.isDemo;

    if (!isDemo) return null;

    return (
        <div className="bg-zinc-900 border-b border-white/10 px-4 lg:px-8 py-1.5 flex items-center justify-between gap-3 text-zinc-300 text-xs">
            <p className="truncate">
                <strong className="text-zinc-100">Demo-Modus:</strong>
                <span className="hidden sm:inline"> Daten werden nach 24 Stunden gelöscht.</span>
            </p>
            <button
                type="button"
                onClick={() => signIn('google', { callbackUrl: '/dashboard' })}
                className="px-3 py-1 bg-zinc-100 hover:bg-white text-zinc-950 font-semibold rounded-lg transition-colors shrink-0"
            >
                Mit Google anmelden
            </button>
        </div>
    );
}
