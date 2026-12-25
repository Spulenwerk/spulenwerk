// Stickerinhalt: eine einzige NDEF-Adresse "http(s)://<irgendein Rechner>/s/<CODE>", genau wie die mit dem Handy beschriebenen Sticker.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string>
#include <vector>

enum class Inhalt { Leer, Spule, Fremd };
struct Gelesen { Inhalt art = Inhalt::Leer; std::string code; };

/// Vier Zeichen aus dem Alphabet des Spulenwerks (ohne 0/O, 1/I/L).
bool codeGueltig(const std::string& c);
/// Speicher ab Seite 4 auswerten. Unvollständige oder kaputte Daten gelten als fremd, nie als Spule.
Gelesen ndefLesen(const uint8_t* d, size_t n);
/// Wie viele Bytes ab Seite 4 zum Lesen nötig sind, nach den ersten 16.
size_t ndefLaenge(const uint8_t* d);
/// Eingabe von Hand in Form bringen: "192.168.1.20:5180/" wird "http://192.168.1.20:5180". Leer, wenn es keine Adresse ist.
std::string adresseOrdnen(const std::string& roh);
/// Bytes ab Seite 4, auf volle 4er-Seiten aufgefüllt. Leer, wenn die Adresse nicht passt.
std::vector<uint8_t> ndefSchreiben(const std::string& adresse, const std::string& code);
