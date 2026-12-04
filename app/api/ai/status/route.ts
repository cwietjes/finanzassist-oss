import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import {
    OLLAMA_BASE_URL,
    OLLAMA_MODEL,
    OLLAMA_DISPLAY_NAME,
    getTelemetryState,
    resetTelemetryState,
    callOllamaChat
} from '../../../lib/ollama';
import { errMsg } from '@/app/lib/errors';

type OllamaModelEntry = {
    name?: string;
    model?: string;
    runner?: string;
    size?: number;
    size_vram?: number;
    context_length?: number;
    capabilities?: string[];
    details?: { runner?: string; quantization_level?: string };
};

export const dynamic = 'force-dynamic';

export async function GET() {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const telemetry = getTelemetryState();

    let online = false;
    let loadedInMemory = false;
    let vramMB = 0;
    let runner = 'mlx';
    let quantization = 'nvfp4';
    let contextLength = 8192;
    let capabilities: string[] = ['completion', 'vision', 'thinking', 'tools'];

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1800);

        const [tagsRes, psRes] = await Promise.all([
            fetch(`${OLLAMA_BASE_URL}/api/tags`, { signal: controller.signal, cache: 'no-store' }),
            fetch(`${OLLAMA_BASE_URL}/api/ps`, { signal: controller.signal, cache: 'no-store' }),
        ]);
        clearTimeout(timeout);

        if (tagsRes.ok) {
            online = true;
            const tagsData = await tagsRes.json();
            const matchedModel = (tagsData?.models || []).find(
                (m: OllamaModelEntry) => m.name === OLLAMA_MODEL || m.model === OLLAMA_MODEL
            );
            if (matchedModel) {
                runner = matchedModel.details?.runner || runner;
                quantization = matchedModel.details?.quantization_level || quantization;
                if (Array.isArray(matchedModel.capabilities)) {
                    capabilities = matchedModel.capabilities;
                }
            }
        }

        if (psRes.ok) {
            const psData = await psRes.json();
            const runningModel = (psData?.models || []).find(
                (m: OllamaModelEntry) => m.name === OLLAMA_MODEL || m.model === OLLAMA_MODEL
            );
            if (runningModel) {
                loadedInMemory = true;
                vramMB = Math.round((Number(runningModel.size_vram || runningModel.size) || 0) / (1024 * 1024));
                contextLength = Number(runningModel.context_length) || contextLength;
                runner = runningModel.runner || runningModel.details?.runner || runner;
            }
        }
    } catch {
        online = false;
    }

    return NextResponse.json({
        online,
        baseUrl: OLLAMA_BASE_URL,
        model: OLLAMA_MODEL,
        displayName: OLLAMA_DISPLAY_NAME,
        loadedInMemory,
        vramMB,
        runner,
        quantization,
        contextLength,
        capabilities,
        telemetry,
    });
}

export async function POST(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.id || session.user.isDemo) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const body = await req.json();
        const action = body?.action;

        if (action === 'reset') {
            const fresh = resetTelemetryState();
            return NextResponse.json({ success: true, telemetry: fresh });
        }

        if (action === 'ping') {
            const res = await callOllamaChat({
                taskName: 'System-Healthcheck (Ping)',
                messages: [
                    {
                        role: 'user',
                        content: 'Antworte kurz auf Deutsch in 5 Wörtern: Bist du bereit für FinanzAnalysen?',
                    },
                ],
                temperature: 0.2,
            });
            return NextResponse.json({
                success: true,
                reply: res.content,
                telemetry: getTelemetryState(),
            });
        }

        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    } catch (error: unknown) {
        return NextResponse.json(
            { success: false, error: errMsg(error) || 'Ollama Ping fehlgeschlagen' },
            { status: 500 }
        );
    }
}
