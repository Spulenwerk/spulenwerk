#!/bin/bash
# Oberfläche auf dem PC bauen. Danach: /tmp/spulensim/sim http://127.0.0.1:5180 SCHLÜSSEL < sim/ablauf.txt  (Bilder als .ppm im aktuellen Ordner)
# Braucht g++ und einmal vorher `pio run` (holt die Bibliotheken).
set -euo pipefail
cd "$(dirname "$0")/.."
aus=/tmp/spulensim; mkdir -p $aus; L=.pio/libdeps/station/LovyanGFX/src; I="-DLGFX_LINUX_FB -I$L -I.pio/libdeps/station/ArduinoJson/src"
if [ ! -f $aus/lgfx.a ]; then
	find $L \( -name '*.cpp' -o -name '*.c' \) | grep -vE 'platforms/(esp|rp2040|samd|stm|spres|arduino|sdl|opencv)' | while read -r f; do
		o=$aus/$(echo "$f" | md5sum | cut -c1-10).o
		case $f in *.c) gcc -O1 -w $I -c "$f" -o "$o";; *) g++ -std=c++17 -O1 -w $I -c "$f" -o "$o";; esac
	done
	ar rcs $aus/lgfx.a $aus/*.o
fi
g++ -std=c++17 -O1 -Wall $I sim/sim.cpp src/ui.cpp src/stand.cpp src/ndef.cpp $aus/lgfx.a -lpthread -o $aus/sim
echo "$aus/sim"
