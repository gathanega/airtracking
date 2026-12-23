// ap_mode.h — MODE AP: controller memancarkan WiFi "AirTrack-<ID>" dan halaman setup di 192.168.4.1.
// Satu halaman HTML melayani dua ESP32: controller (konfigurasi, status) dan sensor node
// (pembacaan langsung, ukur, kalibrasi) lewat bridge UART di node_link.h.
#pragma once
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include "config.h"
#include "protocol.h"
#include "settings.h"
#include "hw.h"
#include "state.h"
#include "node_link.h"
#include "storage.h"
#include "lcd_ui.h"
#include "ap_page.h"

class ApMode {
 public:
  static String ssidForDevice() {
    String id = cfg.devId;
    if (id.isEmpty()) {
      id = WiFi.macAddress();
      id.replace(":", "");
      id = id.substring(id.length() - 4);
    }
    return "AirTrack-" + id;
  }

  // Jalankan AP sampai ditutup.
  //  bySwitch=true : terbuka selama switch ON; return true bila switch OFF, false bila idle (latch).
  //  bySwitch=false: return false saat idleMs habis; forever=true tidak pernah timeout (alat belum dikonfigurasi).
  bool run(uint32_t idleMs, bool forever, bool bySwitch = false) {
    bySwitch_ = bySwitch;
    forever_ = forever;
    idleMs_ = idleMs;
    rebootPending_ = false;
    rebootAt_ = 0;

    const String pass = apPassEnsure();               // sandi unik per alat, dibuat sekali di NVS
    apSsid_ = ssidForDevice();
    makeSessionToken();
    Serial.println(String("[ap] mode AP") + (bySwitch ? " (switch): " : ": ") + apSsid_);
    Serial.println("[ap] sandi WiFi: " + pass + "  (lihat juga LCD)");

    startNetwork(pass);
    g_keep5v = true;                                  // rail 5V tetap menyala selama sesi AP
    Bridge::hold = true;                              // node ditahan bangun agar halaman bisa ukur/kalibrasi
    rail5v(true);
    delay(RAIL_SETTLE_MS);
    if (lcdBegin()) lcdMsg(apSsid_, "PW " + pass);
    { String r, e; Bridge::quick("status", r, e, 3000); }

    if (!routesReady_) installRoutes();
    server_.begin();
    touch();

    bool switchOff = false;
    uint32_t offSince = 0;
    while (true) {
      if (bySwitch_) {
        if (!btn(PIN_SW_AP)) {                        // switch OFF stabil 300 ms = keluar mode AP
          if (!offSince) offSince = millis();
          if (millis() - offSince > 300) { switchOff = true; break; }
        } else {
          offSince = 0;
        }
      }
      if (!forever_ && idleMs_ && millis() - lastActivity_ >= idleMs_) break;

      dns_.processNextRequest();                      // portal captive: DNS liar dijawab 192.168.4.1
      server_.handleClient();
      if (rebootPending_ && (int32_t)(millis() - rebootAt_) >= 0) {
        Serial.println("[ap] restart untuk menerapkan konfigurasi");
        delay(120);
        ESP.restart();
      }
      delay(2);
    }

    stopNetwork();
    Bridge::sleep();
    Bridge::hold = false;
    g_keep5v = false;
    railsOff();
    rail5v(false);
    lcdEnd();
    Serial.println(switchOff ? "[ap] ditutup (switch OFF)" : "[ap] ditutup (tidak ada aktivitas)");
    return switchOff;
  }

 private:
  WebServer server_{80};
  DNSServer dns_;
  String token_;                                      // token acak per sesi AP; wajib di header X-Air-Token untuk POST
  String apSsid_;
  uint32_t lastActivity_ = 0;
  uint32_t rebootAt_ = 0;
  uint32_t idleMs_ = 0;
  bool forever_ = false;
  bool bySwitch_ = false;
  bool routesReady_ = false;
  bool rebootPending_ = false;

  void touch() { lastActivity_ = millis(); }

  void sendJson(int code, const String& body) {
    touch();
    server_.send(code, "application/json", body);
  }
  void sendError(int code, const String& msg) {
    sendJson(code, String("{\"ok\":false,") + jStr("err", msg) + "}");
  }

  void makeSessionToken() {
    uint8_t buf[8];
    esp_fill_random(buf, sizeof(buf));
    token_ = "";
    token_.reserve(sizeof(buf) * 2);
    for (size_t i = 0; i < sizeof(buf); i++) {
      char h[3];
      snprintf(h, sizeof(h), "%02x", buf[i]);
      token_ += h;
    }
  }

  // Tolak POST yang mengubah state tanpa token sesi yang benar (tidak dihitung sebagai aktivitas).
  bool authorized() {
    if (token_.length() && server_.header("X-Air-Token") == token_) return true;
    server_.send(401, "application/json", "{\"ok\":false,\"err\":\"token sesi tidak valid, muat ulang halaman\"}");
    return false;
  }

  void startNetwork(const String& pass) {
    WiFi.mode(WIFI_AP_STA);
    if (!WiFi.softAP(apSsid_.c_str(), pass.c_str(), 1, 0, AP_MAX_CLIENTS)) {
      Serial.println("[ap] GAGAL menyalakan softAP");
    }
    delay(200);
    dns_.start(53, "*", WiFi.softAPIP());
  }

  void stopNetwork() {
    server_.stop();
    dns_.stop();
    WiFi.softAPdisconnect(true);
    WiFi.mode(WIFI_OFF);
  }

  void installRoutes() {
    static const char* hdrs[] = {"X-Air-Token"};
    server_.collectHeaders(hdrs, 1);
    server_.on("/", HTTP_GET, [this]() { handleRoot(); });
    server_.on("/api/status", HTTP_GET, [this]() { handleStatus(); });
    server_.on("/api/node", HTTP_GET, [this]() { handleNode(); });
    server_.on("/api/live", HTTP_GET, [this]() { handleLive(); });
    server_.on("/api/scan", HTTP_GET, [this]() { handleScan(); });
    server_.on("/api/config", HTTP_GET, [this]() { handleGetConfig(); });
    server_.on("/api/config", HTTP_POST, [this]() { handleSetConfig(); });
    server_.on("/api/measure", HTTP_POST, [this]() { handleMeasure(); });
    server_.on("/api/cal", HTTP_POST, [this]() { handleCal(); });
    server_.on("/api/reboot", HTTP_POST, [this]() { handleReboot(); });
    server_.onNotFound([this]() { handleNotFound(); });
    routesReady_ = true;
  }

  // Status controller. full=false: tanpa hitung antrean SD (dipakai polling cepat /api/live).
  String controllerStatus(bool full) {
    const float vb = readVbat();
    const uint32_t e = nowEpoch();
    String o = "{" + jStr("id", cfg.devId) + "," + jStr("fw", FW_VERSION) + "," + jStr("time", e ? isoUtc(e) : "") + ",";
    o += jInt("bat", vbatToPct(vb)) + "," + jNum("vbat", vb, 2) + ",";
    o += jBool("sw", btn(PIN_SW_AP)) + ",";
    if (full) {
      o += jBool("sd", sdOk) + "," + jInt("pending", (long)pendingCount()) + ",";
      o += jStr("cal_ph", cfg.calPh) + "," + jStr("cal_ec", cfg.calEc) + ",";
      o += jBool("configured", cfgConfigured()) + ",";
      // tls: "ok" = ROOT_CA terisi, "bench" = ALLOW_INSECURE_TLS 1 (hanya uji), "blocked" = kirim ditolak
      const String tls = strlen(ROOT_CA) ? "ok" : (ALLOW_INSECURE_TLS ? "bench" : "blocked");
      o += jStr("tls", tls) + ",";
    }
    o += jBool("ap_switch", bySwitch_) + "}";
    return o;
  }

  void handleRoot() {
    touch();
    String html = FPSTR(AP_PAGE);
    html.replace("__AP_TOKEN__", token_);
    server_.sendHeader("Cache-Control", "no-store");
    server_.send(200, "text/html; charset=utf-8", html);
  }

  void handleStatus() { sendJson(200, controllerStatus(true)); }

  void handleNode() {
    String reply, err;
    if (Bridge::quick("status", reply, err, 3000)) sendJson(200, reply);
    else sendJson(200, "{\"ok\":0," + jStr("err", err) + "}");
  }

  // Pembacaan langsung: status controller + pembacaan node dalam satu panggilan.
  void handleLive() {
    touch();
    String reply, err;
    const bool ok = Bridge::quick("live", reply, err, 8000);
    const String o = "{\"ctrl\":" + controllerStatus(false) + ",\"node\":" +
                     (ok ? reply : "{\"ok\":0," + jStr("err", err) + "}") + "}";
    sendJson(200, o);
  }

  void handleScan() {
    touch();
    const int n = WiFi.scanNetworks(false, false);
    String o = "[";
    bool first = true;
    for (int i = 0; i < n; i++) {
      const String s = WiFi.SSID(i);
      if (s.isEmpty()) continue;
      bool dup = false;
      for (int j = 0; j < i; j++) { if (WiFi.SSID(j) == s) { dup = true; break; } }
      if (dup) continue;
      if (!first) o += ",";
      first = false;
      o += "{" + jStr("ssid", s) + "," + jInt("rssi", WiFi.RSSI(i)) + "," +
           jBool("enc", WiFi.encryptionType(i) != WIFI_AUTH_OPEN) + "}";
    }
    WiFi.scanDelete();
    sendJson(200, o + "]");
  }

  void handleGetConfig() {                             // sandi WiFi & credential TIDAK pernah dikembalikan
    String o = "{" + jStr("ssid", cfg.ssid) + "," + jStr("id", cfg.devId) + "," + jStr("loc", cfg.loc) + ",";
    o += jStr("proto", cfg.proto) + "," + jStr("server", cfg.server) + "," + jInt("interval", cfg.intervalS) + ",";
    o += jBool("has_pass", cfg.pass.length() > 0) + "," + jBool("has_key", cfg.key.length() > 0) + "}";
    sendJson(200, o);
  }

  void handleSetConfig() {
    if (!authorized()) return;
    String ssid = server_.arg("ssid"), id = server_.arg("id"), server = server_.arg("server");
    String proto = server_.arg("proto"), pass = server_.arg("pass"), key = server_.arg("key"), loc = server_.arg("loc");
    ssid.trim(); id.trim(); server.trim(); loc.trim(); proto.trim();
    // Sandi WiFi dan credential sengaja tidak di-trim (spasi di awal/akhir bisa bagian dari nilai).
    if (ssid.isEmpty() || id.isEmpty() || server.isEmpty()) { sendError(400, "SSID, ID alat, dan server wajib diisi"); return; }
    if (id.length() > 32 || loc.length() > 32 || key.length() > 128) { sendError(400, "Isian terlalu panjang"); return; }
    if (key.isEmpty() && cfg.key.isEmpty()) { sendError(400, "Credential wajib diisi"); return; }

    if (pass.isEmpty() && ssid != cfg.ssid) cfg.pass = "";   // WiFi baru tanpa sandi = jaringan terbuka
    if (pass.length()) cfg.pass = pass;
    cfg.ssid = ssid;
    cfg.devId = id;
    cfg.loc = loc;
    if (key.length()) cfg.key = key;
    cfg.proto = (proto == "mqtt") ? "mqtt" : "http";
    cfg.server = server;
    const int iv = server_.arg("interval").toInt();
    cfg.intervalS = constrain((uint32_t)(iv > 0 ? iv : DEFAULT_INTERVAL_S), (uint32_t)MIN_INTERVAL_S, (uint32_t)MAX_INTERVAL_S);
    cfgSave();
    g_nextDue = 0;
    g_failCount = 0;

    if (bySwitch_) {
      sendJson(200, "{\"ok\":true,\"reboot\":false}");       // tetap AP; mulai mode Internet saat switch OFF
    } else {
      rebootPending_ = true;                                 // alat belum dikonfigurasi/kalibrasi: restart ke Internet
      rebootAt_ = millis() + 1500;
      sendJson(200, "{\"ok\":true,\"reboot\":true}");
    }
  }

  void handleMeasure() {
    if (!authorized()) return;
    touch();
    NodeReading r;
    String err;
    if (Bridge::measure(r, err)) sendJson(200, Bridge::lastReply);
    else sendJson(200, "{\"ok\":0," + jStr("err", err) + "}");
  }

  void handleCal() {
    if (!authorized()) return;
    touch();
    const String t = server_.arg("t");
    String cmd;
    if (t == "ph7") cmd = "{\"c\":\"cal_ph\",\"v\":7}";
    else if (t == "ph4") cmd = "{\"c\":\"cal_ph\",\"v\":4}";
    else if (t == "ec") cmd = "{\"c\":\"cal_ec\",\"v\":1413}";
    else if (t == "turb") cmd = "{\"c\":\"cal_turb\"}";
    else if (t == "reset") cmd = "{\"c\":\"cal_reset\"}";
    else { sendError(400, "jenis kalibrasi tidak dikenal"); return; }

    String reply, err;
    if (!Bridge::session(cmd, reply, 30000, false, err)) { sendJson(200, "{\"ok\":0," + jStr("err", err) + "}"); return; }

    const uint32_t e = nowEpoch();
    const String today = e ? dateUtc(e) : "";
    String detail;
    float v;
    if (t == "ph7" || t == "ph4") {
      if (today.length()) cfg.calPh = today;
      if (jGetNum(reply, "mv", v)) detail = String(v, 0) + " mV";
    } else if (t == "ec") {
      if (today.length()) cfg.calEc = today;
      if (jGetNum(reply, "k", v)) detail = "K = " + String(v, 3);
    } else if (t == "turb") {
      if (jGetNum(reply, "v0", v)) detail = "V0 = " + String(v, 2) + " V";
    } else if (t == "reset") {
      cfg.calPh = "";
      cfg.calEc = "";
    }
    cfgSave();
    sendJson(200, "{\"ok\":1," + jStr("detail", detail) + "}");
  }

  void handleReboot() {
    if (!authorized()) return;
    sendJson(200, "{\"ok\":true}");
    rebootPending_ = true;
    rebootAt_ = millis() + 800;
  }

  // Captive portal: halaman lain diarahkan ke halaman setup; endpoint /api tak dikenal = 404 JSON.
  void handleNotFound() {
    touch();
    if (server_.uri().startsWith("/api/")) { sendError(404, "endpoint tidak dikenal"); return; }
    server_.sendHeader("Location", "http://192.168.4.1/", true);
    server_.send(302, "text/plain", "");
  }
};
