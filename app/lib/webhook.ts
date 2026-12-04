import { Document } from './document-model';

export async function triggerWebhook(doc: Document) {
    const webhookUrl = process.env.WEBHOOK_URL;
    if (!webhookUrl) return;

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                event: 'document_processed',
                data: doc,
                timestamp: new Date().toISOString()
            })
        });
        console.log('Webhook triggered successfully for doc:', doc.id);
    } catch (error) {
        console.error('Webhook trigger failed:', error);
    }
}
