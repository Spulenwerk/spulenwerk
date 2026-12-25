// Spulenstation: NFC-Leser mit Touchscreen für das Spulenwerk.
#include <LittleFS.h>
#include <Preferences.h>
#include "geraet.h"
#include "leser.h"
#include "netz.h"
#include "ton.h"
#include "ui.h"

SET_LOOP_TASK_STACK_SIZE(16 * 1024);

static Anzeige anzeige;
static lgfx::LGFX_Sprite bild(&anzeige);
static Touch touch;
static Leser leser;
static Netz netz;
static Lautsprecher lautsprecher;
static bool busOk = false;
static Preferences merk;

struct Station : Umgebung {
	Einstellung e; std::string gesichert; uint32_t gesichertAm = 0;
	uint32_t ms() override { return millis(); }
	uint32_t zufall() override { return esp_random(); }
	bool netz() override { return ::netz.verbunden(); }
	bool gekoppelt() override { return ::netz.gekoppelt(); }
	void http(bool post, const std::string& p, const std::string& b) override { ::netz.anfrage(post, p, b); }
	void sichern(const std::string& j, bool wichtig) override {
		// Der Flash-Speicher verträgt nur begrenzt viele Schreibvorgänge.
		if (j == gesichert || (!wichtig && gesichertAm && millis() - gesichertAm < 1800000)) return;
		File f = LittleFS.open("/stand.neu", "w");
		if (!f) return;
		const bool gut = f.write((const uint8_t*)j.data(), j.size()) == j.size(); f.close();
		if (gut && LittleFS.rename("/stand.neu", "/stand.json")) { gesichert = j; gesichertAm = millis(); }
	}
	void drehen() { anzeige.setRotation(e.gedreht ? 3 : 1); }
	void einstellen(const Einstellung& n) override { e = n; merk.putBool("gedreht", e.gedreht); merk.putInt("hell", e.hell); merk.putBool("ton", e.ton); merk.putBool("en", e.englisch); drehen(); }
	void licht(int p) override { anzeige.setBrightness(p * 255 / 100); }
	void wlanEinrichten() override { ::netz.einrichten(); }
	void wlanAbbrechen() override { ::netz.abbrechen(); }
	void aktualisieren() override { ::netz.aktualisieren(); }
	void ton(Ton t) override { lautsprecher.spiele(t); }
	bool busFrei() override { return busOk; }
	bool leserDa() override { return leser.da(); }
	std::string info() override { return ::netz.info(); }
};
static Station station;
static App app(bild, station, STATION_VERSION);

/// Touch, NFC-Leser und Audiochip teilen sich einen I2C-Bus. Hält einer die Leitung fest, wird gewartet statt weiter gesendet.
static void busTakt() {
	static uint32_t naechster = 0; static bool gemeldet = false;
	if (busOk) {
		if (!bus.haengt()) return;
		Serial.printf("I2C blockiert: SDA %d, SCL %d\n", digitalRead(pin::SDA_), digitalRead(pin::SCL_));
		busOk = false; gemeldet = true; leser.verloren();
	}
	if (int32_t(millis() - naechster) < 0) return;
	naechster = millis() + 500;
	if (!bus.frei()) {
		if (!gemeldet) Serial.printf("I2C blockiert beim Start: SDA %d, SCL %d\n", digitalRead(pin::SDA_), digitalRead(pin::SCL_));
		gemeldet = true; return;
	}
	touch.start();
	busOk = true; gemeldet = false;
	const bool t = touch.da(), l = lautsprecher.verbinden();
	Serial.printf("I2C frei, Touch %s, Ton %s\n", t ? "da" : "antwortet nicht", l ? "da" : "antwortet nicht");
}

void setup() {
	Serial.begin(115200);
	merk.begin("station");
	station.e.ton = merk.getBool("ton", true); station.e.englisch = merk.getBool("en", true);
	station.e.gedreht = merk.getBool("gedreht", true); station.e.hell = constrain(merk.getInt("hell", 2), 0, 2);
	anzeige.init(); station.drehen(); anzeige.fillScreen(TFT_BLACK);
	bild.setPsram(true); bild.setColorDepth(16);
	if (!bild.createSprite(320, 240)) { Serial.println("Kein Speicher für das Bild (PSRAM?)"); anzeige.setTextSize(2); anzeige.setBrightness(255); anzeige.println("PSRAM fehlt"); while (true) delay(1000); }
	lautsprecher.start();
	bus.start(pin::SDA_, pin::SCL_);
	busTakt();
	if (LittleFS.begin(true)) if (File f = LittleFS.open("/stand.json", "r")) { station.gesichert.resize(f.size()); f.read((uint8_t*)&station.gesichert[0], f.size()); f.close(); }
	Serial.printf("Spulenstation %s, PSRAM %u KB frei\n", STATION_VERSION, unsigned(ESP.getFreePsram() / 1024));
	app.start(station.gesichert, station.e);
	netz.vorUpdate = [] { leser.ruhe(); };
	netz.start();
}

void loop() {
	int x, y;
	busTakt();
	if (busOk && touch.tipp(station.e.gedreht, x, y)) { Serial.printf("Tipp %d,%d\n", x, y); app.tippen(x, y); }
	app.takt();
	if (app.neu()) bild.pushSprite(0, 0);
	netz.takt(app);
	if (busOk && !touch.gedrueckt()) leser.takt(app);
	delay(5);
}
