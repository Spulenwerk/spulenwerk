#include "stand.h"
#include <ArduinoJson.h>
#include <stdlib.h>

static uint32_t hexZahl(const char* s) { return s && *s == '#' ? strtoul(s + 1, nullptr, 16) & 0xFFFFFF : 0x808080; }
static std::string str(JsonVariantConst v) { const char* s = v.as<const char*>(); return s ? s : ""; }
template <class T> static std::string alsText(const T& v) { std::string s; serializeJson(v, s); return s; }

const Spule* Stand::spule(const std::string& code) const { for (auto& s : spulen) if (s.code == code) return &s; return nullptr; }
const Fach* Stand::fach(const std::string& slot) const { for (auto& f : faecher) if (f.slot == slot) return &f; return nullptr; }
std::string Stand::slotVon(const std::string& code) const { if (!code.empty()) for (auto& f : faecher) if (f.code == code) return f.slot; return ""; }
bool Stand::istAufgebraucht(const std::string& code) const { for (auto& c : aufgebraucht) if (c == code) return true; return false; }

bool Stand::lesen(const char* json, size_t n) {
	JsonDocument d;
	if (deserializeJson(d, json, n) || !d["slots"].is<JsonArray>() || !d["spulen"].is<JsonArray>()) return false;
	faecher.clear(); spulen.clear(); aufgebraucht.clear(); marken.clear(); materialien.clear(); farben.clear();
	for (JsonObject x : d["slots"].as<JsonArray>()) faecher.push_back({str(x["slot"]), str(x["name"]), str(x["code"]), x["belegt"] | false});
	for (JsonObject x : d["spulen"].as<JsonArray>()) {
		Spule s;
		s.code = str(x["code"]); s.farbe = str(x["farbe"]); s.sorte = str(x["sorte"]);
		for (JsonVariant h : x["hexes"].as<JsonArray>()) s.hexes.push_back(hexZahl(h.as<const char*>()));
		if (s.hexes.empty()) s.hexes.push_back(0x808080);
		s.rest = x["rest"] | 0; s.net = x["net"] | 1000; if (s.net < 1) s.net = 1000;
		s.ca = x["ca"] | false;
		spulen.push_back(s);
	}
	for (JsonVariant x : d["aufgebraucht"].as<JsonArray>()) aufgebraucht.push_back(str(x));
	for (JsonVariant x : d["katalog"]["marken"].as<JsonArray>()) marken.push_back(str(x));
	for (JsonVariant x : d["katalog"]["materialien"].as<JsonArray>()) materialien.push_back(str(x));
	for (JsonObject x : d["katalog"]["farben"].as<JsonArray>()) farben.push_back({str(x["name"]), hexZahl(x["hex"].as<const char*>())});
	druck = str(d["druck"]["name"]); prozent = d["druck"].is<JsonObject>() ? (d["druck"]["prozent"] | 0) : -1;
	JsonObjectConst p = d["druck"]["pause"];
	pause = {str(p["id"]), str(p["zeile"]), str(p["titel"]), str(p["text"]), p["jetzt"] | false};
	firmware = str(d["firmware"]); sticker = str(d["sticker"]); englisch = str(d["sprache"]) == "en";
	roh.assign(json, n);
	da = true;
	for (auto& a : offen) anwenden(a);
	return true;
}

void Stand::anwenden(const Aenderung& a) {
	for (auto& f : faecher) if (f.code == a.code) f.code.clear();
	if (!a.slot.empty()) for (auto& f : faecher) if (f.slot == a.slot) f.code = a.code;
}

bool Stand::umstecken(const std::string& code, const std::string& slot) {
	const std::string jetzt = slotVon(code);
	if (jetzt == slot) return false;
	const Fach* z = slot.empty() ? nullptr : fach(slot);
	if (!slot.empty() && !z) return false;
	offen.push_back({code, slot, jetzt, z ? z->code : ""});
	anwenden(offen.back());
	return true;
}
void Stand::erledigt() { if (!offen.empty()) offen.erase(offen.begin()); }

static void oderNull(JsonObject o, const char* k, const std::string& v) { if (v.empty()) o[k] = nullptr; else o[k] = v; }

std::string slotJson(const Aenderung& a) {
	JsonDocument d; JsonObject o = d.to<JsonObject>();
	o["code"] = a.code; oderNull(o, "slot", a.slot); oderNull(o, "stand", a.stand); oderNull(o, "fach_stand", a.fachStand);
	return alsText(d);
}
std::string neuJson(const Neu& n) {
	JsonDocument d; char h[8]; snprintf(h, sizeof h, "#%06X", (unsigned)(n.hex & 0xFFFFFF));
	d["anfrage"] = n.anfrage; d["marke"] = n.marke; d["material"] = n.material; d["farbe"] = n.farbe; d["hex"] = h; d["net"] = n.net; d["prozent"] = n.prozent;
	return alsText(d);
}
std::string koppelJson(const std::string& code, const std::string& version) { JsonDocument d; d["code"] = code; d["version"] = version; return alsText(d); }
std::string schluesselAus(const std::string& body) { JsonDocument d; return deserializeJson(d, body) ? "" : str(d["schluessel"]); }
std::string fehlerText(const std::string& body) { JsonDocument d; return deserializeJson(d, body) ? "" : str(d["message"]); }
bool antwortTeile(const std::string& body, std::string& code, std::string& stand) {
	JsonDocument d;
	if (deserializeJson(d, body)) return false;
	code = str(d["code"]);
	stand = d["stand"].is<JsonObject>() ? alsText(d["stand"]) : "";
	return true;
}

std::string Stand::sichern() const {
	JsonDocument d; d["roh"] = roh;
	JsonArray q = d["offen"].to<JsonArray>();
	for (auto& a : offen) { JsonArray x = q.add<JsonArray>(); x.add(a.code); x.add(a.slot); x.add(a.stand); x.add(a.fachStand); }
	return alsText(d);
}
bool Stand::laden(const std::string& json) {
	JsonDocument d;
	if (deserializeJson(d, json)) return false;
	offen.clear();
	for (JsonArray x : d["offen"].as<JsonArray>()) offen.push_back({str(x[0]), str(x[1]), str(x[2]), str(x[3])});
	std::string r = str(d["roh"]);
	bool ok = lesen(r.data(), r.size());
	prozent = -1; druck.clear(); pause = {};                          // ein alter Druckstand wäre irreführend
	return ok;
}
