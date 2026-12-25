#include "netz.h"
#include <HTTPClient.h>
#include <HTTPUpdate.h>
#include <NetworkClientSecure.h>
#include "sprache.h"

static const char* AP = "Spulenstation";
enum { Holen, Senden, Erneuern, Koppeln };
// Adresse und Schlüssel reisen mit, damit die Netz-Task nie auf Werte zugreift, die gerade geändert werden.
struct Anfrage { int art = Holen; std::string adresse, pfad, body, schluessel; };
struct Antwort { int art = Holen, status = 0; std::string body; };

void Netz::start() {
	merk.begin("wlan");
	ssid = merk.getString("ssid"); pass = merk.getString("pass");
	adresse = merk.getString("adresse").c_str(); schluessel = merk.getString("schluessel").c_str();
	hin = xQueueCreate(4, sizeof(Anfrage*)); her = xQueueCreate(4, sizeof(Antwort*));
	WiFi.persistent(false);                                    // Zugangsdaten liegen nur in unserem eigenen Speicher
	WiFi.setHostname("spulenstation");
	WiFi.mode(WIFI_STA);
	WiFi.setAutoReconnect(true);
	if (ssid.length()) { WiFi.begin(ssid.c_str(), pass.c_str()); seit = millis(); }
	if (!ssid.length() || !gekoppelt()) wunsch = true;
	xTaskCreatePinnedToCore(task, "netz", 12288, this, 1, nullptr, 0);
}

void Netz::task(void* p) {
	Netz& n = *static_cast<Netz*>(p);
	static NetworkClientSecure tls;
	static NetworkClient offen;
	static HTTPClient http;
	tls.useBuiltinCACertBundle();                              // https nur mit öffentlich gültigem Zertifikat
	http.setReuse(true); http.setConnectTimeout(5000); http.setTimeout(6000);
	for (;;) {
		Anfrage* a = nullptr;
		if (xQueueReceive(n.hin, &a, portMAX_DELAY) != pdTRUE) continue;
		auto* r = new Antwort;
		const String url = (a->adresse + a->pfad).c_str(), wer = ("Bearer " + a->schluessel).c_str();
		NetworkClient& c = a->adresse.compare(0, 8, "https://") == 0 ? static_cast<NetworkClient&>(tls) : offen;
		auto kopf = [&](HTTPClient* h) { h->addHeader("X-Station-Version", STATION_VERSION); if (a->art != Koppeln) h->addHeader("Authorization", wer); };
		r->art = a->art;
		if (a->art == Erneuern) {
			http.end(); c.stop();
			httpUpdate.rebootOnUpdate(true);
			httpUpdate.update(c, url, "", kopf);                 // startet bei Erfolg neu
			r->body = httpUpdate.getLastErrorString().c_str();
		} else for (int i = 0; i < 2; i++) {
			if (!http.begin(c, url)) break;
			kopf(&http);
			if (a->art != Holen) http.addHeader("Content-Type", "application/json");
			r->status = a->art != Holen ? http.POST((uint8_t*)a->body.data(), a->body.size()) : http.GET();
			if (r->status > 0) r->body = http.getString().c_str();
			http.end();
			// Alte Verbindung war tot: einmal frisch versuchen. Der Kopplungscode gilt nur einmal, den also nicht wiederholen, wenn er schon unterwegs war.
			if (r->status > 0 || (a->art == Koppeln && r->status != HTTPC_ERROR_CONNECTION_REFUSED)) break;
			c.stop();
		}
		delete a;
		xQueueSend(n.her, &r, portMAX_DELAY);
	}
}

void Netz::schicke(int art, const std::string& pfad, const std::string& body) {
	auto* a = new Anfrage; a->art = art; a->pfad = pfad; a->body = body;
	a->adresse = art == Koppeln ? neuAdresse : adresse; a->schluessel = schluessel;
	xQueueSend(hin, &a, portMAX_DELAY);
}
void Netz::anfrage(bool post, const std::string& pfad, const std::string& body) { schicke(post ? Senden : Holen, pfad, body); }
void Netz::koppeln() { schicke(Koppeln, "/api/station/koppeln", koppelJson(neuCode, STATION_VERSION)); neuCode.clear(); }
void Netz::aktualisieren() {
	if (vorUpdate) vorUpdate();
	schicke(Erneuern, "/api/station/firmware", "");
}
std::string Netz::info() const { return verbunden() ? std::string(WiFi.SSID().c_str()) + ", " + WiFi.localIP().toString().c_str() : ssid.length() ? std::string(L("Nicht verbunden mit ", "Not connected to ")) + ssid.c_str() : L("Kein WLAN eingerichtet", "No Wi-Fi set up"); }

static String sicher(const String& s) {
	String r; r.reserve(s.length() + 16);
	for (char c : s) { if (c == '&') r += "&amp;"; else if (c == '<') r += "&lt;"; else if (c == '>') r += "&gt;"; else if (c == '"') r += "&quot;"; else if (c == '\'') r += "&#39;"; else r += c; }
	return r;
}

bool Netz::deutsch() { return web.header("Accept-Language").substring(0, 2).equalsIgnoreCase("de"); }

static const char STIL[] = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Spulenstation</title>"
	"<style>body{font:17px/1.45 system-ui,sans-serif;margin:0;background:#d6d6d3;color:#171716}main{max-width:26rem;margin:auto;padding:24px 18px}h1{font-size:1.6rem;margin:0 0 6px}h2{font-size:1.15rem;margin:28px 0 0}"
	"label{display:block;margin:16px 0 4px;font-weight:600}select,input{width:100%;box-sizing:border-box;font:inherit;padding:12px;border:1px solid #bcbcb8;border-radius:5px;background:#fff;color:#171716}"
	"button{width:100%;margin-top:24px;padding:14px;font:600 1.1rem system-ui;border:0;border-radius:5px;background:#171716;color:#f3f3f1}p{margin:0 0 8px}.f{padding:12px;background:#171716;color:#f3f3f1;border-radius:5px}</style><main>";

/// hinweis leer = erster Aufruf. Was schon eingetragen war, bleibt stehen.
String Netz::seite(const String& hinweis) {
	const bool de = deutsch();
	auto x = [de](const char* a, const char* b) { return de ? a : b; };
	String s = STIL;
	s += String("<h1>") + x("Spulenstation einrichten", "Set up the spool station") + "</h1>";
	s += hinweis.length() ? "<p class=f role=alert>" + hinweis + "</p>" : String("<p>") + x("Die Station braucht dasselbe Heimnetz, in dem auch Spulenwerk läuft.", "The station needs the same home network that Spulenwerk runs in.") + "</p>";
	s += String("<form method=post action=/speichern><h2>1. ") + x("WLAN (2,4 GHz)", "Wi-Fi (2.4 GHz)") + "</h2><label for=s>" + x("Netz", "Network") + "</label><select id=s name=s>";
	if (ssid.length()) s += "<option value='*'>" + sicher(ssid) + x(" (wie bisher)", " (as before)") + "</option>";
	s += netze + "<option value=''>" + x("Anderes (unten eintragen)", "Other (enter below)") + "</option></select><label for=a>" + x("Name, falls nicht in der Liste", "Name, if it is not in the list") +
		"</label><input id=a name=a autocapitalize=none autocorrect=off maxlength=32><label for=p>" + x("WLAN-Passwort", "Wi-Fi password") + "</label><input id=p name=p type=password maxlength=63 autocomplete=off>";
	const std::string& ad = neuAdresse.empty() ? adresse : neuAdresse;
	s += String("<h2>2. Spulenwerk</h2><p>") + x("Beides steht in Spulenwerk unter Einstellungen, „Spulenstation“, „Station koppeln“. Öffne es am besten am Computer, dein Handy ist gerade mit der Station verbunden.", "Spulenwerk shows both under Settings, “Spool station”, “Pair a station”. Best open it on a computer, as your phone is connected to the station right now.") +
		"</p><label for=u>" + x("Adresse", "Address") + "</label><input id=u name=u value=\"" + sicher(ad.c_str()) + "\" placeholder=192.168.1.20:5180 autocapitalize=none autocorrect=off maxlength=100><label for=c>" + x("Kopplungscode", "Pairing code") +
		"</label><input id=c name=c inputmode=numeric maxlength=9 autocomplete=off" + (gekoppelt() ? String(" placeholder='") + x("leer lassen, wenn schon gekoppelt", "leave empty if already paired") + "'" : String()) + "><button>" + x("Verbinden", "Connect") + "</button></form></main>";
	return s;
}

void Netz::portalAuf(App& app) {
	WiFi.setAutoReconnect(false); WiFi.disconnect();
	const int n = WiFi.scanNetworks();
	netze = "";
	for (int i = 0; i < n && i < 20; i++) {
		const String s = WiFi.SSID(i);
		bool doppelt = !s.length();
		for (int k = 0; k < i; k++) if (WiFi.SSID(k) == s) doppelt = true;
		if (!doppelt) netze += "<option value=\"" + sicher(s) + "\">" + sicher(s) + "</option>";
	}
	WiFi.scanDelete();
	char p[9]; snprintf(p, sizeof p, "%08u", unsigned(esp_random() % 100000000u)); apPass = p;
	WiFi.mode(WIFI_AP_STA);
	WiFi.softAP(AP, apPass.c_str());
	dns.start(53, "*", WiFi.softAPIP());
	if (!routen) {
		routen = true;
		web.on("/speichern", HTTP_POST, [this] {
			const bool de = deutsch();
			const String wahl = web.arg("s");
			const bool bisher = wahl == "*" && ssid.length();
			neuSsid = bisher ? ssid : wahl.length() ? wahl : web.arg("a"); neuPass = bisher ? pass : web.arg("p");
			neuAdresse = adresseOrdnen(web.arg("u").c_str()); neuCode.clear();
			for (char z : web.arg("c")) if (z >= '0' && z <= '9') neuCode += z;
			const char* fehlt = !neuSsid.length() || neuSsid.length() > 32 || neuPass.length() > 63 ? (de ? "Wähl ein WLAN aus oder trag den Namen ein." : "Pick a Wi-Fi network or enter its name.")
				: neuAdresse.empty() ? (de ? "Die Adresse von Spulenwerk stimmt nicht. Sie sieht etwa so aus: 192.168.1.20:5180" : "The Spulenwerk address is not valid. It looks like this: 192.168.1.20:5180")
				: neuCode.size() != 6 && !(neuCode.empty() && gekoppelt() && neuAdresse == adresse) ? (de ? "Der Kopplungscode hat sechs Ziffern." : "The pairing code has six digits.") : nullptr;
			if (fehlt) return web.send(200, "text/html; charset=utf-8", seite(fehlt));
			if (ui) ui->sprich(!de);
			web.send(200, "text/html; charset=utf-8", String(STIL) + (de ? "<h1>Station verbindet sich</h1><p>Ob es geklappt hat, steht auf ihrem Bildschirm. Du kannst dein Handy wieder ins normale WLAN lassen."
				: "<h1>The station is connecting</h1><p>Its screen shows whether it worked. You can switch your phone back to your normal Wi-Fi."));
			zuBei = millis() + 1200;                            // Seite noch ausliefern, dann verbinden
		});
		web.onNotFound([this] {
			// Handys fragen eigene Testadressen ab; die Umleitung öffnet die Einrichtseite von selbst.
			if (web.hostHeader() != WiFi.softAPIP().toString()) { web.sendHeader("Location", "http://" + WiFi.softAPIP().toString() + "/"); return web.send(302, "text/plain", ""); }
			if (ui) ui->sprich(!deutsch());
			web.send(200, "text/html; charset=utf-8", seite(""));
		});
	}
	static const char* koepfe[] = {"Accept-Language"};
	web.collectHeaders(koepfe, 1);
	web.begin();
	ui = &app;
	portal = true; probiert = false; portalSeit = millis();
	app.wlanOffen(AP, apPass.c_str());
}

void Netz::portalZu() {
	web.stop(); dns.stop(); WiFi.softAPdisconnect(true); WiFi.mode(WIFI_STA); WiFi.setAutoReconnect(true);
	portal = false; probiert = false; zuBei = 0;
}
void Netz::abbrechen() {
	if (!portal) return;
	portalZu();
	if (ssid.length()) { WiFi.begin(ssid.c_str(), pass.c_str()); seit = millis(); }
}

void Netz::takt(App& app) {
	Antwort* r = nullptr;
	while (xQueueReceive(her, &r, 0) == pdTRUE) {
		if (r->art == Erneuern) app.meldung(L("Update fehlgeschlagen", "Update failed"), r->body.empty() ? L("Die Station läuft mit der alten Version weiter.", "The station keeps running the old version.") : r->body);
		else if (r->art == Koppeln) {
			const std::string neu = r->status == 200 ? schluesselAus(r->body) : "", grund = fehlerText(r->body);
			if (!neu.empty()) {
				adresse = neuAdresse; schluessel = neu; neuAdresse.clear();
				merk.putString("adresse", adresse.c_str()); merk.putString("schluessel", schluessel.c_str());
				app.wlanFertig();
			} else app.meldung(L("Nicht gekoppelt", "Not paired"), !grund.empty() ? grund : L("Unter dieser Adresse antwortet kein Spulenwerk: ", "No Spulenwerk is responding at this address: ") + neuAdresse);
		} else app.antwort(r->status, r->body);
		delete r;
	}
	if (wunsch) { wunsch = false; if (!portal) portalAuf(app); return; }
	const uint32_t t = millis();
	if (portal) {
		dns.processNextRequest(); web.handleClient();
		if (zuBei && int32_t(t - zuBei) >= 0) { zuBei = 0; probiert = true; seit = t; WiFi.begin(neuSsid.c_str(), neuPass.c_str()); }
		if (probiert && verbunden()) {
			ssid = neuSsid; pass = neuPass; merk.putString("ssid", ssid); merk.putString("pass", pass);
			neuPass = "";
			portalZu();
			if (neuCode.empty()) app.wlanFertig();
			else { app.warte(L("Koppele mit Spulenwerk …", "Pairing with Spulenwerk …")); koppeln(); }
		} else if (probiert && t - seit > 20000) {
			probiert = false; WiFi.disconnect();
			portalZu();
			app.meldung(L("Keine Verbindung", "No connection"), L("Stimmt das WLAN-Passwort? Über die drei Punkte oben rechts kannst du es noch einmal versuchen.", "Is the Wi-Fi password right? Use the three dots at the top right to try again."));
			if (ssid.length()) { WiFi.begin(ssid.c_str(), pass.c_str()); seit = t; }
		} else if (t - portalSeit > 600000) { abbrechen(); app.wlanFertig(); }
		return;
	}
	// Reißt die Verbindung ab, hilft nach einer Weile nur ein frischer Anlauf.
	if (verbunden()) seit = t;
	else if (ssid.length() && t - seit > 25000) { seit = t; WiFi.disconnect(); WiFi.begin(ssid.c_str(), pass.c_str()); }
}
