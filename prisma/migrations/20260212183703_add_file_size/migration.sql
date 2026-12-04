-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Receipt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "internalId" TEXT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL DEFAULT 0,
    "date" DATETIME NOT NULL,
    "dueDate" DATETIME,
    "amount" REAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" TEXT NOT NULL,
    "ocrText" TEXT,
    "aiSummary" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawTextLabels" TEXT,
    "ocrSearchTags" TEXT,
    "warrantyEndDate" DATETIME,
    "isSubscription" BOOLEAN NOT NULL DEFAULT false,
    "subscriptionFrequency" TEXT,
    "isPossibleDuplicate" BOOLEAN NOT NULL DEFAULT false,
    "priceShock" BOOLEAN NOT NULL DEFAULT false,
    "healthData" TEXT,
    "disposalData" TEXT,
    "meterReading" TEXT,
    "inventory" TEXT,
    CONSTRAINT "Receipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Receipt" ("aiSummary", "amount", "category", "createdAt", "currency", "date", "disposalData", "dueDate", "fileUrl", "healthData", "id", "internalId", "inventory", "isPossibleDuplicate", "isSubscription", "meterReading", "ocrSearchTags", "ocrText", "priceShock", "rawTextLabels", "status", "subscriptionFrequency", "title", "userId", "warrantyEndDate") SELECT "aiSummary", "amount", "category", "createdAt", "currency", "date", "disposalData", "dueDate", "fileUrl", "healthData", "id", "internalId", "inventory", "isPossibleDuplicate", "isSubscription", "meterReading", "ocrSearchTags", "ocrText", "priceShock", "rawTextLabels", "status", "subscriptionFrequency", "title", "userId", "warrantyEndDate" FROM "Receipt";
DROP TABLE "Receipt";
ALTER TABLE "new_Receipt" RENAME TO "Receipt";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
