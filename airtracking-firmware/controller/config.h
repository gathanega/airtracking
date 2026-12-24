// config.h — CONTROLLER (ESP32 #1). Board: DOIT ESP32 DevKit V1 (30 pin).
// Semua pin di bawah tersedia di header 30 pin DOIT DevKit V1 dan tidak memakai GPIO 6–11 (flash internal).
// Catatan board: GPIO34/35/36/39 hanya input (tanpa pull-up internal) — PIN_VBAT memakai GPIO34 (ADC1, aman).
// GPIO5 (SD CS) adalah strapping pin yang harus HIGH saat boot; modul microSD umumnya sudah punya pull-up.
// Jika alat gagal boot, tambahkan pull-up 10k ke 3V3 pada CS. PIN_SW_AP (13) bukan strapping pin, tetap beri pull-down 10k.
#pragma once

// ---------- Pin ----------
#define PIN_SDA        21     // I2C: DS3231 langsung; LCD lewat level shifter BSS138
#define PIN_SCL        22
#define PIN_SD_CS      5      // microSD (VSPI)
#define PIN_SD_SCK     18
#define PIN_SD_MISO    19
#define PIN_SD_MOSI    23
#define PIN_LINK_TX    17     // TX2 -> RX1 node (GPIO26)
#define PIN_LINK_RX    16     // RX2 <- TX1 node (GPIO27)
#define PIN_WAKE       25     // pulsa HIGH membangunkan sensor node (GPIO33 node)
#define PIN_EN_5V      26     // HIGH = rail 5V aktif (LCD, turbidity, LDO analog)
#define PIN_EN_12V     27     // HIGH = rail 12V aktif (DO, fase 2)
#define PIN_BTN_SCROLL 32     // tombol SCROLL (aktif HIGH, pull-down 10k) — tahan 3 dtk = mode AP
#define PIN_BTN_ONOFF  33     // tombol ON/OFF LCD (aktif HIGH, pull-down 10k)
#define PIN_BTN_OK      4     // tombol OK / YA-TIDAK (aktif HIGH, pull-down 10k; RTC GPIO)
#define PIN_VBAT       34     // pembagi 100k/100k dari VBAT
#define PIN_SW_AP      13     // switch MODE AP (slide switch ke 3V3 + pull-down 10k): ON = HIGH = mode AP

// ---------- Identitas & jaringan ----------
// Sandi WiFi mode AP TIDAK LAGI satu nilai tetap untuk semua alat (risiko: siapa pun yang tahu AP_PASSWORD bawaan
// bisa masuk ke AP alat manapun). Sandi dibuat otomatis per-alat dari MAC + salt acak, disimpan di NVS
// (lihat settings.h: cfg.apPass / apPassEnsure()) dan ditampilkan di LCD + Serial saat pertama kali AP dibuka.
#define AP_PASS_LEN    10              // panjang sandi AP yang dibuat otomatis (karakter)
#define AP_MAX_CLIENTS 2               // batas klien yang boleh tersambung ke AP sekaligus
#define DEFAULT_INTERVAL_S 900         // interval ukur+kirim awal (15 menit, sesuai Anggaran Daya)
#define MIN_INTERVAL_S 60              // sensor perlu ±45 detik aktif per siklus
#define MAX_INTERVAL_S 86400
#define API_PATH       "/api/ingest"   // dilengkapi otomatis bila alamat server hanya domain
#define ROOT_CA        ""              // PEM root CA server (isi sebelum produksi, lihat firmware/README.md)
// ALLOW_INSECURE_TLS: HARUS 0 di firmware produksi. Bila 1, alat akan mengirim data (termasuk credential)
// tanpa verifikasi sertifikat TLS ketika ROOT_CA kosong. Hanya untuk uji bench di jaringan tepercaya.
// Saat 0 (bawaan) dan ROOT_CA kosong, alat MENOLAK mengirim ke https:// dan mencatat error di Serial + halaman AP.
#define ALLOW_INSECURE_TLS 0
#define USE_MQTT       1               // 0 = buang dukungan MQTT (tidak perlu library PubSubClient)
#define MQTT_TOPIC_FMT "airtracking/%s/data"

// ---------- Fase hardware ----------
#define USE_DO         0     // samakan dengan sensor_node/config.h (1 = nyalakan rail 12V saat ukur)

// ---------- Waktu (ms) ----------
#define WIFI_TIMEOUT_MS   20000
#define NODE_TIMEOUT_MS   60000    // tunggu hasil ukur dari node (otomatis +40 dtk bila USE_DO)
#define RAIL_SETTLE_MS    400
#define LCD_ON_MS         30000    // LCD mati otomatis setelah 30 dtk tanpa aktivitas tombol
#define LCD_PAGE_MS       4000     // halaman berputar otomatis tiap 4 dtk
#define AP_IDLE_MS        (10UL * 60UL * 1000UL)   // AP ditutup bila 10 menit tanpa aktivitas
#define AP_FALLBACK_FAILS 3        // gagal WiFi berturut-turut sebelum AP dibuka otomatis
#define AP_FALLBACK_MS    (5UL * 60UL * 1000UL)    // lama AP otomatis (hemat baterai)
#define AP_SWITCH_IDLE_MS (30UL * 60UL * 1000UL)   // switch AP masih ON tapi 30 menit tanpa aktivitas: AP ditutup (hemat baterai)
#define USE_AP_BTN_HOLD   1        // 1 = tombol SCROLL ditahan BTN_AP_HOLD_MS juga membuka AP
#define BTN_AP_HOLD_MS    3000
#define NTP_RESYNC_S      (7UL * 86400UL)

// ---------- Lain-lain ----------
#define LCD_TZ_OFFSET_H   7        // WIB; hanya untuk tampilan LCD (data dikirim dalam UTC)
#define SEND_CHUNK        20       // jumlah data per POST saat mengirim antrean SD
#define VBAT_SCALE        1.0f     // koreksi pembagi tegangan (ukur dengan multimeter)
#define MIN_VALID_EPOCH   1735689600UL   // 2025-01-01; di bawah ini jam dianggap belum benar
