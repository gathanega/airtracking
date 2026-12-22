# 💧 AirTracking

Sistem pemantauan kualitas air berbasis IoT. Alat portable berbasis **ESP32** mengukur **pH, EC, TDS, DO (oksigen terlarut), suhu, dan kekeruhan**, lalu mengirim datanya lewat HTTP ke server. Backend dan API dibuat dengan **Laravel**; antarmuka publiknya memakai **desain ulang biru-putih** untuk **desktop web** dan **phone app** di folder [`dashboard-design/`](dashboard-design/) (aplikasi statis tanpa build step), sementara panel admin tetap berjalan di Laravel.

![PHP](https://img.shields.io/badge/PHP-8.4%2B-777BB4?logo=php&logoColor=white)
![Laravel](https://img.shields.io/badge/Laravel-13-FF2D20?logo=laravel&logoColor=white)
![ESP32](https://img.shields.io/badge/ESP32-Arduino-00979D?logo=arduino&logoColor=white)
![Database](https://img.shields.io/badge/DB-SQLite%20%7C%20MySQL%20%7C%20PostgreSQL-4479A1)

| Desktop web | Phone app |
| --- | --- |
| ![Dashboard desktop AirTracking](dashboard-design/screenshots/desktop-overview.png) | ![Dashboard phone AirTracking](dashboard-design/screenshots/phone-overview.png) |

## Daftar isi

- [Fitur](#fitur)
- [Tampilan](#tampilan)
- [Arsitektur](#arsitektur)
- [Struktur folder](#struktur-folder)
- [Instalasi server (web)](#instalasi-server-web)
- [Instalasi firmware (alat)](#instalasi-firmware-alat)
- [Format data dan API](#format-data-dan-api)
- [Hardware](#hardware)
- [Pemecahan masalah](#pemecahan-masalah)
- [Keamanan](#keamanan)
- [Status dan rencana pengembangan](#status-dan-rencana-pengembangan)

## Fitur

- **Dashboard grafis**: ringkasan alat, kartu parameter + sparkline, grafik tren 7/14/30 hari, dan riwayat pengukuran. Diperbarui otomatis tiap 15 detik.
- **Desain ulang biru-putih**: shell **desktop web** dan **phone app** di [`dashboard-design/`](dashboard-design/) — lima rute, tema terang/gelap, peta Esri Kota Malang, ekspor CSV, dan data DemoSeeder yang disimulasikan di browser.
- **Peta lokasi alat** (Leaflet + OpenStreetMap) dengan titik berwarna sesuai status.
- **Panel admin** untuk registrasi alat (CRUD): ID alat, nama, kode lokasi, credential, dan koordinat.
- **Validasi di server**: ID alat dan credential diperiksa sebelum data disimpan.
- **Status otomatis** per parameter (Normal / Waspada / Di luar rentang); rentang normal bisa diubah admin.
- **Prediksi kualitas air** (`aman` / `waspada` / `tercemar`), saat ini berbasis aturan sederhana.
- **Cadangan microSD** di alat: data tetap tersimpan saat WiFi/server putus dan dikirim pada siklus berikutnya.
- **Mode AP** di alat: setup WiFi, identitas, dan kalibrasi lewat satu halaman web dari HP.
- **Layar muat penuh** di halaman depan (preloader) dan **opsi tema terang/gelap** (toggle di header).
- Credential alat disimpan sebagai hash dan tidak pernah ditampilkan oleh API publik.

## Tampilan

Antarmuka Airtracking memakai gaya **biru-putih** yang sama di desktop dan HP: latar biru es, kartu putih, aksi biru azure, dan status yang tetap mudah dibedakan. Desain yang berlaku sekarang ada di [`dashboard-design/`](dashboard-design/): satu aplikasi statis mandiri berisi shell **desktop web** (≥ 1080 px) dan **phone app** (< 1080 px), dengan lima rute (`#/overview`, `#/insights`, `#/map`, `#/devices`, `#/alerts`), tema terang/gelap, serta data DemoSeeder yang disimulasikan di browser. Buka [`dashboard-design/index.html`](dashboard-design/index.html) langsung, atau baca token dan spesifikasi interaksinya di [`dashboard-design/DESIGN.md`](dashboard-design/DESIGN.md).

| Unsur | Nilai |
| --- | --- |
| Font | **Sora** (judul, wordmark, angka) + **DM Sans** (antarmuka), di-host sendiri di `dashboard-design/assets/fonts/` |
| Latar halaman | `#EDF4FB` (biru es), kartu putih `#FFFFFF`, permukaan inset `#F2F8FE` |
| Merek | Cobalt `#0B5CFF` + aqua `#66C0FF` (logo), aksi azure `#0E8CF0` / `#0B72D8` |
| Teks | `#10263F` (utama), `#3E5672` (sekunder), `#56708C` (keterangan) |
| Status | Normal `#12A583` · Waspada `#E0911F` · Di luar rentang `#DA5343` |
| Tema gelap | Latar `#081522`, kartu `#0F2236`, aksen `#38A8FF` |

### Desktop web dan phone app

- **Desktop web (≥ 1080 px):** sidebar 266 px (merek, navigasi lima tujuan, kartu jaringan, status sinkron) + topbar 68 px (judul, pencarian `/`, tema, muat ulang, **Export CSV**) + grid konten.
- **Phone app (< 1080 px):** header lengket dengan merek dan lonceng notifikasi, deretan chip stasiun yang digeser, tab bar mengambang di bawah dengan indikator geser, bottom sheet untuk menu dan detail, serta peta penuh dengan kontrol kaca.
- **Tema terang/gelap** tersimpan di browser (`localStorage`, kunci `at.theme`); `prefers-reduced-motion` mematikan semua animasi.

| Desktop — Overview | Phone — Overview |
| --- | --- |
| ![Desktop Overview](dashboard-design/screenshots/desktop-overview.png) | ![Phone Overview](dashboard-design/screenshots/phone-overview.png) |

| Halaman | Rute | Isi |
| --- | --- | --- |
| **Overview** | `#/overview` | Chip stasiun, gauge skor kualitas air, grafik hero DO / pH / Turbidity (hingga 24 batang per jam), peringatan aktif, enam kartu parameter (sparkline 24 jam), tren 30 hari, insight, konsistensi sampling, tabel pengukuran terbaru |
| **Quality insights** | `#/insights` | Indeks kualitas air, kartu insight, konsistensi sampling, volume sampling harian, outlook kualitas berbasis aturan, kepatuhan per stasiun, tabel rata-rata 7 / 30 hari |
| **Live map** | `#/map` | Citra Esri Kota Malang (satelit / jalan), empat pin stasiun dari koordinat, zoom, kartu stasiun terpilih, sheet pencarian stasiun |
| **Stations** | `#/devices` | Strip statistik (stasiun, perhatian, baterai, antrean SD) dan kartu perangkat: enam bacaan terbaru, baterai, firmware, koordinat, catatan kalibrasi, unduh CSV, "Open station" |
| **Alerts** | `#/alerts` | Filter Semua / Di luar rentang / Waspada, kartu peringatan yang melompat ke tren parameter stasiun terkait, panel rentang normal |

![Quality insights](dashboard-design/screenshots/desktop-insights.png)

![Peta stasiun](dashboard-design/screenshots/desktop-map.png)

| Desktop — Stations | Desktop — Alerts |
| --- | --- |
| ![Stations](dashboard-design/screenshots/desktop-stations.png) | ![Alerts](dashboard-design/screenshots/desktop-alerts.png) |

| Desktop — tema gelap | Phone — tema gelap |
| --- | --- |
| ![Desktop dark](dashboard-design/screenshots/desktop-overview-dark.png) | ![Phone dark](dashboard-design/screenshots/phone-overview-dark.png) |

| Phone — Insights | Phone — Map | Phone — Alerts | Phone — More |
| --- | --- | --- | --- |
| ![Phone Insights](dashboard-design/screenshots/phone-insights.png) | ![Phone Map](dashboard-design/screenshots/phone-map.png) | ![Phone Alerts](dashboard-design/screenshots/phone-alerts.png) | ![Phone More](dashboard-design/screenshots/phone-more-sheet.png) |

### Arti warna status

Status selalu disertai simbol dan teks, bukan warna saja.

| Status | Label | Warna | Kapan |
| --- | --- | --- | --- |
| Normal | ✓ Normal | Hijau tosca `#12A583` | Nilai di dalam rentang normal |
| Waspada | ! Waspada | Kuning `#E0911F` | Di dalam rentang, tetapi kurang dari 10% lebar rentang dari batas |
| Di luar rentang | ▲ Di luar rentang | Merah `#DA5343` | Nilai melewati batas bawah atau atas |
| Belum ada data | Belum ada data | Abu-abu | Alat belum pernah mengirim data |

### Halaman Laravel dan panel admin

Halaman Laravel (Blade) tetap tersedia untuk operasional: `/` (dashboard publik), `/lokasi` (peta Leaflet + OpenStreetMap), lalu panel admin di `/admin/*`.

| Halaman | Alamat | Akses | Isi |
| --- | --- | --- | --- |
| Dashboard | `/` | Publik | Ringkasan, daftar alat, kartu parameter + sparkline, grafik tren, prediksi, riwayat |
| Peta lokasi | `/lokasi` | Publik | Peta alat dengan titik berwarna sesuai status |
| Login admin | `/admin/login` | Publik (form) | Masuk admin, dibatasi 5 percobaan gagal/5 menit per email+IP dan 20 percobaan/15 menit per IP |
| Kelola alat | `/admin/devices` | Admin | Registrasi, ubah, nonaktifkan, ganti credential, hapus alat; panel Integrasi alat & API, Setup WiFi alat, dan Rentang normal |
| Titik lokasi | `/admin/lokasi` | Admin | Tandai titik alat di peta (klik, geser, atau ketik koordinat) |
| Setup WiFi alat | `/admin/wifi` | Admin | Panduan mode AP/Internet dan pembuat konfigurasi JSON |
| API & integrasi | `/admin/api` | Admin | Daftar endpoint publik + ingest, contoh `curl`, dan unduh OpenAPI |
| Audit admin | `/admin/audit` | Admin | 100 aksi terbaru: login, logout, dan perubahan data (tanpa credential/kata sandi) |
| Setup di alat (Mode AP) | `192.168.4.1` | Lewat WiFi alat | Status, pembacaan langsung, WiFi/server, dan kalibrasi |
| Rentang normal | `/admin/limits` | Admin | Ubah baku mutu tiap parameter |

Dashboard Laravel memakai data contoh bila server belum terhubung dan menampilkan penanda **"Data contoh, server belum terhubung"**. Detail halaman dijelaskan di [`docs/TAMPILAN.md`](docs/TAMPILAN.md).

### Halaman setup alat (Mode AP)

Selain web server, alat sendiri punya halaman web saat **switch AP ON**. HP tersambung ke WiFi `AirTrack-<ID>`, lalu halaman terbuka otomatis di `http://192.168.4.1`. Satu halaman ini mengatur **dua ESP32 sekaligus** (controller dan sensor node):

- status kedua ESP32 (ID alat, firmware, jam, baterai, microSD, ADS1115, nilai kalibrasi),
- **pembacaan langsung** sensor yang diperbarui tiap 3 detik,
- pengaturan WiFi lokasi, identitas alat, credential, alamat server, protokol, dan interval kirim,
- ukur penuh dan kalibrasi pH, EC, dan kekeruhan.

> Halaman ini dapat dilihat tanpa alat: buka `airtracking-firmware/ap_page.html` di browser dengan tambahan `?demo` pada alamatnya.

## Arsitektur

```
ESP32 sensor node ──UART──► ESP32 controller (RTC, microSD, LCD, WiFi)
                                   │  HTTP POST /api/ingest  (ID alat + credential)
                                   ▼
        Laravel (web publik, panel admin, API JSON)  ──►  Database
                                   ▲
                                   │  baca data (API publik, tanpa login)
                          Dashboard web (halaman publik)
```

## Struktur folder

```
app/         controller, model, middleware, service (MeasurementIngestor, Quality)
database/    migrasi dan seeder (rentang normal awal, data demo)
docs/        skema database, panduan tampilan
dashboard-design/  desain ulang statis (desktop web + phone app): index.html, assets/, screenshots/
public/      aset CSS dan JS dashboard
resources/   tampilan (Blade), CSS, JS
routes/      web.php, api.php
tests/       tes otomatis
airtracking-firmware/  firmware ESP32: controller/ dan sensor_node/ (lihat airtracking-firmware/README.md)
```

## Instalasi server (web)

### Kebutuhan

- PHP **8.4.1 atau lebih baru** (sesuai `composer.lock`, yang memakai Symfony 8) (ekstensi umum Laravel: `mbstring`, `xml`, `curl`, `zip`, dan driver database yang dipakai)
- [Composer](https://getcomposer.org/)
- Database: SQLite (paling mudah untuk mencoba), MySQL/MariaDB, atau PostgreSQL
- Node.js + npm hanya bila ingin membangun ulang aset lewat Vite (opsional)

### Langkah cepat (lokal)

```bash
git clone https://github.com/<username>/airtracking.git
cd airtracking

composer install
cp .env.example .env
php artisan key:generate
```

Atur database di `.env`. Pilih salah satu:

```env
# Opsi A: SQLite (tanpa server database)
DB_CONNECTION=sqlite
# lalu buat berkasnya:  touch database/database.sqlite

# Opsi B: MySQL / MariaDB
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=airtracking
DB_USERNAME=...
DB_PASSWORD=...
# PostgreSQL: DB_CONNECTION=pgsql dan DB_PORT=5432

APP_TIMEZONE=UTC      # biarkan UTC; waktu ditampilkan sesuai zona browser
```

Lanjutkan:

```bash
php artisan migrate --seed                                            # tabel + rentang normal awal
php artisan airtracking:make-admin admin@contoh.com --name="Admin"    # akan meminta kata sandi
php artisan db:seed --class=DemoSeeder                                # opsional: 4 alat + data contoh (Kota Malang)
php artisan serve                                                     # http://127.0.0.1:8000
```

Buka `http://127.0.0.1:8000` untuk dashboard dan `http://127.0.0.1:8000/admin/login` untuk panel admin.

Jalankan tes otomatis:

```bash
php artisan test
```

### Mengirim data percobaan

Setelah alat didaftarkan di `/admin/devices` (atau memakai data demo), kirim data dengan `curl`:

```bash
curl -X POST http://127.0.0.1:8000/api/ingest -H "Content-Type: application/json" \
  -d '{"id":"AIR-01","key":"demo-credential-01","loc":"LOK-01","ph":7.1,"ec":420,"tds":210,"do":6.8,"temp":27.5,"turb":3.2}'
```

Kartu alat di dashboard terisi setelah data masuk. Grafik riwayat muncul setelah ada minimal 2 data.

### Produksi (VPS Ubuntu)

1. Pasang PHP 8.4, Composer, nginx (atau Apache), dan database.
2. Arahkan root web server ke folder `public/`.
3. **Pasang HTTPS** (alat mengirim credential lewat jaringan).
4. Atur `.env` produksi (`APP_ENV=production`, `APP_DEBUG=false`, kredensial database), lalu:

```bash
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:cache && php artisan route:cache
```

Jalankan lewat PHP-FPM + nginx, dan pantau dengan systemd bila memakai worker antrean.

## Instalasi firmware (alat)

Firmware Arduino untuk **dua board DOIT ESP32 DevKit V1 (30 pin)**: `controller` (jadwal, daya, microSD, RTC, LCD, WiFi, kirim ke server, mode AP) dan `sensor_node` (ADS1115, DS18B20, kalibrasi). Rincian lengkap ada di [`airtracking-firmware/README.md`](airtracking-firmware/README.md).

### 1. Siapkan Arduino IDE

- Pasang board **esp32 by Espressif** (core 2.0.x atau 3.x), pilih board **ESP32 Dev Module**.
- Pasang library lewat Library Manager:

| Sketch | Library |
|---|---|
| `controller` | `RTClib` (Adafruit), `LiquidCrystal_I2C` (Frank de Brabander), `PubSubClient` (hanya bila `USE_MQTT 1`) |
| `sensor_node` | `Adafruit ADS1X15`, `OneWire`, `DallasTemperature` |

WiFi, WebServer, DNSServer, HTTPClient, SD, dan Preferences sudah bawaan core ESP32.

### 2. Atur `config.h`

- Di `controller/config.h`: isi `ROOT_CA` dengan PEM root CA server untuk HTTPS produksi. Bila kosong, alat **menolak mengirim** (bawaan `ALLOW_INSECURE_TLS 0`); jangan set flag itu di produksi. Sandi WiFi mode AP kini dibuat otomatis per alat (lihat `airtracking-firmware/README.md`).
- `protocol.h` harus sama di kedua folder sketch.
- Sensor DO (fase 2): set `USE_DO 1` di **kedua** `config.h` setelah memeriksa parameter Modbus di datasheet.

### 3. Unggah

Buka `controller/controller.ino` dan `sensor_node/sensor_node.ino` sebagai dua sketch terpisah, lalu unggah masing-masing ke ESP32-nya. Saat flashing lewat USB, **lepas catu eksternal ke pin 3V3**.

### 4. Setup alat di lapangan (mode AP)

1. **Daftarkan alat di web**: `/admin/devices` → isi ID alat, nama, kode lokasi → catat **credential** (hanya tampil sekali).
2. Geser **switch AP ke ON**, lalu sambungkan HP ke WiFi **`AirTrack-<ID>`**.
3. Halaman setup ([tampilannya](#halaman-setup-alat-mode-ap)) terbuka otomatis; bila tidak, buka `http://192.168.4.1`. Kartu Controller dan Sensor node harus **Online**.
4. **Pindai WiFi**, pilih WiFi lokasi, lalu isi ID alat, kode lokasi, credential, alamat server (mis. `https://domain-anda/api/ingest`), dan interval. Atau tempel JSON dari `/admin/wifi`. Tekan **Simpan pengaturan**.
5. Kalibrasi pH (2 titik: buffer 7.00 dan 4.00), EC (larutan 1413 µS/cm), dan kekeruhan (aquades) sambil memantau **Pembacaan langsung**.
6. Geser **switch AP ke OFF**. Alat langsung mengukur dan mengirim, lalu tidur sesuai interval (bawaan 15 menit, minimum 60 detik).

> **Status firmware:** kode sudah ditulis dan dicek sintaksnya, tetapi **belum diuji di hardware** dengan toolchain ESP32 asli. Siapkan waktu uji bench pertama (panduan ada di `airtracking-firmware/README.md`).

## Format data dan API

Data dari alat (`POST /api/ingest`, 120 permintaan per menit per IP):

```json
{
  "ts": "2026-10-17T08:30:00Z",
  "loc": "LOK-01",
  "id": "AIR-01",
  "key": "credential-alat",
  "ph": 7.1,
  "ec": 420,
  "tds": 210,
  "do": 6.8,
  "temp": 27.5,
  "turb": 3.2
}
```

| Field | Keterangan |
|---|---|
| `ts` | Timestamp UTC dari RTC alat (opsional; bila kosong memakai waktu server) |
| `loc` | Kode lokasi |
| `id` | ID alat (harus sudah diregistrasi) |
| `key` | Credential alat |
| `ph`, `ec`, `tds`, `do`, `temp`, `turb` | pH, EC (µS/cm), TDS (ppm), DO (mg/L), suhu (°C), kekeruhan (NTU) |

Banyak data sekaligus (antrean SD): ganti nilai sensor dengan `"records":[{"ts":"...","ph":7.1,...}]` (maks 500). Field status opsional: `fw`, `bat` (0–100), `cal_ph`, `cal_ec`, `sd_pending`. Balasan `{"ok":true,"saved":N,"skipped":N,"ts_rejected":N,"ts_corrected":N,"heartbeat":false}`; `401` bila ID atau credential salah; `422` bila nilai di luar batas fisik atau tidak ada pengukuran valid.

Integritas data (P0-04): record tanpa satu pun nilai sensor diabaikan, `records: []` tidak membuat baris, dan `ts` lebih lama dari 2025-01-01 ditolak. `ts` lebih dari sehari di masa depan dikoreksi ke waktu server (`ts_corrected`). Payload tanpa nilai sensor tetapi berisi field status dianggap **heartbeat**: status alat diperbarui tanpa mengubah bacaan terakhir. Karena itu alat lama (firmware v1.1.0) tetap kompatibel.

API publik (hanya baca, 60 permintaan per menit per IP):

| Metode | Alamat | Fungsi |
|---|---|---|
| GET | `/api/public/limits` | Rentang normal |
| GET | `/api/public/devices` | Semua alat aktif + bacaan terakhir + status per parameter |
| GET | `/api/public/devices/{id}` | Satu alat |
| GET | `/api/public/devices/{id}/history?days=7&limit=500` | Riwayat (`days` 1–365, `limit` ≤ 1000) |
| GET | `/api/public/devices/{id}/history.csv?days=30` | Riwayat CSV |
| GET | `/api/public/devices/{id}/predict` | Prediksi terbaru |

Skema database: [`airtracking/docs/skema-database.md`](airtracking/docs/skema-database.md).
Spesifikasi API (OpenAPI 3.0): [`airtracking/docs/openapi.yaml`](airtracking/docs/openapi.yaml) — juga bisa diunduh dari halaman admin **`/admin/api`**.

## Hardware

Alat portable dengan dua board **DOIT ESP32 DevKit V1 (30 pin)** (controller dan sensor node). Mode IoT hanya aktif saat data akan dikirim. Tabel pinout lengkap dan catatan pin strapping/input-only ada di [`airtracking-firmware/README.md`](airtracking-firmware/README.md#board-doit-esp32-devkit-v1-30-pin).

| Bagian | Komponen |
|---|---|
| Sensor | pH analog (probe BNC), TDS/EC DFRobot, kekeruhan DFRobot, DS18B20, DO fluoresensi SN-3002-LDO (fase 2) |
| ADC dan konverter | ADS1115 (16-bit), MAX485 / SP3485 (RS485 ke TTL) |
| Controller | Modul microSD, RTC DS3231, LCD 16x2 I2C, tombol UKUR dan LCD, switch mode AP |
| Daya | Li-ion 18650, TP4056, buck 3.3 V, LDO rendah noise, boost, proteksi (fuse, MOSFET) |

Pinout lengkap dan cara kerja siklus ukur ada di [`airtracking-firmware/README.md`](airtracking-firmware/README.md).

## Pemecahan masalah

| Gejala | Penyebab umum |
|---|---|
| `Address already in use` | Port 8000 dipakai program lain. Pakai `php artisan serve --port=8001`. |
| Error koneksi database | Periksa `DB_*` di `.env`, lalu `php artisan config:clear`. |
| Menu admin ditolak | Akun belum admin. Buat dengan `php artisan airtracking:make-admin`. |
| Login gagal terus | Dibatasi 5 percobaan/5 menit per email+IP dan 20 percobaan/15 menit per IP. Tunggu lalu coba lagi. |
| `401` saat kirim data | ID alat atau credential tidak cocok. Ganti credential di `/admin/devices`, isi ulang lewat mode AP. |
| `422` saat kirim data | Nilai sensor di luar batas fisik (mis. pH > 14). Di alat, data dipindah ke `/rejected.ndjson`. |
| ESP32 tidak bisa terhubung ke server lokal | Pakai IP laptop (bukan `localhost`), jalankan `php artisan serve --host=0.0.0.0`, dan buka port 8000 di firewall. |
| `Sensor node tidak merespons` | Kabel UART harus silang (TX↔RX), GND bersama, jalur WAKE GPIO25→GPIO33, catu 3V3 node hidup. |
| `ADS1115 tidak terdeteksi` | Rail 5V/LDO analog belum menyala, alamat I2C bukan 0x48, SDA/SCL tertukar. |
| Jam alat tidak benar | Baterai CR2032 DS3231 habis; alat otomatis sinkron NTP bila ada WiFi. |
| LCD kosong | Rail 5V mati, level shifter belum terpasang, atau alamat bukan 0x27/0x3F. |

## Keamanan

- Credential alat disimpan sebagai hash SHA-256 dan hanya tampil sekali (saat dibuat atau diganti). Credential manual minimal 20 karakter; bila kolom dikosongkan, credential acak 32 karakter dibuat otomatis.
- Login admin dibatasi **5 percobaan/5 menit per email+IP** dan **20 percobaan/15 menit per IP**, sehingga percobaan yang mengganti-ganti email dari satu jaringan tetap diblokir.
- Aksi admin dan percobaan login dicatat di tabel **`audit_logs`** (waktu, user, aksi, IP, ringkasan). Credential, kata sandi, dan token tidak pernah ditulis ke audit log.
- API publik tidak pernah mengembalikan credential. Semua halaman admin dilindungi `EnsureAdmin` di sisi server.
- Form admin memakai CSRF Laravel; API `/api/*` tanpa sesi.
- **Jangan commit `.env`** (berisi kredensial database dan `APP_KEY`).
- Pasang **HTTPS** di produksi dan isi `ROOT_CA` di firmware. Bawaan firmware menolak HTTPS tanpa verifikasi (`ALLOW_INSECURE_TLS 0`); hanya aktifkan flag itu untuk bench.
- Credential dan sandi WiFi tersimpan polos di NVS alat; aktifkan flash encryption bila alat bisa jatuh ke tangan lain.
- Sandi WiFi mode AP dibuat otomatis unik per alat (10 karakter, disimpan di NVS, tampil di LCD/Serial). Semua endpoint POST di mode AP mewajibkan token sesi `X-Air-Token`; AP dibatasi 2 klien.
- Halaman **API & integrasi** (`/admin/api`) hanya bisa dibuka admin dan menyediakan unduhan OpenAPI.

## Status dan rencana pengembangan

- [x] Web publik, panel admin, API JSON, dan penerima data HTTP
- [x] Firmware ESP32: baca sensor, mode AP, kalibrasi, kirim via HTTP, cadangan microSD (v1.1, belum diuji di hardware)
- [ ] Uji bench firmware di hardware asli
- [ ] Penerima MQTT di server (firmware sudah mendukung; `MeasurementIngestor` siap dipakai)
- [ ] Prediksi kualitas air dengan machine learning (saat ini aturan sederhana; kolom `cod_mg_l` dan `tss_mg_l` sudah disiapkan)
- [ ] Perintah dari server ke alat (konfigurasi jarak jauh)
- [ ] Verifikasi antarmuka sensor DO (dokumen rancangan menyebut RS232, daftar komponen RS485; firmware memakai RS485)

> Rentang normal awal hanyalah acuan; sesuaikan di `/admin/limits` dengan baku mutu yang dipakai.

## Kredit

Struktur proyek terinspirasi dari AgriFlow/GreenFlow.
