'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import VoiceInput from './VoiceInput';

interface SearchBarProps {
    initialQuery?: string;
}

export default function SearchBar({ initialQuery = '' }: SearchBarProps) {
    const [query, setQuery] = useState(initialQuery);
    const inputRef = useRef<HTMLInputElement>(null);
    const router = useRouter();

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                inputRef.current?.focus();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const executeSearch = (text: string) => {
        const trimmed = text.trim();
        if (trimmed) {
            router.push(`/dashboard/documents?q=${encodeURIComponent(trimmed)}`);
        } else {
            router.push('/dashboard/documents');
        }
    };

    const handleTranscript = (text: string) => {
        setQuery(text);
        executeSearch(text);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        executeSearch(query);
    };

    return (
        <form onSubmit={handleSubmit} className="relative group w-full">
            <input
                ref={inputRef}
                type="text"
                aria-label="Suche nach Belegen, Produkten und Ärzten"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Suche nach Belegen, Produkten, Ärzten (⌘K)..."
                className="w-full bg-zinc-900/70 border border-white/10 rounded-2xl px-5 py-3 pl-11 pr-24 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 transition-colors"
            />
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-indigo-400 transition-colors">
                <Search className="w-4 h-4" />
            </div>
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {query.trim() && (
                    <button
                        type="submit"
                        className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                        title="Suchen"
                    >
                        <ArrowRight className="w-4 h-4" />
                    </button>
                )}
                <VoiceInput onTranscript={handleTranscript} />
            </div>
        </form>
    );
}
