// Demo-Daten für lokale Entwicklung und Screenshots.
// Alle Daten sind erfunden (fiktive Händler, runde Fantasiebeträge).
//
// Aufruf:  npm run seed
// Optional: DATABASE_URL=file:/pfad/zur/test.db npm run seed  (überschreibt die Datenbank aus schema.prisma)
//
// Das Skript ist idempotent: Es löscht ausschließlich die Daten des Demo-Nutzers
// (feste ID unten) und legt sie neu an. Andere Nutzer bleiben unberührt.
import { PrismaClient } from '@prisma/client';

export const DEMO_USER_ID = 'demo-seed-user';
const DEMO_EMAIL = 'demo@example.invalid';

const prisma = process.env.DATABASE_URL
    ? new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } })
    : new PrismaClient();

/** Datum relativ zu heute: vor `monthsAgo` Monaten am `day`. Tag. */
function d(monthsAgo, day) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, 12, 0, 0));
}

const items = (list) => list.map(([productName, amount, category, quantity = 1]) => ({
    productName, amount, category, quantity, currency: 'EUR',
}));

// [Titel, Kategorie, Datum, Positionen]
const RECEIPTS = [
    ['Frischemarkt Musterstadt', 'Lebensmittel', d(2, 4), items([['Vollkornbrot', 2.49, 'Lebensmittel'], ['Milch 1 l', 1.19, 'Lebensmittel', 2], ['Äpfel 1 kg', 2.99, 'Lebensmittel'], ['Nudeln 500 g', 1.29, 'Lebensmittel', 2]])],
    ['Frischemarkt Musterstadt', 'Lebensmittel', d(2, 14), items([['Kaffee 500 g', 6.49, 'Lebensmittel'], ['Joghurt', 0.79, 'Lebensmittel', 4], ['Tomaten 500 g', 2.29, 'Lebensmittel']])],
    ['Drogerie Beispiel', 'Gesundheit', d(2, 9), items([['Zahnpasta', 2.45, 'Gesundheit'], ['Duschgel', 2.95, 'Gesundheit'], ['Waschmittel', 7.95, 'Wohnen']])],
    ['Tankstelle Nordring', 'Mobilität', d(2, 18), items([['Kraftstoff 38,5 l', 62.3, 'Mobilität']])],
    ['Baumarkt Heimwerk', 'Wohnen', d(2, 22), items([['Wandfarbe weiß 10 l', 39.99, 'Wohnen'], ['Malerrolle', 5.49, 'Wohnen'], ['Abdeckfolie', 3.99, 'Wohnen']])],
    ['Frischemarkt Musterstadt', 'Lebensmittel', d(1, 3), items([['Vollkornbrot', 2.59, 'Lebensmittel'], ['Milch 1 l', 1.25, 'Lebensmittel', 2], ['Eier 10 Stück', 3.29, 'Lebensmittel'], ['Käse 200 g', 2.79, 'Lebensmittel']])],
    ['Drogerie Beispiel', 'Gesundheit', d(1, 8), items([['Shampoo', 3.45, 'Gesundheit'], ['Handseife', 1.95, 'Gesundheit', 2]])],
    ['Tankstelle Nordring', 'Mobilität', d(1, 12), items([['Kraftstoff 41,2 l', 68.9, 'Mobilität']])],
    ['Frischemarkt Musterstadt', 'Lebensmittel', d(1, 17), items([['Kaffee 500 g', 6.99, 'Lebensmittel'], ['Bananen 1 kg', 1.79, 'Lebensmittel'], ['Butter', 2.39, 'Lebensmittel']])],
    ['Baumarkt Heimwerk', 'Wohnen', d(1, 24), items([['LED-Lampe 4er-Set', 9.99, 'Wohnen'], ['Silikon Kartusche', 6.49, 'Wohnen']])],
    ['Bistro Zum Beispiel', 'Gastronomie', d(1, 26), items([['Mittagsmenü', 9.9, 'Gastronomie', 2], ['Getränke', 3.6, 'Gastronomie']])],
    ['Frischemarkt Musterstadt', 'Lebensmittel', d(0, 2), items([['Vollkornbrot', 2.69, 'Lebensmittel'], ['Milch 1 l', 1.29, 'Lebensmittel', 2], ['Äpfel 1 kg', 3.19, 'Lebensmittel'], ['Nudeln 500 g', 1.39, 'Lebensmittel', 2]])],
    ['Tankstelle Nordring', 'Mobilität', d(0, 6), items([['Kraftstoff 36,0 l', 61.2, 'Mobilität']])],
    ['Drogerie Beispiel', 'Gesundheit', d(0, 9), items([['Zahnpasta', 2.65, 'Gesundheit'], ['Spülmittel', 1.45, 'Wohnen'], ['Taschentücher', 1.99, 'Gesundheit']])],
    ['Baumarkt Heimwerk', 'Wohnen', d(0, 11), items([['Schrauben-Set', 12.49, 'Wohnen'], ['Dübel 50 Stück', 4.99, 'Wohnen']])],
];

async function main() {
    // 1) Nur Daten des Demo-Nutzers entfernen (Kaskade löscht Belege, Positionen, Budgets, Ziele, Einstellungen).
    await prisma.user.deleteMany({ where: { id: DEMO_USER_ID, isDemo: true } });
    const clash = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
    if (clash && clash.isDemo) await prisma.user.delete({ where: { id: clash.id } });
    if (clash && !clash.isDemo) throw new Error(`E-Mail ${DEMO_EMAIL} gehört einem echten Nutzer – Abbruch.`);

    // 2) Demo-Nutzer
    await prisma.user.create({
        data: {
            id: DEMO_USER_ID,
            name: 'Demo Nutzer',
            email: DEMO_EMAIL,
            isDemo: true,
            settings: { create: { theme: 'dark', currency: 'EUR' } },
        },
    });

    // 3) Belege mit Positionen
    let n = 0;
    for (const [title, category, date, lineItems] of RECEIPTS) {
        n += 1;
        const amount = Math.round(lineItems.reduce((s, i) => s + i.amount * i.quantity, 0) * 100) / 100;
        await prisma.receipt.create({
            data: {
                userId: DEMO_USER_ID,
                internalId: `DEMO-${String(n).padStart(3, '0')}`,
                title, category, date, amount,
                currency: 'EUR',
                status: 'paid',
                fileUrl: '/placeholder-receipt.svg',
                aiSummary: `Erfundener Demo-Beleg: ${title}.`,
                lineItems: { create: lineItems },
            },
        });
    }

    // 4) Abos (zwei wiederkehrende Belege)
    const subs = [
        ['Streaming Beispiel', 'Freizeit', 12.99],
        ['Fitnessstudio Musterfit', 'Gesundheit', 29.9],
    ];
    for (const [title, category, amount] of subs) {
        for (const monthsAgo of [2, 1, 0]) {
            await prisma.receipt.create({
                data: {
                    userId: DEMO_USER_ID, title, category, amount, currency: 'EUR',
                    date: d(monthsAgo, 1), status: 'paid', fileUrl: '/placeholder-receipt.svg',
                    isSubscription: true, subscriptionFrequency: 'monthly',
                },
            });
        }
    }

    // 5) Garantie
    await prisma.receipt.create({
        data: {
            userId: DEMO_USER_ID, title: 'Kaffeemaschine Brühfix 200', category: 'Inventar',
            amount: 89.0, currency: 'EUR', date: d(2, 5), status: 'paid',
            fileUrl: '/placeholder-receipt.svg',
            warrantyEndDate: new Date(Date.UTC(new Date().getUTCFullYear() + 1, new Date().getUTCMonth(), 5, 12)),
        },
    });

    // 6) Zählerstände
    const meters = [
        ['Stromzähler', 'Energie', 'electricity', 'kWh', [4210, 4388, 4561]],
        ['Wasserzähler', 'Wohnen', 'water', 'm³', [112.4, 114.1, 115.9]],
    ];
    for (const [title, category, type, unit, values] of meters) {
        for (let i = 0; i < values.length; i++) {
            await prisma.receipt.create({
                data: {
                    userId: DEMO_USER_ID, title, category, amount: 0, currency: 'EUR',
                    date: d(2 - i, 28), status: 'paid', fileUrl: '/placeholder-receipt.svg',
                    meterReading: JSON.stringify({ type, value: values[i], unit }),
                },
            });
        }
    }

    // 7) Budgets und Sparziel
    await prisma.budget.createMany({
        data: [
            { userId: DEMO_USER_ID, category: 'Lebensmittel', amount: 350 },
            { userId: DEMO_USER_ID, category: 'Mobilität', amount: 150 },
        ],
    });
    await prisma.savingsGoal.create({
        data: {
            userId: DEMO_USER_ID, name: 'Urlaub (Demo)', targetAmount: 1200, savedAmount: 450,
            deadline: new Date(Date.UTC(new Date().getUTCFullYear() + 1, 5, 30, 12)),
        },
    });

    const count = await prisma.receipt.count({ where: { userId: DEMO_USER_ID } });
    console.log(`Demo-Daten angelegt: Nutzer-ID "${DEMO_USER_ID}", ${count} Einträge.`);
}

main()
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
