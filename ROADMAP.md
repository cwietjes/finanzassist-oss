# ROADMAP – FinanzAssist

> Status: **Phasen 1–4 erledigt, `npm audit`: 0 Lücken** · offen: Phase 5 (neue Funktionen)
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

## Phase 5 – Open Source & neue Funktionen

- ✅ Self-Hosting per Docker Compose, Demo-Daten (`npm run seed`), Beitragsregeln, Sicherheitsrichtlinie
- ⬜ Screenshots mit Demo-Daten (`docs/screenshots/`)
- ⬜ Konfigurierbare Datenbank-URL (`DATABASE_URL`) statt fest verdrahtetem `file:./dev.db`
- ⬜ Weitere Sprachen für die Oberfläche
- ⬜ Wünsche aus der Community sammeln (Issues)

## Arbeitsregeln (Kurzfassung)

- Jede Aufgabe eigener Branch und Pull Request, Qualitätskette: umsetzen → Tests → Review.
- Keine Secrets oder echten Finanzdaten in Code, Tests, Issues oder an externe KI-Dienste.
