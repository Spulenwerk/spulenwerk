// Bildschirme und Abläufe der Station. Kennt keine Hardware: Netz, Leser und Speicher kommen über Umgebung.
#pragma once
#define LGFX_USE_V1
#include <LovyanGFX.hpp>
#include <functional>
#include <string>
#include <vector>
#include "ndef.h"
#include "stand.h"

struct Einstellung { bool gedreht = true;                     // passt zum Gehäuse in case/, USB-Buchse rechts
	 int hell = 2; bool ton = true, englisch = true; };
enum class Ton { Erkannt, Gut, Fehler, Pause };

/// Was das Gerät für die Oberfläche tut. Alles kehrt sofort zurück.
struct Umgebung {
	virtual ~Umgebung() = default;
	virtual uint32_t ms() = 0;
	virtual uint32_t zufall() = 0;
	virtual bool netz() = 0;                                   // WLAN steht
	virtual bool gekoppelt() = 0;                              // Adresse und Schlüssel sind da
	virtual void http(bool post, const std::string& pfad, const std::string& body) = 0; // Antwort über App::antwort
	virtual void sichern(const std::string& json, bool wichtig) = 0; // wichtig = sofort, sonst darf gewartet werden
	virtual void einstellen(const Einstellung& e) = 0;         // anwenden und merken
	virtual void licht(int prozent) = 0;
	virtual void wlanEinrichten() = 0;                         // danach App::wlanOffen
	virtual void wlanAbbrechen() = 0;
	virtual void aktualisieren() = 0;                          // Firmware über WLAN
	virtual void ton(Ton t) = 0;
	virtual bool leserDa() = 0;
	virtual bool busFrei() = 0;                                // false: jemand hält die I2C-Leitung fest, dann geht auch kein Touch
	virtual std::string info() = 0;                            // IP-Adresse
};

struct Sticker { std::string uid; bool bambu = false; bool lesbar = true; Gelesen inhalt; };

class App {
public:
	App(lgfx::LovyanGFX& bild, Umgebung& u, std::string version) : g(bild), u(u), version(std::move(version)) {}
	void start(const std::string& gesichert, Einstellung e);
	void takt();                                               // oft aufrufen; true über neu(), wenn gezeichnet wurde
	bool neu() { bool n = gezeichnet; gezeichnet = false; return n; }

	void tippen(int x, int y);
	void sticker(const Sticker& s);                            // einmal je Auflegen
	void antwort(int status, const std::string& body);         // status <= 0: keine Verbindung
	/// Der Leser fragt: Soll auf diesen Sticker geschrieben werden? Danach geschrieben() melden.
	bool schreibwunsch(const std::string& uid, std::string& code);
	void geschrieben(bool ok);
	void wlanOffen(const std::string& name, const std::string& passwort); // Einrichtnetz läuft
	void wlanFertig();
	void warte(const std::string& text);                       // gleich kommt wlanFertig oder meldung
	void sprich(bool englisch);
	void meldung(const std::string& titel, const std::string& text, bool fehler = true);

	Stand stand;

private:
	enum class S { Start, Spule, Fertig, Neu, Liste, Marke, Material, Farbe, Menge, Warten, Schreiben, Meldung, Wlan, Optionen, Pause };
	enum class Holt { Nichts, Stand, Slot, Neu };
	struct Taste { int x, y, w, h; std::function<void()> tu; };

	void zeige(S s);
	void heim();
	void male();
	void netzTakt();
	void pauseTakt();                                          // Drucker steht: wecken, zeigen, piepen
	void oeffne(const std::string& code);
	void entscheide();                                         // aufgelegten Sticker einordnen
	void setze(const std::string& slot);
	void anlegen();
	void merken(bool wichtig = true);
	void piep(Ton t) { if (ein.ton) u.ton(t); }

	void taste(int x, int y, int w, int h, std::function<void()> tu) { tasten.push_back({x, y, w, h, std::move(tu)}); }
	void knopf(int x, int y, int w, int h, const std::string& t, std::function<void()> tu, bool voll = false);
	void kopf(const std::string& t, std::function<void()> zurueck, bool pfeil = false);
	void text(const lgfx::IFont* f, const std::string& t, int x, int y, uint32_t farbe, int maxB = 320, int bezug = 0);
	int absatz(const lgfx::IFont* f, const std::string& t, int x, int y, uint32_t farbe, int maxB, int zeile, bool mitte = false);
	void spuleBild(int cx, int cy, int r, const std::vector<uint32_t>& hexes, float anteil);
	void blaettern(int x, int y, int w, int h, int seiten);
	void punkt(int cx, int cy, int r, const std::vector<uint32_t>& hexes);
	void maleStart(); void maleSpule(); void maleFertig(); void maleNeu(); void maleListe(); void maleMarke(); void maleMaterial();
	void maleFarbe(); void maleMenge(); void maleSchreiben(); void maleMeldung(); void maleWlan(); void maleOptionen(); void malePause();

	lgfx::LovyanGFX& g;
	Umgebung& u;
	std::string version;
	Einstellung ein;
	S s = S::Start;
	std::vector<Taste> tasten;
	bool schmutzig = true, gezeichnet = false, dunkel = false, fehlerBild = true, listeVerknuepft = false, suche = false, falscher = false, schreibFehler = false, leserWar = true, busWar = true;
	uint32_t seit = 0, beruehrt = 0;
	std::string code, ziel, zeigTitel, zeigText, spaeter, verdraengt, wlanName, wlanPass;
	Sticker letzter;
	Neu neueSpule;
	int seite = 0, fachSeite = 0;

	Holt holt = Holt::Nichts;
	uint32_t naechsterStand = 0, pauseBis = 0;
	bool erreichbar = false, neuWartet = false, warNetz = false;
	int neuVersuche = 0;
	std::string pauseId;                                       // Pause, für die schon Alarm gegeben wurde
	uint32_t pauseSeit = 0, naechsterTon = 0;
	bool pauseStumm = false, pauseZu = false;
	std::string sperre;                                        // Grund, warum der Server uns abweist
};
