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
| `npm test` | Vitest: solver, runtime, 6 template, fisika robot, keamanan (47 test) |
| `npm run build` | typecheck + `dist/` (build biasa) + `dist-single/index.html` (satu file mandiri) |
| `npm run e2e` | Playwright headless pada `dist-single/index.html` (16 skenario: 6 template, watchdog, error, LED terbakar, misi 1, undo/autosave, tata letak 1280/768/390 terang/gelap; screenshot di `e2e/screenshots/`). Butuh `npx playwright install chromium` sekali |

`dist-single/index.html` bisa dibuka langsung dari disk (dobel-klik) atau dibagikan sebagai satu berkas.

## Fitur singkat

- **Meja kerja 3D**: orbit/zoom/geser (mouse, trackpad, sentuh), komponen bisa ditaruh (klik atau seret), digeser dengan snap grid 0,5 cm, diputar, diduplikat, dihapus. Pin berwarna (merah 5V, hitam GND, biru digital, kuning analog, abu-abu kaki pasif) membesar dan menampilkan tooltip saat di-hover. Kabel = `TubeGeometry` dari `CatmullRomCurve3` dengan sedikit kendur, ujung logam, warna otomatis, bisa diganti, ikut bergerak bersama komponen. Undo/redo, simpan otomatis ke localStorage, panel Koneksi (jalur listrik dalam bahasa mudah).
- **10 komponen**: Arduino Uno, LED (4 warna), Resistor (220/330/1k/10k dengan pita warna benar), Tombol, Buzzer (WebAudio, bisa dibisukan), Servo SG90, Ultrasonik HC-SR04, Potensiometer, Modul LDR, Driver motor L298N.
- **Editor & runtime**: CodeMirror 6 (highlight, autocomplete API, tema terang/gelap), kode JavaScript gaya Arduino dengan `setup()`/`loop()`, berjalan di Web Worker dari Blob, jaringan diblokir, `delay()` tidak memblokir (transformasi otomatis ke async/await), watchdog 2 detik, pesan error ramah berbahasa Indonesia, Serial Monitor, contoh kode siap tempel, Jalankan/Jeda/Reset, kecepatan 0.5x–4x.
- **Mesin simulasi** (TypeScript murni, `src/features/simulation`): union-find untuk net, tombol menyatukan net secara dinamis, sumber 5V/GND/OUTPUT/PWM/INPUT_PULLUP, hambatan sebagai tautan resistif (tegangan net lemah dihitung dengan rata-rata tertimbang Gauss-Seidel), deteksi korsleting, pin mengambang, polaritas terbalik, sensor tanpa daya, VCC/GND tertukar, GND tidak bersama, LED tanpa resistor (terbakar sampai Reset), servo tanpa sinyal.
- **Dunia 3D**: Palang parkir, Mobil robot (gerak diferensial, tabrakan, sinar sensor), Rumah pintar (siang↔malam mengisi LDR, lampu ruangan ikut LED + PWM, bayangan), Lampu lalu lintas. Tombol reset skenario, screenshot PNG, ganti kamera.
- **Template** (1 klik): LED berkedip, Tombol LED, Lampu lalu lintas, Palang pintu otomatis, Robot penghindar, Lampu pintar.
- **Misi & gamifikasi**: 8 misi (Pemula/Menengah/Mahir) dengan langkah, cek otomatis dari keadaan simulasi, panel "Kenapa begitu?", poin, level, 7 lencana, streak harian. Onboarding 5 langkah (±60 detik).
- **UI**: shadcn/ui (Radix) + Tailwind, design tokens CSS untuk tema terang/gelap, satu warna aksen (indigo), panel bisa diubah ukuran/disembunyikan, palet perintah `Ctrl+K`, dialog bantuan, Framer Motion dengan `prefers-reduced-motion`, responsif (desktop, tablet, mobile mode lihat-dan-jalankan), kualitas 3D Rendah/Sedang/Tinggi, fallback ramah tanpa WebGL.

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
- Satu proyek = satu Arduino (menambah Arduino kedua ditolak dengan pesan).
- Simulasi rangkaian memakai model sederhana, bukan SPICE: sumber kuat vs tarikan lewat hambatan. LED menyala jika beda tegangan ≥ tegangan maju warnanya; jika kedua sisinya langsung ke sumber kuat (tanpa resistor) → terbakar.
- `delay()` hanya boleh dipanggil di fungsi bernama (`function x(){}`), bukan fungsi panah — ada pesan ramah bila dilanggar.
- `while` tanpa `delay()` yang berjalan >2 detik dihentikan watchdog (desain sengaja, mengajarkan pola `loop()`).
- Driver L298N: baterai motor 12V disimulasikan, pin 12V boleh kosong; GND wajib disatukan dengan Arduino.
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
- Hanya satu Arduino; pin D0/D1 (Serial) tidak disediakan sebagai pin header.
- Mode mobile hanya untuk melihat dan menjalankan (pustaka komponen disembunyikan); seret-dan-lepas dari pustaka tidak bekerja di layar sentuh (pakai klik/tap).
- Terjemahan Inggris baru mencakup antarmuka utama.
- Uji e2e memakai WebGL perangkat lunak (SwiftShader), sehingga performa nyata di GPU sekolah belum diukur di sini.
