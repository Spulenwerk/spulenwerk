// NFC-Leser PN532 am I2C-Stecker: erkennt Sticker, liest und beschreibt die Spulen-Adresse.
#pragma once
#include "pn532.h"
#include "ui.h"

class Leser {
public:
	bool da() const { return ok; }
	void takt(App& app);
	void ruhe() { aus = true; ok = false; }                    // vor einem Neustart: keine angefangene Übertragung hinterlassen
	void verloren() { ok = false; naechster = 0; }

private:
	Sticker lesen(const std::string& uid);
	bool schreiben(const std::string& adresse, const std::string& code);

	Pn532 nfc;
	bool ok = false, aus = false;
	uint32_t naechster = 0, zuletzt = 0;
	int ausfaelle = 0, versuche = 0;
	std::string liegt;                                         // UID, die schon gemeldet wurde
};
