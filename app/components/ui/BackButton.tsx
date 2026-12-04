'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

export default function BackButton() {
    const router = useRouter();

    return (
        <button
            onClick={() => router.back()}
            className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-100 transition-colors duration-200 px-2 py-1 rounded-lg hover:bg-white/5"
        >
            <ChevronLeft className="w-4 h-4" />
            Zurück
        </button>
    );
}
