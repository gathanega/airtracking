// lcd_ui.h — LCD 16x2 I2C (aktif 30 detik setelah tombol LCD ditekan).
#pragma once
#include <LiquidCrystal_I2C.h>
#include "config.h"
#include "protocol.h"
#include "hw.h"
#include "state.h"
#include "settings.h"

void runCycle(bool manual);            // didefinisikan di controller.ino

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

// Bar indikator baterai sederhana untuk LCD 16 kolom (contoh: "#####..").
String lcdBar(int pct, uint8_t cells) {
  pct = constrain(pct, 0, 100);
  int fill = (pct * cells + 50) / 100;
  String b;
  for (int i = 0; i < cells; i++) b += (i < fill) ? '#' : '.';
  return b;
}

#define LCD_PAGES 5
void lcdPage(int page) {
  if (!lcd) return;
  const LastReading& r = g_last;
  switch (page % LCD_PAGES) {
    case 0:                                            // kualitas air: pH, suhu, EC, TDS
      if (!r.valid) { lcdMsg("Belum ada data", "Tekan UKUR"); break; }
      lcdRow(0, "pH " + fmtVal(r.ph, 2) + "  " + fmtVal(r.temp, 1) + "C");
      lcdRow(1, "EC" + fmtVal(r.ec, 0) + " TDS" + fmtVal(r.tds, 0));
      break;
    case 1:                                            // kekeruhan + DO
      if (!r.valid) { lcdMsg("Belum ada data", ""); break; }
      lcdRow(0, "Turb " + fmtVal(r.turb, 1) + " NTU");
      lcdRow(1, "DO " + fmtVal(r.doo, 2) + " mg/L");
      break;
    case 2: {                                          // daya, antrean SD, WiFi terakhir
      float vb = readVbat();
      int pct = vbatToPct(vb);
      lcdRow(0, "BAT " + lcdBar(pct, 7) + " " + String(pct) + "%");
      lcdRow(1, String(vb, 2) + "V SD:" + String(g_pendingCache) + " W:" + (g_lastWifiOk ? "OK" : "--"));
      break;
    }
    case 3: {                                          // jam WIB + identitas alat
      uint32_t e = nowEpoch();
      if (!e) { lcdMsg("Jam belum valid", cfg.devId); break; }
      time_t t = e + LCD_TZ_OFFSET_H * 3600;
      struct tm tm;
      gmtime_r(&t, &tm);
      char b[20];
      strftime(b, sizeof(b), "%d/%m/%y %H:%M", &tm);
      lcdRow(0, b);
      lcdRow(1, cfg.devId + " " + cfg.loc);
      break;
    }
    default: {                                         // firmware + hitung mundur jadwal
      lcdRow(0, String("FW ") + FW_VERSION + " " + cfg.devId);
      uint32_t e = nowEpoch();
      if (e && g_nextDue) {
        uint32_t d = g_nextDue > e ? g_nextDue - e : 0;
        char b[20];
        if (d >= 3600) snprintf(b, sizeof(b), "Next %luh%02lum", (unsigned long)(d / 3600), (unsigned)((d % 3600) / 60));
        else snprintf(b, sizeof(b), "Next %lum%02lus", (unsigned long)(d / 60), (unsigned)(d % 60));
        lcdRow(1, b);
      } else {
        lcdRow(1, "Next --");
      }
      break;
    }
  }
}

// Sesi LCD: tombol LCD = halaman berikut; tombol UKUR = ukur sekarang.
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

  waitRelease(PIN_BTN_LCD);
  lcdMsg("AirTracking", cfg.devId + " fw" + FW_VERSION);      // splash singkat
  delay(1000);
  int page = 0;
  lcdPage(page);
  uint32_t start = millis(), lastPage = millis();
  while (millis() - start < LCD_ON_MS) {
    if (btn(PIN_BTN_LCD)) {
      waitRelease(PIN_BTN_LCD);
      page = (page + 1) % LCD_PAGES;
      lcdPage(page);
      start = lastPage = millis();
    }
    if (btn(PIN_BTN_MEAS)) {
      waitRelease(PIN_BTN_MEAS);
      lcdMsg("Mengukur...", "tunggu +-1 menit");
      runCycle(true);
      page = 0;
      lcdPage(page);
      start = lastPage = millis();
    }
    if (millis() - lastPage > LCD_PAGE_MS) {
      page = (page + 1) % LCD_PAGES;
      lcdPage(page);
      lastPage = millis();
    }
    delay(20);
  }
  lcdEnd();
  g_keep5v = false;
  rail5v(false);
}
