/*
 * AirTracking — Firmware CONTROLLER (ESP32 #1)
 * --------------------------------------------
 * Siklus hidup: bangun (timer/tombol/switch AP) -> [mode AP bila perlu] -> ukur & simpan
 * ke microSD -> sambung WiFi -> kirim antrean ke server AirTracking (HTTP POST /api/ingest
 * atau MQTT) -> jadwalkan siklus berikutnya -> deep sleep.
 *
 * Library (Library Manager Arduino IDE):
 *   "RTClib" (Adafruit), "LiquidCrystal_I2C" (Frank de Brabander), "PubSubClient" (Nick O'Leary;
 *   tidak perlu bila USE_MQTT 0). Sisanya bawaan core ESP32 (WiFi, WebServer, DNSServer, HTTPClient, SD, Preferences).
 * Board: "DOIT ESP32 DEVKIT V1" (esp32 by Espressif, 2.0.x atau 3.x).
 *
 * Cara pakai di lapangan:
 *   - SWITCH AP (GPIO13): ON = mode AP (WiFi "AirTrack-<ID>", buka 192.168.4.1; satu halaman untuk Controller
 *     DAN Sensor node). OFF = kembali ke mode Internet (langsung ukur & kirim, lalu tidur).
 *   - Tiga tombol: ON/OFF LCD (GPIO33), SCROLL (GPIO32), OK/YA-TIDAK (GPIO4).
 *     ON/OFF = nyalakan/matikan LCD; SCROLL = halaman/menu berikutnya; OK = buka menu/pilih.
 *     SCROLL ditahan 3 detik = mode AP (cadangan). Menu LCD: Ukur sekarang, Kalibrasi, Mode AP, Info alat.
 *   - Alat yang belum dikonfigurasi langsung masuk mode AP walau switch OFF; simpan = restart.
 */
#include <Arduino.h>
#include <Wire.h>
#include "esp_sleep.h"
#include "config.h"
#include "protocol.h"
#include "state.h"
#include "settings.h"
#include "hw.h"
#include "node_link.h"
#include "storage.h"
#include "net.h"
#include "lcd_ui.h"
#include "ap_page.h"
#include "ap_mode.h"

static ApMode apMode;                 // satu instance WebServer/DNSServer untuk seluruh masa hidup alat

// Dipanggil dari menu LCD "Mode AP". Berakhir saat idle (10 menit), simpan konfigurasi (restart), atau switch.
void lcdEnterApMode() { apMode.run(AP_IDLE_MS, false, false); }

static float clampf(float v, float lo, float hi) {
  return isnan(v) ? v : (v < lo ? lo : (v > hi ? hi : v));
}

static bool syncClock() {
  if (!ntpSync()) return false;
  g_lastNtp = nowEpoch();
  return true;
}

// Satu rekaman JSON dalam format web: {"ts":..,"ph":..,"ec":..,"tds":..,"do":..,"temp":..,"turb":..}
static String makeRecord(uint32_t ts, const NodeReading& r) {
  String s = "{";
  if (ts) s += jStr("ts", isoUtc(ts)) + ",";
  s += jNum("ph", clampf(r.ph, 0, 14), 2) + ",";
  s += jNum("ec", clampf(r.ec, 0, 100000), 1) + ",";
  s += jNum("tds", clampf(r.tds, 0, 100000), 1) + ",";
  s += jNum("do", clampf(r.doo, 0, 60), 2) + ",";
  s += jNum("temp", clampf(r.temp, -5, 100), 2) + ",";
  s += jNum("turb", clampf(r.turb, 0, 10000), 1) + "}";
  return s;
}

// Jadwal berikutnya dihitung dari awal siklus; bila jam belum valid, timer jatuh ke interval penuh.
static void scheduleNextCycle(uint32_t cycleStartMs) {
  const uint32_t e = nowEpoch();
  const uint32_t elapsedS = (millis() - cycleStartMs) / 1000;
  g_nextDue = e ? (e > elapsedS ? e - elapsedS : e) + cfg.intervalS : 0;
}

// Satu siklus: ukur -> simpan (write-ahead) -> kirim. manual = dipicu menu LCD/halaman AP.
// Return true bila node berhasil menghasilkan pembacaan.
bool runCycle(bool manual) {
  const uint32_t startMs = millis();
  Serial.printf("[cycle] mulai (%s)\n", manual ? "manual" : "terjadwal");

  // Jam belum benar (RTC baru/baterai habis): sinkron dulu sebelum mengukur.
  bool wifiUp = false;
  if (cfgConfigured() && !timeValid()) {
    wifiUp = wifiConnect();
    if (wifiUp) syncClock();
  }

  const float vb = readVbat();
  g_batPct = vbatToPct(vb);

  // --- Tahap 1: ukur + simpan ke SD sebelum dikirim ---
  NodeReading r;
  String err, rec;
  const bool have = Bridge::measure(r, err);
  if (have) {
    const uint32_t ts = nowEpoch();
    rec = makeRecord(ts, r);
    g_last.valid = true;
    g_last.ts = ts;
    g_last.ph = r.ph; g_last.ec = r.ec; g_last.tds = r.tds;
    g_last.doo = r.doo; g_last.temp = r.temp; g_last.turb = r.turb;
    g_last.bat = g_batPct; g_last.vbat = vb;
    archiveCsv(ts, r.ph, r.ec, r.tds, r.doo, r.temp, r.turb);
    if (sdOk) sdAppendLine(PENDING_FILE, rec);
    Serial.println("[cycle] data: " + rec);
  } else {
    Serial.println("[cycle] ukur GAGAL: " + err);
  }

  // --- Tahap 2: kirim (antrean SD, atau data langsung bila SD tidak terpasang) ---
  if (cfgConfigured()) {
    if (!wifiUp) wifiUp = wifiConnect();
    if (wifiUp) {
      g_lastWifiOk = true;
      g_failCount = 0;
      if (timeValid() && (g_lastNtp == 0 || nowEpoch() - g_lastNtp > NTP_RESYNC_S)) syncClock();
      const uint32_t sent = flushPending((have && !sdOk) ? &rec : nullptr);
      Serial.printf("[cycle] terkirim: %u data\n", (unsigned)sent);
      if (g_lastNetErr.length()) {
        Serial.println("[cycle] catatan: " + g_lastNetErr);
        g_lastNetErr = "";
      }
      wifiOff();
    } else {
      g_lastWifiOk = false;
      if (g_failCount < 255) g_failCount++;
      Serial.printf("[cycle] WiFi gagal (%u kali berturut-turut); data tetap di SD\n", g_failCount);
    }
  }
  g_pendingCache = pendingCount();
  scheduleNextCycle(startMs);
  return have;
}

static void deepSleepNow() {
  uint32_t sleepS = cfg.intervalS;
  const uint32_t e = nowEpoch();
  if (e && g_nextDue) sleepS = g_nextDue > e ? g_nextDue - e : 5;
  sleepS = constrain(sleepS, 5UL, (uint32_t)cfg.intervalS);

  Serial.printf("[sleep] tidur %u detik\n", (unsigned)sleepS);
  Serial.flush();
  wifiOff();
  g_keep5v = false;
  railsOff();
  rail5v(false);
  if (sdOk) SD.end();
  waitRelease(PIN_BTN_SCROLL);                         // tombol yang masih ditekan membangunkan seketika
  waitRelease(PIN_BTN_ONOFF);
  waitRelease(PIN_BTN_OK);
  holdPinsForSleep();
  esp_sleep_enable_timer_wakeup((uint64_t)sleepS * 1000000ULL);
  uint64_t wakeMask = (1ULL << PIN_BTN_SCROLL) | (1ULL << PIN_BTN_ONOFF) | (1ULL << PIN_BTN_OK);
  // Switch AP ditekan saat tidur = bangun & buka AP. (Catatan hardware: GPIO13 bukan RTC GPIO di ESP32,
  // jadi wake dari switch ini tidak berfungsi di board ESP32 klasik; pembacaan tetap disertakan.)
  if (!btn(PIN_SW_AP)) wakeMask |= (1ULL << PIN_SW_AP);
  esp_sleep_enable_ext1_wakeup(wakeMask, ESP_EXT1_WAKEUP_ANY_HIGH);
  esp_deep_sleep_start();
}

void setup() {
  Serial.begin(115200);
  delay(50);
  pinsInit();
  Wire.begin(PIN_SDA, PIN_SCL);
  rtcOk = rtc.begin();
  cfgLoad();
  sdInit();
  Bridge::begin();

  const esp_sleep_wakeup_cause_t cause = esp_sleep_get_wakeup_cause();
  const bool ext1 = cause == ESP_SLEEP_WAKEUP_EXT1;
  const uint64_t mask = ext1 ? esp_sleep_get_ext1_wakeup_status() : 0;
  const bool btnScroll = (mask & (1ULL << PIN_BTN_SCROLL)) != 0;
  const bool btnOnoff = (mask & (1ULL << PIN_BTN_ONOFF)) != 0;
  const bool btnOk = (mask & (1ULL << PIN_BTN_OK)) != 0;
  const bool coldBoot = cause == ESP_SLEEP_WAKEUP_UNDEFINED;
  Serial.printf("[boot] Airtracking controller fw %s, wake=%d, rtc=%d, sd=%d, cfg=%d\n",
                FW_VERSION, (int)cause, rtcOk, sdOk, cfgConfigured());

  // ----- Mode AP? -----
  bool apRan = false;
  bool runAfterAp = false;                             // AP switch baru selesai: langsung ukur & kirim
  const bool sw = apSwitchOn();
  if (!sw) g_apSwLatch = false;                        // switch sudah OFF: AP switch boleh dibuka lagi

  if (sw && !g_apSwLatch) {
    const bool switchOff = apMode.run(AP_SWITCH_IDLE_MS, false, true);
    if (!switchOff) g_apSwLatch = true;                // idle, switch masih ON: jangan buka AP tiap bangun
    apRan = true;
    runAfterAp = switchOff;
  } else if (!cfgConfigured()) {
    apMode.run(AP_IDLE_MS, true);                      // belum disetel: AP terus sampai disimpan (lalu restart)
    apRan = true;
#if USE_AP_BTN_HOLD
  } else if ((btnScroll || (coldBoot && btn(PIN_BTN_SCROLL))) && heldFor(PIN_BTN_SCROLL, BTN_AP_HOLD_MS)) {
    apMode.run(AP_IDLE_MS, false);                     // cadangan: tombol SCROLL ditahan 3 detik
    apRan = true;
#endif
  } else if (g_failCount >= AP_FALLBACK_FAILS) {
    apMode.run(AP_FALLBACK_MS, false);                 // WiFi gagal berulang: beri kesempatan setup ulang
    g_failCount = 0;
    apRan = true;
  }

  if ((btnOnoff || btnScroll || btnOk) && !apRan) lcdSession();

  const uint32_t now = nowEpoch();
  const bool scheduled = now && g_nextDue && now >= g_nextDue;
  const bool due = !ext1 || scheduled || runAfterAp;   // manual ukur hanya lewat menu LCD / halaman AP
  if (due && (!apRan || runAfterAp)) runCycle(runAfterAp);

  // Switch AP dinyalakan saat siklus ukur/kirim berjalan: buka AP sekarang, bukan menunggu bangun berikutnya.
  if (!g_apSwLatch && apSwitchOn()) {
    const bool switchOff = apMode.run(AP_SWITCH_IDLE_MS, false, true);
    if (!switchOff) g_apSwLatch = true;
    else if (cfgConfigured()) runCycle(true);
  }

  deepSleepNow();
}

void loop() {}
