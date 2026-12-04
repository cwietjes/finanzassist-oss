/**
 * Einheitliche Bedeutung von LineItem.amount: GESAMTPREIS der Zeile
 * (Menge × Einzelpreis), so wie er rechts auf dem Kassenbon steht.
 * Darauf verlassen sich Summen, Statistik und Preisalarm (Einzelpreis = amount / quantity).
 *
 * Die KI liefert bei Mengen > 1 aber manchmal den Einzelpreis. Diese Funktion
 * erkennt das am Abgleich mit der Belegsumme und rechnet dann um.
 */

type Item = { amount: number; quantity: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function normalizeLineItemTotals<T extends Item>(items: T[], documentTotal: number): T[] {
    if (!items.length || !(documentTotal > 0)) return items;
    if (!items.some((i) => i.quantity > 1)) return items;

    const sumAsIs = items.reduce((s, i) => s + (i.amount || 0), 0);
    const sumTimesQty = items.reduce((s, i) => s + (i.amount || 0) * (i.quantity || 1), 0);

    const diffAsIs = Math.abs(sumAsIs - documentTotal);
    const diffTimesQty = Math.abs(sumTimesQty - documentTotal);
    const tolerance = Math.max(0.05, documentTotal * 0.02); // 2 % oder 5 Cent

    // Nur umrechnen, wenn die Einzelpreis-Deutung eindeutig zur Belegsumme passt
    if (diffTimesQty <= tolerance && diffAsIs > tolerance) {
        return items.map((i) => ({ ...i, amount: round2((i.amount || 0) * (i.quantity || 1)) }));
    }
    return items;
}
