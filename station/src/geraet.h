// Bildschirm und Touch des Freenove FNK0104B. Pins laut Hersteller (TFT_eSPI-Setup FNK0104AB und Touch-Beispiel).
#pragma once
#include <Arduino.h>
#define LGFX_USE_V1
#include <LovyanGFX.hpp>
#include "bus.h"

namespace pin {
constexpr int SDA_ = 16, SCL_ = 15, TOUCH_RST = 18;
}

class Anzeige : public lgfx::LGFX_Device {
	lgfx::Panel_ILI9341 panel;
	lgfx::Bus_SPI bus;
	lgfx::Light_PWM licht;

public:
	Anzeige() {
		{ auto c = bus.config(); c.spi_host = SPI2_HOST; c.spi_mode = 0; c.freq_write = 40000000; c.freq_read = 16000000; c.spi_3wire = false; c.use_lock = true; c.dma_channel = SPI_DMA_CH_AUTO;
		  c.pin_sclk = 12; c.pin_mosi = 11; c.pin_miso = 13; c.pin_dc = 46; bus.config(c); panel.setBus(&bus); }
		{ auto c = panel.config(); c.pin_cs = 10; c.pin_rst = -1; c.pin_busy = -1; c.panel_width = 240; c.panel_height = 320; c.offset_rotation = 2; c.readable = true; c.invert = true; c.rgb_order = false; c.bus_shared = false; panel.config(c); }
		{ auto c = licht.config(); c.pin_bl = 45; c.invert = false; c.freq = 12000; c.pwm_channel = 7; licht.config(c); panel.setLight(&licht); }
		setPanel(&panel);
	}
};

/// FT6336 am gemeinsamen I2C-Bus.
class Touch {
	bool unten = false; uint32_t los = 0;

public:
	void start() { pinMode(pin::TOUCH_RST, OUTPUT); digitalWrite(pin::TOUCH_RST, LOW); delay(10); digitalWrite(pin::TOUCH_RST, HIGH); delay(300); unten = false; los = 0; }
	bool da() { uint8_t v; return bus.liesRegister(0x38, 0xA3, &v, 1); }
	bool gedrueckt() const { return unten; }
	/// true genau einmal je Antippen, mit Bildschirmkoordinaten.
	bool tipp(bool gedreht, int& x, int& y) {
		uint8_t b[5];
		if (!bus.liesRegister(0x38, 0x02, b, 5)) return false;
		const int n = b[0] & 0x0F;
		if (n < 1 || n > 2) { if (unten && !los) los = millis(); if (unten && millis() - los > 60) { unten = false; los = 0; } return false; }
		los = 0;
		if (unten) return false;
		unten = true;
		const int rx = (b[1] & 0x0F) << 8 | b[2], ry = (b[3] & 0x0F) << 8 | b[4];
		x = gedreht ? 319 - ry : ry; y = gedreht ? rx : 239 - rx;
		return true;
	}
};
