#include "ui.h"
#include <math.h>
#include <algorithm>
#include "schrift.h"
#include "sprache.h"

bool englisch = true;

// Farben wie im Spulenwerk: neutrales Grau, bunt ist nur das Filament.
static const uint32_t WAND = 0xD6D6D3, KARTE = 0xF3F3F1, TINTE = 0x171716, LEISE = 0x5B5B57, LINIE = 0xBCBCB8, FLANSCH = 0x2A2A29;
static const int B = 320, H = 240;

static lgfx::VLWfont zahl, gross, mittel, klein, eng;
static lgfx::PointerWrapper dZahl, dGross, dMittel, dKlein, dEng;
static void schriften() {
	static bool da = false;
	if (da) return;
	dZahl.set(SCHRIFT_ZAHL, sizeof SCHRIFT_ZAHL); dGross.set(SCHRIFT_GROSS, sizeof SCHRIFT_GROSS);
	dMittel.set(SCHRIFT_MITTEL, sizeof SCHRIFT_MITTEL); dKlein.set(SCHRIFT_KLEIN, sizeof SCHRIFT_KLEIN); dEng.set(SCHRIFT_ENG, sizeof SCHRIFT_ENG);
	zahl.loadFont(&dZahl); gross.loadFont(&dGross); mittel.loadFont(&dMittel); klein.loadFont(&dKlein); eng.loadFont(&dEng);
	da = true;
}
static uint32_t c(uint32_t h) { return lgfx::color888(h >> 16, h >> 8 & 255, h & 255); }

// ---------- Ablauf ----------
void App::start(const std::string& gesichert, Einstellung e) {
	schriften();
	ein = e; englisch = ein.englisch;
	if (!gesichert.empty()) stand.laden(gesichert);
	seit = beruehrt = u.ms();
	u.licht(ein.hell == 0 ? 25 : ein.hell == 1 ? 55 : 100);
}

void App::zeige(S n) {
	s = n; seit = u.ms(); schmutzig = true;
}
void App::heim() {
	ziel.clear(); zeige(S::Start);
	if (!spaeter.empty()) { const std::string x = spaeter; spaeter.clear(); meldung(L("Nicht übernommen", "Not applied"), x); }
}
void App::merken(bool wichtig) { u.sichern(stand.sichern(), wichtig); }

void App::takt() {
	const uint32_t t = u.ms();
	netzTakt();
	pauseTakt();
	if (const bool l = u.leserDa(), b = u.busFrei(); l != leserWar || b != busWar) { leserWar = l; busWar = b; schmutzig = true; }
	const uint32_t offen = t - seit;
	if (s == S::Fertig && offen > 3500) heim();
	if (s == S::Meldung && offen > 12000) heim();
	if (s == S::Warten && suche && offen > 9000) { suche = false; entscheide(); }
	if (s == S::Warten && neuWartet && offen > 25000) { neuWartet = false; meldung(L("Nicht angelegt", "Not created"), L("Keine Verbindung zum Spulenwerk. Versuch es gleich noch einmal.", "No connection to Spulenwerk. Try again in a moment.")); }
	// Halb fertige Eingaben nicht ewig stehen lassen. Der Sticker-Schritt bleibt länger offen.
	if ((s == S::Spule || s == S::Neu || s == S::Optionen) && offen > 45000 && t - beruehrt > 45000) heim();
	if ((s == S::Liste || s == S::Marke || s == S::Material || s == S::Farbe || s == S::Menge) && t - beruehrt > 120000 && offen > 120000) heim();
	if (s == S::Schreiben && offen > 180000) heim();
	const bool soll = t - beruehrt > 180000 && s == S::Start;
	if (soll != dunkel) { dunkel = soll; u.licht(dunkel ? 4 : ein.hell == 0 ? 25 : ein.hell == 1 ? 55 : 100); }
	if (schmutzig) { schmutzig = false; male(); gezeichnet = true; }
}

void App::pauseTakt() {
	const uint32_t t = u.ms();
	const Pause& p = stand.pause;
	if (!p.jetzt) {
		if (!pauseId.empty()) { pauseId.clear(); if (s == S::Pause) heim(); }
		return;
	}
	if (p.id != pauseId) { pauseId = p.id; pauseSeit = naechsterTon = beruehrt = t; pauseStumm = pauseZu = false; }
	if (s == S::Start && !pauseZu) zeige(S::Pause);
	// Alle 30 Sekunden erinnern, nach 10 Minuten nur noch anzeigen.
	if (!pauseStumm && t - pauseSeit < 600000 && int32_t(t - naechsterTon) >= 0) { naechsterTon = t + 30000; piep(Ton::Pause); }
}

void App::netzTakt() {
	const uint32_t t = u.ms();
	const bool n = u.netz();
	if (n != warNetz) {
		warNetz = n; schmutzig = true;
		if (n) { naechsterStand = pauseBis = t; } else erreichbar = false;
	}
	if (!n || !u.gekoppelt() || holt != Holt::Nichts || int32_t(t - pauseBis) < 0) return;
	if (neuWartet) { holt = Holt::Neu; u.http(true, "/api/station/spule", neuJson(neueSpule)); }
	else if (!stand.offen.empty()) { holt = Holt::Slot; u.http(true, "/api/station/slot", slotJson(stand.offen.front())); }
	else if (int32_t(t - naechsterStand) >= 0) { holt = Holt::Stand; u.http(false, "/api/station", ""); }
}

void App::antwort(int status, const std::string& body) {
	const uint32_t t = u.ms();
	const Holt war = holt;
	holt = Holt::Nichts; schmutzig = true;
	const bool gut = status == 200;
	sperre = status == 401 ? L("Nicht gekoppelt", "Not paired") : status == 403 ? L("Zugriff verweigert", "Access denied") : "";
	// Alles außer 200, 400 und 409 heißt: Spulenwerk war nicht richtig erreichbar. Dann später noch einmal.
	if (!gut && status != 400 && status != 409) {
		erreichbar = false; pauseBis = t + (status == 401 ? 60000 : 5000);
		if (war == Holt::Neu && ++neuVersuche >= 3) { neuWartet = false; meldung(L("Nicht angelegt", "Not created"), L("Spulenwerk antwortet nicht. Versuch es gleich noch einmal.", "Spulenwerk is not responding. Try again in a moment.")); }
		if (suche) { suche = false; entscheide(); }
		return;
	}
	erreichbar = true;
	std::string neuCode, st;
	if (gut && war == Holt::Stand) {
		if (!stand.lesen(body.data(), body.size())) { erreichbar = false; pauseBis = t + 5000; }
	} else if (gut) antwortTeile(body, neuCode, st);

	if (war == Holt::Slot) {
		const Aenderung a = stand.offen.front();
		stand.erledigt();
		if (gut) stand.lesen(st.data(), st.size());
		else {
			// Der Server hat recht: Rest der Vormerkungen zu dieser Spule fallen lassen und neu laden.
			auto& o = stand.offen;
			o.erase(std::remove_if(o.begin(), o.end(), [&](const Aenderung& x) { return x.code == a.code; }), o.end());
			naechsterStand = t;
			const Spule* sp = stand.spule(a.code);
			const std::string grund = (sp ? sp->farbe + ": " : "") + fehlerText(body);
			if (s == S::Start || s == S::Spule || s == S::Fertig) meldung(L("Nicht übernommen", "Not applied"), grund); else spaeter = grund;
		}
		merken();
	}
	if (war == Holt::Neu) {
		const bool gewollt = neuWartet;
		neuWartet = false;
		if (gut && !neuCode.empty()) {
			stand.lesen(st.data(), st.size()); merken();
			if (!gewollt) return;
			code = neuCode; falscher = schreibFehler = false;
			zeige(S::Schreiben);
		} else meldung(L("Nicht angelegt", "Not created"), fehlerText(body));
	}
	if (gut && stand.da && stand.englisch != ein.englisch) { ein.englisch = englisch = stand.englisch; u.einstellen(ein); }
	if (war == Holt::Stand && gut) merken(false);
	naechsterStand = war == Holt::Slot && !gut ? t : t + (dunkel && stand.prozent < 0 ? 60000 : 15000);
	if (suche && war == Holt::Stand) { suche = false; entscheide(); }
}

void App::sticker(const Sticker& x) {
	beruehrt = u.ms();
	if (s == S::Schreiben) {
		if (x.uid != letzter.uid) { falscher = true; schmutzig = true; }
		return;
	}
	if (!(s == S::Start || s == S::Spule || s == S::Fertig || s == S::Neu || s == S::Meldung || s == S::Pause)) return;
	letzter = x;
	if (!x.lesbar) return meldung(L("Nicht gelesen", "Not read"), L("Halt die Spule noch einmal an und lass sie eine Sekunde liegen.", "Hold the spool against it again and keep it still for a second."));
	if (x.inhalt.art == Inhalt::Spule && !stand.spule(x.inhalt.code) && u.netz() && !x.bambu) {
		// Vielleicht eben erst am Handy angelegt: erst nachfragen.
		suche = true; naechsterStand = pauseBis = u.ms(); zeigTitel = L("Suche die Spule …", "Looking for the spool …");
		return zeige(S::Warten);
	}
	entscheide();
}

void App::entscheide() {
	if (letzter.bambu) {
		zeigTitel = L("Bambu-Chip", "Bambu chip"); zeigText = L("Den liest das AMS selbst. Willst du die Spule trotzdem hier öffnen, such sie in der Liste.", "The AMS reads that one itself. To open the spool here anyway, find it in the list.");
		fehlerBild = false; piep(Ton::Erkannt); return zeige(S::Meldung);
	}
	if (letzter.inhalt.art == Inhalt::Spule && stand.spule(letzter.inhalt.code)) { naechsterStand = u.ms(); piep(Ton::Erkannt); return oeffne(letzter.inhalt.code); }
	if (!erreichbar) return meldung(L("Kein Netz", "No connection"), letzter.inhalt.art == Inhalt::Spule ? L("Diese Spule kenne ich noch nicht. Versuch es gleich noch einmal.", "I don't know this spool yet. Try again in a moment.") : L("Neue Sticker gehen nur mit Verbindung zum Spulenwerk.", "New stickers need a connection to Spulenwerk."));
	piep(Ton::Erkannt); zeige(S::Neu);
}

void App::oeffne(const std::string& n) {
	code = n; ziel.clear();
	if (const std::string w = stand.slotVon(code); stand.faecher.size() > 5 && !w.empty()) for (size_t i = 0; i < stand.faecher.size(); i++) if (stand.faecher[i].slot == w) fachSeite = i / 4;
	zeige(S::Spule);
}

void App::setze(const std::string& slot) {
	verdraengt.clear();
	if (const Fach* f = slot.empty() ? nullptr : stand.fach(slot)) if (!f->code.empty() && f->code != code) if (auto* alt = stand.spule(f->code)) verdraengt = alt->farbe;
	ziel = slot;
	if (stand.umstecken(code, slot)) merken();
	piep(Ton::Gut);
	zeige(S::Fertig);
}

void App::anlegen() {
	char n[24]; snprintf(n, sizeof n, "%08x%08x", (unsigned)u.zufall(), (unsigned)u.ms());
	neueSpule.anfrage = n; neuWartet = true; neuVersuche = 0; pauseBis = u.ms();
	suche = false; zeigTitel = L("Lege die Spule an …", "Creating the spool …");
	zeige(S::Warten);
}

bool App::schreibwunsch(const std::string& uid, std::string& n) {
	if (s != S::Schreiben || uid != letzter.uid) return false;
	n = code; return true;
}
void App::geschrieben(bool ok) {
	beruehrt = u.ms();
	if (s != S::Schreiben) return;
	if (!schreibFehler || ok) piep(ok ? Ton::Gut : Ton::Fehler); // Wiederholungen nicht jedes Mal melden
	if (ok) oeffne(code); else { schreibFehler = true; falscher = false; schmutzig = true; }
}
void App::wlanOffen(const std::string& n, const std::string& p) { wlanName = n; wlanPass = p; zeige(S::Wlan); }
void App::wlanFertig() { sperre.clear(); naechsterStand = pauseBis = u.ms(); if (s == S::Wlan || s == S::Warten) heim(); }
void App::warte(const std::string& t) { zeigTitel = t; suche = neuWartet = false; zeige(S::Warten); }
void App::sprich(bool en) { if (en == englisch) return; ein.englisch = englisch = en; u.einstellen(ein); schmutzig = true; }
void App::meldung(const std::string& ti, const std::string& te, bool fehler) { zeigTitel = ti; zeigText = te; fehlerBild = fehler; if (fehler) piep(Ton::Fehler); zeige(S::Meldung); }

void App::tippen(int x, int y) {
	const bool wecken = dunkel;
	beruehrt = u.ms();
	if (wecken) return;
	for (auto& t : tasten) if (x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h) { auto f = t.tu; f(); return; }
}

// ---------- Zeichnen ----------
void App::text(const lgfx::IFont* f, const std::string& t, int x, int y, uint32_t farbe, int maxB, int bezug) {
	g.setFont(f); g.setTextColor(c(farbe));
	g.setTextDatum(bezug == 1 ? lgfx::middle_center : bezug == 2 ? lgfx::middle_right : lgfx::middle_left);
	std::string z = t;
	if (g.textWidth(z.c_str()) > maxB) {
		while (!z.empty() && g.textWidth((z + "…").c_str()) > maxB) { while (!z.empty() && (z.back() & 0xC0) == 0x80) z.pop_back(); if (!z.empty()) z.pop_back(); }
		while (!z.empty() && z.back() == ' ') z.pop_back();
		z += "…";
	}
	g.drawString(z.c_str(), x, y);
}

int App::absatz(const lgfx::IFont* f, const std::string& t, int x, int y, uint32_t farbe, int maxB, int zeile, bool mitte) {
	g.setFont(f);
	std::string z; size_t i = 0;
	auto raus = [&] { if (!z.empty()) { text(f, z, x, y, farbe, maxB, mitte ? 1 : 0); y += zeile; z.clear(); } };
	while (i < t.size()) {
		size_t e = t.find(' ', i); if (e == std::string::npos) e = t.size();
		std::string w = t.substr(i, e - i), probe = z.empty() ? w : z + " " + w;
		g.setFont(f);
		if (g.textWidth(probe.c_str()) > maxB) { raus(); z = w; } else z = probe;
		i = e + 1;
	}
	raus();
	return y;
}

void App::knopf(int x, int y, int w, int h, const std::string& t, std::function<void()> tu, bool voll) {
	g.fillSmoothRoundRect(x, y, w, h, 5, c(TINTE));
	if (!voll) g.fillSmoothRoundRect(x + 2, y + 2, w - 4, h - 4, 4, c(KARTE));
	text(&mittel, t, x + w / 2, y + h / 2, voll ? KARTE : TINTE, w - 12, 1);
	taste(x, y, w, h, std::move(tu));
}

void App::kopf(const std::string& t, std::function<void()> tu, bool pfeil) {
	text(&gross, t, pfeil ? 44 : 12, 22, TINTE, pfeil ? 264 : 254);
	const int x = pfeil ? 20 : 298;
	if (pfeil) { g.drawWideLine(x + 5, 13, x - 4, 22, 1.6f, c(TINTE)); g.drawWideLine(x - 4, 22, x + 5, 31, 1.6f, c(TINTE)); taste(0, 0, 60, 44, std::move(tu)); }
	else { g.drawWideLine(x - 7, 15, x + 7, 29, 1.6f, c(TINTE)); g.drawWideLine(x + 7, 15, x - 7, 29, 1.6f, c(TINTE)); taste(268, 0, 52, 46, std::move(tu)); }
}

void App::blaettern(int x, int y, int w, int h, int seiten) {
	g.fillSmoothRoundRect(x, y, w, h, 5, c(TINTE));
	const int m = x + w / 2, k = y + h / 2 - 10;
	g.drawWideLine(m - 5, k - 9, m + 5, k, 2.f, c(KARTE)); g.drawWideLine(m + 5, k, m - 5, k + 9, 2.f, c(KARTE));
	text(&klein, std::to_string(fachSeite + 1) + "/" + std::to_string(seiten), m, k + 25, KARTE, w - 8, 1);
	taste(x, y, w, h, [this, seiten] { fachSeite = (fachSeite + 1) % seiten; schmutzig = true; });
}

void App::punkt(int cx, int cy, int r, const std::vector<uint32_t>& h) {
	g.fillSmoothCircle(cx, cy, r + 1, c(LINIE));
	g.fillSmoothCircle(cx, cy, r, c(h[0]));
	const int n = h.size();
	for (int i = 0; n > 1 && i < n; i++) g.fillArc(cx, cy, r, 0, 270 + 360.f * i / n, 270 + 360.f * (i + 1) / n, c(h[i]));
}

void App::spuleBild(int cx, int cy, int r, const std::vector<uint32_t>& h, float a) {
	// Wickelfläche wächst mit der Menge, wie auf der Farbwand.
	a = std::min(1.f, std::max(0.f, a));
	const int w = lroundf(r * sqrtf(.36f * .36f + a * (.91f * .91f - .36f * .36f)));
	g.fillSmoothCircle(cx, cy, r, c(FLANSCH));
	if (h.size() == 1) g.fillSmoothCircle(cx, cy, w, c(h[0]));
	else for (size_t i = 0; i < h.size(); i++) g.fillArc(cx, cy, w, 0, 270 + 360.f * i / h.size(), 270 + 360.f * (i + 1) / h.size(), c(h[i]));
	g.fillSmoothCircle(cx, cy, lroundf(r * .34f), c(FLANSCH));
	g.fillSmoothCircle(cx, cy, lroundf(r * .27f), c(WAND));
}

static std::string gramm(const Spule& s) { return (s.ca ? L("ca. ", "~") : "") + std::to_string(s.rest) + " g"; }

void App::male() {
	tasten.clear();
	g.fillScreen(c(WAND));
	switch (s) {
		case S::Start: maleStart(); break;
		case S::Spule: maleSpule(); break;
		case S::Fertig: maleFertig(); break;
		case S::Neu: maleNeu(); break;
		case S::Liste: maleListe(); break;
		case S::Marke: maleMarke(); break;
		case S::Material: maleMaterial(); break;
		case S::Farbe: maleFarbe(); break;
		case S::Menge: maleMenge(); break;
		case S::Warten: text(&gross, zeigTitel, B / 2, H / 2, TINTE, 300, 1); break;
		case S::Schreiben: maleSchreiben(); break;
		case S::Meldung: maleMeldung(); break;
		case S::Wlan: maleWlan(); break;
		case S::Optionen: maleOptionen(); break;
		case S::Pause: malePause(); break;
	}
}

void App::maleStart() {
	text(&mittel, "Spulenwerk", 12, 18, TINTE);
	std::string st = !u.netz() ? L("Kein WLAN", "No Wi-Fi") : !u.gekoppelt() ? "" : !sperre.empty() ? sperre : erreichbar ? "" : stand.da || naechsterStand ? L("Spulenwerk antwortet nicht", "Spulenwerk is not responding") : L("Verbinde …", "Connecting …");
	if (!stand.offen.empty()) st = std::to_string(stand.offen.size()) + (stand.offen.size() == 1 ? L(" Änderung wartet", " change waiting") : L(" Änderungen warten", " changes waiting"));
	text(&klein, st, 272, 18, LEISE, 170, 2);
	for (int i = 0; i < 3; i++) g.fillSmoothCircle(298, 11 + i * 7, 2, c(TINTE));
	taste(276, 0, 44, 44, [this] { zeige(S::Optionen); });

	if (!u.busFrei()) {
		text(&gross, L("NFC-Leser blockiert", "NFC reader is stuck"), 12, 60, TINTE, 296);
		text(&klein, L("Touch geht so nicht. USB-Kabel ganz ab,", "Touch won't work. Unplug the USB cable,"), 12, 88, LEISE, 296);
		text(&klein, L("10 Sekunden warten, wieder anstecken.", "wait 10 seconds and plug it back in."), 12, 106, LEISE, 296);
	} else if (!u.leserDa()) {
		text(&gross, L("NFC-Leser antwortet nicht", "NFC reader not responding"), 12, 60, TINTE, 296);
		text(&klein, L("Schalter 1 auf ON, 2 auf OFF? Kabel fest?", "Switch 1 ON, 2 OFF? Cable seated?"), 12, 90, LEISE, 296);
	} else if (!u.gekoppelt() || !sperre.empty()) {
		text(&gross, L("Noch nicht eingerichtet", "Not set up yet"), 12, 60, TINTE, 296);
		text(&klein, L("Oben rechts auf die drei Punkte tippen,", "Tap the three dots at the top right,"), 12, 88, LEISE, 296);
		text(&klein, L("dann auf „Neu einrichten“.", "then “Wi-Fi & pairing”."), 12, 106, LEISE, 296);
	} else {
		// Pfeil zum Symbol: es sitzt links neben dem Bildschirm.
		g.drawWideLine(16, 62, 44, 62, 2.2f, c(TINTE)); g.drawWideLine(16, 62, 27, 51, 2.2f, c(TINTE)); g.drawWideLine(16, 62, 27, 73, 2.2f, c(TINTE));
		text(&gross, L("Spule ans Symbol", "Hold spool to symbol"), 56, 62, TINTE, 256);
		if (stand.prozent >= 0 && erreichbar) {
			const Pause& p = stand.pause;
			text(&klein, p.id.empty() ? L("Druckt: ", "Printing: ") + stand.druck : p.zeile, 12, 94, p.jetzt ? TINTE : LEISE, 240);
			text(&klein, std::to_string(stand.prozent) + " %", 308, 94, TINTE, 60, 2);
			g.fillRoundRect(12, 107, 296, 6, 3, c(LINIE));
			if (stand.prozent > 1) g.fillRoundRect(12, 107, std::max(6, 296 * std::min(100, stand.prozent) / 100), 6, 3, c(TINTE));
		} else text(&klein, stand.da ? L("Oder unten ein Fach antippen", "Or tap a slot below") : L("Hole den Bestand …", "Loading your spools …"), 56, 92, LEISE, 250);
	}

	// Mehr als fünf Fächer (zweites AMS, AMS HT): vier je Seite, das fünfte Feld blättert.
	const int alle = stand.faecher.size(), je = alle > 5 ? 4 : 5, seiten = std::max(1, (alle + je - 1) / je);
	fachSeite = std::min(fachSeite, seiten - 1);
	if (seiten > 1) blaettern(254, 124, 60, 110, seiten);
	for (int i = 0; i < je && fachSeite * je + i < alle; i++) {
		const Fach& f = stand.faecher[fachSeite * je + i];
		const Spule* sp = stand.spule(f.code);
		const int x = 6 + i * 62, m = x + 30;
		g.fillSmoothRoundRect(x, 124, 60, 110, 5, c(KARTE));
		text(&klein, f.name, m, 136, LEISE, 56, 1);
		if (sp) {
			spuleBild(m, 171, 24, sp->hexes, float(sp->rest) / sp->net);
			text(&eng, sp->farbe, m, 207, TINTE, 57, 1);
			text(&klein, std::to_string(sp->rest) + " g", m, 223, TINTE, 56, 1);
			const std::string z = f.code; taste(x, 124, 60, 110, [this, z] { oeffne(z); });
		} else {
			for (int k = 0; k < 12; k++) g.fillArc(m, 171, 22, 19, k * 30, k * 30 + 16, c(LINIE));
			if (f.belegt) text(&gross, "?", m, 171, LEISE, 40, 1);
			text(&eng, f.belegt ? L("unbekannt", "unknown") : L("leer", "empty"), m, 207, LEISE, 57, 1);
		}
	}
}

void App::maleSpule() {
	const Spule* p = stand.spule(code);
	if (!p) { s = S::Start; return maleStart(); }
	spuleBild(52, 54, 44, p->hexes, float(p->rest) / p->net);
	kopf("", [this] { heim(); });
	text(&gross, p->farbe, 108, 21, TINTE, 158);
	text(&klein, p->sorte, 108, 43, LEISE, 204);
	const std::string r = std::to_string(p->rest) + " g";
	text(&zahl, r, 108, 77, TINTE, 130);
	g.setFont(&zahl);
	const int x = 108 + g.textWidth(r.c_str()) + 9;
	text(&klein, L("von ", "of ") + std::to_string(p->net), x, 70, LEISE, 312 - x);
	if (p->ca) text(&klein, L("geschätzt", "estimate"), x, 87, LEISE, 312 - x);

	const std::string jetzt = stand.slotVon(code);
	const int alle = stand.faecher.size(), je = alle > 5 ? 4 : 5, seiten = std::max(1, (alle + je - 1) / je);
	fachSeite = std::min(fachSeite, seiten - 1);
	if (seiten > 1) blaettern(110, 175, 100, 60, seiten);
	for (int i = 0; i < 6; i++) {
		const bool regal = i == 5; const int nr = fachSeite * je + i;
		if (!regal && (i >= je || nr >= alle)) continue;
		const int bx = 6 + i % 3 * 104, by = 110 + i / 3 * 65;
		const std::string slot = regal ? "" : stand.faecher[nr].slot;
		const bool hier = slot == jetzt;
		const Spule* drin = regal || hier ? nullptr : stand.spule(stand.faecher[nr].code);
		g.fillSmoothRoundRect(bx, by, 100, 60, 5, c(hier ? TINTE : KARTE));
		text(&mittel, regal ? L("Regal", "Shelf") : stand.faecher[nr].name, bx + 50, by + 20, hier ? KARTE : TINTE, 92, 1);
		if (hier) text(&klein, regal ? L("liegt hier", "is here") : L("steckt hier", "is here"), bx + 50, by + 42, KARTE, 92, 1);
		else if (drin) {
			g.setFont(&eng);
			const int w = std::min<int>(72, g.textWidth(drin->farbe.c_str())), a = bx + 50 - (w + 17) / 2;
			punkt(a + 5, by + 42, 5, drin->hexes);
			text(&eng, drin->farbe, a + 17, by + 42, LEISE, 72);
		} else if (!regal) text(&klein, stand.faecher[nr].belegt ? L("unbekannt", "unknown") : L("frei", "free"), bx + 50, by + 42, LEISE, 92, 1);
		taste(bx, by, 102, 64, [this, slot, hier] { hier ? heim() : setze(slot); });
	}
}

void App::maleFertig() {
	const Spule* p = stand.spule(code);
	const Fach* f = stand.fach(ziel);
	if (p) spuleBild(160, 62, 42, p->hexes, float(p->rest) / p->net);
	g.fillSmoothCircle(196, 92, 17, c(WAND)); g.fillSmoothCircle(196, 92, 14, c(TINTE));
	g.drawWideLine(189, 92, 194, 97, 1.6f, c(KARTE)); g.drawWideLine(194, 97, 203, 87, 1.6f, c(KARTE));
	const std::string wo = ziel.empty() ? L("liegt im Regal", "is on the shelf") : ziel == "ext" ? L("hängt außen am Drucker", "is on the external holder") : L("steckt in ", "is in ") + (f ? f->name : ziel);
	text(&gross, p ? p->farbe : "", 160, 130, TINTE, 300, 1);
	text(&mittel, wo, 160, 157, TINTE, 300, 1);
	if (!verdraengt.empty()) text(&klein, verdraengt + L(" kommt ins Regal", " goes to the shelf"), 160, 182, LEISE, 300, 1);
	text(&klein, stand.offen.empty() ? L("Im Spulenwerk gespeichert", "Saved in Spulenwerk") : erreichbar ? L("Wird gespeichert …", "Saving …") : L("Kein Netz, wird nachgereicht", "Offline, will be sent later"), 160, 214, LEISE, 300, 1);
	taste(0, 0, B, H, [this] { heim(); });
}

void App::maleNeu() {
	const bool alt = letzter.inhalt.art == Inhalt::Spule;
	kopf(alt && stand.istAufgebraucht(letzter.inhalt.code) ? L("Spule ist aufgebraucht", "Spool is used up") : L("Neuer Sticker", "New sticker"), [this] { heim(); });
	absatz(&klein, alt ? L("Du kannst den Sticker für eine andere Spule weiterverwenden.", "You can reuse the sticker for another spool.") : letzter.inhalt.art == Inhalt::Fremd ? L("Auf dem Sticker steht schon etwas anderes. Es wird überschrieben.", "There is already something else on this sticker. It will be overwritten.") : L("Zu welcher Spule gehört er?", "Which spool does it belong to?"), 12, 56, LEISE, 296, 18);
	knopf(12, 96, 296, 60, L("Spule aus dem Bestand", "Spool from my stock"), [this] { listeVerknuepft = true; seite = 0; zeige(S::Liste); }, true);
	knopf(12, 166, 296, 60, L("Neue Spule anlegen", "Create a new spool"), [this] { neueSpule = Neu(); zeige(S::Marke); });
}

void App::maleListe() {
	kopf(L("Welche Spule?", "Which spool?"), [this] { heim(); });
	const int n = stand.spulen.size(), je = 4, seiten = std::max(1, (n + je - 1) / je);
	seite = std::min(seite, seiten - 1);
	for (int i = 0; i < je && seite * je + i < n; i++) {
		const Spule& p = stand.spulen[seite * je + i];
		const int y = 46 + i * 37;
		g.fillSmoothRoundRect(6, y, 308, 34, 4, c(KARTE));
		punkt(24, y + 17, 10, p.hexes);
		g.setFont(&mittel);
		const int w = std::min<int>(120, g.textWidth(p.farbe.c_str()));
		text(&mittel, p.farbe, 44, y + 17, TINTE, 120);
		text(&klein, p.sorte, 52 + w, y + 18, LEISE, 246 - 52 - w);
		text(&klein, gramm(p), 306, y + 18, TINTE, 66, 2);
		const std::string z = p.code;
		taste(6, y, 308, 37, [this, z] {
			if (!listeVerknuepft) return oeffne(z);
			code = z; falscher = schreibFehler = false; zeige(S::Schreiben);
		});
	}
	if (seite > 0) knopf(6, 198, 96, 38, L("Zurück", "Back"), [this] { seite--; schmutzig = true; });
	text(&klein, std::to_string(seite + 1) + L(" von ", " of ") + std::to_string(seiten), 160, 217, LEISE, 100, 1);
	if (seite < seiten - 1) knopf(218, 198, 96, 38, L("Weiter", "Next"), [this] { seite++; schmutzig = true; });
}

void App::maleMarke() {
	kopf(L("Marke", "Brand"), [this] { zeige(S::Neu); }, true);
	for (size_t i = 0; i < stand.marken.size() && i < 8; i++) {
		const std::string m = stand.marken[i];
		knopf(6 + i % 2 * 156, 48 + i / 2 * 47, 152, 43, m, [this, m] { neueSpule.marke = m; zeige(S::Material); });
	}
}
void App::maleMaterial() {
	kopf("Material", [this] { zeige(S::Marke); }, true);
	for (size_t i = 0; i < stand.materialien.size() && i < 4; i++) {
		const std::string m = stand.materialien[i];
		knopf(6 + i % 2 * 156, 52 + i / 2 * 92, 152, 86, m, [this, m] { neueSpule.material = m; zeige(S::Farbe); });
	}
}
void App::maleFarbe() {
	kopf(L("Farbe", "Color"), [this] { zeige(S::Material); }, true);
	for (size_t i = 0; i < stand.farben.size() && i < 12; i++) {
		const Farbe f = stand.farben[i];
		const int x = 6 + i % 4 * 78, y = 46 + i / 4 * 64;
		g.fillSmoothRoundRect(x, y, 74, 60, 5, c(KARTE));
		punkt(x + 37, y + 23, 16, {f.hex});
		text(&klein, f.name, x + 37, y + 50, TINTE, 70, 1);
		taste(x, y, 78, 64, [this, f] { neueSpule.farbe = f.name; neueSpule.hex = f.hex; zeige(S::Menge); });
	}
}
void App::maleMenge() {
	kopf(neueSpule.marke + " " + neueSpule.material + " " + neueSpule.farbe, [this] { zeige(S::Farbe); }, true);
	text(&klein, L("Volle Spule", "Full spool"), 12, 60, LEISE);
	const int groessen[] = {1000, 250}, voll[] = {100, 75, 50, 25};
	for (int i = 0; i < 2; i++) { const int v = groessen[i]; knopf(108 + i * 104, 44, 100, 38, v == 1000 ? "1 kg" : "250 g", [this, v] { neueSpule.net = v; schmutzig = true; }, neueSpule.net == v); }
	text(&klein, L("Wie viel ist drauf?", "How much is left?"), 12, 102, LEISE);
	for (int i = 0; i < 4; i++) { const int v = voll[i]; knopf(6 + i * 78, 116, 74, 46, v == 100 ? L("Voll", "Full") : std::to_string(v) + " %", [this, v] { neueSpule.prozent = v; schmutzig = true; }, neueSpule.prozent == v); }
	knopf(6, 178, 308, 54, L("Spule anlegen", "Create spool"), [this] { anlegen(); }, true);
}

void App::maleSchreiben() {
	const Spule* p = stand.spule(code);
	kopf(falscher ? L("Anderer Sticker", "Different sticker") : schreibFehler ? L("Hat nicht geklappt", "That didn't work") : L("Sticker beschreiben", "Write the sticker"), [this] { heim(); });
	if (p) { spuleBild(56, 112, 42, p->hexes, float(p->rest) / p->net); text(&gross, p->farbe, 114, 92, TINTE, 196); text(&klein, p->sorte, 114, 116, LEISE, 196); text(&klein, "Code " + p->code, 114, 136, LEISE, 196); }
	absatz(&mittel, falscher ? L("Halt den Sticker von eben ans Symbol.", "Hold the same sticker to the symbol.") : schreibFehler ? L("Halt ihn noch einmal ruhig ans Symbol.", "Hold it to the symbol again, keep still.") : L("Halt den Sticker ans Symbol, bis es weitergeht.", "Hold the sticker to the symbol until it's done."), 160, 186, TINTE, 296, 25, true);
}

void App::maleMeldung() {
	text(&gross, zeigTitel, 160, 60, TINTE, 300, 1);
	absatz(&klein, zeigText, 160, 96, TINTE, 270, 20, true);
	if (letzter.bambu && !fehlerBild && !stand.spulen.empty()) {
		knopf(12, 180, 144, 48, L("Zur Liste", "Open list"), [this] { listeVerknuepft = false; seite = 0; zeige(S::Liste); }, true);
		knopf(164, 180, 144, 48, L("Schließen", "Close"), [this] { heim(); });
	} else knopf(88, 180, 144, 48, L("Gut", "OK"), [this] { heim(); }, true);
}

void App::malePause() {
	const Pause& p = stand.pause;
	g.fillSmoothCircle(160, 46, 28, c(TINTE));
	g.fillSmoothRoundRect(149, 33, 8, 26, 2, c(KARTE)); g.fillSmoothRoundRect(163, 33, 8, 26, 2, c(KARTE));
	text(&gross, p.titel, 160, 98, TINTE, 304, 1);
	absatz(&klein, p.text, 160, 126, TINTE, 290, 20, true);
	const auto zu = [this] { pauseStumm = pauseZu = true; heim(); };
	if (ein.ton && !pauseStumm) {
		knopf(12, 180, 144, 48, L("Ton aus", "Mute"), [this] { pauseStumm = true; schmutzig = true; }, true);
		knopf(164, 180, 144, 48, L("Schließen", "Close"), zu);
	} else knopf(88, 180, 144, 48, L("Schließen", "Close"), zu, true);
}

void App::maleWlan() {
	kopf(L("Einrichten", "Set up"), [this] { u.wlanAbbrechen(); heim(); });
	// Je nach Gehäuse sitzt der Bildschirm andersherum. Das muss sich lösen lassen, bevor irgendetwas eingerichtet ist.
	knopf(154, 5, 104, 36, L("Bild drehen", "Rotate"), [this] { ein.gedreht = !ein.gedreht; u.einstellen(ein); schmutzig = true; });
	g.fillRect(10, 52, 176, 176, 0xFFFFFFu);
	const std::string q = "WIFI:T:WPA;S:" + wlanName + ";P:" + wlanPass + ";;";
	g.qrcode(q.c_str(), 18, 60, 160, 3);
	int y = absatz(&klein, L("Mit der Handykamera scannen und verbinden. Dann öffnet sich die Einrichtung.", "Scan with your phone camera and connect. The setup page opens by itself."), 196, 62, TINTE, 118, 18);
	y = std::max(y + 6, 160);
	text(&klein, wlanName, 196, y, LEISE, 118); text(&mittel, wlanPass, 196, y + 21, TINTE, 118);
	text(&klein, "192.168.4.1", 196, y + 43, LEISE, 118);
}

void App::maleOptionen() {
	kopf(L("Einstellungen", "Settings"), [this] { heim(); });
	knopf(6, 48, 100, 50, L("Bild drehen", "Rotate"), [this] { ein.gedreht = !ein.gedreht; u.einstellen(ein); schmutzig = true; });
	const char* stufen[] = {L("Licht: 1", "Light: 1"), L("Licht: 2", "Light: 2"), L("Licht: 3", "Light: 3")};
	knopf(110, 48, 100, 50, stufen[ein.hell], [this] { ein.hell = (ein.hell + 1) % 3; u.einstellen(ein); u.licht(ein.hell == 0 ? 25 : ein.hell == 1 ? 55 : 100); schmutzig = true; });
	knopf(214, 48, 100, 50, ein.ton ? L("Ton: an", "Sound: on") : L("Ton: aus", "Sound: off"), [this] { ein.ton = !ein.ton; u.einstellen(ein); piep(Ton::Gut); schmutzig = true; });
	knopf(6, 104, 152, 50, L("Neu einrichten", "Wi-Fi & pairing"), [this] { zeigTitel = L("Suche WLANs …", "Looking for Wi-Fi …"); suche = false; zeige(S::Warten); u.wlanEinrichten(); });
	const bool neuer = !stand.firmware.empty() && stand.firmware != version && u.netz();
	if (neuer) knopf(162, 104, 152, 50, "Update " + stand.firmware, [this] { zeigTitel = L("Aktualisiere …", "Updating …"); suche = false; zeige(S::Warten); u.aktualisieren(); }, true);
	text(&klein, "Firmware " + version + (stand.firmware == version ? L(", aktuell", ", up to date") : ""), 12, 176, LEISE, 296);
	text(&klein, u.info(), 12, 196, LEISE, 296);
	text(&klein, u.leserDa() ? L("NFC-Leser bereit", "NFC reader ready") : L("NFC-Leser antwortet nicht", "NFC reader not responding"), 12, 216, LEISE, 296);
}
