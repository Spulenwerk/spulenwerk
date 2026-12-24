#!/bin/sh
# Entfernt das Programm. Die Daten in /var/lib/spulenwerk bleiben. / Removes the program and keeps the data.
set -eu
[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo starten. / Please run with sudo."; exit 1; }
systemctl disable --now spulenwerk 2>/dev/null || true
rm -f /etc/systemd/system/spulenwerk.service
systemctl daemon-reload
rm -rf /opt/spulenwerk
echo "Entfernt. Deine Daten liegen noch in /var/lib/spulenwerk. / Removed. Your data is still in /var/lib/spulenwerk."
