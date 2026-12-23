# Panduan tampilan web AirTracking

Dokumen ini menjelaskan gaya visual dan perilaku antarmuka AirTracking yang berlaku saat ini: **biru-putih**, dengan shell terpisah untuk **desktop web** dan **phone app**. Untuk instalasi dan API, lihat [`README.md`](../README.md); untuk token warna, tata letak, dan spesifikasi interaksi lengkap, lihat [`dashboard-design/DESIGN.md`](../dashboard-design/DESIGN.md).

## Gaya visual

| Unsur | Nilai |
| --- | --- |
| Font | **Sora** untuk judul, wordmark, dan angka; **DM Sans** untuk teks antarmuka. Keduanya variable font yang di-host sendiri di `dashboard-design/assets/fonts/` (lisensi OFL) |
| Latar halaman | `#EDF4FB` (biru es) dengan cahaya biru lembut di bagian atas |
| Kartu dan panel | Putih `#FFFFFF`, garis `#DFEAF6`, permukaan inset `#F2F8FE` |
| Teks | `#10263F` (utama), `#3E5672` (sekunder), `#56708C` (keterangan) |
| Merek | Cobalt `#0B5CFF` dan aqua `#66C0FF` pada logo; aksi antarmuka memakai azure `#0E8CF0` / `#0B72D8` |
| Tema gelap | Latar `#081522`, kartu `#0F2236`, inset `#16314B`, aksen `#38A8FF`, teks `#EAF4FF` |

### Arti warna status

Status selalu disertai simbol dan teks, bukan warna saja.

| Status | Label | Warna | Kapan |
| --- | --- | --- | --- |
| Normal | ✓ Normal | Hijau tosca `#12A583` (latar `#DCF4ED`) | Nilai di dalam rentang normal |
| Waspada | ! Waspada | Kuning `#E0911F` (latar `#FCF0D8`) | Di dalam rentang, tetapi kurang dari 10% lebar rentang dari batas |
| Di luar rentang | ▲ Di luar rentang | Merah `#DA5343` (latar `#FBE4DF`) | Nilai melewati batas bawah atau atas |
| Belum ada data | Belum ada data | Abu-abu | Alat belum pernah mengirim data |

## Shell desktop web (≥ 1080 px)

- **Sidebar 266 px** (236 px pada 1080–1180 px): logo dan wordmark, navigasi Workspace (Overview, Quality insights, Live map, Stations, Alerts), kartu **Network** berisi status keempat stasiun, tautan peta, dan status sinkron terakhir.
- **Topbar 68 px:** judul halaman, pencarian stasiun dan parameter (pintasan `/`), tombol tema, muat ulang, **Export CSV**, dan tombol menu bermerek.
- **Konten:** grid kartu putih dengan sudut membulat; navigasi tab memakai pil biru dengan indikator geser.

| Overview | Quality insights |
| --- | --- |
| ![Desktop Overview](../dashboard-design/screenshots/desktop-overview.png) | ![Desktop Insights](../dashboard-design/screenshots/desktop-insights.png) |

| Live map | Stations |
| --- | --- |
| ![Desktop Map](../dashboard-design/screenshots/desktop-map.png) | ![Desktop Stations](../dashboard-design/screenshots/desktop-stations.png) |

| Alerts | Tema gelap |
| --- | --- |
| ![Desktop Alerts](../dashboard-design/screenshots/desktop-alerts.png) | ![Desktop Dark](../dashboard-design/screenshots/desktop-overview-dark.png) |

## Shell phone app (< 1080 px)

- **Header lengket:** merek Airtracking (ikon tetes + wordmark) di Overview, atau tombol kembali + judul halaman di halaman lain; lonceng peringatan dengan titik merah hanya muncul bila ada peringatan.
- **Kartu hero biru** di Overview untuk metrik terpilih (DO / pH / Turbidity) dengan pil metrik putih dan batang 24 jam.
- **Tab bar mengambang** dengan tombol **More** terpisah dan pil tab berisi indikator geser; di rute peta, pil berubah menjadi kaca navy gelap.
- **Bottom sheet** untuk menu More, pencarian stasiun, dan info; ada pegangan, sudut atas membulat, dan padding safe-area.
- **Peta penuh** dengan kontrol kaca, pin berlabel, dan atribusi citra Esri.

| Overview | Insights | Map |
| --- | --- | --- |
| ![Phone Overview](../dashboard-design/screenshots/phone-overview.png) | ![Phone Insights](../dashboard-design/screenshots/phone-insights.png) | ![Phone Map](../dashboard-design/screenshots/phone-map.png) |

| Alerts | More | Tema gelap |
| --- | --- | --- |
| ![Phone Alerts](../dashboard-design/screenshots/phone-alerts.png) | ![Phone More](../dashboard-design/screenshots/phone-more-sheet.png) | ![Phone Dark](../dashboard-design/screenshots/phone-overview-dark.png) |

## Login, peran, dan Settings

- **Gerbang login:** pengunjung anonim melihat kartu login di tengah latar biru es (logo, email, kata sandi dengan tombol mata, dan pesan galat inline; tanpa daftar akun dan tanpa teks mode lokal di halaman). Di HP kartu memenuhi lebar layar. Setelah masuk, `#login` disembunyikan dan shell dashboard ditampilkan.
- **Peran:** **admin** (5 tab Settings termasuk Access), **operator** (4 tab, tanpa Access), **viewer** (3 tab: Stations, Networks, Live map; input nonaktif, tanpa tombol simpan, kata sandi WiFi dan kunci ESP disamarkan). Tab Access milik admin memuat daftar pengguna, formulir tambah akun, dan matriks izin.
- **Settings (`#/settings`):** grup tab dengan pil geser (Stations, Networks, Live map, ESP credentials, Access). Kartu putih berisi formulir dan daftar: kartu stasiun, baris network dengan tombol prioritas + bilah konfirmasi hapus, editor koordinat empat kolom yang menjadi dua kolom di HP (dengan chip status *Inside/Outside bounds*), kartu token ESP (tersamar, reveal/salin/rotasi), serta tabel pengguna Access.
- **Pil sinkron:** *Synced* / *Saving…* / *Read-only* / *Saved in this browser* / *Offline*.
- Di HP, Settings dibuka dari sheet **More**; tombol More menjadi aktif dan tidak ada overflow horizontal di lebar 390 px.
- Tanpa server (`file://`): login tidak bisa dipakai dan kartu login menampilkan pesan untuk menjalankan server Better Auth; tidak ada sesi lokal otomatis.

## Animasi dan aksesibilitas

- Setiap kontrol mirip tab (tab hero, segmen rentang, chip stasiun, tab bawah, navigasi sidebar) punya umpan balik tekan, pop seleksi, kilau diagonal, dan indikator geser.
- `prefers-reduced-motion` mematikan animasi dan transisi.
- Status ARIA (`aria-current`, `aria-selected`, `aria-pressed`) selalu sinkron dengan tampilan; target sentuh di HP minimal 44 px.
- Tema terang/gelap tersimpan di `localStorage` dengan kunci `at.theme`.

## Halaman Laravel dan panel admin

Proyek Laravel tetap menyediakan halaman operasional: dashboard publik (`/`), peta lokasi (`/lokasi`, Leaflet + OpenStreetMap), dan panel admin di `/admin/*` (login, kelola alat, titik lokasi, setup WiFi, rentang normal, API & integrasi, audit). Aset halaman Laravel berada di `airtracking/public/css` dan `airtracking/public/js`; screenshot lama yang menampilkan gaya sebelumnya sudah dihapus dan diganti render desain di [`dashboard-design/screenshots/`](../dashboard-design/screenshots/).

Login Better Auth dan Settings di atas hanya berlaku untuk aplikasi statis di `dashboard-design/` melalui server pendamping `dashboard-design/server/`; halaman `/admin/login` Laravel dengan middleware `EnsureAdmin` tidak diubah. Kunci ingest ESP di Settings juga terpisah dari hash credential perangkat di database Laravel.
