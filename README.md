# IoTLab 3D

Platform belajar IoT 3D untuk siswa SMP/SMA (12–18 tahun). Siswa merangkai komponen dengan kabel di meja 3D, menulis kode gaya Arduino, menjalankan simulasi, lalu melihat hasilnya menggerakkan dunia 3D (palang parkir, robot, rumah pintar, lampu lalu lintas).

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

## Hosting di Vercel

1. Push repo ke GitHub, lalu di Vercel pilih **Add New → Project** dan impor repo ini.
2. Framework preset: **Vite** (terdeteksi otomatis). Build command `npm run build`, output directory `dist`.
3. Deploy. Tidak perlu variabel lingkungan atau server: semuanya statis. `.npmrc` sudah mengatur `legacy-peer-deps`.

## Fitur singkat

- **Meja kerja 3D isometrik**: kamera ortografis bergaya ilustrasi yang tidak bisa jungkir balik. Seret meja / `W A S D` / panah untuk menggeser, `Q` / `E` memutar 90°, gulir atau tombol `+ −` untuk zoom, semua bergerak halus; tombol bingkai otomatis dengan efek zoom masuk. Klik komponen di meja untuk zoom halus ke arahnya dan memunculkan toolbar Putar / Duplikat / Hapus; tombol **Bersihkan** mengosongkan meja (ESP32 tetap, bisa Ctrl+Z). Label bergaris putus-putus hanya untuk komponen yang tersambung, komponen sejenis digabung. Tata letak **bento grid** (panel kartu membulat). Komponen ditaruh dengan memilihnya di pustaka lalu klik meja (bayangan oranye mengikuti kursor; `Esc` batal) atau diseret, digeser dengan snap grid 0,5 cm, diputar, diduplikat, dihapus. Pin berwarna (merah daya 3V3/VIN, hitam GND, biru digital, kuning analog, abu-abu kaki pasif) membesar dan menampilkan tooltip saat di-hover. Kabel = `TubeGeometry` dari `CatmullRomCurve3` dengan sedikit kendur, ujung logam, warna otomatis, bisa diganti, ikut bergerak bersama komponen. Undo/redo, simpan otomatis ke localStorage, panel Koneksi (jalur listrik dalam bahasa mudah).
- **10 komponen**: ESP32 DevKit V1 (30 pin, urutan pin seperti papan asli, LED biru di GPIO 2), LED (4 warna), Resistor (220/330/1k/10k dengan pita warna benar), Tombol, Buzzer (WebAudio, bisa dibisukan), Servo SG90, Ultrasonik HC-SR04, Potensiometer, Modul LDR, Driver motor L298N.
- **Editor & runtime**: CodeMirror 6 (highlight, autocomplete API, tema terang/gelap), kode JavaScript gaya Arduino dengan `setup()`/`loop()`, berjalan di Web Worker dari Blob, jaringan diblokir, `delay()` tidak memblokir (transformasi otomatis ke async/await), watchdog 2 detik, pesan error ramah berbahasa Indonesia, Serial Monitor, contoh kode siap tempel, Jalankan/Jeda/Reset, kecepatan 0.5x–4x.
- **Mesin simulasi** (TypeScript murni, `src/features/simulation`): union-find untuk net, tombol menyatukan net secara dinamis, logika ESP32 3,3V (3V3, VIN 5V, GND, OUTPUT, PWM di semua pin keluaran, INPUT_PULLUP), ADC 12-bit 0–4095, GPIO 34–39 hanya INPUT, peringatan bila GPIO menerima 5V, hambatan sebagai tautan resistif (tegangan net lemah dihitung dengan rata-rata tertimbang Gauss-Seidel), deteksi korsleting, pin mengambang, polaritas terbalik, sensor tanpa daya, VCC/GND tertukar, GND tidak bersama, LED tanpa resistor (terbakar sampai Reset), servo tanpa sinyal.
- **Motor stepper 28BYJ-48 + driver ULN2003**: poros berputar langkah demi langkah dengan penunjuk oranye, LED A–D di driver menyala mengikuti kumparan; setiap perubahan pin dihitung (tidak ada langkah yang hilang walau program cepat). Template "Motor Stepper Bolak-balik".
- **Servo** menampilkan busur sudut 0–180° yang tumbuh mengikuti lengan + angka derajat.
- **Dunia 3D isometrik**: kamera sama seperti meja kerja (seret/WASD, Q/E, zoom), bangunan bersudut membulat, pohon halus (bukan low-poly).
- **Tampilan**: tema hitam, huruf Lexend (dirancang agar mudah dibaca), cincin cahaya "kabel pelangi" berputar di sekeliling meja kerja (berhenti bila pengguna memilih kurangi gerakan).
- **Gaya 3D ilustrasi**: kotak bersudut membulat (pinggiran bergradasi cahaya), header pin jantan, USB-C dan komponen SMD di ESP32, garis tepi gelap otomatis (satu shader bersama, mati di kualitas Rendah), animasi perakitan (komponen jatuh bergantian lalu kabel "tergambar"), kartu label bergaris putus-putus yang menunjuk komponen dan pin ESP32-nya (tombol **Label**), gelombang ultrasonik, cincin bunyi buzzer, kamera otomatis membingkai rangkaian.
- **Suara**: efek suara disintesis WebAudio (tanpa berkas audio): komponen mendarat, kabel tersambung, hapus, jalankan/hentikan, error, misi selesai. Ikut tombol bisu.
- **Dunia 3D**: Palang parkir, Mobil robot (gerak diferensial, tabrakan, sinar sensor), Rumah pintar (siang↔malam mengisi LDR, lampu ruangan ikut LED + PWM, bayangan), Lampu lalu lintas. Tombol reset skenario, screenshot PNG, ganti kamera.
- **Template** (1 klik): LED berkedip, Tombol LED, Lampu lalu lintas, Palang pintu otomatis, Robot penghindar, Lampu pintar.
- **Misi & gamifikasi**: 8 misi (Pemula/Menengah/Mahir) dengan langkah, cek otomatis dari keadaan simulasi, panel "Kenapa begitu?", poin, level, 7 lencana, streak harian. Onboarding 5 langkah (±60 detik).
- **UI**: shadcn/ui (Radix) + Tailwind, design tokens CSS, tema **gelap modern sebagai bawaan**, tema terang krem-oranye bergaya buku panduan, satu warna aksen (oranye), panel bisa diubah ukuran/disembunyikan, palet perintah `Ctrl+K`, dialog bantuan, Framer Motion dengan `prefers-reduced-motion`, responsif (desktop, tablet, mobile mode lihat-dan-jalankan), kualitas 3D Rendah/Sedang/Tinggi, fallback ramah tanpa WebGL.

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
    workbench/    parts/*.part.tsx (registry komponen), kanvas 3D, PartNode, PinMarker, WireMesh,
                  store (undo/redo, autosave), templates, panel Pustaka/Properti/Koneksi
    editor/       CodeMirror, panel Kode, Serial, contoh kode
    worlds/       GateWorld, RobotWorld, HomeWorld, TrafficWorld, WorldView
    missions/     data misi, pelacak observasi, poin/lencana/streak, onboarding
    ui/           komponen shadcn, shell (TopBar, StatusBar, palet perintah, bantuan, shortcut)
  i18n/           id.ts (utama), en.ts (sebagian), useT()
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

## Menambah skenario Dunia 3D

1. Buat `src/features/worlds/NamaWorld.tsx`. Pakai `useWorldLink()` untuk membaca keadaan komponen (`first('servo')`, `ledByColor('red')`, `states`) dan `useSensorWriter()` untuk mengisi nilai sensor (mis. `write(dt, us.id, 'distance', cm)`).
2. Tambahkan id ke `WorldId` (`simulation/types.ts`) dan ke enum di `simulation/schema.ts`.
3. Daftarkan di `WORLDS` dan `WorldScene` pada `worlds/WorldView.tsx`.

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
- Dunia 3D memetakan komponen pertama dari jenisnya (servo pertama, ultrasonik pertama, LED berdasarkan warna/urutan).
- Proyek baru pertama kali dibuka = template LED Berkedip agar siswa langsung bisa menekan Jalankan.
- i18n: teks antarmuka utama memakai `useT()`; materi pelajaran (misi, deskripsi komponen, diagnosis) masih Bahasa Indonesia saja.

## Keterbatasan yang jujur

- Bukan simulator listrik akurat: tidak ada arus/daya numerik, kapasitor, transistor, atau beban LED pada pembagi tegangan. Cukup untuk konsep SMP/SMA, bukan untuk desain sirkuit nyata.
- Bahasa pemrograman JavaScript, bukan C++ Arduino; kode tidak bisa langsung di-upload ke papan asli.
- `ultrasonicCm()` adalah fungsi bantu, bukan `pulseIn()` sungguhan; waktu `delay()`/`millis()` mengikuti jam browser (presisi ±beberapa ms).
- Fungsi panah/anonim tidak boleh memanggil `delay()`.
- Hanya satu ESP32; TX0/RX0 (GPIO 1/3) dipakai Serial dan ditolak di kode. Wi-Fi dan Bluetooth belum disimulasikan.
- Model 3D, gaya, dan isi dibuat sendiri (terinspirasi gaya buku panduan bergambar), bukan salinan aset situs lain.
- Mode mobile hanya untuk melihat dan menjalankan (pustaka komponen disembunyikan); seret-dan-lepas dari pustaka tidak bekerja di layar sentuh (pakai klik/tap).
- Terjemahan Inggris baru mencakup antarmuka utama.
- Uji e2e memakai WebGL perangkat lunak (SwiftShader), sehingga performa nyata di GPU sekolah belum diukur di sini.
