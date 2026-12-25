// I2C in Software für Touch, NFC-Leser und Audiochip.
// Die I2C-Hardware des ESP32 bricht ab, wenn ein Gerät den Takt länger anhält. Der PN532 tut das beim Aufwachen und hängt sich
// dann auf: SCL bleibt auf Masse, bis er stromlos war. Hier wird stattdessen gewartet, und SDA hat beim Quittieren nie eine Lücke.
#pragma once
#include <Arduino.h>

class Bus {
public:
	void start(int sda, int scl);
	bool frei();                                               // beide Leitungen oben; gibt eine hängende SDA wenn möglich frei
	bool schreibe(uint8_t adr, const uint8_t* d, size_t n);
	bool lies(uint8_t adr, uint8_t* d, size_t n);
	bool liesRegister(uint8_t adr, uint8_t reg, uint8_t* d, size_t n) { return schreibe(adr, &reg, 1) && lies(adr, d, n); }
	bool haengt() const { return klemmt; }
	uint32_t laengstePause = 0;                                // längster Taktstopp in Mikrosekunden, fürs Protokoll

private:
	void sda(bool h); bool sclHoch(); void sclTief(); bool oben(int p) const;
	bool anfang(); void ende(); bool raus(uint8_t b, bool naechstes); uint8_t rein(bool letztes);
	int d_ = -1, c_ = -1;
	bool klemmt = false;
};
extern Bus bus;
