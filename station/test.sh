#!/bin/bash
# Sticker-, Warteschlangen- und Leserlogik auf dem PC prüfen. Braucht g++ und einmal vorher `pio run` (holt ArduinoJson).
set -euo pipefail
cd "$(dirname "$0")"
aus=$(mktemp); trap 'rm -f "$aus"' EXIT
S="-std=c++17 -Wall -Wextra -fsanitize=address,undefined"
g++ $S -I.pio/libdeps/station/ArduinoJson/src test/kern.cpp src/ndef.cpp src/stand.cpp -o "$aus" && "$aus"
g++ $S -Wno-missing-field-initializers -Itest/attrappe test/bus.cpp src/bus.cpp src/pn532.cpp -o "$aus" && "$aus"
