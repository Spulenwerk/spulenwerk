#!/bin/bash
# Baut die Firmware und legt sie den Paketen von Spulenwerk bei. Vorher version.txt hochzählen.
set -euo pipefail
cd "$(dirname "$0")"
pio run && ./test.sh
mkdir -p firmware
cp .pio/build/station/firmware.bin version.txt firmware/
echo "Version $(cat version.txt) liegt bei. Die Teile für die Webseite: bootloader.bin, partitions.bin und firmware.bin in .pio/build/station"
