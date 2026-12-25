// Was die Station vom Spulenwerk weiß, plus die Änderungen, die noch nicht dort angekommen sind.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string>
#include <vector>

struct Spule { std::string code, farbe, sorte; std::vector<uint32_t> hexes; int rest = 0, net = 1000; bool ca = false; };
struct Fach { std::string slot, name, code; bool belegt = false; }; // belegt ohne code = Drucker sieht eine Spule, die hier niemand kennt
struct Farbe { std::string name; uint32_t hex; };
struct Pause { std::string id, zeile, titel, text; bool jetzt = false; }; // jetzt = Drucker steht und braucht jemanden
struct Aenderung { std::string code, slot, stand, fachStand; }; // slot leer = Regal; stand/fachStand = vorheriger Zustand

struct Stand {
	bool da = false;
	std::vector<Fach> faecher;
	std::vector<Spule> spulen;
	std::vector<std::string> aufgebraucht, marken, materialien;
	std::vector<Farbe> farben;
	std::string druck, firmware, sticker;                  // sticker = Adresse, die auf neue Sticker kommt
	bool englisch = false;
	int prozent = -1;                                     // -1 = es läuft kein Druck
	Pause pause;                                          // id leer = keine
	std::vector<Aenderung> offen;                         // Warteschlange, älteste zuerst

	const Spule* spule(const std::string& code) const;
	const Fach* fach(const std::string& slot) const;
	std::string slotVon(const std::string& code) const;   // leer = Regal
	bool istAufgebraucht(const std::string& code) const;

	/// Antwort des Servers übernehmen; noch offene Änderungen werden wieder darübergelegt.
	bool lesen(const char* json, size_t n);
	/// Sofort anzeigen und vormerken. false, wenn sich nichts ändert.
	bool umstecken(const std::string& code, const std::string& slot);
	void erledigt();                                      // älteste Änderung ist angekommen oder verworfen

	std::string sichern() const;                          // für den Neustart ohne Netz
	bool laden(const std::string& json);

private:
	void anwenden(const Aenderung& a);
	std::string roh;                                      // letzte Serverantwort
};

std::string slotJson(const Aenderung& a);
struct Neu { std::string anfrage, marke, material, farbe; uint32_t hex = 0; int net = 1000, prozent = 100; };
std::string neuJson(const Neu& n);
/// Fehlertext des Servers ({"message": "..."}), sonst leer.
std::string fehlerText(const std::string& body);
/// Kopplung: Anfrage mit dem Code aus dem Browser, Antwort mit dem Schlüssel.
std::string koppelJson(const std::string& code, const std::string& version);
std::string schluesselAus(const std::string& body);
/// Aus {"code":..., "stand":{...}} den Code und den Stand als Text holen.
bool antwortTeile(const std::string& body, std::string& code, std::string& stand);
