# Spool station

A touchscreen with an NFC reader next to the printer. Hold up a spool, tap a slot, done: everything goes straight into Spulenwerk.

**[Build guide and installation in the browser](https://spulenwerk.github.io/station/)** · [auf Deutsch](https://spulenwerk.github.io/de/station/)

| Part | |
| --- | --- |
| Screen | Freenove FNK0104B: ESP32-S3, 2.8" IPS with capacitive touch, 16 MB flash, 8 MB PSRAM |
| Reader | PN532 V3 on the "I2C" socket (SCL = IO15, SDA = IO16), switch 1 ON, switch 2 OFF |
| Stickers | NTAG213 or NTAG215 with `http(s)://<your Spulenwerk>/s/<CODE>`, the same ones your phone opens |
| Case | Print files in `case/`, also on [MakerWorld](https://makerworld.com/models/3912495) |

> **Beta.** Version 2.0 of the firmware has been tested against a real server in a simulation, not yet on the hardware. Nobody has printed the case yet. If you build one, [tell us how it went](https://github.com/spulenwerk/spulenwerk/issues).

## What it does

- **Known spool:** shows what is left and moves it to a slot, the external holder or the shelf. With more than one AMS the slots spread over several pages.
- **New or unused sticker:** links it to a spool from your stock or to a new one, writes the sticker and reads it back to be sure.
- **No network:** all spools it has seen keep working, changes are sent later. If something changed on the server in the meantime, the server wins and the station tells you.
- **Pauses:** announces the next planned pause. When the printer stops, the screen lights up and it beeps every 30 seconds, for ten minutes at most.
- **Language:** follows Spulenwerk, English or German.

It never talks to the printer and does not know its access code.

## Pairing and access

In Spulenwerk, *Settings → Spool station → Pair a station* shows an address and a six-digit code. The code works once, for ten minutes, and dies after five wrong attempts. The station trades it for a key of its own. That key only opens `/api/station` and can be revoked in the settings. Spulenwerk stores a hash of it.

Over plain `http` the key travels unencrypted through your home network. `https` works with publicly trusted certificates (for example Let's Encrypt), not with self-signed ones.

## Interface (`src/lib/server/station.ts`)

All requests except pairing need `Authorization: Bearer <key>`.

- `POST /api/station/koppeln` `{code, version}` → `{schluessel}`
- `GET /api/station`: slots, spools, catalog, running print, firmware version
- `POST /api/station/slot` `{code, slot|null, stand?, fach_stand?}`: 409 if `stand` or `fach_stand` no longer match
- `POST /api/station/spule` `{anfrage, marke, material, farbe, hex, net, prozent}`: the same `anfrage` creates only one spool
- `GET /api/station/firmware`: the file for updates over Wi-Fi

## Building the firmware

Needs [PlatformIO](https://platformio.org).

- Build: `pio run`, install by USB: `pio run -t upload`
- Test the sticker, queue and reader logic on a PC: `./test.sh`. Play through the user interface on a PC: `sim/bauen.sh`
- Release: raise `version.txt`, run `./beilegen.sh`. It puts the firmware into `firmware/`, from where every Spulenwerk package offers it to paired stations.

## Touch does not respond

Touch, NFC reader and audio chip share one I2C bus. If the reader holds the clock line, all of them are dead, and the screen says "NFC reader is stuck". Unplug the USB cable, wait ten seconds, plug it back in. A software restart is not enough because the reader stays powered.
