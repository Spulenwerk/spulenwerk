// Gerade genug Arduino, um Bus und PN532-Treiber auf dem PC laufen zu lassen.
#pragma once
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <cstring>
using std::max; using std::min;
extern uint64_t zeit_us; void schritt(uint32_t us);
inline uint32_t micros() { schritt(1); return zeit_us; }
inline uint32_t millis() { schritt(1); return zeit_us / 1000; }
inline void delay(uint32_t ms) { schritt(ms * 1000); }
inline void delayMicroseconds(uint32_t us) { schritt(us); }
struct Ausgabe { template <class... A> void printf(const char* f, A... a) { ::printf(f, a...); } };
extern Ausgabe Serial;
