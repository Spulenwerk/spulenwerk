// Spielt die echte Oberfläche auf dem PC gegen ein laufendes Spulenwerk durch. Befehle kommen über stdin, Bilder landen als PPM.
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <sstream>
#include "../src/ui.h"
static uint32_t uhr = 1000;
struct Pc : Umgebung {
	std::string basis, schluessel; bool wlan = true, leser = true, wartet = false; std::string merk; int licht_ = 0;
	int status = 0; std::string rumpf;
	uint32_t ms() override { return uhr; } uint32_t zufall() override { return rand(); } bool netz() override { return wlan; } bool gekoppelt() override { return !schluessel.empty(); }
	void http(bool post, const std::string& pfad, const std::string& body) override {
		std::ofstream("/tmp/sim_body") << body;
		std::string k = "curl -s -m 5 -o /tmp/sim_aus -w '%{http_code}' -H 'Authorization: Bearer " + schluessel + "' -H 'X-Station-Version: 2.0.0' " + std::string(post ? "-X POST -H 'content-type: application/json' --data-binary @/tmp/sim_body " : "") + basis + pfad;
		FILE* f = popen(k.c_str(), "r"); char b[16] = {}; if (!fgets(b, 16, f)) b[0] = 0; pclose(f);
		status = atoi(b); std::ifstream i("/tmp/sim_aus"); std::stringstream s; s << i.rdbuf(); rumpf = status ? s.str() : ""; wartet = true;
		printf("  http %s %s -> %d %s\n", pfad.c_str(), body.c_str(), status, status == 200 ? "" : rumpf.c_str());
	}
	void sichern(const std::string& j, bool) override { merk = j; } void wlanAbbrechen() override { puts("  wlan zu"); } void einstellen(const Einstellung&) override {} void licht(int p) override { licht_ = p; printf("  licht %d\n", p); }
	void wlanEinrichten() override { puts("  wlan"); } void aktualisieren() override { puts("  update"); } void ton(Ton t) override { printf("  ton %d\n", int(t)); } bool bus = true; bool busFrei() override { return bus; } bool leserDa() override { return leser; } std::string info() override { return "WLAN Heimnetz, 192.168.178.77"; }
};
int main(int, char** v) {
	Pc u; u.basis = v[1]; u.schluessel = v[2] ? v[2] : "";
	lgfx::LGFX_Sprite b; b.setColorDepth(16); b.createSprite(320, 240);
	App* a = new App(b, u, "2.0.0"); a->start("", {});
	auto lauf = [&](int ms) { for (int i = 0; i < ms; i += 20) { uhr += 20; a->takt(); if (u.wartet) { u.wartet = false; a->antwort(u.status, u.rumpf); } } a->takt(); };
	std::string z;
	while (std::getline(std::cin, z)) {
		std::istringstream s(z); std::string k; s >> k;
		if (k.empty() || k[0] == '#') continue;
		std::cout << "> " << z << std::endl;
		if (k == "lauf") { int n; s >> n; lauf(n); }
		else if (k == "tipp") { int x, y; s >> x >> y; a->tippen(x, y); lauf(60); }
		else if (k == "wlan") { int n; s >> n; u.wlan = n; lauf(40); }
		else if (k == "basis") s >> u.basis;
		else if (k == "schluessel") { u.schluessel.clear(); s >> u.schluessel; lauf(40); }
		else if (k == "meldung") { std::string t, x; s >> t; std::getline(s, x); a->meldung(t, x); lauf(40); }
		else if (k == "bus") { int n; s >> n; u.bus = n; lauf(40); }
		else if (k == "leser") { int n; s >> n; u.leser = n; }
		else if (k == "einrichten") { a->wlanOffen("Spulenstation", "48213075"); lauf(40); }
		else if (k == "sticker") { Sticker t; std::string art; s >> t.uid >> art; if (art == "leer") t.inhalt = {Inhalt::Leer, ""}; else if (art == "fremd") t.inhalt = {Inhalt::Fremd, ""}; else if (art == "bambu") t.bambu = true; else if (art == "kaputt") t.lesbar = false; else t.inhalt = {Inhalt::Spule, art}; a->sticker(t); lauf(300); }
		else if (k == "schreibe") { std::string uid, code; int ok; s >> uid >> ok; bool w = a->schreibwunsch(uid, code); printf("  wunsch %d %s\n", w, code.c_str()); if (w) a->geschrieben(ok); lauf(300); }
		else if (k == "neustart") { std::string m = u.merk; delete a; a = new App(b, u, "2.0.0"); a->start(m, {}); lauf(60); }
		else if (k == "bild") {
			std::string n; s >> n; std::ofstream o(n + ".ppm", std::ios::binary); o << "P6\n320 240\n255\n";
			for (int y = 0; y < 240; y++) for (int x = 0; x < 320; x++) { auto p = b.readPixelRGB(x, y); o.put(p.r).put(p.g).put(p.b); }
		}
	}
}
