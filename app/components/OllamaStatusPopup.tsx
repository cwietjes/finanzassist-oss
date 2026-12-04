'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Cpu,
    Zap,
    Activity,
    X,
    RefreshCw,
    RotateCcw,
    CheckCircle2,
    AlertCircle,
    Sparkles,
    ChevronUp
} from 'lucide-react';
import { useAiModelName } from './AiModelContext';

interface OllamaRequestRecord {
    id: string;
    task: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    tokensPerSec: number;
    durationMs: number;
    timestamp: string;
}

interface OllamaStatusResponse {
    online: boolean;
    baseUrl: string;
    model: string;
    displayName: string;
    loadedInMemory: boolean;
    vramMB: number;
    runner: string;
    quantization: string;
    contextLength: number;
    capabilities: string[];
    telemetry: {
        model: string;
        displayName: string;
        activeRequests: number;
        currentTask: string | null;
        totalPromptTokens: number;
        totalCompletionTokens: number;
        totalTokens: number;
        totalRequests: number;
        lastRequest: OllamaRequestRecord | null;
        history: OllamaRequestRecord[];
        updatedAt: string;
    };
}

export default function OllamaStatusPopup() {
    const aiModel = useAiModelName();
    const [status, setStatus] = useState<OllamaStatusResponse | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [showActivityToast, setShowActivityToast] = useState(true);
    const [isPinging, setIsPinging] = useState(false);
    const [pingReply, setPingReply] = useState<string | null>(null);
    const lastSeenReqId = useRef<string | null>(null);

    const fetchStatus = async () => {
        try {
            const res = await fetch('/api/ai/status', { cache: 'no-store' });
            if (!res.ok) return;
            const data: OllamaStatusResponse = await res.json();
            setStatus(data);

            const latestId = data.telemetry?.lastRequest?.id || null;
            if (latestId && latestId !== lastSeenReqId.current) {
                lastSeenReqId.current = latestId;
                setShowActivityToast(true);
            }
        } catch {
            // Ignore network polling errors
        }
    };

    useEffect(() => {
        // Erste Abfrage asynchron starten, danach alle 2,5 s
        const first = setTimeout(fetchStatus, 0);
        const interval = setInterval(fetchStatus, 2500);
        return () => {
            clearTimeout(first);
            clearInterval(interval);
        };
    }, []);

    const handlePing = async () => {
        setIsPinging(true);
        setPingReply(null);
        try {
            const res = await fetch('/api/ai/status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'ping' }),
            });
            const data = await res.json();
            if (data?.reply) {
                setPingReply(data.reply);
            }
            await fetchStatus();
        } finally {
            setIsPinging(false);
        }
    };

    const handleReset = async () => {
        await fetch('/api/ai/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reset' }),
        });
        setPingReply(null);
        await fetchStatus();
    };

    const isOnline = status?.online ?? true;
    const isBusy = (status?.telemetry?.activeRequests || 0) > 0 || isPinging;
    const totalTokens = status?.telemetry?.totalTokens || 0;
    const promptTokens = status?.telemetry?.totalPromptTokens || 0;
    const completionTokens = status?.telemetry?.totalCompletionTokens || 0;
    const lastReq = status?.telemetry?.lastRequest || null;

    return (
        <div className="fixed bottom-5 left-4 lg:left-72 z-50 flex flex-col items-start gap-3 select-none max-w-[calc(100vw-6.5rem)] lg:max-w-none">
            {/* Detailed High-Contrast Popup Panel */}
            {isOpen && (
                <div
                    style={{
                        backgroundColor: 'rgba(14, 15, 22, 0.98)',
                        backdropFilter: 'blur(28px)',
                        WebkitBackdropFilter: 'blur(28px)',
                    }}
                    className="w-[355px] sm:w-[420px] bg-[#0e0f16] border-2 border-zinc-700/90 rounded-3xl shadow-[0_25px_80px_rgba(0,0,0,0.95)] overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-200 text-white"
                >
                    {/* Header */}
                    <div className="p-4 bg-[#161824] border-b border-zinc-700/80 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/25 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shadow-inner">
                                <Cpu className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="font-black text-sm text-white tracking-tight">
                                        {aiModel} (Ollama)
                                    </span>
                                    <span
                                        className={`text-xs font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                                            isOnline
                                                ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                                                : 'bg-rose-500/25 text-rose-200 border-rose-400/50'
                                        }`}
                                    >
                                        {isOnline ? 'Lokal Aktiv' : 'Offline'}
                                    </span>
                                </div>
                                <div className="text-xs text-zinc-200 font-medium flex items-center gap-2 mt-0.5">
                                    <span>Runner: {status?.runner?.toUpperCase() || 'MLX'}</span>
                                    <span className="text-zinc-500">•</span>
                                    <span>{status?.quantization || 'nvfp4'}</span>
                                    {status?.vramMB ? (
                                        <>
                                            <span className="text-zinc-500">•</span>
                                            <span className="text-emerald-300 font-semibold">
                                                {(status.vramMB / 1024).toFixed(1)} GB RAM
                                            </span>
                                        </>
                                    ) : null}
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={() => setIsOpen(false)}
                            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 hover:text-white transition-colors cursor-pointer"
                            title="Popup schließen"
                            aria-label="Popup schließen"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Body */}
                    <div className="p-5 space-y-4">
                        {/* Active Task Banner */}
                        {isBusy && (
                            <div className="p-3.5 rounded-2xl bg-indigo-950 border border-indigo-400/60 flex items-center gap-3 text-xs text-white shadow-md">
                                <RefreshCw className="w-4 h-4 text-indigo-300 animate-spin shrink-0" />
                                <div className="truncate font-bold">
                                    {status?.telemetry?.currentTask || `${aiModel} verarbeitet Anfrage...`}
                                </div>
                            </div>
                        )}

                        {/* High-Contrast Token Usage Grid */}
                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="p-3.5 rounded-2xl bg-[#181a26] border border-zinc-700/90">
                                <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                                    Gesamt-Tokens
                                </div>
                                <div className="text-xl font-black text-white font-mono mt-1">
                                    {totalTokens.toLocaleString('de-DE')}
                                </div>
                                <div className="text-[11px] text-emerald-300 font-bold mt-0.5">
                                    {status?.telemetry?.totalRequests || 0} Anfragen
                                </div>
                            </div>

                            <div className="p-3.5 rounded-2xl bg-[#181a26] border border-zinc-700/90">
                                <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                                    Prompt (In)
                                </div>
                                <div className="text-xl font-black text-indigo-200 font-mono mt-1">
                                    {promptTokens.toLocaleString('de-DE')}
                                </div>
                                <div className="text-[11px] text-zinc-300 font-medium mt-0.5">Kontext & Bild</div>
                            </div>

                            <div className="p-3.5 rounded-2xl bg-[#181a26] border border-zinc-700/90">
                                <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                                    Output (Gen)
                                </div>
                                <div className="text-xl font-black text-emerald-300 font-mono mt-1">
                                    {completionTokens.toLocaleString('de-DE')}
                                </div>
                                <div className="text-[11px] text-amber-300 font-bold mt-0.5">
                                    {lastReq?.tokensPerSec ? `${lastReq.tokensPerSec} tok/s` : 'Bereit'}
                                </div>
                            </div>
                        </div>

                        {/* Ping Reply */}
                        {pingReply && (
                            <div className="p-3.5 rounded-2xl bg-emerald-950/90 border border-emerald-400/50 text-xs text-white flex items-start gap-2.5">
                                <Sparkles className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                                <div>
                                    <span className="font-bold text-emerald-300">{aiModel} Antwort: </span>
                                    <span className="text-zinc-100 font-medium">{pingReply}</span>
                                </div>
                            </div>
                        )}

                        {/* Recent Token Log */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-zinc-200">
                                <span className="flex items-center gap-1.5">
                                    <Activity className="w-4 h-4 text-indigo-400" />
                                    Letzte KI-Aufrufe & Token-Log
                                </span>
                                <span className="text-emerald-300">100% Lokal</span>
                            </div>

                            <div className="max-h-44 overflow-y-auto no-scrollbar space-y-2">
                                {(status?.telemetry?.history || []).length > 0 ? (
                                    status!.telemetry.history.map(item => (
                                        <div
                                            key={item.id}
                                            className="p-3 rounded-xl bg-[#181a26] border border-zinc-700/80 flex items-center justify-between text-xs"
                                        >
                                            <div className="min-w-0 pr-2">
                                                <div className="font-bold text-white truncate">{item.task}</div>
                                                <div className="text-[11px] text-zinc-300 font-medium mt-0.5">
                                                    In: {item.promptTokens} • Out: {item.completionTokens} •{' '}
                                                    {(item.durationMs / 1000).toFixed(1)}s
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="font-mono font-black text-emerald-300 text-sm">
                                                    {item.totalTokens} Tok
                                                </div>
                                                {item.tokensPerSec > 0 && (
                                                    <div className="text-[11px] font-mono text-amber-300 font-semibold">
                                                        {item.tokensPerSec} tok/s
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="p-4 rounded-xl bg-[#181a26] border border-zinc-700 text-center text-xs text-zinc-200 font-medium">
                                        Noch keine Tokens in dieser Sitzung verbraucht. Klicke unten auf „KI Test-Ping“ oder lade einen Beleg hoch.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-zinc-700/80">
                            <button
                                type="button"
                                onClick={handlePing}
                                disabled={isPinging}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs transition-all cursor-pointer"
                            >
                                <Zap className="w-4 h-4" />
                                {isPinging ? `Teste ${aiModel}...` : 'KI Test-Ping senden'}
                            </button>
                            <button
                                type="button"
                                onClick={handleReset}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                                title="Token-Zähler zurücksetzen"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* High-Contrast Activity Toast when a new request finishes or is running */}
            {!isOpen && showActivityToast && (isBusy || lastReq) && (
                <div
                    style={{
                        backgroundColor: 'rgba(16, 18, 27, 0.98)',
                        backdropFilter: 'blur(24px)',
                        WebkitBackdropFilter: 'blur(24px)',
                    }}
                    className="w-[335px] p-3.5 rounded-2xl bg-[#10121b] border-2 border-emerald-500/50 shadow-[0_15px_45px_rgba(0,0,0,0.9)] flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
                >
                    <div
                        className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
                        onClick={() => setIsOpen(true)}
                    >
                        {isBusy ? (
                            <RefreshCw className="w-5 h-5 text-indigo-300 animate-spin shrink-0" />
                        ) : (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white truncate">
                                {isBusy
                                    ? status?.telemetry?.currentTask || `${aiModel} arbeitet...`
                                    : `${lastReq?.task}: ${lastReq?.totalTokens} Tokens`}
                            </div>
                            <div className="text-[11px] text-zinc-200 font-medium truncate mt-0.5">
                                {isBusy
                                    ? `${aiModel} (Ollama) lokal aktiv`
                                    : `Prompt: ${lastReq?.promptTokens} • Out: ${lastReq?.completionTokens} (${lastReq?.tokensPerSec} tok/s)`}
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={() => setShowActivityToast(false)}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white cursor-pointer"
                        title="Ausblenden"
                        aria-label="Hinweis ausblenden"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* Always-Visible High-Contrast Floating Status & Token Pill */}
            <button
                type="button"
                onClick={() => setIsOpen(prev => !prev)}
                style={{
                    backgroundColor: 'rgba(16, 18, 27, 0.98)',
                    backdropFilter: 'blur(24px)',
                    WebkitBackdropFilter: 'blur(24px)',
                }}
                className="group flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#10121b] hover:bg-[#181b28] border-2 border-zinc-700 hover:border-emerald-400/70 shadow-[0_14px_40px_rgba(0,0,0,0.9)] transition-all cursor-pointer"
            >
                <div className="relative flex items-center justify-center">
                    {isBusy ? (
                        <RefreshCw className="w-4 h-4 text-indigo-300 animate-spin" />
                    ) : isOnline ? (
                        <>
                            <span className="w-3 h-3 rounded-full bg-emerald-400" />
                            <span className="absolute w-3 h-3 rounded-full bg-emerald-400 animate-ping opacity-75" />
                        </>
                    ) : (
                        <AlertCircle className="w-4 h-4 text-rose-400" />
                    )}
                </div>

                <div className="text-left">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-white tracking-tight">
                            {aiModel} (Ollama)
                        </span>
                        <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-emerald-500/25 text-emerald-200 border border-emerald-400/40">
                            {isBusy ? 'Aktiv...' : isOnline ? 'Lokal' : 'Offline'}
                        </span>
                    </div>
                </div>

                <div className="h-4 w-px bg-zinc-700" />

                <div className="flex items-center gap-1.5 text-xs font-mono font-extrabold text-amber-300">
                    <Zap className="w-4 h-4 text-amber-400 fill-amber-400/20" />
                    <span className="text-white">{totalTokens.toLocaleString('de-DE')} Tok</span>
                </div>

                <ChevronUp
                    className={`w-4 h-4 text-zinc-200 group-hover:text-white transition-transform ${
                        isOpen ? 'rotate-180' : ''
                    }`}
                />
            </button>
        </div>
    );
}
