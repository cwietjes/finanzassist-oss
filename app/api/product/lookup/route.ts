import { NextRequest, NextResponse } from 'next/server';
import { getDocuments } from '../../../lib/data';
import { auth } from '@/auth';

export async function GET(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const ean = searchParams.get('ean')?.trim();

    if (!ean) {
        return NextResponse.json({ error: 'Missing EAN' }, { status: 400 });
    }

    // 1. Search in user's own receipt history first (by OCR tag or product name)
    const docs = await getDocuments(session.user.id);
    for (const doc of docs) {
        const tagMatch = doc.ocrSearchTags?.includes(ean);
        const matchingItem = doc.lineItems?.find(
            li => li.productName.toLowerCase().includes(ean.toLowerCase()) || tagMatch
        );
        if (matchingItem) {
            return NextResponse.json({
                found: true,
                source: 'history',
                product: {
                    name: matchingItem.productName,
                    brand: matchingItem.brandName || doc.title,
                    category: matchingItem.category || doc.category,
                    lastDate: doc.date,
                    lastPrice: matchingItem.amount / (matchingItem.quantity || 1),
                    store: doc.title,
                    ean
                }
            });
        }
    }

    // 2. Query OpenFoodFacts API for real product data by barcode
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const offRes = await fetch(
            `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json`,
            { signal: controller.signal }
        );
        clearTimeout(timeout);

        if (offRes.ok) {
            const offData = await offRes.json();
            if (offData.status === 1 && offData.product) {
                const productName =
                    offData.product.product_name_de ||
                    offData.product.product_name ||
                    'Erkanntes Produkt';
                const brand = offData.product.brands || undefined;

                // Check if we ever bought a product with a similar name in our history
                let historicalPrice: number | null = null;
                let historicalDate: string | null = null;
                let historicalStore: string | null = null;

                for (const doc of docs) {
                    const match = doc.lineItems?.find(li =>
                        li.productName.toLowerCase().includes(productName.toLowerCase().split(' ')[0])
                    );
                    if (match) {
                        historicalPrice = match.amount / (match.quantity || 1);
                        historicalDate = doc.date;
                        historicalStore = doc.title;
                        break;
                    }
                }

                return NextResponse.json({
                    found: true,
                    source: historicalPrice ? 'history+openfoodfacts' : 'openfoodfacts',
                    product: {
                        name: brand ? `${brand} – ${productName}` : productName,
                        brand,
                        category: 'Lebensmittel',
                        lastDate: historicalDate || new Date().toISOString(),
                        lastPrice: historicalPrice,
                        store: historicalStore || 'OpenFoodFacts Produktdatenbank',
                        ean
                    }
                });
            }
        }
    } catch {
        // Network or timeout fallback
    }

    return NextResponse.json({ found: false, ean });
}
