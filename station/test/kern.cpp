// Läuft auf dem PC: station/test.sh
#include <cassert>
#include <cstdio>
#include "../src/ndef.h"
#include "../src/stand.h"
#undef NDEBUG
#include <assert.h>
static const std::string H = "http://192.168.178.20:5180";

int main() {
	// Sticker: schreiben und zurücklesen
	auto v = ndefSchreiben(H, "K7MP");
	assert(v.size() % 4 == 0 && v[0] == 3 && v[2] == 0xD1);
	auto g = ndefLesen(v.data(), v.size());
	assert(g.art == Inhalt::Spule && g.code == "K7MP");
	// Handy und Station dürfen verschiedene Adressen benutzen, der Code zählt
	for (const char* a : {"https://spulen.example", "http://spulenwerk.local:5180", "https://ein-sehr-langer-name.fuer-ein-heimnetz.example.org:18443"}) {
		auto w = ndefSchreiben(a, "HZ83"); const size_t n = ndefLaenge(w.data());
		assert(n >= w.size() - 3 && n <= 144 && n % 16 == 0); w.resize(n);
		assert(ndefLesen(w.data(), n).code == "HZ83");
	}
	assert(ndefSchreiben("spulen.example", "HZ83").empty() && ndefSchreiben("", "HZ83").empty() && ndefSchreiben("http://" + std::string(140, 'a'), "HZ83").empty());
	auto fremd = [](const std::string& rest) { std::vector<uint8_t> f = {3, uint8_t(rest.size() + 5), 0xD1, 1, uint8_t(rest.size() + 1), 'U', 4}; f.insert(f.end(), rest.begin(), rest.end()); f.push_back(0xFE); return ndefLesen(f.data(), f.size()).art == Inhalt::Fremd; };
	assert(fremd("makerworld.com/de") && fremd("a.de/s/K7M") && fremd("a.de/x/s/K7MP") && fremd("a.de") && fremd("/s/K7MP") && !fremd("a.de/s/k7mp/"));
	assert(adresseOrdnen(" 192.168.1.20:5180/ ") == "http://192.168.1.20:5180" && adresseOrdnen("HTTPS://spulen.example/einstellungen?x") == "https://spulen.example");
	for (const char* a : {"", "http://", "ftp://x", "x<y", ":80", "javascript:alert(1)"}) assert(adresseOrdnen(a).empty());
	for (size_t n = 1; n + 4 < v.size(); n++) assert(ndefLesen(v.data(), n).art != Inhalt::Spule); // abgeschnitten
	uint8_t fabrik[] = {0x03, 0x00, 0xFE, 0x00}; assert(ndefLesen(fabrik, 4).art == Inhalt::Leer);
	uint8_t nullen[16] = {}; assert(ndefLesen(nullen, 16).art == Inhalt::Leer);
	// Wie „NFC Tools“ es schreibt, mit Lock-Control-Block davor
	std::vector<uint8_t> lock = {0x01, 0x03, 0xA0, 0x0C, 0x34}; lock.insert(lock.end(), v.begin(), v.end());
	assert(ndefLesen(lock.data(), lock.size()).code == "K7MP");
	uint8_t text[] = {0x03, 0x08, 0xD1, 0x01, 0x04, 'T', 0x02, 'd', 'e', 'x', 0xFE}; assert(ndefLesen(text, sizeof text).art == Inhalt::Fremd);
	uint32_t z = 1; for (int i = 0; i < 200000; i++) { uint8_t r[48]; for (auto& b : r) { z = z * 1664525 + 1013904223; b = z >> 24; } r[0] = 3; ndefLesen(r, sizeof r); }
	assert(!codeGueltig("K7M0") && !codeGueltig("K7M") && codeGueltig("HZ83"));

	// Stand und Warteschlange
	const std::string j = R"({"slots":[{"slot":"0-0","name":"Slot 1","code":"AAAA"},{"slot":"0-1","name":"Slot 2","code":null},{"slot":"ext","name":"Extern","code":null}],
	"spulen":[{"code":"AAAA","farbe":"Weiß","sorte":"eSUN PLA","hexes":["#FFFFFF"],"rest":800,"net":1000,"ca":false},{"code":"BBBB","farbe":"Rot","sorte":"x","hexes":[],"rest":1,"net":0}],
	"aufgebraucht":["CCCC"],"druck":null,"katalog":{"marken":["eSUN"],"materialien":["PLA"],"farben":[{"name":"Rot","hex":"#C8102E"}]},"firmware":null})";
	Stand s; assert(!s.lesen("{}", 2) && !s.da && s.lesen(j.data(), j.size()) && s.prozent == -1 && s.istAufgebraucht("CCCC") && s.farben[0].hex == 0xC8102E);
	assert(!s.umstecken("AAAA", "0-0") && !s.umstecken("AAAA", "9-9") && s.offen.empty());
	assert(s.umstecken("BBBB", "0-0") && s.slotVon("AAAA") == "" && s.slotVon("BBBB") == "0-0");
	assert(slotJson(s.offen[0]) == R"({"code":"BBBB","slot":"0-0","stand":null,"fach_stand":"AAAA"})");
	assert(s.umstecken("BBBB", "") && slotJson(s.offen[1]) == R"({"code":"BBBB","slot":null,"stand":"0-0","fach_stand":null})");
	s.lesen(j.data(), j.size()); assert(s.fach("0-0")->code == "" && s.offen.size() == 2);    // Offenes bleibt sichtbar
	Stand t; assert(t.laden(s.sichern()) && t.offen.size() == 2 && t.fach("0-0")->code == "" && t.spule("AAAA")->rest == 800);
	s.erledigt(); s.erledigt(); s.erledigt(); s.lesen(j.data(), j.size()); assert(s.slotVon("AAAA") == "0-0"); // verworfen: Server gilt
	std::string c, st; assert(antwortTeile("{\"code\":\"DDDD\",\"stand\":" + j + "}", c, st) && c == "DDDD" && s.lesen(st.data(), st.size()));
	// Pause: kommt mit dem Druck und überlebt keinen Neustart
	std::string pj = j; pj.replace(pj.find("\"druck\":null"), 12, R"("druck":{"name":"Cupcake","prozent":40,"pause":{"id":"7-21-einlegen","jetzt":true,"zeile":"z","titel":"t","text":"x"}})");
	Stand q; assert(q.lesen(pj.data(), pj.size()) && q.prozent == 40 && q.pause.jetzt && q.pause.id == "7-21-einlegen" && q.pause.text == "x");
	Stand r; assert(r.laden(q.sichern()) && !r.pause.jetzt && r.pause.id.empty());
	assert(q.lesen(j.data(), j.size()) && !q.pause.jetzt && q.pause.id.empty());
	assert(fehlerText("{\"message\":\"Nein.\"}") == "Nein." && fehlerText("<html>") == "");
	puts("Kern: alles in Ordnung");
}
