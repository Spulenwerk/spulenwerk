#include "leser.h"

Sticker Leser::lesen(const std::string& uid) {
	Sticker s; s.uid = uid; s.lesbar = false;
	uint8_t kopf[16], d[144];
	auto vier = [&](uint8_t p, uint8_t* z) { return nfc.lies4(p, z) || nfc.lies4(p, z); };
	// Seite 3 muss sagen, dass der Sticker für Adressen vorbereitet ist (NTAG21x ab Werk).
	if (!vier(0, kopf) || kopf[12] != 0xE1) return s;
	if (!vier(4, d)) return s;
	const size_t n = ndefLaenge(d);
	for (size_t i = 16; i < n; i += 16) if (!vier(4 + i / 4, d + i)) return s;
	s.inhalt = ndefLesen(d, n); s.lesbar = true;
	return s;
}

bool Leser::schreiben(const std::string& adresse, const std::string& code) {
	const auto d = ndefSchreiben(adresse, code);
	if (d.empty()) return false;
	const uint8_t leer[4] = {0x03, 0x00, 0xFE, 0x00};
	auto setze = [&](uint8_t p, const uint8_t* w) { uint8_t z[16]; return nfc.schreibe(p, w) && nfc.lies4(p, z) && memcmp(z, w, 4) == 0; };
	// Erst als leer markieren, Kopf zuletzt: Wird die Spule mittendrin weggezogen, steht nie eine halbe Adresse drauf.
	if (!setze(4, leer)) return false;
	for (size_t i = 4; i < d.size(); i += 4) if (!setze(4 + i / 4, &d[i])) return false;
	return setze(4, &d[0]);
}

void Leser::takt(App& app) {
	const uint32_t t = millis();
	if (aus || int32_t(t - naechster) < 0) return;
	if (!ok) { ok = nfc.verbinden(); ausfaelle = 0; naechster = millis() + (ok ? 0 : 2000); return; }
	naechster = t + 120;

	uint8_t uid[10], n = 0;
	if (!nfc.suche(uid, n)) { if (++ausfaelle >= 10) { Serial.println("PN532 verloren"); ok = false; } return; }
	ausfaelle = 0;
	if (n < 4) { if (t - zuletzt > 700) { liegt.clear(); versuche = 0; } return; }
	zuletzt = t;
	std::string u; char h[3];
	for (int i = 0; i < n; i++) { snprintf(h, sizeof h, "%02X", uid[i]); u += h; }

	std::string code;
	if (app.schreibwunsch(u, code)) {
		const bool gut = schreiben(app.stand.sticker, code);
		Serial.printf("Sticker %s: %s %s\n", u.c_str(), code.c_str(), gut ? "geschrieben" : "fehlgeschlagen");
		liegt = u; zuletzt = millis();
		app.geschrieben(gut);
		if (!gut) naechster = millis() + 400;
		return;
	}
	if (u == liegt) return;
	Sticker s;
	if (n == 4) { s.uid = u; s.bambu = true; }                 // Bambu-Spulen tragen MIFARE Classic mit kurzer Nummer
	else s = lesen(u);
	if (!s.lesbar && ++versuche < 4) return;                   // noch in Bewegung, gleich noch einmal
	liegt = u; versuche = 0; zuletzt = millis();
	Serial.printf("Sticker %s: %s\n", u.c_str(), s.bambu ? "Bambu-Chip" : !s.lesbar ? "nicht lesbar" : s.inhalt.art == Inhalt::Spule ? s.inhalt.code.c_str() : s.inhalt.art == Inhalt::Leer ? "leer" : "fremd");
	app.sticker(s);
}
