// Das Nötigste vom PN532 über I2C: aufwecken, Sticker finden, Seiten lesen und schreiben (NXP UM0701-02).
#pragma once
#include <Arduino.h>

class Pn532 {
public:
	bool verbinden();                                          // aufwecken und einrichten
	bool antwortet();
	/// Nummer eines aufgelegten Stickers, Länge 0 = keiner da. false nur bei Fehlern am Leser.
	bool suche(uint8_t* uid, uint8_t& n);
	bool lies4(uint8_t seite, uint8_t* sechzehn);              // vier Seiten auf einmal
	bool schreibe(uint8_t seite, const uint8_t* vier);

private:
	int befehl(const uint8_t* c, uint8_t n, uint8_t* antwort, uint8_t platz, uint32_t ms);
	bool bereit(uint32_t ms);
};
