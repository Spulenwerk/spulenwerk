<p align="center"><img src="static/icon.svg" width="96" height="96" alt=""></p>
<h1 align="center">Spulenwerk</h1>
<p align="center"><b>Weiß, wie viel auf jeder Filamentspule noch drauf ist.</b><br>
Für Bambu-Lab-Drucker, auf deinem eigenen Rechner. Kein Konto, keine Cloud von uns, keine Datensammelei.</p>
<p align="center">
<a href="https://github.com/spulenwerk/spulenwerk/actions/workflows/ci.yml"><img src="https://github.com/spulenwerk/spulenwerk/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="https://github.com/spulenwerk/spulenwerk/releases/latest"><img src="https://img.shields.io/github/v/release/spulenwerk/spulenwerk" alt="Release"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL-3.0"></a>
</p>
<p align="center"><a href="https://spulenwerk.github.io/de/">Webseite</a> · <a href="README.md">English</a> · <b>Deutsch</b></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/wall-dark.png">
  <img src="docs/wall.png" alt="Farbwand mit allen Spulen, darüber der laufende Druck und die AMS-Slots">
</picture>

Spulenwerk weiß, wie viel auf jeder Filamentspule noch drauf ist. Es hört deinem Bambu-Lab-Drucker zu, bucht nach jedem Druck die Gramm ab und sagt dir vor dem Start, ob das richtige Filament eingelegt ist und ob es reicht.

## Was es kann

- **Spulen:** über 160 Marken aus der Open Filament Database, Barcode scannen, wiegen, NFC-Sticker, die eine Spule auf dem Handy öffnen
- **Drucker:** erkennt, was in welchem AMS-Slot steckt, bucht jeden Druck ab, zeichnet Temperaturen und Feuchte auf, zeigt eine Live-Seite mit Kamerabild
- **Vor dem Druck:** vergleicht Farben und Gramm mit dem AMS und schlägt eine passende Spule aus deinem Regal vor
- **Warteschlange:** sortiert geplante Drucke danach, was sofort geht
- **Spulenstation (Beta):** ein kleiner Touchscreen mit NFC-Leser zum [Selberbauen](https://spulenwerk.github.io/de/station/): Spule anhalten, Fach antippen, fertig
- **Pausen:** kündigt geplante Pausen an (für Einleger oder NFC-Tags) und meldet sich auf dem Handy, wenn der Drucker anhält oder fertig ist, über ntfy oder einen Webhook
- **Produkte:** rechnet Kosten, einen Preisvorschlag und den Gewinn je Druckstunde aus und führt Lager und Verkäufe
- **Wartung:** erinnert nach Druckstunden und Tagen
- Deutsch und Englisch, hell und dunkel

Spulenwerk liest beim Drucker nur mit. Steuerbefehle sendet es nie.

| Live-Seite | Warteschlange | Handy |
| --- | --- | --- |
| ![Live-Seite mit Fortschritt, Schicht und Temperaturen](docs/live.png) | ![Geplante Drucke mit Filament-Check](docs/planned.png) | <img src="docs/phone.png" width="220" alt="Spulenwerk auf dem Handy"> |

## Installation

### Windows 10 und 11

`Spulenwerk-Setup-….exe` aus der [neuesten Version](https://github.com/spulenwerk/spulenwerk/releases/latest) laden und starten. Danach sitzt Spulenwerk unten rechts im Infobereich und öffnet sich im Browser. Windows warnt eventuell vor einem unbekannten Herausgeber, weil das Programm nicht signiert ist: **Weitere Informationen → Trotzdem ausführen**. Fragt die Firewall, erlaube private Netzwerke, wenn du Spulenwerk auch am Handy nutzen willst.

Läuft Bambu Studio auf demselben PC, erscheinen gespeicherte Projekte von selbst, und nach dem Slicen kommt eine Meldung, wenn Filament fehlt.

### Linux (PC, Server, Raspberry Pi mit 64-Bit-System)

Paket für deinen Rechner aus der [neuesten Version](https://github.com/spulenwerk/spulenwerk/releases/latest) laden, dann:

```sh
tar xzf spulenwerk-*-linux-x64.tar.gz      # linux-arm64 für den Raspberry Pi
cd spulenwerk-*/
sudo ./install.sh                          # Dienst auf Port 5180
```

Zum Aktualisieren dasselbe mit dem neuen Paket. Ausprobieren ohne Installation: `./spulenwerk`. Für das Kamerabild `ffmpeg` installieren.

### Docker

```sh
curl -O https://raw.githubusercontent.com/spulenwerk/spulenwerk/main/compose.yaml
docker compose up -d
```

Danach `http://<Rechner>:5180` öffnen. Beim ersten Besuch legst du Sprache, Passwort und, wenn du willst, deinen Drucker fest.

## Drucker verbinden

Du brauchst IP-Adresse, Seriennummer und Zugangscode. IP-Adresse und Zugangscode stehen am Drucker in den Netzwerkeinstellungen. Gib dem Drucker im Router eine feste IP-Adresse.

| Drucker | Stand |
| --- | --- |
| P2S mit AMS | täglich im Einsatz |
| X1, P1, A1, H2 | gleiches Protokoll, noch nicht getestet. [Erzähl uns, wie es lief](https://github.com/spulenwerk/spulenwerk/issues/new?template=printer.yml). |

**Die Gramm stehen in der Druckdatei.** Drucke über die Bambu-Cloud bringen sie mit. Bei lokal oder im LAN-Modus gestarteten Drucken sucht Spulenwerk dieselbe Datei unter früheren Drucken, hochgeladenen Projekten und geslicten Platten. Findet es nichts, lade die geslicte Datei (`.gcode.3mf`) einmal hoch.

Das Kamerabild geht bei Druckern mit „LAN-Liveview“ über RTSP. A1 und P1 machen das anders, das wird noch nicht unterstützt.

## Einstellungen über die Umgebung

Alles andere stellst du im Browser ein.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `PORT` | `5180` | Port. Unter Windows: `Port=` in `%LOCALAPPDATA%\Spulenwerk\spulenwerk.ini` unter `[Spulenwerk]` |
| `HOST` | `0.0.0.0` | `127.0.0.1` lässt nur diesen Rechner zu |
| `SPULENWERK_DATEN` | je nach Paket | Datenordner |
| `SPULENWERK_DATEIEN_MAX_MB` | `3000` | Obergrenze für aufgehobene Druckdateien |
| `SPULENWERK_OHNE_ANMELDUNG` | | `1` schaltet die Anmeldung ab. Nur hinter eigenem Schutz. |
| `FFMPEG` | `ffmpeg` | Pfad zu ffmpeg |

Beim Linux-Dienst gehören sie nach `/etc/default/spulenwerk`.

**Passwort vergessen?** Windows: Rechtsklick auf das Symbol, „Passwort zurücksetzen“. Linux: `sudo -u spulenwerk SPULENWERK_DATEN=/var/lib/spulenwerk /opt/spulenwerk/spulenwerk --reset-password`. Docker: `docker exec spulenwerk node server.mjs --reset-password`. Deine Daten bleiben. Öffne Spulenwerk danach gleich und leg ein neues fest.

**Sicherung:** Spulenwerk beenden und den Datenordner kopieren.

## Sicherheit

Spulenwerk ist fürs Heimnetz gemacht. Dort schützt die Anmeldung, die Verbindung selbst ist aber unverschlüsseltes HTTP. Gib den Port nicht ins Internet frei. Für den Zugriff von unterwegs nimm ein VPN oder einen Reverse-Proxy mit HTTPS. Handys erlauben das laufende Scannen von Barcodes nur über HTTPS, ein Foto geht auch ohne.

Sicherheitslücke gefunden? Siehe [SECURITY.md](SECURITY.md).

Der Zugangscode des Druckers liegt unverschlüsselt im Datenordner, weil Spulenwerk ihn zum Verbinden braucht. Im JSON-Export fehlt er.

## Mitbauen

Befehle stehen in der [englischen Fassung](README.md#development). Texte im Code sind deutsch und stehen in `t('…')`, die Übersetzung in `src/lib/en.ts`. Fehlt eine, schlägt ein Test fehl.

## Lizenz

[AGPL-3.0-or-later](LICENSE). Wer Spulenwerk verändert und anderen übers Netz anbietet, muss ihnen den Quellcode geben. Fremde Teile: [THIRD-PARTY.md](THIRD-PARTY.md).

Spulenwerk ist ein unabhängiges Projekt und steht in keiner Verbindung zu Bambu Lab. Produktnamen gehören ihren Inhabern.
