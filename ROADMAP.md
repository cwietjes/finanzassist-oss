# ROADMAP – FinanzAssist

> **English summary:** FinanzAssist is open source first. Every feature stays self-hostable with your own LLM; an optional hosted version adds encrypted storage and managed AI on top of the same codebase. Everything is designed to be GDPR-compliant, and external data (offers, coupons, manuals) comes only from official public APIs or partner programs, never from scraping. Planned milestones toward 1.0: hosting & security (phase 6), effortless capture incl. email import (7), search & product knowledge (8), reminders & calendar (9), smart shopping (10).

> Status: **Phasen 1–4 erledigt, `npm audit`: 0 Lücken** · offen: Phasen 5–10 (Weg zu 1.0)
> Legende: ⬜ offen · 🔄 in Arbeit · ✅ erledigt · ⏸ zurückgestellt

## Ist-Zustand

| Thema | Befund |
|---|---|
| Tech-Stack | Next.js 16 (App Router, Server Actions), React 19, TypeScript, Prisma 5 + SQLite, Auth.js v5 (Google-Login + optionaler Demo-Login), Tailwind 4 |
| KI im Produkt | Ollama (lokal, Modell per `OLLAMA_MODEL`, optionaler Fallback-Server), Gemini als Alternative, Offline-Heuristik ohne KI |
| Daten | SQLite-Datenbank und Beleg-Uploads lokal bzw. in Docker-Volumes |
| Tests | Vitest (`npm test`), CI über GitHub Actions |

## Phase 1 – Sicherheit ✅

| # | Problem | Status |
|---|---|---|
| S1 | Demo-Login ohne Prüfung → jetzt nur mit `DEMO_LOGIN_ENABLED=true` und nur für Demo-Nutzer | ✅ |
| S2 | Jeder angemeldete Nutzer konnte den serverweiten Gemini-Schlüssel überschreiben | ✅ |
| S3 | Pfad-Traversal über `fileUrl` (Lesen/Löschen beliebiger Dateien) | ✅ |
| S4 | `/uploads/*` ohne Anmeldung abrufbar | ✅ |
| S5 | `/api/ai/status` ohne Anmeldung | ✅ |
| S6 | Cron-Endpunkt und Telegram-Webhook ohne Secret offen | ✅ (fail closed) |
| S7 | Session-Update konnte Login-Token überschreiben | ✅ |

Zusätzlich: Paket-Lücken in `next`/`next-auth`/`sharp` aktualisiert, Lücken in `archiver`/`exceljs` per `overrides` geschlossen (dabei den ZIP-Steuer-Export repariert). Bewusst akzeptiert: JWT bleibt nach Abmeldung bis zum Ablauf gültig.

## Phase 2 – Grundlage für Weiterentwicklung

- ✅ Vitest + Tests (Pfad-Schutz, Demo-/Login-Schalter, Offline-Heuristik, Export, Zähler …)
- ✅ Pflicht-Checks: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`
- ✅ GitHub Actions (`.github/workflows/ci.yml`) bei jedem Push und PR, inkl. Secret-Scan
- ⬜ Weitere Tests für neue Fehlerbehebungen (jeweils mit dem Fix)

## Phase 3 – Fehler (Korrektheit) ✅

| # | Problem | Status |
|---|---|---|
| K1 | `User.createdAt/updatedAt` im Schema ohne Migration | ✅ |
| K2 | Wasserzähler: Einheit `m3` vs. `m³` | ✅ |
| K3 | Belegzuschnitt bei gedrehten Fotos falsch | ✅ |
| K4 | Datumsfelder konnten um einen Tag verrutschen (Zeitzone) | ✅ |
| K5 | Oberfläche zeigte festen Modellnamen | ✅ |
| K6 | Positionsbeträge uneinheitlich (Einzel- vs. Gesamtpreis) | ✅ |

## Phase 4 – Aufräumen ✅

- ✅ Ungenutzter Code und Pakete entfernt
- ✅ ESLint: 62 Fehler → 0, Lint blockiert in der CI
- ✅ README aktualisiert

## Grundsätze

1. **Open Source first.** Jede Funktion bleibt selbst hostbar, auch mit eigenem LLM (z. B. Ollama). Es gibt keine Funktion, die nur in einer gehosteten Version existiert.
2. **Optional gehostet.** Eine Cloud-Variante bietet Komfort (verwalteter Speicher, verwaltete KI, mehr Speicherplatz) auf derselben offenen Codebasis. Wer die nötige Infrastruktur hat, betreibt alles lokal.
3. **DSGVO-konform von Anfang an.** Datensparsamkeit, Hosting in der EU, Verschlüsselung, Auftragsverarbeitungsverträge mit Dienstleistern, Export und vollständige Löschung auf Knopfdruck, transparente Einwilligungen.
4. **Keine Scraper.** Externe Daten (Angebote, Coupons, Anleitungen, Kartendaten) kommen nur über offizielle, öffentliche Schnittstellen oder Partnerprogramme, unter Einhaltung der jeweiligen Nutzungsbedingungen.
5. **Wahlfreiheit bei der KI.** Jede KI-Funktion läuft über eine austauschbare LLM-Schicht: lokales Modell, eigener Server oder gehostetes Modell. Die Nutzerin oder der Nutzer entscheidet, wohin Daten gehen.

## Phase 5 – Open Source ✅

- ✅ Öffentliches Repo mit sauberer History, Lizenz AGPL-3.0
- ✅ Self-Hosting per Docker Compose inkl. Ollama, Demo-Daten (`npm run seed`)
- ✅ Beitragsregeln, Sicherheitsrichtlinie, private Meldung von Sicherheitslücken, Issue-Vorlagen
- ✅ Screenshots mit Demo-Daten (`docs/screenshots/`)
- ⬜ Docker-Compose-Weg in der CI testen
- ⬜ „Good first issues“ für neue Mitwirkende anlegen

## Phase 6 – Webbasiert, sicher, wahlweise gehostet oder lokal

- ⬜ Konfigurierbare Datenbank (`DATABASE_URL`, optional PostgreSQL für Mehrbenutzerbetrieb)
- ⬜ Mehrbenutzerfähigkeit mit sauberer Mandantentrennung
- ⬜ Verschlüsselung: Daten und Belege verschlüsselt speichern (at rest), pro Nutzer getrennte Schlüssel
- ⬜ Speicher-Abstraktion: lokales Dateisystem oder S3-kompatibler Speicher (EU-Anbieter)
- ⬜ Austauschbare LLM-Schicht: Ollama, eigener Server oder gehostetes Modell; pro Funktion wählbar
- ⬜ DSGVO-Paket: Datenexport, vollständige Kontolöschung, Verarbeitungsverzeichnis, Datenschutzerklärung als Vorlage, Protokoll ohne personenbezogene Inhalte
- ⬜ Ersteinrichtung im Browser statt manueller `.env`-Bearbeitung
- ⬜ Sicherheitsprüfung von Anmeldung, Uploads und Datenzugriff vor der ersten gehosteten Version

## Phase 7 – Mühelose Erfassung

- ✅ Belege per Upload, Ingest-Schnittstelle (z. B. n8n) und Telegram, Auslesen per KI mit Offline-Heuristik als Rückfall
- ⬜ Schnelleres, robusteres OCR (Vorverarbeitung, kleinere Modelle, Messung mit synthetischen Testbelegen)
- ⬜ Rechnungen aus E-Mails importieren (IMAP bzw. offizielle Mail-APIs mit OAuth, nur ausgewählte Ordner/Absender, mit Einwilligung)
- ⬜ Erkennung von Dubletten (gleiche Rechnung per Mail und Foto)

## Phase 8 – Finden statt Suchen

- ⬜ Volltextsuche über Belege und Positionen („Bohrmaschine vom letzten Frühjahr“) mit direkter Anzeige des passenden Belegs (Rechnung, Kassenzettel)
- ⬜ Semantische Suche über die gewählte LLM-Schicht
- ⬜ Produktwissen: zu gekauften Produkten Bedienungsanleitung, Hilfe- und FAQ-Seiten verknüpfen (über offizielle Such- bzw. Hersteller-APIs, Links statt Kopien)

## Phase 9 – Erinnerungen & Kalender

- ✅ Garantien erfassen, Status bezahlt/offen für Rechnungen, Erinnerungen per Cron/Telegram
- ⬜ Garantie- und Fälligkeitsdaten als Kalender-Abo (iCal) für jeden Kalender
- ⬜ Hinweise vor Garantieablauf (konfigurierbare Vorlaufzeit)
- ⬜ Zahlungserinnerungen für offene Rechnungen, erledigt durch Abhaken „bezahlt“ (in App, Kalender-Link und Telegram)
- ⬜ Benachrichtigungskanäle wählbar (E-Mail, Push, Telegram)

## Phase 10 – Schlauer einkaufen

- ✅ Preisverlauf und Preisvergleich über Geschäfte, Abo-Übersicht
- ⬜ Einkaufsgewohnheiten lernen und abschätzen, wann Produkte aufgebraucht sind (lokal berechnet)
- ⬜ Einkaufsvorschläge und Einkaufsliste daraus ableiten
- ⬜ Aktuelle Angebote passend zu den eigenen Produkten (nur über offizielle Schnittstellen bzw. Partnerprogramme von Händlern und Angebotsportalen, kein Scraping)
- ⬜ Coupons passend zur Einkaufsliste (nur offizielle Quellen)
- ⬜ Einkaufsroute über mehrere Geschäfte optimieren (offene Kartendienste wie OpenStreetMap/OSRM, selbst hostbar)

## Später

- ⬜ Weitere Sprachen für die Oberfläche
- ⬜ Mobile App bzw. installierbare Web-App (PWA)
- ⬜ Wünsche aus der Community sammeln (Issues)

## Arbeitsregeln (Kurzfassung)

- Jede Aufgabe eigener Branch und Pull Request, Qualitätskette: umsetzen → Tests → Review.
- Keine Secrets oder echten Finanzdaten in Code, Tests, Issues oder an externe KI-Dienste.
