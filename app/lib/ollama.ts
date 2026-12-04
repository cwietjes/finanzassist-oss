import fs from 'fs';
import path from 'path';

export const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3.5:4b';
export const OLLAMA_DISPLAY_NAME = `${OLLAMA_MODEL} (Ollama)`;

// Optionaler zweiter Ollama-Server (z.B. Mac), wird genutzt wenn der erste nicht erreichbar ist
const OLLAMA_FALLBACK_URL = process.env.OLLAMA_FALLBACK_URL || '';
const OLLAMA_FALLBACK_MODEL = process.env.OLLAMA_FALLBACK_MODEL || OLLAMA_MODEL;

interface OllamaServer {
    baseUrl: string;
    model: string;
    displayName: string;
}

const OLLAMA_SERVERS: OllamaServer[] = [
    { baseUrl: OLLAMA_BASE_URL, model: OLLAMA_MODEL, displayName: OLLAMA_DISPLAY_NAME },
    ...(OLLAMA_FALLBACK_URL
        ? [{
            baseUrl: OLLAMA_FALLBACK_URL,
            model: OLLAMA_FALLBACK_MODEL,
            displayName: `${OLLAMA_FALLBACK_MODEL} (Ollama Fallback)`,
        }]
        : []),
];

async function isReachable(baseUrl: string): Promise<boolean> {
    try {
        const res = await fetch(`${baseUrl}/api/version`, {
            signal: AbortSignal.timeout(2500),
            cache: 'no-store',
        });
        return res.ok;
    } catch {
        return false;
    }
}

export interface OllamaRequestRecord {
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

export interface OllamaTelemetryState {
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
}

const TELEMETRY_FILE = path.join(process.cwd(), '.ollama-telemetry.json');

const DEFAULT_TELEMETRY: OllamaTelemetryState = {
    model: OLLAMA_MODEL,
    displayName: OLLAMA_DISPLAY_NAME,
    activeRequests: 0,
    currentTask: null,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    totalTokens: 0,
    totalRequests: 0,
    lastRequest: null,
    history: [],
    updatedAt: new Date().toISOString(),
};

declare global {
    var __ollamaTelemetry: OllamaTelemetryState | undefined;
}

export function getTelemetryState(): OllamaTelemetryState {
    try {
        if (fs.existsSync(TELEMETRY_FILE)) {
            const raw = fs.readFileSync(TELEMETRY_FILE, 'utf8');
            const parsed = JSON.parse(raw) as OllamaTelemetryState;
            globalThis.__ollamaTelemetry = parsed;
            return parsed;
        }
    } catch {
        // Ignore read race conditions
    }

    if (!globalThis.__ollamaTelemetry) {
        globalThis.__ollamaTelemetry = { ...DEFAULT_TELEMETRY };
    }
    return globalThis.__ollamaTelemetry;
}

function saveTelemetryState(state: OllamaTelemetryState) {
    state.updatedAt = new Date().toISOString();
    globalThis.__ollamaTelemetry = state;
    try {
        fs.writeFileSync(TELEMETRY_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch {
        // Ignore write errors
    }
}

export function resetTelemetryState(): OllamaTelemetryState {
    const fresh: OllamaTelemetryState = {
        ...DEFAULT_TELEMETRY,
        updatedAt: new Date().toISOString(),
    };
    saveTelemetryState(fresh);
    return fresh;
}

export function startTelemetryTask(taskName: string) {
    const state = getTelemetryState();
    state.activeRequests = Math.max(0, state.activeRequests) + 1;
    state.currentTask = taskName;
    saveTelemetryState(state);
}

export function finishTelemetryTask(record?: Omit<OllamaRequestRecord, 'id' | 'timestamp'>) {
    const state = getTelemetryState();
    state.activeRequests = Math.max(0, state.activeRequests - 1);
    if (state.activeRequests === 0) {
        state.currentTask = null;
    }

    if (record) {
        const fullRecord: OllamaRequestRecord = {
            ...record,
            id: Math.random().toString(36).slice(2, 10),
            timestamp: new Date().toISOString(),
        };
        state.totalPromptTokens += record.promptTokens;
        state.totalCompletionTokens += record.completionTokens;
        state.totalTokens += record.totalTokens;
        state.totalRequests += 1;
        state.lastRequest = fullRecord;
        state.history = [fullRecord, ...(state.history || [])].slice(0, 15);
    }

    saveTelemetryState(state);
}

export interface OllamaChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
    images?: string[];
}

export interface OllamaChatOptions {
    messages: OllamaChatMessage[];
    taskName: string;
    format?: 'json';
    temperature?: number;
    numCtx?: number;
}

export interface OllamaChatResult {
    content: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    tokensPerSec: number;
    durationMs: number;
    displayName: string;
}

export async function callOllamaChat(opts: OllamaChatOptions): Promise<OllamaChatResult> {
    let lastError: unknown = new Error('Kein Ollama-Server konfiguriert');

    for (let i = 0; i < OLLAMA_SERVERS.length; i++) {
        const server = OLLAMA_SERVERS[i];
        const hasNext = i < OLLAMA_SERVERS.length - 1;

        // Nicht erreichbare Server schnell ueberspringen, statt in einen langen Timeout zu laufen
        if (hasNext && !(await isReachable(server.baseUrl))) {
            lastError = new Error(`${server.baseUrl} nicht erreichbar`);
            continue;
        }

        try {
            return await callOllamaServer(server, opts);
        } catch (error) {
            lastError = error;
            if (hasNext) {
                console.warn(`Ollama ${server.baseUrl} fehlgeschlagen, versuche Fallback:`, error);
            }
        }
    }

    throw lastError;
}

async function callOllamaServer(server: OllamaServer, opts: OllamaChatOptions): Promise<OllamaChatResult> {
    startTelemetryTask(opts.taskName);
    const startTime = Date.now();

    try {
        const payload: Record<string, unknown> = {
            model: server.model,
            messages: opts.messages,
            stream: false,
            think: false,
            options: {
                temperature: opts.temperature ?? 0.1,
                num_ctx: opts.numCtx ?? 8192,
            },
        };

        if (opts.format === 'json') {
            payload.format = 'json';
        }

        const response = await fetch(`${server.baseUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            // Ohne Zeitlimit hängt der Upload, wenn der KI-Rechner aus ist oder das Modell zu langsam lädt
            signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS || 150_000)),
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Ollama HTTP ${response.status}: ${errText}`);
        }

        const data = await response.json();
        const rawContent: string = data?.message?.content || '';
        // Strip any residual <think>...</think> tags if present
        const cleanedContent = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

        const promptTokens = Number(data?.prompt_eval_count) || 0;
        const completionTokens = Number(data?.eval_count) || 0;
        const totalTokens = promptTokens + completionTokens;
        const evalDurationNs = Number(data?.eval_duration) || 0;
        const totalDurationNs = Number(data?.total_duration) || 0;
        const durationMs = totalDurationNs > 0 ? Math.round(totalDurationNs / 1e6) : Date.now() - startTime;
        const tokensPerSec =
            evalDurationNs > 0 && completionTokens > 0
                ? Number((completionTokens / (evalDurationNs / 1e9)).toFixed(1))
                : 0;

        finishTelemetryTask({
            task: opts.taskName,
            model: server.displayName,
            promptTokens,
            completionTokens,
            totalTokens,
            tokensPerSec,
            durationMs,
        });

        return {
            content: cleanedContent,
            promptTokens,
            completionTokens,
            totalTokens,
            tokensPerSec,
            durationMs,
            displayName: server.displayName,
        };
    } catch (error) {
        finishTelemetryTask();
        throw error;
    }
}
