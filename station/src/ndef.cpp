#include "ndef.h"
#include <string.h>

bool codeGueltig(const std::string& c) {
	if (c.size() != 4) return false;
	for (char x : c) if (!strchr("23456789ABCDEFGHJKMNPQRSTUVWXYZ", x) || !x) return false;
	return true;
}

static Gelesen adresse(uint8_t vorsatz, const std::string& rest) {
	Gelesen g{Inhalt::Fremd, ""};
	std::string u = (vorsatz == 1 ? "http://www." : vorsatz == 2 ? "https://www." : vorsatz == 3 ? "http://" : vorsatz == 4 ? "https://" : vorsatz == 0 ? "" : "?") + rest;
	const size_t h = u.compare(0, 7, "http://") == 0 ? 7 : u.compare(0, 8, "https://") == 0 ? 8 : 0;
	const size_t p = h ? u.find('/', h) : std::string::npos;
	if (p == std::string::npos || p == h || u.compare(p, 3, "/s/") != 0) return g;
	std::string c = u.substr(p + 3);
	while (!c.empty() && c.back() == '/') c.pop_back();
	for (char& x : c) if (x >= 'a' && x <= 'z') x -= 32;
	if (codeGueltig(c)) { g.art = Inhalt::Spule; g.code = c; }
	return g;
}

std::string adresseOrdnen(const std::string& roh) {
	std::string a;
	for (char x : roh) if (x != ' ' && x != '\t' && x != '\r' && x != '\n') a += x;
	std::string k = a.substr(0, 8);
	for (char& x : k) if (x >= 'A' && x <= 'Z') x += 32;
	const bool tls = k == "https://";
	if (tls) a.erase(0, 8); else if (k.compare(0, 7, "http://") == 0) a.erase(0, 7); else if (a.find("://") != std::string::npos) return "";
	a = a.substr(0, a.find_first_of("/?#"));
	if (a.empty() || a.size() > 90 || a[0] == ':' || a[0] == '.') return "";
	for (char x : a) if (!strchr("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-:[]", x)) return "";
	return (tls ? "https://" : "http://") + a;
}

size_t ndefLaenge(const uint8_t* d) {
	const size_t n = d[0] == 0x03 && d[1] < 0xFF ? size_t(d[1]) + 3 : 64;
	return n > 144 ? 144 : n < 16 ? 16 : (n + 15) / 16 * 16;   // mehr hat ein NTAG213 nicht
}

Gelesen ndefLesen(const uint8_t* d, size_t n) {
	size_t i = 0;
	const Gelesen fremd{Inhalt::Fremd, ""}, leer{Inhalt::Leer, ""};
	while (i < n) {
		uint8_t t = d[i++];
		if (t == 0x00) continue;             // Füllbyte
		if (t == 0xFE) return leer;          // Ende ohne Nachricht
		if (i >= n) return fremd;
		size_t l = d[i++];
		if (l == 0xFF) {
			if (i + 2 > n) return fremd;
			l = (size_t(d[i]) << 8) | d[i + 1]; i += 2;
		}
		if (t != 0x03) { i += l; continue; } // andere Blöcke (z. B. Lock Control) überspringen
		if (l == 0) return leer;
		if (l > n - i || l < 4) return fremd;
		const uint8_t* r = d + i;
		if (r[0] == 0xD0 || r[0] == 0x10) return leer; // leerer Datensatz
		// Kurzer Datensatz, Typ "U": Kopf, Typlänge 1, Länge, 'U', Vorsatz, Text.
		if (!(r[0] & 0x10) || (r[0] & 0x07) != 1 || (r[0] & 0x08) || r[1] != 1 || r[3] != 'U') return fremd;
		size_t p = r[2];
		if (p < 1 || p + 4 > l) return fremd;
		return adresse(r[4], std::string((const char*)r + 5, p - 1));
	}
	return leer;
}

std::vector<uint8_t> ndefSchreiben(const std::string& adresse, const std::string& code) {
	const bool tls = adresse.compare(0, 8, "https://") == 0;
	if (!tls && adresse.compare(0, 7, "http://") != 0) return {};
	std::string text = adresse.substr(tls ? 8 : 7);
	while (!text.empty() && text.back() == '/') text.pop_back();
	text += "/s/" + code;
	if (text.size() < 9 || text.size() > 130) return {};
	const uint8_t p = uint8_t(text.size() + 1);
	std::vector<uint8_t> v = {0x03, uint8_t(p + 4), 0xD1, 0x01, p, 'U', uint8_t(tls ? 0x04 : 0x03)};
	v.insert(v.end(), text.begin(), text.end());
	v.push_back(0xFE);
	while (v.size() % 4) v.push_back(0);
	return v;
}
