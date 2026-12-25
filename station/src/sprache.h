// Zwei Sprachen: Die Station folgt dem Spulenwerk, bei der Einrichtung dem Browser des Handys.
#pragma once
extern bool englisch;
inline const char* L(const char* de, const char* en) { return englisch ? en : de; }
