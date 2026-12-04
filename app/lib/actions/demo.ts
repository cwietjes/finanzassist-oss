'use server';

import prisma from '../prisma';
import { isDemoLoginEnabled } from '../security-flags';

const MAX_DEMO_USERS_PER_HOUR = 20;

export async function createDemoUser() {
    if (!isDemoLoginEnabled()) {
        return { success: false, error: 'Demo-Login ist deaktiviert' };
    }
    // Schutz gegen massenhaftes Anlegen von Demo-Konten
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentDemoUsers = await prisma.user.count({ where: { isDemo: true, createdAt: { gte: oneHourAgo } } });
    if (recentDemoUsers >= MAX_DEMO_USERS_PER_HOUR) {
        return { success: false, error: 'Zu viele Demo-Zugänge in kurzer Zeit – bitte später erneut versuchen.' };
    }
    try {
        const now = new Date();
        const inFiveDays = new Date(now.getTime() + 86400000 * 5);
        const inTwelveDays = new Date(now.getTime() + 86400000 * 12);
        const inFortyFiveDays = new Date(now.getTime() + 86400000 * 45);
        const twoDaysAgo = new Date(now.getTime() - 86400000 * 2);
        const fiveDaysAgo = new Date(now.getTime() - 86400000 * 5);
        const tenDaysAgo = new Date(now.getTime() - 86400000 * 10);

        // 1. Create Demo User
        const user = await prisma.user.create({
            data: {
                isDemo: true,
                name: 'Sandbox Demo',
                email: `demo-${Date.now()}@example.com`,
            }
        });

        // 2. Seed Budgets
        await prisma.budget.createMany({
            data: [
                { userId: user.id, category: 'Lebensmittel', amount: 450 },
                { userId: user.id, category: 'Mobilität', amount: 200 },
                { userId: user.id, category: 'Wohnen', amount: 1100 },
                { userId: user.id, category: 'Energie', amount: 180 },
                { userId: user.id, category: 'Freizeit', amount: 250 },
                { userId: user.id, category: 'Gastronomie', amount: 150 },
            ]
        });

        // 3. Seed Realistic Life-OS Receipts
        const demoReceipts = [
            {
                userId: user.id,
                internalId: 'DOC-2026-1001',
                title: 'EDEKA Center',
                amount: 35.43,
                date: now,
                category: 'Lebensmittel',
                fileUrl: '/placeholder-receipt.svg',
                fileSize: 1024 * 420,
                status: 'paid',
                priceShock: true,
                aiSummary: 'Wocheneinkauf Lebensmittel inkl. Marken- und Eigenmarkenprodukten.',
                ocrText: 'EDEKA Bio Vollmilch 1.45 Barilla Pasta 2.29 Alpro Haferdrink 2.99 Gut&Günstig Butter 1.99',
                lineItems: {
                    create: [
                        { productName: 'Bio Vollmilch 3,8%', amount: 2.90, quantity: 2, category: 'Lebensmittel', brandType: 'StoreBrand', brandName: 'GUT&GÜNSTIG' },
                        { productName: 'Barilla Spaghetti No.5', amount: 4.58, quantity: 2, category: 'Lebensmittel', brandType: 'Brand', brandName: 'Barilla', priceShock: true },
                        { productName: 'Alpro Barista Hafer', amount: 8.97, quantity: 3, category: 'Lebensmittel', brandType: 'Brand', brandName: 'Alpro' },
                        { productName: 'Frische Erdbeeren 500g', amount: 3.99, quantity: 1, category: 'Lebensmittel', brandType: 'StoreBrand' },
                        { productName: 'Lavazza Crema e Gusto', amount: 14.99, quantity: 1, category: 'Lebensmittel', brandType: 'Brand', brandName: 'Lavazza' },
                    ]
                }
            },
            {
                userId: user.id,
                internalId: 'DOC-2026-1002',
                title: 'Aral Tankstelle',
                amount: 68.40,
                date: twoDaysAgo,
                category: 'Mobilität',
                fileUrl: '/placeholder-receipt.svg',
                fileSize: 1024 * 350,
                status: 'paid',
                aiSummary: 'Tankbeleg Super E10 (38,2 Liter).',
                ocrText: 'Aral Super E10 38,2L x 1,79 EUR',
                lineItems: {
                    create: [
                        { productName: 'Super E10 Kraftstoff', amount: 68.40, quantity: 1, category: 'Mobilität', brandType: 'Brand', brandName: 'Aral' },
                    ]
                }
            },
            {
                userId: user.id,
                internalId: 'DOC-2026-1003',
                title: 'Stadtwerke Stromabschlag',
                amount: 95.00,
                date: fiveDaysAgo,
                dueDate: inFiveDays,
                category: 'Energie',
                fileUrl: '/placeholder-receipt.svg',
                fileSize: 1024 * 512,
                status: 'pending',
                isSubscription: true,
                subscriptionFrequency: 'monthly',
                aiSummary: 'Monatlicher Abschlag Strom inkl. Zählerstandsmeldung (2.480 kWh).',
                meterReading: JSON.stringify({ type: 'electricity', value: 2480, unit: 'kWh' }),
                lineItems: {
                    create: [
                        { productName: 'Ökostrom Tarif Basis', amount: 95.00, quantity: 1, category: 'Energie', brandType: 'Brand' },
                    ]
                }
            },
            {
                userId: user.id,
                internalId: 'DOC-2026-1004',
                title: 'MediaMarkt – Sony Kopfhörer',
                amount: 249.00,
                date: tenDaysAgo,
                warrantyEndDate: inFortyFiveDays,
                category: 'Freizeit',
                fileUrl: '/placeholder-receipt.svg',
                fileSize: 1024 * 620,
                status: 'paid',
                aiSummary: 'Kaufbeleg Sony WH-1000XM5 mit hinterlegter Herstellergarantie.',
                ocrSearchTags: JSON.stringify(['SN-88492019', 'WH1000XM5']),
                lineItems: {
                    create: [
                        { productName: 'Sony WH-1000XM5 ANC Kopfhörer', amount: 249.00, quantity: 1, category: 'Freizeit', brandType: 'Brand', brandName: 'Sony' },
                    ]
                }
            },
            {
                userId: user.id,
                internalId: 'DOC-2026-1005',
                title: 'Praxis Dr. med. Stein – Vorsorge',
                amount: 0,
                date: now,
                category: 'Gesundheit',
                fileUrl: '/placeholder-receipt.svg',
                fileSize: 1024 * 210,
                status: 'paid',
                aiSummary: 'Terminbestätigung für den jährlichen Gesundheits-Check-up.',
                healthData: JSON.stringify({
                    doctorName: 'med. M. Stein',
                    specialty: 'Innere Medizin & Kardiologie',
                    diagnosis: 'Jährlicher Check-up & Labor',
                    appointmentDate: inTwelveDays.toISOString(),
                }),
            },
            {
                userId: user.id,
                internalId: 'DOC-2026-1006',
                title: 'Stadtreinigung – Abfallkalender',
                amount: 0,
                date: now,
                category: 'Abfall',
                fileUrl: '/placeholder-receipt.svg',
                fileSize: 1024 * 180,
                status: 'paid',
                aiSummary: 'Nächste Abholung Gelber Sack & Altpapier.',
                disposalData: JSON.stringify({
                    wasteType: 'Gelber Sack & Papier',
                    nextPickup: inFiveDays.toISOString(),
                }),
            }
        ];

        for (const receipt of demoReceipts) {
            await prisma.receipt.create({
                data: receipt
            });
        }

        return { success: true, userId: user.id };
    } catch (error) {
        console.error('Error creating demo user:', error);
        return { success: false, error: 'Failed to create demo user' };
    }
}
