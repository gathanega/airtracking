// lcd_ui.h — LCD 16x2 I2C dengan 3 tombol: ON/OFF, SCROLL, OK (YA/TIDAK).
// Halaman data berputar tiap LCD_PAGE_MS; SCROLL = halaman/menu berikutnya;
// OK = buka menu / pilih; ON/OFF = nyalakan atau matikan LCD.
#pragma once
#include <LiquidCrystal_I2C.h>
#include "config.h"
#include "protocol.h"
#include "hw.h"
#include "state.h"
#include "settings.h"
#include "node_link.h"
#include "storage.h"

bool runCycle(bool manual);            // didefinisikan di controller.ino
void lcdEnterApMode();                // didefinisikan di controller.ino

LiquidCrystal_I2C* lcd = nullptr;

bool lcdBegin() {
  uint8_t addr = 0;
  for (uint8_t a : {0x27, 0x3F}) {
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) { addr = a; break; }
  }
  if (!addr) return false;
  if (!lcd) lcd = new LiquidCrystal_I2C(addr, 16, 2);
  lcd->init();
  lcd->backlight();
  lcd->clear();
  return true;
}

void lcdEnd() {
  if (!lcd) return;
  lcd->clear();
  lcd->noBacklight();
}

void lcdRow(uint8_t row, const String& s) {
  if (!lcd) return;
  char b[17];
  snprintf(b, sizeof(b), "%-16.16s", s.c_str());
  lcd->setCursor(0, row);
  lcd->print(b);
}
void lcdMsg(const String& a, const String& b = "") {
  lcdRow(0, a);
  lcdRow(1, b);
}

String fmtVal(float v, int d) { return isnan(v) ? String("--") : String(v, d); }

// Indeks kanan: "MENU       1/4", "KALIBRASI  1/5".
static void lcdHeader(const char* title, int idx, int total) {
  char b[24];
  snprintf(b, sizeof(b), "%-10.10s%2d/%d", title, idx, total);
  lcdRow(0, b);
}

// ---------- Halaman data (5 halaman) ----------
static void lcdRenderPage(uint8_t page) {
  if (!lcd) return;
  const LastReading& r = g_last;
  switch (page % 5) {
    case 0: {                                           // beranda: ID, baterai, jam, WiFi
      String id = cfg.devId;
      if (id.length() > 6) id = id.substring(0, 6);
      lcdRow(0, id + "   BAT " + String(vbatToPct(readVbat())) + "%");
      const uint32_t e = nowEpoch();
      char tb[16];
      if (e) {
        time_t t = (time_t)(e + LCD_TZ_OFFSET_H * 3600);
        struct tm tm;
        gmtime_r(&t, &tm);
        strftime(tb, sizeof(tb), "%H:%M %d/%m", &tm);
      } else {
        strcpy(tb, "--:-- --/--");
      }
      lcdRow(1, String(tb) + (g_lastWifiOk ? " W:OK" : " W:--"));
      break;
    }
    case 1:                                             // pH, suhu, EC, TDS
      if (!r.valid) { lcdMsg("Belum ada data", "OK > Ukur"); break; }
      lcdRow(0, "pH " + fmtVal(r.ph, 2) + "  " + fmtVal(r.temp, 1) + " C");
      lcdRow(1, "EC " + fmtVal(r.ec, 0) + " TDS " + fmtVal(r.tds, 0));
      break;
    case 2:                                             // kekeruhan + DO
      if (!r.valid) { lcdMsg("Belum ada data", "OK > Ukur"); break; }
      lcdRow(0, "Turb " + fmtVal(r.turb, 1) + " NTU");
      lcdRow(1, "DO " + fmtVal(r.doo, 2) + " mg/L");
      break;
    case 3: {                                           // baterai, antrean SD, WiFi
      const float vb = readVbat();
      lcdRow(0, "BAT " + String(vbatToPct(vb)) + "% " + String(vb, 2) + " V");
      lcdRow(1, "Antre " + String(g_pendingCache) + (g_lastWifiOk ? "  W:OK" : "  W:--"));
      break;
    }
    default: {                                          // firmware + hitung mundur
      lcdRow(0, String("FW ") + FW_VERSION);
      const uint32_t e = nowEpoch();
      if (e && g_nextDue) {
        uint32_t d = g_nextDue > e ? g_nextDue - e : 0;
        char b[16];
        snprintf(b, sizeof(b), "Next %02lu:%02lu:%02lu",
                 (unsigned long)(d / 3600), (unsigned long)((d % 3600) / 60), (unsigned long)(d % 60));
        lcdRow(1, b);
      } else {
        lcdRow(1, "Next --");
      }
      break;
    }
  }
}

// ---------- Info alat (4 subhalaman) ----------
static void lcdRenderInfo(uint8_t i) {
  switch (i % 4) {
    case 0:
      lcdRow(0, "ID " + cfg.devId);
      lcdRow(1, String("FW ") + FW_VERSION);
      break;
    case 1:
      lcdRow(0, String("Server ") + cfg.proto);
      lcdRow(1, cfg.server);
      break;
    case 2:
      lcdRow(0, "Interval " + String(cfg.intervalS) + "s");
      lcdRow(1, String("Protokol ") + cfg.proto);
      break;
    default:
      lcdRow(0, sdOk ? "SD siap" : "SD tidak ada");
      lcdRow(1, "Antre " + String(pendingCount()) + " data");
      break;
  }
}

// ---------- Menu, dialog, kalibrasi ----------
static const char* const kMenuName[4] = {"Ukur sekarang", "Kalibrasi", "Mode AP", "Info alat"};
static const char* const kCalName[5] = {"pH 7.00", "pH 4.00", "EC 1413", "Turbidity", "Reset kalib."};
static const char* const kCalQ[5] = {"Kalibrasi pH 7?", "Kalibrasi pH 4?", "Kalibrasi EC?",
                                     "Kalibrasi turb?", "Reset kalibrasi?"};
static const char* const kCalCmd[5] = {"{\"c\":\"cal_ph\",\"v\":7}", "{\"c\":\"cal_ph\",\"v\":4}",
                                       "{\"c\":\"cal_ec\",\"v\":1413}", "{\"c\":\"cal_turb\"}",
                                       "{\"c\":\"cal_reset\"}"};

static void lcdRunMeasure() {
  lcdMsg("MENGUKUR...", "Mohon tunggu 45s");
  const bool ok = runCycle(true);
  if (ok) lcdMsg("SELESAI", "pH " + fmtVal(g_last.ph, 2) + " OK");
  else lcdMsg("GAGAL", "Cek sensor/log");
  delay(1800);
}

static void lcdRunCal(uint8_t i) {
  lcdMsg("Kalibrasi...", kCalName[i % 5]);
  String reply, err;
  const bool ok = Bridge::session(String(kCalCmd[i % 5]), reply, 30000, false, err);
  if (ok) {
    const uint32_t e = nowEpoch();
    const String today = e ? dateUtc(e) : "";
    if (i <= 1) { if (today.length()) cfg.calPh = today; }
    else if (i == 2) { if (today.length()) cfg.calEc = today; }
    else if (i == 4) { cfg.calPh = ""; cfg.calEc = ""; }
    cfgSave();
  }
  String detail;
  if (ok) {
    float v;
    if (i <= 1 && jGetNum(reply, "mv", v)) detail = String(v, 0) + " mV";
    else if (i == 2 && jGetNum(reply, "k", v)) detail = "K " + String(v, 3);
    else if (i == 3 && jGetNum(reply, "v0", v)) detail = "V0 " + String(v, 2) + " V";
    else if (i == 4) detail = "Kalibrasi direset";
  }
  lcdRow(0, ok ? "BERHASIL" : "GAGAL");
  lcdRow(1, ok ? (detail.length() ? detail : String("OK")) : err);
  delay(1800);
}

enum LcdView : uint8_t { LV_VIEW, LV_MENU, LV_CAL, LV_CONFIRM, LV_INFO };
enum LcdAction : uint8_t { CA_NONE, CA_MEASURE, CA_AP, CA_CAL };

static String lcdConfirmQuestion(uint8_t act, uint8_t calIdx) {
  if (act == CA_MEASURE) return "Ukur sekarang?";
  if (act == CA_AP) return "Mode AP?";
  return kCalQ[calIdx % 5];
}

// Sesi LCD. Semua tombol aktif HIGH (pull-down 10k eksternal).
void lcdSession() {
  g_keep5v = true;
  rail5v(true);
  delay(RAIL_SETTLE_MS);
  if (!lcdBegin()) {
    g_keep5v = false;
    rail5v(false);
    Serial.println("[lcd] tidak terdeteksi");
    return;
  }

  waitRelease(PIN_BTN_ONOFF);
  waitRelease(PIN_BTN_SCROLL);
  waitRelease(PIN_BTN_OK);
  lcdMsg("AirTracking", cfg.devId + " fw" + FW_VERSION);      // splash singkat
  delay(1000);

  uint8_t view = LV_VIEW, page = 0, menuIdx = 0, calIdx = 0, infoIdx = 0, confirmAct = CA_NONE;
  bool confirmYes = true;
  uint32_t start = millis(), lastPage = millis();
  bool dirty = true;

  while (millis() - start < LCD_ON_MS) {
    if (btn(PIN_BTN_ONOFF)) {                         // ON/OFF = matikan LCD (bukan daya alat)
      waitRelease(PIN_BTN_ONOFF);
      break;
    }
    if (btn(PIN_BTN_SCROLL)) {
      waitRelease(PIN_BTN_SCROLL);
      start = lastPage = millis();
      dirty = true;
      switch (view) {
        case LV_VIEW: page = (page + 1) % 5; break;
        case LV_MENU: menuIdx = (menuIdx + 1) % 4; break;
        case LV_CAL: calIdx = (calIdx + 1) % 5; break;
        case LV_CONFIRM: confirmYes = !confirmYes; break;
        default: infoIdx = (infoIdx + 1) % 4; break;
      }
    }
    if (btn(PIN_BTN_OK)) {
      waitRelease(PIN_BTN_OK);
      start = lastPage = millis();
      dirty = true;
      if (view == LV_VIEW) {
        view = LV_MENU;
        menuIdx = 0;
      } else if (view == LV_MENU) {
        if (menuIdx == 0) { confirmAct = CA_MEASURE; confirmYes = true; view = LV_CONFIRM; }
        else if (menuIdx == 1) { view = LV_CAL; calIdx = 0; }
        else if (menuIdx == 2) { confirmAct = CA_AP; confirmYes = false; view = LV_CONFIRM; }
        else { view = LV_INFO; infoIdx = 0; }
      } else if (view == LV_CAL) {
        confirmAct = CA_CAL;
        confirmYes = calIdx != 4;                       // reset default TIDAK
        view = LV_CONFIRM;
      } else if (view == LV_CONFIRM) {
        if (!confirmYes) {
          view = confirmAct == CA_CAL ? LV_CAL : LV_MENU;
        } else if (confirmAct == CA_MEASURE) {
          lcdRunMeasure();
          start = lastPage = millis();
          page = 0;
          view = LV_VIEW;
          dirty = true;
        } else if (confirmAct == CA_AP) {
          lcdMsg("Mode AP", "Menyiapkan...");
          lcdEnterApMode();                             // blok sampai AP tertutup (idle/switch)
          lcdEnd();
          return;                                       // AP sudah mematikan rail; sesi LCD selesai
        } else if (confirmAct == CA_CAL) {
          lcdRunCal(calIdx);
          start = lastPage = millis();
          view = LV_CAL;
          dirty = true;
        }
      } else if (view == LV_INFO) {
        view = LV_MENU;
      }
    }

    if (view == LV_VIEW && millis() - lastPage > LCD_PAGE_MS) {
      page = (page + 1) % 5;
      lastPage = millis();
      dirty = true;
    }
    if (view != LV_VIEW) lastPage = millis();

    if (dirty) {
      if (view == LV_VIEW) lcdRenderPage(page);
      else if (view == LV_MENU) { lcdHeader("MENU", menuIdx + 1, 4); lcdRow(1, String("> ") + kMenuName[menuIdx]); }
      else if (view == LV_CAL) { lcdHeader("KALIBRASI", calIdx + 1, 5); lcdRow(1, String("> ") + kCalName[calIdx]); }
      else if (view == LV_CONFIRM) {
        lcdRow(0, lcdConfirmQuestion(confirmAct, calIdx));
        lcdRow(1, confirmYes ? "> YA    TIDAK" : "  YA    > TIDAK");
      } else {
        lcdRenderInfo(infoIdx);
      }
      dirty = false;
    }
    delay(20);
  }
  lcdEnd();
  g_keep5v = false;
  rail5v(false);
}
