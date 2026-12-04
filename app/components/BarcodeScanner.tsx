'use client';

import React, { useEffect, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { X, ShoppingCart, CheckCircle2, Search } from 'lucide-react';
import { createManualDocumentAction } from '../lib/actions';
import { useRouter } from 'next/navigation';
import { useDialogA11y } from './ui/useDialogA11y';

// Antwort von /api/product/lookup
type ProductLookup =
    | {
          found: true;
          source: 'history' | 'openfoodfacts' | string;
          product: {
              name: string;
              brand?: string | null;
              category?: string | null;
              store?: string | null;
              lastPrice?: number | null;
              lastDate?: string;
          };
      }
    | { found: false; ean?: string };

interface BarcodeScannerProps {
    onClose: () => void;
}

export default function BarcodeScanner({ onClose }: BarcodeScannerProps) {
    const [scanResult, setScanResult] = useState<string | null>(null);
    const [manualEan, setManualEan] = useState('');
    const [productData, setProductData] = useState<ProductLookup | null>(null);
    const [loading, setLoading] = useState(false);
    const [addedSuccess, setAddedSuccess] = useState(false);
    const router = useRouter();
    const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);

    const lookupProduct = async (code: string) => {
        setLoading(true);
        setAddedSuccess(false);
        try {
            const res = await fetch(`/api/product/lookup?ean=${encodeURIComponent(code)}`);
            const data = await res.json();
            setProductData(data);
        } catch (error) {
            console.error('Lookup failed', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (scanResult) return;
        const scanner = new Html5QrcodeScanner(
            "reader",
            { fps: 10, qrbox: { width: 250, height: 250 } },
            false
        );

        scanner.render(
            (decodedText) => {
                scanner.clear().catch(() => {});
                setScanResult(decodedText);
                lookupProduct(decodedText);
            },
            () => {}
        );

        return () => {
            scanner.clear().catch(() => {});
        };
    }, [scanResult]);

    const handleAddToInventory = async () => {
        const found = productData?.found ? productData.product : undefined;
        const name = found?.name || `Produkt (EAN ${scanResult})`;
        const price = found?.lastPrice || 0;
        await createManualDocumentAction({
            title: name,
            category: 'Inventar',
            amount: price,
            status: 'paid',
            ocrSearchTags: scanResult ? [scanResult] : [],
            aiSummary: `Per Barcode-Scanner (${scanResult}) zum Inventar / zur Einkaufsliste hinzugefügt.`,
            lineItems: [
                {
                    productName: name,
                    amount: price,
                    currency: 'EUR',
                    quantity: 1,
                    brandName: found?.brand || undefined,
                    brandType: found?.brand ? 'Brand' : 'Unknown',
                    category: 'Inventar',
                }
            ]
        });
        setAddedSuccess(true);
        router.refresh();
    };

    return (
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Barcode & Produkt-Scanner"
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 focus:outline-none"
        >
            <button
                type="button"
                onClick={onClose}
                aria-label="Scanner schließen"
                className="absolute top-6 right-6 p-2.5 bg-zinc-900 border border-white/10 rounded-full text-zinc-300 hover:text-white"
            >
                <X className="w-6 h-6" aria-hidden="true" />
            </button>

            <h2 className="text-white text-xl font-bold mb-2">Barcode & Produkt-Scanner</h2>
            <p className="text-zinc-500 text-xs mb-6 text-center max-w-sm">
                Scanne einen EAN-Barcode oder gib ihn manuell ein, um Preise in deiner Historie & der OpenFoodFacts-Datenbank zu prüfen.
            </p>

            {!scanResult ? (
                <div className="w-full max-w-sm space-y-4">
                    <div id="reader" className="w-full bg-zinc-950 rounded-2xl overflow-hidden shadow-2xl border border-white/10"></div>

                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (manualEan.trim()) {
                                setScanResult(manualEan.trim());
                                lookupProduct(manualEan.trim());
                            }
                        }}
                        className="flex gap-2"
                    >
                        <input
                            type="text"
                            aria-label="EAN-Code manuell eingeben"
                            value={manualEan}
                            onChange={(e) => setManualEan(e.target.value)}
                            placeholder="Oder EAN-Code eingeben (z.B. 4008400404127)..."
                            className="flex-1 px-4 py-2.5 bg-zinc-900 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                        />
                        <button
                            type="submit"
                            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                        >
                            <Search className="w-3.5 h-3.5" />
                            Prüfen
                        </button>
                    </form>
                </div>
            ) : (
                <div className="bg-zinc-900 border border-white/10 p-6 rounded-3xl max-w-sm w-full space-y-5 shadow-2xl">
                    <div className="text-center">
                        <div className="text-zinc-500 text-xs font-bold uppercase tracking-widest mb-1">Erkannter EAN-Code</div>
                        <div className="text-xl font-mono font-bold text-zinc-100">{scanResult}</div>
                    </div>

                    {loading ? (
                        <div className="text-center text-zinc-400 text-sm py-6">Suche in Historie & OpenFoodFacts...</div>
                    ) : productData?.found ? (
                        <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-2xl space-y-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block">
                                {productData.source === 'history' ? 'In deiner Einkaufshistorie' : 'OpenFoodFacts Treffer'}
                            </span>
                            <h3 className="font-bold text-white text-base">{productData.product.name}</h3>
                            {productData.product.store && (
                                <p className="text-xs text-zinc-400">
                                    Quelle / Markt: <span className="text-zinc-200 font-medium">{productData.product.store}</span>
                                </p>
                            )}
                            {productData.product.lastPrice !== null && productData.product.lastPrice !== undefined && (
                                <p className="text-xs text-zinc-400">
                                    Letzter bekannter Preis:{' '}
                                    <span className="text-emerald-300 font-bold font-mono">{Number(productData.product.lastPrice).toFixed(2)} €</span>
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="p-4 bg-zinc-950 border border-white/5 rounded-2xl text-center">
                            <p className="text-zinc-400 text-xs">
                                Produkt noch nicht in deiner Einkaufshistorie vorhanden.
                            </p>
                        </div>
                    )}

                    {addedSuccess ? (
                        <div className="py-3 px-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Im Inventar gespeichert!
                        </div>
                    ) : (
                        <button
                            onClick={handleAddToInventory}
                            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-xs uppercase tracking-wider text-white flex items-center justify-center gap-2 transition-colors"
                        >
                            <ShoppingCart className="w-4 h-4" />
                            Ins Inventar / Einkaufsliste übernehmen
                        </button>
                    )}

                    <button
                        onClick={() => { setScanResult(null); setProductData(null); setAddedSuccess(false); }}
                        className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 rounded-xl font-bold text-xs text-zinc-300 transition-colors"
                    >
                        Weiteres Produkt scannen
                    </button>
                </div>
            )}
        </div>
    );
}
