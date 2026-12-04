# Mitwirken / Contributing

## Deutsch

Beiträge sind willkommen – das Projekt ist in einer frühen Phase.

**Setup**

```bash
cp .env.example .env.local     # AUTH_SECRET setzen (openssl rand -hex 32); lokal DEMO_LOGIN_ENABLED=true
npm ci
npx prisma migrate deploy
npm run seed                   # erfundene Demo-Daten
npm run dev
```

**Ablauf**

1. Fork erstellen, Branch von `main` anlegen (z. B. `fix/kurze-beschreibung`).
2. Änderung klein und fokussiert halten.
3. Vor dem Pull Request müssen diese Befehle grün sein:
   `npm run typecheck && npm test && npm run lint && npm run build`
4. Pull Request gegen `main` öffnen und beschreiben, was und warum.

**Regeln**

- **Niemals echte Belege, Kontodaten oder andere Finanzdaten** in Issues, Pull Requests, Tests oder Screenshots. Nutze erfundene Daten.
- Keine Zugangsdaten, `.env`-Dateien, echten Hostnamen oder IP-Adressen committen.
- Für Finanz-, Upload-, Auth- und Sicherheitslogik sind **Tests erforderlich**. Bestehende Tests nicht abschwächen.
- Sicherheitslücken nicht öffentlich melden, sondern wie in [SECURITY.md](SECURITY.md) beschrieben.
- Mit einem Beitrag stimmst du zu, dass er unter der [AGPL-3.0](LICENSE) veröffentlicht wird.

## English

Contributions are welcome – the project is at an early stage.

**Setup**

```bash
cp .env.example .env.local     # set AUTH_SECRET (openssl rand -hex 32); DEMO_LOGIN_ENABLED=true locally
npm ci
npx prisma migrate deploy
npm run seed                   # made-up demo data
npm run dev
```

**Workflow**

1. Fork the repo and branch off `main` (e.g. `fix/short-description`).
2. Keep changes small and focused.
3. Before opening a pull request, this must pass:
   `npm run typecheck && npm test && npm run lint && npm run build`
4. Open a PR against `main` and explain what and why.

**Rules**

- **Never include real receipts, bank data or other financial data** in issues, PRs, tests or screenshots. Use made-up data.
- Do not commit credentials, `.env` files, real hostnames or IP addresses.
- **Tests are required** for financial, upload, auth and security logic. Do not weaken existing tests.
- Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
- By contributing you agree that your work is released under the [AGPL-3.0](LICENSE).
