#!/usr/bin/env bash
# Holt den neuesten Stand von GitHub, baut das Image neu und startet FinanzAssist.
# Aufruf auf der VM: /opt/finanzassist/app/deploy/update.sh
set -euo pipefail

BASE=${FA_BASE:-/opt/finanzassist}
cd "$BASE/app"

BEFORE=$(git rev-parse --short HEAD)
BEFORE_FULL=$(git rev-parse HEAD)
git pull --ff-only
AFTER=$(git rev-parse --short HEAD)

if [ "$BEFORE" = "$AFTER" ] && [ "${1:-}" != "--force" ]; then
    echo "Kein neuer Stand ($AFTER). Mit --force trotzdem neu bauen."
    exit 0
fi

# Vorabprüfung: Braucht der neue Stand Einträge in .env/app.env, die noch fehlen?
# Dann zurück auf den alten Stand – die laufende Version bleibt unverändert in Betrieb.
# Format von deploy/required-env.txt: je Zeile "NAME DATEI", z. B. "MASTER_KEY app.env"
if [ -f "$BASE/app/deploy/required-env.txt" ]; then
    MISSING=""
    while read -r NAME FILE; do
        case "$NAME" in ''|'#'*) continue ;; esac
        if ! grep -Eq "^${NAME}=.+" "$BASE/${FILE:-.env}" 2>/dev/null; then
            MISSING="$MISSING ${NAME} (in ${FILE:-.env})"
        fi
    done < "$BASE/app/deploy/required-env.txt"
    if [ -n "$MISSING" ]; then
        git reset --hard --quiet "$BEFORE_FULL"
        echo "Update auf $AFTER abgebrochen, es fehlen Einstellungen:$MISSING" >&2
        echo "Bitte eintragen (siehe deploy/.env.example). $BEFORE läuft unverändert weiter." >&2
        exit 2
    fi
fi

# Compose-Datei aus dem Repo uebernehmen (Daten-Volumes bleiben, Projektname = finanzassist)
cp "$BASE/app/deploy/docker-compose.yml" "$BASE/docker-compose.yml"

cd "$BASE"
sg docker -c 'docker-compose build'
sg docker -c 'docker-compose up -d'
# Build-Cache leeren, damit die naechtlichen Backups klein bleiben
sg docker -c 'docker builder prune -af' >/dev/null
# Alte Image-Reste aus frueheren Builds entfernen (nur ungenutzte; das laufende Image bleibt).
# Ohne das waren es nach wenigen Updates 26 GB und die VM-Festplatte war voll.
sg docker -c 'docker image prune -f' >/dev/null

# Kurzer Gesundheitscheck: antwortet die App nach dem Neustart?
for i in $(seq 1 30); do
    if curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/; then break; fi
    sleep 4
done
if ! curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/; then
    echo "Achtung: FinanzAssist antwortet nach dem Update auf $AFTER nicht. Logs: docker logs finanzassist" >&2
    exit 3
fi

echo "FinanzAssist aktualisiert: $BEFORE -> $AFTER"
