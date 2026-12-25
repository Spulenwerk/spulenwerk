#include "pn532.h"
#include "bus.h"

static constexpr uint8_t ADR = 0x24;

bool Pn532::bereit(uint32_t ms) {
	const uint32_t an = millis();
	for (;;) {
		uint8_t s = 0;
		if (bus.lies(ADR, &s, 1) && (s & 1)) return true;
		if (bus.haengt() || millis() - an >= ms) return false;
		delay(2);
	}
}

/// Schickt einen Befehl und gibt die Länge der Nutzdaten zurück, negativ bei Fehlern.
int Pn532::befehl(const uint8_t* c, uint8_t n, uint8_t* aus, uint8_t platz, uint32_t ms) {
	uint8_t f[32], sum = 0xD4;
	if (n > 20) return -1;
	int k = 0;
	for (uint8_t b : {0x00, 0x00, 0xFF}) f[k++] = b;
	f[k++] = n + 1; f[k++] = uint8_t(-(n + 1)); f[k++] = 0xD4;
	for (int i = 0; i < n; i++) { f[k++] = c[i]; sum += c[i]; }
	f[k++] = uint8_t(-sum); f[k++] = 0x00;
	if (!bus.schreibe(ADR, f, k)) return -2;
	if (!bereit(60)) return -3;
	uint8_t q[7];
	static const uint8_t ack[] = {0x00, 0x00, 0xFF, 0x00, 0xFF, 0x00};
	if (!bus.lies(ADR, q, sizeof q) || memcmp(q + 1, ack, sizeof ack)) return -4;
	if (!bereit(ms)) { bus.schreibe(ADR, ack, sizeof ack); return -5; } // Befehl abbrechen
	uint8_t r[48];
	const uint8_t holen = min<int>(sizeof r, platz + 10);
	if (!bus.lies(ADR, r, holen)) return -6;
	const uint8_t l = r[4];
	if (r[1] || r[2] || r[3] != 0xFF || uint8_t(l + r[5]) || l < 2 || r[6] != 0xD5 || r[7] != uint8_t(c[0] + 1)) return -7;
	if (l + 8 > holen) return -8;
	uint8_t s = 0; for (int i = 0; i <= l; i++) s += r[6 + i];
	if (s) return -9;
	memcpy(aus, r + 8, l - 2);
	return l - 2;
}

bool Pn532::antwortet() { const uint8_t c[] = {0x02}; uint8_t a[4]; return befehl(c, 1, a, 4, 100) == 4 && a[0] == 0x32; }

bool Pn532::verbinden() {
	const uint8_t sam[] = {0x14, 0x01, 0x14, 0x01};             // normaler Betrieb
	uint8_t a[4]; int r = 0;
	for (int i = 0; i < 4 && !bus.haengt(); i++) { if ((r = befehl(sam, 4, a, 4, 200)) >= 0) break; delay(20); }
	if (r < 0) { static int letzter = 0; if (r != letzter) Serial.printf("PN532 antwortet nicht (%d)\n", letzter = r); return false; }
	const uint8_t v[] = {0x02};
	r = befehl(v, 1, a, 4, 100);
	if (r != 4) { Serial.printf("PN532 ohne Version (%d)\n", r); return false; }
	Serial.printf("PN532 Firmware %u.%u, längster Taktstopp %lu us\n", a[1], a[2], (unsigned long)bus.laengstePause);
	const uint8_t kurz[] = {0x32, 0x05, 0xFF, 0x01, 0x02};      // nur kurz suchen, damit der Touch flüssig bleibt
	return befehl(kurz, 5, a, 4, 100) >= 0;
}

bool Pn532::suche(uint8_t* uid, uint8_t& n) {
	const uint8_t c[] = {0x4A, 0x01, 0x00}; uint8_t a[20];
	n = 0;
	const int l = befehl(c, 3, a, 20, 150);
	if (l < 1) return false;
	if (a[0] != 1) return true;
	if (l < 6 || a[5] > 10 || 6 + a[5] > l) return true;
	n = a[5]; memcpy(uid, a + 6, n);
	return true;
}
bool Pn532::lies4(uint8_t s, uint8_t* z) {
	const uint8_t c[] = {0x40, 0x01, 0x30, s}; uint8_t a[20];
	if (befehl(c, 4, a, 20, 200) != 17 || (a[0] & 0x3F)) return false;
	memcpy(z, a + 1, 16);
	return true;
}
bool Pn532::schreibe(uint8_t s, const uint8_t* v) {
	const uint8_t c[] = {0x40, 0x01, 0xA2, s, v[0], v[1], v[2], v[3]}; uint8_t a[20];
	return befehl(c, 8, a, 20, 200) >= 1 && !(a[0] & 0x3F);
}
