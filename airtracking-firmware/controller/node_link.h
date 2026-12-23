// node_link.h — bridge UART Controller <-> Sensor node (protokol JSON baris, lihat protocol.h).
// Semua akses Serial2, wake/sleep node, dan sesi perintah ada di sini; modul lain tidak menyentuh UART.
#pragma once
#include "config.h"
#include "protocol.h"
#include "hw.h"

struct NodeReading {
  float ph = NAN, ec = NAN, tds = NAN, doo = NAN, temp = NAN, turb = NAN;
};

namespace Bridge {
  const size_t kMaxLine = 320;
  String rxBuf;                 // akumulasi byte sampai '\n' (lintas pemanggilan readLine)
  String lastReply;             // balasan mentah terakhir dari node (dipakai halaman AP)
  bool hold = false;            // true selama mode AP: node tidak ditidurkan setelah perintah
  const char* const kNoReply = "Sensor node tidak merespons (cek kabel WAKE/TX/RX dan catu node)";

  void begin() {
    rxBuf.reserve(kMaxLine);
    lastReply.reserve(kMaxLine);
    Serial2.begin(LINK_BAUD, SERIAL_8N1, PIN_LINK_RX, PIN_LINK_TX);
  }

  void drain() { while (Serial2.available()) Serial2.read(); rxBuf = ""; }

  void send(const String& s) { Serial2.print(s); Serial2.print('\n'); Serial2.flush(); }

  // Ambil satu baris utuh (tanpa '\r'), baris kosong dilewati. false bila timeout.
  bool readLine(String& out, uint32_t timeoutMs) {
    const uint32_t t0 = millis();
    do {
      while (Serial2.available()) {
        const char c = (char)Serial2.read();
        if (c == '\r') continue;
        if (c == '\n') {
          out = rxBuf;
          rxBuf = "";
          out.trim();
          if (out.length()) return true;
          continue;
        }
        if (rxBuf.length() < kMaxLine) rxBuf += c;
        else rxBuf = "";                       // baris kepanjangan dibuang sampai '\n' berikutnya
      }
      if (!Serial2.available()) delay(1);
    } while (millis() - t0 < timeoutMs);
    return false;
  }

  bool hasOk(const String& line) { float v; return jGetNum(line, "ok", v); }
  bool isOk(const String& line) { float v; return jGetNum(line, "ok", v) && v > 0.5f; }

  // Kirim satu perintah JSON, tunggu balasan pertama yang memuat "ok" (baris "rdy" diabaikan).
  bool request(const String& cmd, String& reply, uint32_t timeoutMs) {
    drain();
    send(cmd);
    const uint32_t t0 = millis();
    String line;
    while (millis() - t0 < timeoutMs) {
      if (!readLine(line, 150)) continue;
      if (hasOk(line)) { reply = line; return true; }
    }
    return false;
  }

  // Cek node sudah bangun (ping), lalu pulsa WAKE maks. 3x dan tunggu "rdy"/"ok".
  bool wake() {
    String r;
    if (request("{\"c\":\"ping\"}", r, 300)) return true;
    for (int i = 0; i < 3; i++) {
      drain();
      digitalWrite(PIN_WAKE, HIGH);
      delay(120);
      digitalWrite(PIN_WAKE, LOW);
      const uint32_t t0 = millis();
      String line;
      while (millis() - t0 < 2500) {
        if (!readLine(line, 100)) continue;
        float v;
        if (jGetNum(line, "rdy", v) || hasOk(line)) return true;
      }
    }
    return false;
  }

  void setHold(bool on) {
    hold = on;
    String r;
    request(String("{\"c\":\"hold\",\"v\":") + (on ? 1 : 0) + "}", r, 500);
  }

  void sleep() {
    String r;
    request("{\"c\":\"sleep\"}", r, 500);
  }

  // Satu sesi perintah dengan rail daya menyala: wake -> (hold) -> cmd -> tidur bila bukan hold.
  bool session(const String& cmd, String& reply, uint32_t timeoutMs, bool withDo, String& err) {
    reply = "";
    railsOn(withDo);
    bool ok = false;
    if (!wake()) {
      err = kNoReply;
    } else {
      if (hold) setHold(true);
      if (!request(cmd, reply, timeoutMs)) err = "Sensor node tidak mengirim hasil (timeout)";
      else if (!isOk(reply)) { if (!jGetStr(reply, "err", err)) err = "Node melaporkan kegagalan"; }
      else ok = true;
    }
    lastReply = reply;
    if (!hold) sleep();
    railsOff();
    return ok;
  }

  // Perintah cepat (status/live) untuk mode AP: rail tidak diubah, node dibangunkan bila perlu.
  bool quick(const char* cmd, String& reply, String& err, uint32_t timeoutMs = 8000) {
    reply = "";
    String ping;
    if (!request("{\"c\":\"ping\"}", ping, 400)) {
      if (!wake()) { err = kNoReply; return false; }
    }
    if (hold) setHold(true);
    if (!request(String("{\"c\":\"") + cmd + "\"}", reply, timeoutMs)) {
      err = "Sensor node tidak mengirim hasil (timeout)";
      return false;
    }
    if (!isOk(reply)) {
      if (!jGetStr(reply, "err", err)) err = "Node melaporkan kegagalan";
      return false;
    }
    lastReply = reply;
    return true;
  }

  // Ukur lengkap (pemanasan + sampling di node), parsing ke NodeReading.
  bool measure(NodeReading& r, String& err) {
    String reply;
    const uint32_t timeoutMs = NODE_TIMEOUT_MS + (USE_DO ? 40000 : 0);
    const String cmd = String("{\"c\":\"measure\",\"do\":") + (USE_DO ? 1 : 0) + "}";
    if (!session(cmd, reply, timeoutMs, USE_DO, err)) return false;
    r = NodeReading();
    jGetNum(reply, "ph", r.ph);
    jGetNum(reply, "ec", r.ec);
    jGetNum(reply, "tds", r.tds);
    jGetNum(reply, "do", r.doo);
    jGetNum(reply, "temp", r.temp);
    jGetNum(reply, "turb", r.turb);
    return true;
  }
}
