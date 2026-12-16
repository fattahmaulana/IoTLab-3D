# IoTLab 3D

Platform belajar IoT 3D untuk siswa SMP/SMA (12–18 tahun). Siswa merangkai komponen dengan kabel di meja 3D, menulis kode gaya Arduino, menjalankan simulasi, lalu melihat hasilnya menggerakkan skenario langsung di meja (mobil di palang parkir dan lampu lalu lintas, kotak penghalang, siang & malam).

**Coba langsung: [iotlab-3d.fattahmaulana51.workers.dev](https://iotlab-3d.fattahmaulana51.workers.dev/)**

![IoTLab 3D: misi Bikin LED berkedip, ESP32 dan breadboard di meja 3D dengan editor kode gaya Arduino](docs/screenshots/01-hero-led-berkedip.svg)

## Tampilan

| Palang pintu otomatis | Lampu lalu lintas |
|---|---|
| ![Mobil berhenti di depan palang parkir yang terangkat 90 derajat, sensor ultrasonik dan servo terlihat](docs/screenshots/02-palang-pintu-otomatis.svg) | ![Tiga LED merah, kuning, hijau di breadboard dan mobil di jalan 3D](docs/screenshots/03-lampu-lalu-lintas.svg) |
| Mobil terdeteksi sensor ultrasonik, palang servo terangkat, LED hijau menyala. | LED merah/kuning/hijau bergantian, mobil patuh berhenti dan jalan. |

**Robot penghindar**: robot membaca jarak dengan HC-SR04 lalu mundur dan berbelok menghindari kotak di arena skala 1:5, dengan pustaka komponen di panel kiri.

![Arena robot skala 1:5 dengan kerucut pancaran sensor ultrasonik, kotak penghalang, dan panel komponen](docs/screenshots/04-robot-penghindar-komponen.svg)

Semua model 3D dibuat prosedural dengan kode (Three.js). Tidak ada aset berhak cipta, tidak ada CDN saat runtime; font Inter dan JetBrains Mono (subset latin) ikut di-bundle.

## Instal & jalankan

```bash
npm install --legacy-peer-deps
npm run dev          # http://localhost:5173
```

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` | TypeScript strict |
| `npm run lint` | ESLint |
| `npm test` | Vitest: solver, runtime, 6 template, fisika robot, keamanan (50 test) |
| `npm run build` | typecheck + `dist/` (build biasa) + `dist-single/index.html` (satu file mandiri) |
| `npm run e2e` | Playwright headless pada `dist-single/index.html` (16 skenario: 6 template, watchdog, error, LED terbakar, misi 1, undo/autosave, tata letak 1280/768/390 terang/gelap; screenshot di `e2e/screenshots/`). Butuh `npx playwright install chromium` sekali |

`dist-single/index.html` bisa dibuka langsung dari disk (dobel-klik) atau dibagikan sebagai satu berkas.

## Hosting di Cloudflare

Situs live: [iotlab-3d.fattahmaulana51.workers.dev](https://iotlab-3d.fattahmaulana51.workers.dev/)

1. Push repo ke GitHub, lalu di Cloudflare pilih **Workers & Pages → Create** dan hubungkan repo ini.
2. Build command `npm run build`, deploy command `npx wrangler deploy`.
3. File `wrangler.jsonc` di root repo mengatur static assets ke folder `dist` dengan `not_found_handling: single-page-application`, jadi tidak perlu konfigurasi tambahan. Deploy tidak perlu variabel lingkungan atau server: semuanya statis. `.npmrc` sudah mengatur `legacy-peer-deps`.
4. Setiap push ke `main` memicu build dan deploy ulang otomatis.

Catatan: jangan hapus `wrangler.jsonc`. Tanpa file itu Wrangler mencoba konfigurasi otomatis yang butuh Vite >= 6.0.0, sedangkan proyek ini memakai Vite 5.4.21, dan deploy akan gagal.

## Fitur singkat

- **Meja kerja 3D isometrik**: kamera ortografis bergaya ilustrasi yang tidak bisa jungkir balik. Seret meja / `W A S D` / panah untuk menggeser, `Q` / `E` memutar 90°, gulir atau tombol `+ −` untuk zoom, semua bergerak halus; tombol bingkai otomatis dengan efek zoom masuk. Klik komponen di meja untuk zoom halus ke arahnya dan memunculkan toolbar Putar / Duplikat / Hapus; tombol **Bersihkan** mengosongkan meja (ESP32 tetap, bisa Ctrl+Z). Label bergaris putus-putus hanya untuk komponen yang tersambung, komponen sejenis digabung. Tata letak **bento grid** (panel kartu membulat). Komponen ditaruh dengan memilihnya di pustaka lalu klik meja (bayangan oranye mengikuti kursor; `Esc` batal) atau diseret, digeser dengan snap grid 0,5 cm, diputar, diduplikat, dihapus. Pin berwarna (merah daya 3V3/VIN, hitam GND, biru digital, kuning analog, abu-abu kaki pasif) membesar dan menampilkan tooltip saat di-hover. Kabel = `TubeGeometry` dari `CatmullRomCurve3` dengan sedikit kendur, ujung logam, warna otomatis, bisa diganti, ikut bergerak bersama komponen. Undo/redo, simpan otomatis ke localStorage, panel Koneksi (jalur listrik dalam bahasa mudah).
- **Komponen**: ESP32 DevKit V1 (30 pin, urutan pin seperti papan asli, LED biru di GPIO 2), **Breadboard** setengah ukuran (24 kolom a–j + 2 pasang jalur daya), LED (4 warna), Resistor (220/330/1k/10k dengan pita warna benar), Tombol, Buzzer (WebAudio, bisa dibisukan), Servo SG90 (lengan tanduk atau palang parkir), Ultrasonik HC-SR04, Potensiometer, Modul LDR, Driver motor L298N, Motor stepper 28BYJ-48.
- **Breadboard**: LED, resistor, tombol, buzzer, dan potensiometer yang ditaruh di atasnya langsung tertancap ke lubang terdekat (kaki pertama tepat di lubang) dan tersambung lewat jalur di bawahnya: lima lubang satu kolom (a–e / f–j) dan jalur + / − sepanjang papan. Arahkan kursor ke papan untuk melihat nama lubang, klik lubang untuk memulai/mengakhiri kabel. Menggeser papan ikut membawa komponen yang tertancap. Modul berpin rapat (ultrasonik, LDR, servo, stepper) tetap disambung dengan kabel.
- **Editor & runtime**: CodeMirror 6 (highlight, autocomplete API, tema terang/gelap), kode JavaScript gaya Arduino dengan `setup()`/`loop()`, berjalan di Web Worker dari Blob, jaringan diblokir, `delay()` tidak memblokir (transformasi otomatis ke async/await), watchdog 2 detik, pesan error ramah berbahasa Indonesia, Serial Monitor, contoh kode siap tempel, Jalankan/Jeda/Reset, kecepatan 0.5x–4x.
- **Mesin simulasi** (TypeScript murni, `src/features/simulation`): union-find untuk net, tombol menyatukan net secara dinamis, logika ESP32 3,3V (3V3, VIN 5V, GND, OUTPUT, PWM di semua pin keluaran, INPUT_PULLUP), ADC 12-bit 0–4095, GPIO 34–39 hanya INPUT, peringatan bila GPIO menerima 5V, hambatan sebagai tautan resistif (tegangan net lemah dihitung dengan rata-rata tertimbang Gauss-Seidel), deteksi korsleting, pin mengambang, polaritas terbalik, sensor tanpa daya, VCC/GND tertukar, GND tidak bersama, LED tanpa resistor (terbakar sampai Reset), servo tanpa sinyal.
- **Motor stepper 28BYJ-48 + driver ULN2003**: poros berputar langkah demi langkah dengan penunjuk oranye, LED A–D di driver menyala mengikuti kumparan; setiap perubahan pin dihitung (tidak ada langkah yang hilang walau program cepat). Template "Motor Stepper Bolak-balik".
- **Servo** menampilkan busur sudut 0–180° yang tumbuh mengikuti lengan + angka derajat.
- **Tampilan**: hitam-putih modern bergaya editorial (tema gelap hitam pekat, tema terang putih netral, tanpa krem): judul serif Instrument Serif, teks Inter, label teknis mono huruf besar berjarak lebar, satu aksen biru (#3d4bff), cincin tepi meja kerja dengan satu kilau monokrom yang beredar (berhenti bila pengguna memilih kurangi gerakan). Cahaya 3D netral bergaya ilustrasi isometrik: bagian atas paling terang, sisi kiri sedang, sisi kanan paling gelap, bergaris tepi tinta.
- **Gaya 3D ilustrasi**: kotak bersudut membulat (pinggiran bergradasi cahaya), header pin jantan, USB-C dan komponen SMD di ESP32, garis tepi gelap otomatis (satu shader bersama, mati di kualitas Rendah), animasi perakitan (komponen jatuh bergantian lalu kabel "tergambar"), label pil bertitik warna (“● LED”, “● BREADBOARD”) bergaris putus-putus yang menunjuk komponen; komponen yang dipilih membuka kartu penjelasan beserta pin ESP32-nya, termasuk sambungan lewat breadboard (tombol **Label**), gelombang ultrasonik, cincin bunyi buzzer, kamera otomatis membingkai rangkaian.
- **Suara**: efek suara disintesis WebAudio (tanpa berkas audio): komponen mendarat, kabel tersambung, hapus, jalankan/hentikan, error, misi selesai. Ikut tombol bisu.
- **Properti skenario** (kategori *Skenario*, menggantikan tab Dunia 3D), semuanya bergerak dengan fisika sederhana:
  - **Jalan & Mobil**: mobil mempercepat dan mengerem halus berdasarkan jarak henti (v² = 2·a·s), lampu rem menyala dan badan menunduk saat mengerem. Berhenti di depan palang servo yang belum terangkat ≥ 60°, atau di garis saat LED merah/kuning menyala; bila sudah terlalu dekat untuk berhenti aman saat kuning (zona dilema), mobil terus melaju.
  - **Palang parkir**: servo lengan "palang parkir" dipasang menyamping di tiang sehingga palang terangkat tegak (0° mendatar menutup jalan, 90° tegak), bergerak dengan kecepatan sudut tetap seperti servo asli.
  - **Arena Robot** (skala 1:5): robot penggerak diferensial yang motornya mengikuti keluaran L298N; sensor di hidungnya (3 sinar, ±15°) mengisi jarak HC-SR04 dalam cm nyata; tidak bisa menembus dinding/kotak.
  - **Kotak Penghalang** (diam atau maju-mundur) dan **Siang & Malam** (matahari/bulan tiap 24 detik mengisi semua LDR, cahaya seluruh adegan ikut meredup kebiruan saat malam).
  - HC-SR04 menggambar kerucut pancaran ±15° sepanjang jarak terukur (biru saat ada gema) dan angka jaraknya.
- **Template** (1 klik, LED dan resistor tertancap di breadboard): LED berkedip, Tombol LED, Lampu lalu lintas (+ mobil yang patuh lampu), Palang pintu otomatis (mobil mendekat → sensor di tepi jalan mendeteksi → palang terangkat → mobil lewat → palang turun setelah waktu tahan 2 detik), Robot penghindar (+ arena robot), Lampu pintar (+ siang & malam), Motor stepper.
- **Misi & gamifikasi**: 8 misi (Pemula/Menengah/Mahir) dengan langkah, cek otomatis dari keadaan simulasi, panel "Kenapa begitu?", poin, level, 7 lencana, streak harian. Onboarding 5 langkah (±60 detik).
- **UI**: shadcn/ui (Radix) + Tailwind, design tokens CSS, tema **gelap sebagai bawaan** dan tema terang putih, hitam-putih dengan aksen warna hanya untuk penanda, panel bisa diubah ukuran/disembunyikan, palet perintah `Ctrl+K`, dialog bantuan, Framer Motion dengan `prefers-reduced-motion`, responsif (desktop, tablet, mobile mode lihat-dan-jalankan), kualitas 3D Rendah/Sedang/Tinggi, fallback ramah tanpa WebGL.

## Shortcut

| Tombol | Aksi |
|---|---|
| `Ctrl+Enter` | Jalankan / hentikan |
| `Ctrl+P` | Jeda / lanjut |
| `Ctrl+Z` / `Ctrl+Shift+Z` (`Ctrl+Y`) | Urungkan / ulangi |
| `Delete` / `Backspace` | Hapus komponen/kabel terpilih |
| `R` | Putar komponen 90° |
| `Ctrl+D` | Duplikat komponen |
| `Esc` | Batal membuat kabel / batal memilih |
| `Ctrl+K` | Palet perintah |
| `?` | Bantuan |

## Struktur

```
src/
  features/
    simulation/   types, solver (union-find + tegangan), schema (Zod, versi 1), session,
                  runtime/ (transform acorn, core worker, controller + watchdog, error ramah), store, StatusPanel
    workbench/    parts/*.part.tsx (registry komponen + breadboard + properti skenario), kanvas 3D, PartNode, PinMarker, WireMesh,
                  store (undo/redo, autosave), templates, panel Pustaka/Properti/Koneksi
    editor/       CodeMirror, panel Kode, Serial, contoh kode
    missions/     data misi, pelacak observasi, poin/lencana/streak, onboarding
    ui/           komponen shadcn, shell (TopBar, StatusBar, palet perintah, bantuan, shortcut)
  i18n/           id.ts / en.ts (kunci useT()), en-ui.ts + domTranslate.ts (terjemahan Inggris seluruh tampilan)
e2e/run.mjs       verifikasi Playwright
```

## Menambah komponen baru

Buat satu file `src/features/workbench/parts/nama.part.tsx` yang `export default` sebuah `PartDef`:

- `type`, `name`, `category`, `description`, `keywords`
- `pins`: id, label, `role` (`power`/`gnd`/`digital`/`analog`/`passive`), penjelasan, posisi lokal (cm)
- `size`, `defaultProps`, `controls` (slider/select/press untuk panel Properti)
- Perilaku simulasi (semuanya opsional): `shorts` (sambungan internal), `links` (hambatan), `drivers` (sumber tegangan), `evaluate` (keadaan + diagnosis)
- `Model`: komponen React Three Fiber yang menerima `props`, `state`, `interact`

File dimuat otomatis lewat `import.meta.glob`; tidak perlu mendaftarkan di tempat lain. Tambahkan test di `solver.test.ts`.

## Menambah properti skenario

Properti skenario adalah komponen biasa tanpa pin dengan `category: 'prop'` (lihat `parts/road.part.tsx`, `box.part.tsx`, `sun.part.tsx`):

- Benda yang harus terbaca sensor ultrasonik memanggil `useObstacle(setengahPanjang, setengahLebar)` dari `parts/scene.tsx` dan memasang `ref`-nya pada grup yang bergerak.
- Untuk membaca keadaan rangkaian pakai `sceneLink.comps()` / `sceneLink.states()`; untuk mengisi nilai sensor pakai `writeInput(id, kunci, nilai)` (hanya menulis bila berubah).

## Terjemahan Inggris

Teks Indonesia tetap menjadi sumber. Saat bahasa = EN, `i18n/domTranslate.ts` mengganti setiap teks dan atribut (`title`, `aria-label`, `placeholder`) yang ada di kamus `i18n/en-ui.ts` (frasa utuh + pola berangka) dan mengembalikannya saat pindah ke ID. Kode program dan keluaran Serial dari program tidak diterjemahkan. Teks baru: tambahkan pasangannya ke `EN_TEXT` atau `EN_PATTERNS`.

## Keputusan default (dipilih tanpa bertanya)

- Kode siswa adalah **JavaScript** gaya Arduino (bukan C++). Jika siswa menulis `int`/`void`, pesan error menyarankan `let`/`function`.
- Papan: **ESP32 DevKit V1 30 pin** (murah dan mudah didapat). Satu proyek = satu ESP32. Pin di kode memakai nomor GPIO (`pinMode(2, OUTPUT)`), sama seperti Arduino IDE untuk ESP32.
- Proyek tersimpan versi Arduino lama (`iotlab.project.v1`) tidak dimuat lagi; aplikasi mulai dari template.
- Simulasi rangkaian memakai model sederhana, bukan SPICE: sumber kuat vs tarikan lewat hambatan. LED menyala jika beda tegangan ≥ tegangan maju warnanya; jika kedua sisinya langsung ke sumber kuat (tanpa resistor) → terbakar.
- `delay()` hanya boleh dipanggil di fungsi bernama (`function x(){}`), bukan fungsi panah — ada pesan ramah bila dilanggar.
- `while` tanpa `delay()` yang berjalan >2 detik dihentikan watchdog (desain sengaja, mengajarkan pola `loop()`).
- Driver L298N: baterai motor 12V disimulasikan, pin 12V boleh kosong; GND wajib disatukan dengan ESP32.
- Modul LDR: makin terang → nilai analogRead makin besar (sebagian modul asli kebalikannya).
- "Bloom" LED dibuat dengan sprite aditif (hemat), bukan post-processing.
- Breadboard memakai jarak lubang 0,45 cm (komponen di simulator sedikit diperbesar agar mudah diklik); modul berpin 2,54 mm tidak ditancapkan agar pinnya tidak terhubung pendek.
- Mobil di jalan berhenti untuk servo yang memakai lengan "palang parkir" (palang dianggap terbuka di atas 70°) atau untuk LED merah/kuning mana pun yang menyala.
- Proyek baru pertama kali dibuka = template LED Berkedip agar siswa langsung bisa menekan Jalankan.
- i18n: seluruh tampilan (antarmuka, misi, deskripsi komponen, diagnosis, pesan error) punya terjemahan Inggris; kode contoh dan komentar di dalamnya tetap Bahasa Indonesia.

## Keterbatasan yang jujur

- Bukan simulator listrik akurat: tidak ada arus/daya numerik, kapasitor, transistor, atau beban LED pada pembagi tegangan. Cukup untuk konsep SMP/SMA, bukan untuk desain sirkuit nyata.
- Bahasa pemrograman JavaScript, bukan C++ Arduino; kode tidak bisa langsung di-upload ke papan asli.
- `ultrasonicCm()` adalah fungsi bantu, bukan `pulseIn()` sungguhan; waktu `delay()`/`millis()` mengikuti jam browser (presisi ±beberapa ms).
- Fungsi panah/anonim tidak boleh memanggil `delay()`.
- Hanya satu ESP32; TX0/RX0 (GPIO 1/3) dipakai Serial dan ditolak di kode. Wi-Fi dan Bluetooth belum disimulasikan.
- Model 3D, gaya, dan isi dibuat sendiri (terinspirasi gaya buku panduan bergambar), bukan salinan aset situs lain.
- Mode mobile hanya untuk melihat dan menjalankan (pustaka komponen disembunyikan); seret-dan-lepas dari pustaka tidak bekerja di layar sentuh (pakai klik/tap).
- Terjemahan Inggris memakai kamus frasa: teks baru yang belum dimasukkan ke `en-ui.ts` tetap tampil dalam Bahasa Indonesia.
- Uji e2e memakai WebGL perangkat lunak (SwiftShader), sehingga performa nyata di GPU sekolah belum diukur di sini.
