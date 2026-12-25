// Bus und PN532-Treiber gegen einen nachgebildeten Leser, der den Takt anhält. Aufruf über test.sh
#undef NDEBUG
#include <assert.h>
#include <vector>
#include "../src/bus.h"
#include "../src/pn532.h"
uint64_t zeit_us = 0; Ausgabe Serial;
static bool mD = true, mC = true, sD = true; static uint64_t haltBis = 0; static bool fest = false;
static bool leitC() { return mC && !fest && zeit_us >= haltBis; }
static bool leitD() { return mD && sD; }
static bool altC = true, altD = true;

struct Chip {
	enum { Ruhe, Adresse, Rein, Raus } z = Ruhe; int bit = 0; uint8_t b = 0; std::vector<uint8_t> ein, aus; size_t pos = 0; bool ackPhase = false, nack = false;
	std::vector<uint8_t> antwort; int stufe = 0; uint64_t bereitAb = 0; bool wach = false, tag = true; uint8_t mem[64 * 4] = {}; int stopps = 0;
	bool bereit() const { return stufe && zeit_us >= bereitAb; }
	void start() { z = Adresse; bit = 0; b = 0; ein.clear(); ackPhase = false; sD = true; }
	void stop() { if (z == Rein && !ein.empty()) frame(); z = Ruhe; sD = true; }
	void frame() {
		static const uint8_t ack[] = {0, 0, 0xFF, 0, 0xFF, 0};
		if (ein.size() == 6 && !memcmp(ein.data(), ack, 6)) { stufe = 0; return; }
		assert(ein.size() > 8 && ein[0] == 0 && ein[1] == 0 && ein[2] == 0xFF && uint8_t(ein[3] + ein[4]) == 0 && ein[5] == 0xD4 && ein.size() == size_t(ein[3] + 7));
		uint8_t s = 0; for (int i = 0; i <= ein[3]; i++) s += ein[5 + i]; assert(s == 0);
		std::vector<uint8_t> d; const uint8_t* c = &ein[6];
		switch (c[0]) {
			case 0x14: case 0x32: break;
			case 0x02: d = {0x32, 1, 6, 7}; break;
			case 0x4A: d = tag ? std::vector<uint8_t>{1, 1, 0, 0x44, 0, 7, 4, 1, 2, 3, 4, 5, 6} : std::vector<uint8_t>{0}; break;
			case 0x40: d = {0}; if (c[2] == 0x30) d.insert(d.end(), mem + c[3] * 4, mem + c[3] * 4 + 16); else { assert(c[2] == 0xA2); memcpy(mem + c[3] * 4, c + 4, 4); } break;
			default: assert(0);
		}
		antwort = {0, 0, 0xFF, uint8_t(d.size() + 2), uint8_t(-(d.size() + 2)), 0xD5, uint8_t(c[0] + 1)};
		uint8_t q = 0xD5 + c[0] + 1; for (auto x : d) { antwort.push_back(x); q += x; } antwort.push_back(-q); antwort.push_back(0);
		stufe = 1; bereitAb = zeit_us + 900;
	}
	void lade() {
		pos = 0;
		if (!bereit()) { aus = {0}; return; }
		if (stufe == 1) aus = {1, 0, 0, 0xFF, 0, 0xFF, 0}; else { aus = {1}; aus.insert(aus.end(), antwort.begin(), antwort.end()); }
	}
	void hoch() { if (z == Ruhe) return; if (ackPhase) { if (z == Raus) nack = leitD(); return; } if (z != Raus) b = b << 1 | leitD(); bit++; }
	void halte(uint64_t us) { haltBis = zeit_us + us; stopps++; }
	void tief() {
		if (z == Ruhe) return;
		if (ackPhase) {
			ackPhase = false; bit = 0; sD = true;
			if (z == Adresse) { const bool r = b & 1; b = 0; z = r ? Raus : Rein; if (r) lade(); halte(wach ? 40 : 90000); wach = true; }
			else if (z == Rein) b = 0;
			else { pos++; if (nack) { if (pos >= 7 && bereit()) { if (stufe == 1) { stufe = 2; bereitAb = zeit_us + 3000; } else stufe = 0; } z = Ruhe; return; } }
			if (z == Raus) sD = (pos < aus.size() ? aus[pos] : 0) >> 7;
			return;
		}
		if (bit == 8) {
			ackPhase = true;
			if (z == Adresse) { if (b >> 1 != 0x24) { z = Ruhe; sD = true; return; } sD = false; } else if (z == Rein) { ein.push_back(b); sD = false; } else sD = true;
		} else if (z == Raus) sD = (pos < aus.size() ? aus[pos] : 0) >> (7 - bit) & 1;
	}
} chip;

static void neu() {
	const bool c = leitC(), d = leitD();
	if (c && altC && d != altD) { d ? chip.stop() : chip.start(); }
	else if (c && !altC) chip.hoch(); else if (!c && altC) chip.tief();
	altC = c && leitC(); altD = leitD();
}
void schritt(uint32_t us) { for (; us; us--) { zeit_us++; neu(); } }
int gpio_get_level(int p) { return p == 15 ? leitC() : leitD(); }
int gpio_set_level(int p, uint32_t v) { (p == 15 ? mC : mD) = v; neu(); return 0; }

int main() {
	Pn532 n; uint8_t uid[10], l, z[16];
	bus.start(16, 15); assert(bus.frei());
	assert(n.verbinden() && bus.laengstePause > 80000);          // 90 ms Aufwachpause ausgehalten
	assert(n.antwortet());
	assert(n.suche(uid, l) && l == 7 && uid[0] == 4 && uid[6] == 6);
	const uint8_t w[] = {0x03, 0xD1, 0x55, 0xFE}; assert(n.schreibe(5, w) && n.lies4(4, z) && !memcmp(z + 4, w, 4));
	chip.tag = false; for (int i = 0; i < 200; i++) assert(n.suche(uid, l) && l == 0);
	uint8_t x; assert(!bus.liesRegister(0x38, 2, &x, 1) && !bus.haengt()); // anderes Gerät fehlt: kein Hänger
	assert(n.suche(uid, l));
	fest = true; assert(!n.suche(uid, l) && bus.haengt() && !bus.frei());
	fest = false; assert(bus.frei() && !bus.haengt() && n.suche(uid, l));
	printf("Bus: alles in Ordnung, %d Taktstopps\n", chip.stopps);
}
