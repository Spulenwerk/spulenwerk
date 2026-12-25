#include "ton.h"
#include <ESP_I2S.h>
#include <math.h>
#include "bus.h"

static constexpr int RATE = 16000, AN = 1;                     // GPIO1 LOW = Verstärker an
static I2SClass i2s;
struct Note { int hz, ms; };

bool Lautsprecher::reg(uint8_t r, uint8_t w) { const uint8_t d[] = {r, w}; return bus.schreibe(0x18, d, 2); }

void Lautsprecher::start() {
	pinMode(AN, OUTPUT); digitalWrite(AN, HIGH);
	i2s.setPins(5, 7, 8, -1, 4);                                // BCLK, WS, DOUT, kein Mikrofon, MCLK
	if (!i2s.begin(I2S_MODE_STD, RATE, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO)) { Serial.println("Ton: I2S startet nicht"); return; }
	q = xQueueCreate(3, sizeof(Ton));
	xTaskCreatePinnedToCore(task, "ton", 4096, this, 2, nullptr, 0);
}

bool Lautsprecher::verbinden() {
	if (!q || da) return da;
	// Wiedergabe mit 16 kHz, 16 Bit, MCLK = 256 x Abtastrate (4,096 MHz) am eigenen Pin.
	static const uint8_t folge[][2] = {
		{0x00, 0x1F}, {0xFF, 20}, {0x00, 0x00}, {0x00, 0x80},  // Neustart, dann als Taktempfänger einschalten
		{0x01, 0x3F}, {0x02, 0x00}, {0x03, 0x10}, {0x04, 0x10}, {0x05, 0x00}, {0x06, 0x03}, {0x07, 0x00}, {0x08, 0xFF}, // Teiler
		{0x09, 0x0C}, {0x0A, 0x0C},                            // I2S, 16 Bit
		{0x0D, 0x01}, {0x0E, 0x02}, {0x12, 0x00}, {0x13, 0x10}, {0x37, 0x08}, // Analogteil, Wandler, Ausgang an, Equalizer aus
		{0x31, 0x00}, {0x32, 0xBF}                             // nicht stumm, Lautstärke 0 dB
	};
	for (auto& f : folge) { if (f[0] == 0xFF) { delay(f[1]); continue; } if (!reg(f[0], f[1])) return false; }
	da = true;
	return true;
}

void Lautsprecher::task(void* p) {
	auto& ich = *static_cast<Lautsprecher*>(p);
	static const Note erkannt[] = {{1319, 70}, {0, 0}}, gut[] = {{1047, 80}, {1568, 140}, {0, 0}}, fehler[] = {{392, 140}, {0, 60}, {294, 220}, {0, 0}},
		pause[] = {{1047, 130}, {0, 50}, {1319, 130}, {0, 50}, {1568, 260}, {0, 220}, {1047, 130}, {0, 50}, {1319, 130}, {0, 50}, {1568, 260}, {0, 0}};
	static int16_t puffer[256 * 2];
	auto stille = [&](int ms) { memset(puffer, 0, sizeof puffer); for (int n = RATE * ms / 1000; n > 0; n -= 256) i2s.write((uint8_t*)puffer, sizeof puffer); };
	for (Ton t;;) {
		if (xQueueReceive(ich.q, &t, portMAX_DELAY) != pdTRUE) continue;
		const Note* n = t == Ton::Erkannt ? erkannt : t == Ton::Gut ? gut : t == Ton::Pause ? pause : fehler;
		stille(20); digitalWrite(AN, LOW); stille(60);          // Verstärker einschwingen lassen, sonst knackt es
		for (; n->hz || n->ms; n++) {
			const int laenge = RATE * n->ms / 1000, rampe = RATE / 125;
			for (int i = 0; i < laenge;) {
				int k = 0;
				for (; k < 256; k++, i++) {
					const float h = i >= laenge ? 0.f : fminf(1.f, fminf(i, laenge - i) / float(rampe));
					const float w = 2 * float(PI) * n->hz * i / RATE;
					puffer[2 * k] = puffer[2 * k + 1] = int16_t(9000 * h * (sinf(w) + .25f * sinf(2 * w)));
				}
				i2s.write((uint8_t*)puffer, sizeof puffer);
			}
		}
		stille(120); digitalWrite(AN, HIGH);
	}
}
