-- K1: User.createdAt / User.updatedAt fehlten in den Migrationen (das Schema hat sie seit Langem).
-- Von Hand geschrieben statt generiert: Prismas Vorschlag setzt updatedAt (NOT NULL) beim
-- Kopieren nicht und würde bei vorhandenen Nutzern scheitern. Bestehende Nutzer bekommen
-- den Zeitpunkt der Migration als createdAt/updatedAt.
-- Die Live-Datenbank (per `prisma db push` angelegt) hat beide Spalten bereits und wird
-- nur als "angewendet" markiert (Baselining), diese Datei läuft dort nicht.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" DATETIME,
    "image" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_User" ("id", "name", "email", "emailVerified", "image", "isDemo", "createdAt", "updatedAt")
SELECT "id", "name", "email", "emailVerified", "image", "isDemo", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
