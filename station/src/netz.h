// WLAN samt Einrichtung über das Handy, Kopplung und http(s) zum Spulenwerk. Anfragen laufen in einer eigenen Task, der Bildschirm wartet nie.
#pragma once
#include <DNSServer.h>
#include <Preferences.h>
#include <WebServer.h>
#include <WiFi.h>
#include "ui.h"

class Netz {
public:
	void start();
	void takt(App& app);
	std::function<void()> vorUpdate;
	bool gekoppelt() const { return !schluessel.empty() && !adresse.empty(); }
	bool verbunden() const { return WiFi.status() == WL_CONNECTED; }
	void anfrage(bool post, const std::string& pfad, const std::string& body);
	void einrichten() { wunsch = true; }
	void abbrechen();
	void aktualisieren();
	std::string info() const;

private:
	void portalAuf(App& app);
	void portalZu();
	void koppeln();
	String seite(const String& hinweis);
	bool deutsch();                                            // was der Browser des Handys bevorzugt
	void schicke(int art, const std::string& pfad, const std::string& body);

	Preferences merk;
	String ssid, pass, apPass, netze;
	std::string adresse, schluessel, neuAdresse, neuCode;
	WebServer web{80};
	DNSServer dns;
	QueueHandle_t hin = nullptr, her = nullptr;
	bool wunsch = false, portal = false, routen = false, probiert = false;
	uint32_t seit = 0, portalSeit = 0, zuBei = 0;
	String neuSsid, neuPass;
	App* ui = nullptr;
	static void task(void* ich);
};
