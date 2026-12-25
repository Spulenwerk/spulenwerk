<p align="center"><img src="static/icon.svg" width="96" height="96" alt=""></p>
<h1 align="center">Spulenwerk</h1>
<p align="center"><b>Knows what is left on every filament spool.</b><br>
For Bambu Lab printers, on your own machine. No account, no cloud of ours, no telemetry.</p>
<p align="center">
<a href="https://github.com/spulenwerk/spulenwerk/actions/workflows/ci.yml"><img src="https://github.com/spulenwerk/spulenwerk/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="https://github.com/spulenwerk/spulenwerk/releases/latest"><img src="https://img.shields.io/github/v/release/spulenwerk/spulenwerk" alt="Release"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL-3.0"></a>
</p>
<p align="center"><a href="https://spulenwerk.github.io">Website</a> · <b>English</b> · <a href="README.de.md">Deutsch</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/wall-dark.png">
  <img src="docs/wall.png" alt="Color wall with all spools, above it the current print and the AMS slots">
</picture>

Spulenwerk knows what is left on every filament spool. It listens to your Bambu Lab printer, deducts the grams after each print and tells you before you start whether the right filament is loaded and whether there is enough of it.

## What it does

- **Spools:** 160+ brands from the Open Filament Database, barcode scanning, weighing, NFC stickers that open a spool on your phone
- **Printer:** recognizes what is in which AMS slot, deducts every print, records temperatures and humidity, shows a live page with camera image
- **Before printing:** checks colors and grams against the AMS and suggests a matching spool from your shelf
- **Queue:** sorts planned prints by what you can start right now
- **Spool station (beta):** a small touchscreen with an NFC reader to [build yourself](https://spulenwerk.github.io/station/): hold up a spool, tap a slot, done
- **Pauses:** announces planned pauses (for inserts or NFC tags) and sends a message to your phone when the printer stops or finishes, through ntfy or a webhook
- **Products:** works out cost, a suggested price and profit per print hour, and keeps track of stock and sales
- **Maintenance:** reminds you by print hours and days
- English and German, light and dark

Spulenwerk only reads from the printer. It never sends control commands.

| Live page | Queue | Phone |
| --- | --- | --- |
| ![Live page with progress, layer and temperatures](docs/live.png) | ![Planned prints with a filament check](docs/planned.png) | <img src="docs/phone.png" width="220" alt="Spulenwerk on a phone"> |

## Installation

### Windows 10 and 11

Download `Spulenwerk-Setup-….exe` from the [latest release](https://github.com/spulenwerk/spulenwerk/releases/latest) and run it. Spulenwerk then sits in the notification area and opens in your browser. Windows may warn about an unknown publisher because the program is not signed: **More info → Run anyway**. When the firewall asks, allow private networks if you want to use Spulenwerk from your phone.

If Bambu Studio runs on the same PC, saved projects show up by themselves, and after slicing you get a notification if filament is missing.

### Linux (PC, server, Raspberry Pi with 64-bit system)

Download the package for your machine from the [latest release](https://github.com/spulenwerk/spulenwerk/releases/latest), then:

```sh
tar xzf spulenwerk-*-linux-x64.tar.gz      # linux-arm64 for Raspberry Pi
cd spulenwerk-*/
sudo ./install.sh                          # service on port 5180
```

Run it again with a newer package to update. To try it without installing, start `./spulenwerk`. For the camera image, install `ffmpeg`.

### Docker

```sh
curl -O https://raw.githubusercontent.com/spulenwerk/spulenwerk/main/compose.yaml
docker compose up -d
```

Then open `http://<computer>:5180`. The first visit asks for language, a password and, if you like, your printer.

## Connecting the printer

You need the IP address, serial number and access code. The first and last are in the printer's network settings. Give the printer a fixed IP address in your router.

| Printer | Status |
| --- | --- |
| P2S with AMS | in daily use |
| X1, P1, A1, H2 | same protocol, not tested yet. [Tell us how it went](https://github.com/spulenwerk/spulenwerk/issues/new?template=printer.yml). |

**Grams come from the print file.** Prints sent through the Bambu cloud bring it along. For prints started locally or in LAN mode, Spulenwerk looks for the same file among earlier prints, uploaded projects and sliced plates. Upload the sliced file (`.gcode.3mf`) once if it finds nothing.

The camera image works on printers with “LAN Only Liveview” over RTSP. A1 and P1 use a different method that is not supported yet.

## Settings through the environment

Everything else is set in the browser.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5180` | Port. On Windows: `Port=` in `%LOCALAPPDATA%\Spulenwerk\spulenwerk.ini` under `[Spulenwerk]` |
| `HOST` | `0.0.0.0` | `127.0.0.1` allows this computer only |
| `SPULENWERK_DATEN` | depends on the package | Data folder |
| `SPULENWERK_DATEIEN_MAX_MB` | `3000` | Limit for stored print files |
| `SPULENWERK_OHNE_ANMELDUNG` | | `1` turns off the sign-in. Only behind your own protection. |
| `FFMPEG` | `ffmpeg` | Path to ffmpeg |

On Linux with the service, put them in `/etc/default/spulenwerk`.

**Forgot your password?** Windows: right-click the icon, “Reset password”. Linux: `sudo -u spulenwerk SPULENWERK_DATEN=/var/lib/spulenwerk /opt/spulenwerk/spulenwerk --reset-password`. Docker: `docker exec spulenwerk node server.mjs --reset-password`. Your data is kept. Then open Spulenwerk right away and set a new one.

**Backup:** stop Spulenwerk and copy the data folder.

## Security

Spulenwerk is made for your home network. The sign-in protects it there, but the connection is plain HTTP. Do not forward the port to the internet. If you want access from outside, use a VPN or put it behind a reverse proxy with HTTPS. Phones only allow live barcode scanning over HTTPS, taking a photo works without it.

Found a vulnerability? See [SECURITY.md](SECURITY.md).

The printer's access code is stored unencrypted in the data folder, because Spulenwerk needs it to connect. The JSON export leaves it out.

## Development

```sh
pnpm install
pnpm dev                      # http://localhost:5180
pnpm check && pnpm test
pnpm build && pnpm start
node scripts/paket.mjs        # packages for Windows and Linux in dist/
```

SvelteKit, SQLite and MQTT. The code is written in German, and so are the texts in it: `t('…')` holds the German text, `src/lib/en.ts` the English one. A test fails if a translation is missing. More in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[AGPL-3.0-or-later](LICENSE). If you change Spulenwerk and offer it to others over a network, you have to make your source code available to them. Third-party parts: [THIRD-PARTY.md](THIRD-PARTY.md).

Spulenwerk is an independent project and is not affiliated with or endorsed by Bambu Lab. Product names belong to their owners.
