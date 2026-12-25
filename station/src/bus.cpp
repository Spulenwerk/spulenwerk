#include "bus.h"
#include <driver/gpio.h>

Bus bus;
static constexpr int HALB = 5;                                 // Mikrosekunden je Halbtakt, ergibt gut 80 kHz
static constexpr uint32_t GEDULD_MS = 1500;

void Bus::start(int sda, int scl) {
	d_ = sda; c_ = scl;
	for (int p : {d_, c_}) {
		gpio_config_t k = {};
		k.pin_bit_mask = 1ULL << p; k.mode = GPIO_MODE_INPUT_OUTPUT_OD; k.pull_up_en = GPIO_PULLUP_ENABLE;
		gpio_set_level((gpio_num_t)p, 1); gpio_config(&k);
	}
}
bool Bus::oben(int p) const { return gpio_get_level((gpio_num_t)p); }
void Bus::sda(bool h) { gpio_set_level((gpio_num_t)d_, h); }
void Bus::sclTief() { gpio_set_level((gpio_num_t)c_, 0); }
bool Bus::sclHoch() {
	gpio_set_level((gpio_num_t)c_, 1);
	delayMicroseconds(1);
	if (oben(c_)) return true;
	const uint32_t an = micros();
	while (!oben(c_)) {
		const uint32_t t = micros() - an;
		if (t > GEDULD_MS * 1000) { klemmt = true; return false; }
		if (t > 3000) delay(1);                                // andere Aufgaben nicht aushungern
	}
	laengstePause = max<uint32_t>(laengstePause, micros() - an);
	return true;
}

bool Bus::frei() {
	sda(true); gpio_set_level((gpio_num_t)c_, 1); delayMicroseconds(HALB);
	if (!oben(c_)) return !(klemmt = true);
	for (int i = 0; i < 18 && !oben(d_); i++) { sclTief(); delayMicroseconds(HALB); if (!sclHoch()) return false; delayMicroseconds(HALB); }
	return !(klemmt = !oben(d_));
}

bool Bus::anfang() {
	sda(true); if (!sclHoch()) return false;
	delayMicroseconds(HALB); if (!oben(d_)) return false;
	sda(false); delayMicroseconds(HALB); sclTief();
	return true;
}
void Bus::ende() { sda(false); delayMicroseconds(HALB); if (sclHoch()) delayMicroseconds(HALB); sda(true); delayMicroseconds(HALB); }

// naechstes: Pegel, den SDA gleich nach der Quittung haben soll. Wird sofort nach der fallenden Flanke gesetzt.
bool Bus::raus(uint8_t b, bool naechstes) {
	for (int i = 7; i >= 0; i--) { sda(b >> i & 1); delayMicroseconds(HALB); if (!sclHoch()) return false; delayMicroseconds(HALB); sclTief(); }
	sda(true); delayMicroseconds(HALB); if (!sclHoch()) return false;
	delayMicroseconds(HALB); const bool ok = !oben(d_);
	sclTief(); sda(ok ? naechstes : false);
	return ok;
}
uint8_t Bus::rein(bool letztes) {
	uint8_t b = 0; sda(true);
	for (int i = 0; i < 8; i++) { delayMicroseconds(HALB); if (!sclHoch()) return 0; delayMicroseconds(HALB); b = b << 1 | oben(d_); sclTief(); }
	sda(letztes); delayMicroseconds(HALB); if (!sclHoch()) return 0;
	delayMicroseconds(HALB); sclTief(); sda(!letztes);
	return b;
}

bool Bus::schreibe(uint8_t adr, const uint8_t* d, size_t n) {
	if (klemmt || !anfang()) return false;
	bool ok = raus(adr << 1, n && d[0] >> 7);
	for (size_t i = 0; ok && i < n; i++) ok = raus(d[i], i + 1 < n && d[i + 1] >> 7);
	if (!klemmt) ende();
	return ok && !klemmt;
}
bool Bus::lies(uint8_t adr, uint8_t* d, size_t n) {
	if (klemmt || !anfang()) return false;
	const bool ok = raus(adr << 1 | 1, true);
	for (size_t i = 0; ok && !klemmt && i < n; i++) d[i] = rein(i + 1 == n);
	if (!klemmt) ende();
	return ok && !klemmt;
}
