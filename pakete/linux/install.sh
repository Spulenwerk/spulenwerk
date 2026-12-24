#!/bin/sh
# Richtet Spulenwerk als Dienst ein oder aktualisiert es. / Installs or updates Spulenwerk as a service.
set -eu
[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo starten. / Please run with sudo."; exit 1; }
command -v systemctl >/dev/null || { echo "Kein systemd gefunden. Starte stattdessen ./spulenwerk. / No systemd found. Run ./spulenwerk instead."; exit 1; }
hier=$(dirname "$(readlink -f "$0")")
"$hier/node" --version >/dev/null || { echo "Dieses Paket passt nicht zu diesem Rechner. / This package does not match this machine."; exit 1; }
id spulenwerk >/dev/null 2>&1 || useradd --system --home-dir /var/lib/spulenwerk --shell /usr/sbin/nologin spulenwerk
rm -rf /opt/spulenwerk.neu
mkdir -p /opt/spulenwerk.neu
cp -r "$hier/." /opt/spulenwerk.neu/
chown -R root:root /opt/spulenwerk.neu
systemctl stop spulenwerk 2>/dev/null || true
rm -rf /opt/spulenwerk
mv /opt/spulenwerk.neu /opt/spulenwerk
install -m 644 /opt/spulenwerk/spulenwerk.service /etc/systemd/system/spulenwerk.service
systemctl daemon-reload
systemctl enable --quiet spulenwerk
systemctl restart spulenwerk
ip=$(hostname -I 2>/dev/null | cut -d' ' -f1)
echo "Fertig. Öffne http://${ip:-localhost}:5180 / Done. Open http://${ip:-localhost}:5180"
command -v ffmpeg >/dev/null || echo "Für das Kamerabild: ffmpeg installieren. / For the camera image: install ffmpeg."
