# FinanzAssist

[Deutsch](#deutsch) · [English](#english)

## Deutsch

FinanzAssist ist ein selbst gehosteter Finanzassistent. Belege (Foto oder PDF) werden hochgeladen und von einer **lokalen KI (Ollama)** ausgelesen. Daraus entstehen Übersichten zu Ausgaben, Budgets, Abos, Garantien, Preisen und Zählerständen. Deine Daten bleiben auf deinem eigenen Rechner/Server.

> **Status: früh (early stage).** Das Projekt ist in Entwicklung, Beiträge sind willkommen (siehe [CONTRIBUTING.md](CONTRIBUTING.md)).

### Funktionen

- Belege hochladen (Foto/PDF/HEIC) und per Ollama auslesen; ohne KI greift eine Offline-Heuristik
- Positionen pro Beleg, Kategorien, Preisvergleich/Preisalarm
- Budgets pro Kategorie und Sparziele
- Abos und Garantien mit Fälligkeiten
- Zählerstände (Strom, Wasser, Gas)
- Export (Excel, ZIP für die Steuer)
- Finanz-Chat über deine Belege
- Optional: Telegram-Eingang, Webhook, Gemini statt lokaler KI

### Screenshots

Alle Screenshots zeigen ausschließlich erfundene Demo-Daten (Demo-Login).

| | |
|---|---|
| ![Übersicht](docs/screenshots/dashboard.png) | ![Budget](docs/screenshots/budget.png) |
| ![Dokumente](docs/screenshots/dokumente.png) | ![Fixkosten](docs/screenshots/fixkosten.png) |


### Schnellstart lokal

Voraussetzung: Node.js ≥ 22.12 und (für die KI) ein laufender [Ollama](https://ollama.com)-Server.

```bash
cp .env.example .env.local     # AUTH_SECRET setzen: openssl rand -hex 32
npm ci
npx prisma migrate deploy      # legt prisma/dev.db an
npm run seed                   # erfundene Demo-Daten (optional)
npm run dev                    # http://localhost:3000
```

Für den Demo-Login ohne Google-Konto in `.env.local` `DEMO_LOGIN_ENABLED=true` setzen – **nur lokal**.
Für den Google-Login `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` eintragen.

### Schnellstart Docker

```bash
cp .env.example .env           # AUTH_SECRET, Google-Zugang und ggf. ALLOWED_EMAILS eintragen
docker compose up -d --build
docker compose --profile tools run --rm migrate              # Datenbank anlegen (prisma migrate deploy)
docker compose exec ollama ollama pull qwen3.5:4b            # KI-Modell laden (oder ein anderes, dann OLLAMA_MODEL setzen)
```

Die App läuft dann auf `http://127.0.0.1:3000` (Port nur lokal gebunden). Daten liegen in den Docker-Volumes `db`, `uploads` und `ollama`. Nach einem Update (`git pull && docker compose up -d --build`) den `migrate`-Schritt erneut ausführen. Für Zugriff von außen einen Reverse-Proxy mit HTTPS oder Tailscale davorschalten. Eine Variante mit Git-Checkout und optionalen Auto-Updates steht in [`deploy/README.md`](deploy/README.md).

### Konfiguration

Alle Umgebungsvariablen (Pflicht/optional, mit Erklärung) stehen in [`.env.example`](.env.example). Die SQLite-Datenbank liegt fest unter `prisma/dev.db`.

### Sicherheitshinweise

- Die App **nicht ungeschützt ins Internet stellen.** Betreibe sie im Heimnetz, hinter Tailscale/VPN oder hinter einem Reverse-Proxy mit HTTPS.
- `DEMO_LOGIN_ENABLED` in Produktion **aus** lassen.
- `ALLOWED_EMAILS` setzen, damit sich nur deine Google-Konten anmelden können.
- `AUTH_SECRET`, `API_SECRET`, `CRON_SECRET` zufällig erzeugen (`openssl rand -hex 32`); ohne `API_SECRET`/`CRON_SECRET` bleiben die jeweiligen Schnittstellen gesperrt.
- Gemini sendet Belegdaten an Google – wer das nicht will, nutzt nur Ollama.
- Sicherheitslücken bitte privat melden: [SECURITY.md](SECURITY.md).

### Prüfbefehle

```bash
npm run typecheck   # TypeScript
npm test            # Vitest
npm run lint        # ESLint
npm run build       # Production-Build
```

Dieselben Schritte laufen in `.github/workflows/ci.yml`, ergänzt um Browser-Test und Secret-Scan (gitleaks).

### Projektstruktur

```
app/               Next.js App Router: Seiten, API-Routen, Komponenten
app/lib/           Fachlogik (Dokumente, Analysen, Ollama, Upload-Schutz, Export …)
prisma/            Schema, Migrationen, Demo-Daten (seed.mjs)
tests/             Vitest-Tests
deploy/            Server-Betrieb mit Git-Checkout und Auto-Update (optional)
docs/screenshots/  Screenshots (nur Demo-Daten)
```

### Lizenz

[GNU AGPL-3.0](LICENSE). Wer die Software verändert und als Netzwerkdienst anbietet, muss den Quellcode bereitstellen.

---

## English

FinanzAssist is a self-hosted personal finance assistant. You upload receipts (photo or PDF) and a **local AI (Ollama)** reads them. The app then gives you overviews of spending, budgets, subscriptions, warranties, prices and meter readings. Your data stays on your own machine/server.

> **Status: early stage.** Under active development, contributions are welcome (see [CONTRIBUTING.md](CONTRIBUTING.md)).

### Features

- Upload receipts (photo/PDF/HEIC) and extract them with Ollama; an offline heuristic is used without AI
- Line items per receipt, categories, price comparison / price alerts
- Budgets per category and savings goals
- Subscriptions and warranties with due dates
- Meter readings (electricity, water, gas)
- Export (Excel, ZIP for tax purposes)
- Finance chat over your receipts
- Optional: Telegram intake, webhook, Gemini instead of local AI

### Screenshots

All screenshots show made-up demo data only (demo login).

| | |
|---|---|
| ![Übersicht](docs/screenshots/dashboard.png) | ![Budget](docs/screenshots/budget.png) |
| ![Dokumente](docs/screenshots/dokumente.png) | ![Fixkosten](docs/screenshots/fixkosten.png) |


### Quick start (local)

Requires Node.js ≥ 22.12 and, for AI features, a running [Ollama](https://ollama.com) server.

```bash
cp .env.example .env.local     # set AUTH_SECRET: openssl rand -hex 32
npm ci
npx prisma migrate deploy      # creates prisma/dev.db
npm run seed                   # made-up demo data (optional)
npm run dev                    # http://localhost:3000
```

For the demo login without a Google account set `DEMO_LOGIN_ENABLED=true` in `.env.local` – **local use only**.
For Google login fill in `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`.

### Quick start (Docker)

```bash
cp .env.example .env           # fill in AUTH_SECRET, Google credentials and ideally ALLOWED_EMAILS
docker compose up -d --build
docker compose --profile tools run --rm migrate              # create the database (prisma migrate deploy)
docker compose exec ollama ollama pull qwen3.5:4b            # pull the AI model (or another one and set OLLAMA_MODEL)
```

The app is then available at `http://127.0.0.1:3000` (port bound to localhost only). Data lives in the Docker volumes `db`, `uploads` and `ollama`. After an update (`git pull && docker compose up -d --build`) run the `migrate` step again. For access from outside put a reverse proxy with HTTPS or Tailscale in front. A variant with a git checkout and optional auto-updates is described in [`deploy/README.md`](deploy/README.md) (German).

### Configuration

All environment variables (required/optional, with explanations) are listed in [`.env.example`](.env.example). The SQLite database path is fixed to `prisma/dev.db`.

### Security notes

- **Do not expose the app to the internet unprotected.** Run it on a home network, behind Tailscale/VPN, or behind a reverse proxy with HTTPS.
- Keep `DEMO_LOGIN_ENABLED` **off** in production.
- Set `ALLOWED_EMAILS` so that only your Google accounts can sign in.
- Generate `AUTH_SECRET`, `API_SECRET`, `CRON_SECRET` randomly (`openssl rand -hex 32`); without `API_SECRET`/`CRON_SECRET` the respective endpoints stay locked.
- Gemini sends receipt data to Google – use Ollama only if you do not want that.
- Report vulnerabilities privately: [SECURITY.md](SECURITY.md).

### Checks

```bash
npm run typecheck   # TypeScript
npm test            # Vitest
npm run lint        # ESLint
npm run build       # production build
```

The same steps run in `.github/workflows/ci.yml`, plus a browser test and a secret scan (gitleaks).

### Project structure

```
app/               Next.js App Router: pages, API routes, components
app/lib/           Domain logic (documents, analytics, Ollama, upload protection, export …)
prisma/            Schema, migrations, demo data (seed.mjs)
tests/             Vitest tests
deploy/            Server setup with git checkout and auto-update (optional)
docs/screenshots/  Screenshots (demo data only)
```

### License

[GNU AGPL-3.0](LICENSE). If you modify the software and offer it as a network service, you must make the source available.
