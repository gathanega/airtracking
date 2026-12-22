// protocol.h — identik di controller/ dan sensor_node/ (salin bila diubah).
// Helper JSON datar kecil (tanpa library) + definisi jalur UART antar-ESP32.
//
// Jalur UART (115200 8N1, satu baris JSON per pesan, diakhiri '\n'):
//   controller -> node : {"c":"ping"} {"c":"measure","do":0|1} {"c":"cal_ph","v":4|7}
//                        {"c":"cal_ec","v":1413} {"c":"cal_turb"} {"c":"cal_reset"} {"c":"sleep"}
//                        {"c":"status"} {"c":"live"} {"c":"hold","v":1|0}   (dipakai mode AP)
//   node -> controller : {"rdy":1,"fw":"1.2.0"}   (sesaat setelah bangun)
//                        {"ok":1,"ph":7.1,"ec":420,"tds":210,"do":null,"temp":27.5,"turb":3.2,"mv_ph":..}
//                        {"ok":0,"err":"pesan"}
#pragma once
#include <Arduino.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

#define FW_VERSION "1.2.0"
#define LINK_BAUD  115200

// ---------- membuat JSON ----------
inline String jEsc(const String& s) {
  String o;
  o.reserve(s.length() + 4);
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '"' || c == '\\') { o += '\\'; o += c; }
    else if (c == '\n') o += "\\n";
    else if (c == '\r') o += "\\r";
    else if (c == '\t') o += "\\t";
    else if ((uint8_t)c >= 0x20) o += c;          // karakter kontrol lain dibuang
  }
  return o;
}
inline String jStr(const char* k, const String& v) { return String("\"") + k + "\":\"" + jEsc(v) + "\""; }
inline String jInt(const char* k, long v) { return String("\"") + k + "\":" + String(v); }
inline String jBool(const char* k, bool v) { return String("\"") + k + "\":" + (v ? "true" : "false"); }
inline String jNum(const char* k, float v, int dec = 2) {
  if (isnan(v) || isinf(v)) return String("\"") + k + "\":null";
  return String("\"") + k + "\":" + String(v, dec);
}

// ---------- membaca JSON datar ----------
// Cari "key" diikuti ':' (spasi di antara keduanya diizinkan); pos = awal nilai.
inline bool jFind(const String& js, const char* key, int& pos) {
  String pat = String("\"") + key + "\"";
  int from = 0;
  const int n = (int)js.length();
  while (true) {
    int i = js.indexOf(pat, from);
    if (i < 0) return false;
    int p = i + pat.length();
    while (p < n && js[p] == ' ') p++;
    if (p < n && js[p] == ':') {
      p++;
      while (p < n && js[p] == ' ') p++;
      pos = p;
      return true;
    }
    from = i + 1;
  }
}

inline bool jGetNum(const String& js, const char* key, float& out) {
  int p;
  if (!jFind(js, key, p) || p >= (int)js.length()) return false;
  char c = js[p];
  if (!(isdigit((unsigned char)c) || c == '-' || c == '+' || c == '.')) return false;   // null / string / bool
  char* end = nullptr;
  float v = strtof(js.c_str() + p, &end);
  if (end == js.c_str() + p) return false;
  out = v;
  return true;
}

inline bool jGetStr(const String& js, const char* key, String& out) {
  int p;
  if (!jFind(js, key, p) || p >= (int)js.length() || js[p] != '"') return false;
  out = "";
  const int n = (int)js.length();
  for (p++; p < n; p++) {
    char c = js[p];
    if (c == '\\' && p + 1 < n) {
      char e = js[++p];
      out += (e == 'n') ? '\n' : (e == 't') ? '\t' : (e == 'r') ? '\r' : e;
    } else if (c == '"') {
      return true;
    } else {
      out += c;
    }
  }
  return false;
}

inline bool jGetBool(const String& js, const char* key, bool& out) {
  int p;
  if (!jFind(js, key, p)) return false;
  if (js.startsWith("true", p)) { out = true; return true; }
  if (js.startsWith("false", p)) { out = false; return true; }
  float v;
  if (jGetNum(js, key, v)) { out = v > 0.5f; return true; }
  return false;
}

inline bool jGetOk(const String& js) { float v; return jGetNum(js, "ok", v) && v > 0.5f; }
