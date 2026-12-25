// Kurze Signaltöne über den Lautsprecher-Anschluss: ES8311 (I2C 0x18) und Verstärker SC8002B am FNK0104B.
#pragma once
#include <Arduino.h>
#include "ui.h"

class Lautsprecher {
public:
	void start();                                              // Tonleitung und Task; braucht noch keinen I2C-Bus
	bool verbinden();                                          // ES8311 einrichten, sobald der Bus frei ist
	void spiele(Ton t) { if (da) xQueueSend(q, &t, 0); }

private:
	static void task(void* ich);
	bool reg(uint8_t r, uint8_t w);
	QueueHandle_t q = nullptr;
	volatile bool da = false;
};
