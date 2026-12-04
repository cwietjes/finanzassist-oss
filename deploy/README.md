# Deployment auf einem eigenen Server

> Für einen schnellen Start reicht das `docker-compose.yml` im Repo-Root (siehe Haupt-README).
> Dieser Ordner beschreibt eine Variante für einen dauerhaft laufenden Server/VM mit
> Git-Checkout und optionalen automatischen Updates. Zugriff von außen am besten über
> Tailscale oder einen Reverse-Proxy mit HTTPS – den Port nicht ungeschützt ins Internet öffnen.

## Aufbau auf dem Server (`/opt/finanzassist`)

```
/opt/finanzassist/
├── docker-compose.yml   # Kopie von deploy/docker-compose.yml (update.sh aktualisiert sie)
├── .env                 # Server-Einstellungen (siehe .env.example), NICHT im Repo
├── app.env              # Schlüssel (Google, Auth.js …), NICHT im Repo
└── app/                 # Git-Checkout dieses Repos (idealerweise mit read-only Deploy-Key)
```

Daten liegen in Docker-Volumes und überstehen Updates:

- `db` → `/app/prisma` (SQLite-Datenbank)
- `uploads` → `/app/public/uploads` (Belegfotos)

`Dockerfile.vm` unterscheidet sich vom normalen `Dockerfile` nur darin, dass es die
Windows-only-Pakete (`@img/sharp-win32-x64`, `lightningcss-win32-x64-msvc`) vor `npm install` entfernt.

## Update einspielen

```bash
/opt/finanzassist/app/deploy/update.sh
```

Das Skript holt den neuesten Stand (`git pull`), baut das Image neu, startet den Container
und leert den Build-Cache. Ohne neuen Commit passiert nichts (`--force` baut trotzdem).

## Backups

Sichere regelmäßig das Volume `db` (und `uploads`), z. B. per VM-Snapshot oder Kopie der Datenbankdatei.

## Automatische Updates (optional)

Einmalig einrichten; danach holt sich der Server nachts den neuesten Stand von `main`
(Uhrzeit in `finanzassist-update.timer` anpassbar):

```bash
sudo /opt/finanzassist/app/deploy/install-autoupdate.sh
```

- Gibt es nichts Neues, passiert nichts.
- Braucht ein neuer Stand Einstellungen, die in `.env`/`app.env` noch fehlen (Liste in `deploy/required-env.txt`), wird das Update abgebrochen und die laufende Version bleibt unverändert.
- Nach dem Neustart prüft das Skript, ob die App antwortet.
- Protokoll: `journalctl -u finanzassist-update -n 50`
- Sofort ausführen: `sudo systemctl start finanzassist-update.service`
- Abschalten: `sudo systemctl disable --now finanzassist-update.timer`

## Datenbank-Migrationen

- `update.sh` führt **keine** Migrationen automatisch aus. Bringt ein neuer Stand eine Migration mit, vorher Backup ziehen und dann bewusst anwenden:

```bash
cd /opt/finanzassist
docker stop finanzassist && docker cp finanzassist:/app/prisma/dev.db backups/dev-$(date +%F-%H%M).db && docker start finanzassist
docker run --rm -v finanzassist_db:/app/prisma -v "$PWD/app/prisma/migrations:/app/prisma/migrations:ro" \
  -v "$PWD/app/prisma/schema.prisma:/app/prisma/schema.prisma:ro" -w /app node:24-alpine \
  sh -c 'apk add -q openssl && npx -y prisma@5.22.0 migrate deploy --schema prisma/schema.prisma'
```

- Das Schema verweist fest auf `file:./dev.db` (relativ zu `prisma/`), deshalb wird das Volume nach `/app/prisma` gemountet.
- Der Volume-Name hängt vom Compose-Projektnamen ab (`docker volume ls` zeigt ihn).
- Bei einer bereits bestehenden Datenbank ohne `_prisma_migrations`-Tabelle zuerst die vorhandenen Migrationen per `prisma migrate resolve --applied <name>` als angewendet markieren (Baselining).
