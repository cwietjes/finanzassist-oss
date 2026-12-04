export type DocumentCategory =
    | 'Lebensmittel'
    | 'Mobilität'
    | 'Gastronomie'
    | 'Wohnen'
    | 'Freizeit'
    | 'Finanzen'
    | 'Steuern'
    | 'Gesundheit'
    | 'Abfall'
    | 'Energie'
    | 'Inventar'
    | 'Einkäufe'
    | 'Sonstiges';

export const ALL_CATEGORIES: DocumentCategory[] = [
    'Lebensmittel',
    'Mobilität',
    'Gastronomie',
    'Wohnen',
    'Energie',
    'Gesundheit',
    'Freizeit',
    'Finanzen',
    'Steuern',
    'Abfall',
    'Inventar',
    'Einkäufe',
    'Sonstiges',
];

export type PaymentStatus = 'paid' | 'pending' | 'overdue';

export interface HealthData {
    doctorName?: string;
    specialty?: string;
    diagnosis?: string;
    appointmentDate?: string;
}

export interface DisposalData {
    wasteType?: string; // 'Restmüll', 'Bio', 'Gelber Sack', 'Papier'
    nextPickup?: string;
    street?: string;
}

export interface MeterReading {
    type: 'electricity' | 'water' | 'gas';
    value: number;
    unit: string;
}

export interface InventoryData {
    expiryDate?: string;
    estimatedDuration?: string; // '7 days', '1 year'
}

export interface LineItem {
    id?: string;
    documentId?: string;
    productName: string;
    amount: number;
    currency: string;
    quantity: number;
    category?: string;
    brandName?: string;
    brandType?: 'Brand' | 'StoreBrand' | 'Unknown';
    expiryDate?: string; // Für Smart Inventory
    priceShock?: boolean; // Für Preisschock-Warnung (>10% Anstieg)
}

export interface UserSettings {
    id?: string;
    userId?: string;
    theme: string;
    currency: string;
}

export interface Document {
    /** Eindeutige interne ID (UUID/CUID) */
    id: string;

    /** Lesbare ID für Aktenzeichen etc. (z.B. DOC-2026-001) */
    internalId?: string;

    /** Titel des Dokuments (z.B. "Rechnung Stadtwerke") */
    title: string;

    /** Kategorie zur Einordnung */
    category: DocumentCategory;

    /** Original-Link zum Bild (Cloud/Lokal) */
    fileUrl: string;

    /** Datum des Dokuments */
    date: string; // ISO String

    /** Original Date Object (Server-internal) */
    originalDate?: Date;

    /** Fälligkeitsdatum */
    dueDate?: string; // ISO String

    /** Extrahierter Betrag */
    amount: number;

    /** Währung */
    currency: string;

    /** Status der Zahlung */
    status: PaymentStatus;

    /** Erkannter Text (OCR) für Suche */
    ocrText?: string;

    /** Kurze KI-Zusammenfassung */
    aiSummary?: string;

    /** Erstellt am */
    createdAt: string;

    /** Extrahierte Einzelposten (optional) */
    lineItems?: LineItem[];

    /** OCR Labels für Suche (z.B. Seriennummern) */
    rawTextLabels?: string[];

    /** Zusätzliche Tags für die Suche (z.B. Seriennummern vom Nutzer) */
    ocrSearchTags?: string[];

    /** Garantie-Enddatum (ISO String) */
    warrantyEndDate?: string;

    /** Ist dies ein Abo? */
    isSubscription?: boolean;

    /** Frequenz des Abos */
    subscriptionFrequency?: 'monthly' | 'yearly' | 'weekly' | null;

    /** Mögliche Dublette? */
    isPossibleDuplicate?: boolean;

    /** Neue Felder für Universal Life OS */
    healthData?: HealthData;
    disposalData?: DisposalData;
    meterReading?: MeterReading;
    inventory?: InventoryData;
    priceShock?: boolean;
    fileSize?: number;
}
