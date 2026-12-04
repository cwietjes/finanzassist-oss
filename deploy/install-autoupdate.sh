#!/usr/bin/env bash
# Einmalig auf der VM ausführen (mit sudo): richtet das nächtliche Auto-Update ein.
#   sudo /opt/finanzassist/app/deploy/install-autoupdate.sh
# Rückgängig: sudo systemctl disable --now finanzassist-update.timer
set -euo pipefail
SRC=/opt/finanzassist/app/deploy
install -m 0644 "$SRC/finanzassist-update.service" /etc/systemd/system/finanzassist-update.service
install -m 0644 "$SRC/finanzassist-update.timer" /etc/systemd/system/finanzassist-update.timer
systemctl daemon-reload
systemctl enable --now finanzassist-update.timer
echo "Auto-Update aktiv. Nächster Lauf:"
systemctl list-timers finanzassist-update.timer --no-pager
echo "Sofort testen: sudo systemctl start finanzassist-update.service && journalctl -u finanzassist-update -n 30 --no-pager"
