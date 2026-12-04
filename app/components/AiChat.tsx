'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Send, X, Bot, Sparkles, Loader2, Zap } from 'lucide-react';
import { useAiModelName } from './AiModelContext';

interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
    meta?: string;
}

export default function AiChat() {
    const aiModel = useAiModelName();
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>([
        {
            role: 'assistant',
            content: `Hallo! Ich bin dein lokaler Assistent (${aiModel} via Ollama). Frag mich nach deinen Ausgaben, Terminen, Garantien oder Belegen!`,
            meta: `${aiModel} (Ollama) • 100% Lokal`,
        },
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isOpen]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isLoading) return;

        const userMsg = input;
        setInput('');
        setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
        setIsLoading(true);

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: userMsg }),
            });

            const data = await response.json();

            if (data.answer) {
                const tokenMeta = data.tokens
                    ? `${aiModel} (Ollama) • ${data.tokens.total} Tokens (${data.tokens.tokensPerSec} tok/s)`
                    : `${aiModel} (Ollama)`;
                setMessages(prev => [...prev, { role: 'assistant', content: data.answer, meta: tokenMeta }]);
            } else {
                setMessages(prev => [
                    ...prev,
                    { role: 'assistant', content: 'Entschuldigung, ich konnte das nicht verarbeiten.' },
                ]);
            }
        } catch {
            setMessages(prev => [
                ...prev,
                { role: 'assistant', content: `Fehler bei der Verbindung zu ${aiModel} (Ollama).` },
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            {/* Toggle Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`fixed bottom-6 right-6 z-50 p-4 rounded-full border border-white/10 transition-colors duration-200 cursor-pointer ${
                    isOpen
                        ? 'bg-zinc-800 text-zinc-400 rotate-90'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
                title={`Assistent (${aiModel} Ollama)`}
                aria-label={isOpen ? 'KI-Chat schließen' : 'KI-Chat öffnen'}
                aria-expanded={isOpen}
            >
                {isOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Sparkles className="w-6 h-6" aria-hidden="true" />}
            </button>

            {/* Chat Window */}
            <div
                role="region"
                aria-label="KI-Chat"
                aria-hidden={!isOpen}
                inert={!isOpen}
                className={`
                fixed bottom-24 right-6 w-[350px] md:w-[410px] h-[520px] bg-[#09090b] border border-white/10 rounded-2xl z-50 flex flex-col overflow-hidden transition-all duration-300 origin-bottom-right
                ${isOpen ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-90 translate-y-10 pointer-events-none'}
            `}
            >
                {/* Header */}
                <div className="p-4 border-b border-white/5 bg-zinc-900/60 backdrop-blur-md flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
                            <Bot className="w-5 h-5 text-indigo-400" />
                        </div>
                        <div>
                            <h3 className="font-bold text-zinc-100 text-sm">Assistent</h3>
                            <p className="text-[11px] text-emerald-400 flex items-center gap-1.5 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                {aiModel} (Ollama) • Lokal
                            </p>
                        </div>
                    </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
                    {messages.map((m, i) => (
                        <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                            <div
                                className={`
                                max-w-[85%] p-3.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed
                                ${
                                    m.role === 'user'
                                        ? 'bg-indigo-600 text-white rounded-br-none'
                                        : 'bg-zinc-900 border border-white/5 text-zinc-200 rounded-bl-none'
                                }
                            `}
                            >
                                {m.content}
                            </div>
                            {m.meta && (
                                <span className="text-xs text-zinc-500 font-mono mt-1 px-1 flex items-center gap-1">
                                    <Zap className="w-2.5 h-2.5 text-amber-400" />
                                    {m.meta}
                                </span>
                            )}
                        </div>
                    ))}
                    {isLoading && (
                        <div className="flex justify-start">
                            <div className="bg-zinc-900 border border-white/5 p-3 rounded-2xl rounded-bl-none flex items-center gap-2.5">
                                <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                                <span className="text-xs text-zinc-400">{aiModel} (Ollama) berechnet Antwort...</span>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <form onSubmit={handleSubmit} className="p-3 bg-zinc-900/50 border-t border-white/5">
                    <div className="relative">
                        <input
                            type="text"
                            aria-label="Nachricht an den KI-Assistenten"
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            placeholder={`Frag ${aiModel} zu deinen Finanzen...`}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 pr-10"
                        />
                        <button
                            type="submit"
                            disabled={!input.trim() || isLoading}
                            aria-label="Nachricht senden"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-indigo-400 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                            <Send className="w-4 h-4" aria-hidden="true" />
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}
