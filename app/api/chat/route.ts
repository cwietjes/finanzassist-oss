import { NextRequest, NextResponse } from 'next/server';
import { getDocuments, getBudgets } from '../../lib/data';
import { auth } from "@/auth";
import { callOllamaChat, OLLAMA_DISPLAY_NAME } from '../../lib/ollama';
import { errMsg } from '@/app/lib/errors';
import { answerFinanceQuestion } from '@/app/lib/analytics';

export async function POST(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const documents = await getDocuments(session.user.id);
    const budgets = await getBudgets(session.user.id);
    const totalSpent = documents.reduce((s, d) => s + (d.amount || 0), 0);
    const recentTitles = documents.slice(0, 5).map(d => `${d.title} (${d.amount.toFixed(2)} €)`).join(', ');

    try {
        const { message } = await req.json();

        // Einfache Auswertungen (Ausgaben je Kategorie/Monat, Abos) direkt aus den Daten –
        // exakter als ein Sprachmodell beim Rechnen. Nur unbekannte Fragen gehen an die KI.
        const direct = answerFinanceQuestion(String(message ?? ''), documents);
        if (direct) {
            return NextResponse.json({ answer: direct.text, model: 'Auswertung aus deinen Daten', tokens: null });
        }

        const context = documents.slice(0, 45).map(d =>
            `- ${d.date.split('T')[0]}: ${d.title} (${d.amount.toFixed(2)} ${d.currency}), Status: ${d.status}, Kat: ${d.category}` +
            (d.lineItems?.length ? `, Artikel: [${d.lineItems.map(i => `${i.productName}: ${i.amount}€`).join(', ')}]` : '') +
            (d.warrantyEndDate ? `, Garantie bis: ${d.warrantyEndDate.split('T')[0]}` : '') +
            (d.healthData ? `, Gesundheit: ${JSON.stringify(d.healthData)}` : '') +
            (d.disposalData ? `, Abfall: ${JSON.stringify(d.disposalData)}` : '') +
            (d.meterReading ? `, Zählerstand: ${JSON.stringify(d.meterReading)}` : '')
        ).join('\n');

        const budgetContext = Object.entries(budgets)
            .map(([cat, limit]) => `${cat}: ${limit}€`)
            .join(', ');

        const systemPrompt = `Du bist "Life OS Brain" (angetrieben von ${OLLAMA_DISPLAY_NAME}), der lokale, datenschutzfreundliche Finanz- und Alltags-Assistent des Nutzers.
Antworte präzise, hilfreich, strukturiert und freundlich auf Deutsch. Nenne konkrete Zahlen, Daten und Händlernamen aus den Belegen des Nutzers.`;

        const userPrompt = `Aktuelle Monatsbudgets des Nutzers:
${budgetContext || 'Standard-Budgets aktiv'}

Gespeicherte Dokumente, Belege, Artikel und Termine (${documents.length} gesamt, Summe ${totalSpent.toFixed(2)} €):
${context || 'Noch keine Dokumente vorhanden.'}

Frage des Nutzers: "${message}"`;

        const ollamaRes = await callOllamaChat({
            taskName: 'KI-Finanzberater Chat',
            temperature: 0.3,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
        });

        return NextResponse.json({
            answer: ollamaRes.content,
            model: ollamaRes.displayName,
            tokens: {
                prompt: ollamaRes.promptTokens,
                completion: ollamaRes.completionTokens,
                total: ollamaRes.totalTokens,
                tokensPerSec: ollamaRes.tokensPerSec,
            },
        });
    } catch (error: unknown) {
        console.error('Ollama Chat Error:', errMsg(error) || error);
        return NextResponse.json({
            answer: `Lokale KI (${OLLAMA_DISPLAY_NAME}) nicht erreichbar (${errMsg(error) || 'Verbindungsfehler'}).\n\nLokale Übersicht deiner Daten: ${documents.length} Dokumente erfasst, Gesamtausgaben: ${totalSpent.toFixed(2)} €. Letzte Belege: ${recentTitles || 'Keine'}.`
        }, { status: 200 });
    }
}
