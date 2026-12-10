import type { Project } from '@/features/simulation/types';
import { cloneProject, templates } from '@/features/workbench/templates';
import type { Observations } from './observe';

export type Level = 'Pemula' | 'Menengah' | 'Mahir';

export interface Mission {
  id: string;
  level: Level;
  title: string;
  goal: string;
  steps: string[];
  why: string[];
  points: number;
  starter?: () => Project;
  check(o: Observations): boolean;
}

const tpl = (id: string) => cloneProject(templates.find((t) => t.id === id)!.project);

function starterLed(): Project {
  const p = tpl('blink');
  return {
    ...p,
    name: 'Misi 1: LED pertama',
    wires: [],
    code: `function setup() {
  pinMode(2, OUTPUT);
}

function loop() {
  digitalWrite(2, HIGH); // nyalakan LED
}
`,
  };
}

function starterBlink(): Project {
  const p = tpl('blink');
  return { ...p, name: 'Misi 2: LED berkedip', code: starterLed().code };
}

function starterPot(): Project {
  const p = tpl('blink');
  return {
    ...p,
    name: 'Misi 6: Baca potensiometer',
    components: [p.components[0], { id: 'pot1', type: 'potentiometer', x: -4, z: 7, rot: 0, props: { pct: 50 } }],
    wires: [],
    code: `function setup() {
  Serial.begin(115200);
}

function loop() {
  // Baca GPIO 34 lalu tampilkan di Serial
}
`,
  };
}

export const missions: Mission[] = [
  {
    id: 'm1-led',
    level: 'Pemula',
    title: 'Nyalakan LED pertamamu',
    goal: 'Sambungkan LED dan resistor ke ESP32 hingga LED menyala.',
    steps: [
      'Klik "Mulai misi" — resistor dan LED sudah tertancap di breadboard.',
      'Klik pin D2 ESP32 (bola biru), lalu klik lubang a3 di breadboard (satu kolom dengan kaki kiri resistor).',
      'Klik lubang a9 (satu kolom dengan kaki pendek LED, Katoda −), lalu klik pin GND ESP32 (bola hitam).',
      'Tekan tombol Jalankan.',
    ],
    why: [
      'Listrik butuh jalan yang tertutup (rangkaian tertutup): dari GPIO 2, lewat resistor dan LED, lalu kembali ke GND.',
      'Lima lubang dalam satu kolom breadboard (a–e) tersambung di bawahnya. Begitulah kaki resistor dan LED saling tersambung tanpa kabel.',
      'Resistor menghambat arus agar LED tidak kebanjiran listrik. Tanpa resistor, LED bisa terbakar!',
      'digitalWrite(2, HIGH) membuat GPIO 2 bertegangan 3,3V. Itulah "dorongan" yang membuat arus mengalir.',
    ],
    points: 100,
    starter: starterLed,
    check: (o) => o.litColors.length > 0 && !o.burnedAny,
  },
  {
    id: 'm2-blink',
    level: 'Pemula',
    title: 'Bikin LED berkedip',
    goal: 'Ubah kode agar LED menyala dan mati bergantian.',
    steps: [
      'Di tab Kode, setelah digitalWrite(2, HIGH) tambahkan delay(500);',
      'Tambahkan digitalWrite(2, LOW); lalu delay(500); lagi.',
      'Jalankan dan lihat LED berkedip. Coba ubah angkanya!',
    ],
    why: [
      'loop() diulang terus-menerus sangat cepat. delay(500) membuat ESP32 menunggu setengah detik.',
      'Dengan pola NYALA → tunggu → MATI → tunggu, mata kita melihat LED berkedip.',
      'Angka di delay() memakai milidetik: 1000 = 1 detik.',
    ],
    points: 100,
    starter: starterBlink,
    check: (o) => o.ledToggles >= 4 && !o.burnedAny,
  },
  {
    id: 'm3-button',
    level: 'Pemula',
    title: 'Tombol ajaib',
    goal: 'LED menyala hanya saat tombol ditekan.',
    steps: [
      'Muat template "Tombol Menyalakan LED" atau rangkai sendiri: tombol antara D4 dan GND.',
      'Di setup(): pinMode(4, INPUT_PULLUP);',
      'Di loop(): jika digitalRead(4) == LOW, nyalakan LED; selain itu matikan.',
      'Jalankan, lalu tahan tombol biru di meja (atau tombol "Tekan" di Properti).',
    ],
    why: [
      'INPUT_PULLUP menyambungkan pin ke 3,3V lewat resistor di dalam ESP32, jadi saat tombol dilepas pin membaca HIGH.',
      'Saat ditekan, tombol menyambungkan pin langsung ke GND sehingga terbaca LOW.',
      'Tanpa pull-up atau pull-down, pin "mengambang" dan nilainya acak.',
    ],
    points: 150,
    starter: () => ({ ...tpl('button'), code: tpl('button').code }),
    check: (o) => o.pressedLit && o.releasedDark,
  },
  {
    id: 'm4-traffic',
    level: 'Menengah',
    title: 'Lampu lalu lintas',
    goal: 'Nyalakan merah, hijau, dan kuning bergantian — satu per satu.',
    steps: [
      'Pakai tiga LED (merah, kuning, hijau), masing-masing dengan resistor ke pin berbeda.',
      'Buat fungsi nyala(pin, lama) yang mematikan semua LED lalu menyalakan satu.',
      'Di loop(): merah 3 detik, hijau 3 detik, kuning 1 detik.',
      'Lihat mobil di jalan: berhenti di garis saat merah/kuning, jalan saat hijau.',
    ],
    why: [
      'Fungsi buatan sendiri membuat kode lebih pendek dan mudah dibaca.',
      'Urutan lampu adalah contoh "state machine": sistem berpindah dari satu keadaan ke keadaan berikutnya.',
    ],
    points: 200,
    starter: () => ({ ...tpl('traffic'), code: `const MERAH = 25;
const KUNING = 26;
const HIJAU = 27;

function setup() {
  pinMode(MERAH, OUTPUT);
  pinMode(KUNING, OUTPUT);
  pinMode(HIJAU, OUTPUT);
}

function loop() {
  // Tulis urutan lampu di sini
}
` }),
    check: (o) => ['red', 'yellow', 'green'].every((c) => o.litColors.includes(c)) && o.colorOrder.length >= 3,
  },
  {
    id: 'm5-pwm',
    level: 'Menengah',
    title: 'LED redup-terang (PWM)',
    goal: 'Buat LED menyala setengah terang dengan analogWrite.',
    steps: [
      'Sambungkan LED + resistor ke pin keluaran mana saja (misal D23).',
      'Pakai analogWrite(23, 60); — nilai 0 sampai 255.',
      'Tantangan: buat LED perlahan terang lalu redup dengan perulangan for.',
    ],
    why: [
      'Pin digital hanya bisa 0V atau 3,3V. PWM menyalakan-mematikan pin sangat cepat (ratusan kali per detik).',
      'Semakin lama "nyala" dibanding "mati", LED tampak semakin terang. analogWrite(pin, 127) ≈ setengah terang.',
    ],
    points: 150,
    check: (o) => o.pwmSeen,
  },
  {
    id: 'm6-pot',
    level: 'Menengah',
    title: 'Baca potensiometer',
    goal: 'Tampilkan nilai knob (0–4095) di Serial Monitor.',
    steps: [
      'Sambungkan VCC potensiometer ke 3V3, GND ke GND, dan kaki tengah (Sinyal) ke D34.',
      'Di loop(): let nilai = analogRead(34); Serial.println(nilai); delay(200);',
      'Jalankan, buka tab Serial, lalu geser knob di Properti.',
    ],
    why: [
      'Potensiometer membagi tegangan 3,3V. Knob menentukan berapa bagian yang sampai ke kaki tengah.',
      'analogRead mengubah tegangan 0–3,3V menjadi angka 0–4095 (ADC 12-bit).',
      'Kalau VCC atau GND lupa disambung, tidak ada tegangan yang bisa dibagi — nilainya acak.',
    ],
    points: 200,
    starter: starterPot,
    check: (o) => o.analogSensorOk && o.serialNumbers >= 3,
  },
  {
    id: 'm7-gate',
    level: 'Mahir',
    title: 'Palang pintu otomatis',
    goal: 'Palang terbuka (90°) saat mobil dekat dan tertutup (0°) saat jauh.',
    steps: [
      'Muat template "Palang Pintu Otomatis" atau rangkai sendiri: ultrasonik (Trig D5, Echo D18), servo (sinyal D13).',
      'Tekan Jalankan, lalu tunggu mobil datang di jalan.',
      'Amati: mobil mendekat, pancaran sensor mengenai mobil (biru), palang terangkat, mobil melambat lalu lewat, dan palang turun 2 detik setelah mobil tak terdeteksi.',
      'Coba ubah TAHAN menjadi 300: palang turun terlalu cepat dan hampir mengenai mobil. Itulah gunanya waktu tahan.',
    ],
    why: [
      'Sensor ultrasonik mengirim bunyi yang tak terdengar lalu mengukur waktu pantulannya. Jarak = waktu × kecepatan suara ÷ 2.',
      'Servo menerima sinyal pulsa yang menentukan sudutnya, jadi kita cukup menulis servo.write(90).',
      'Ini contoh sistem otomatis: sensor (masukan) → keputusan di kode (if) → aktuator (keluaran).',
    ],
    points: 300,
    starter: () => tpl('gate'),
    check: (o) => o.ultrasonicOk && o.servoMin <= 10 && o.servoMax >= 80,
  },
  {
    id: 'm8-robot',
    level: 'Mahir',
    title: 'Robot penghindar halangan',
    goal: 'Robot maju, lalu mundur/berbelok saat ada halangan.',
    steps: [
      'Muat template "Mobil Robot Penghindar".',
      'Tekan Jalankan: robot di arena mulai berjalan dan menghindari dinding serta kotak.',
      'Ubah jarak aman (angka 25) atau lama belok, lihat pengaruhnya.',
    ],
    why: [
      'Driver motor L298N memperkuat sinyal kecil ESP32 agar bisa memutar motor yang butuh arus besar.',
      'IN1/IN2 menentukan arah motor kiri, IN3/IN4 motor kanan. Kalau kedua motor berlawanan arah, robot berputar di tempat.',
      'GND ESP32 dan driver harus disatukan agar keduanya punya acuan 0V yang sama.',
    ],
    points: 300,
    starter: () => tpl('robot'),
    check: (o) => o.ultrasonicOk && o.motorForward && o.motorTurnOrBack,
  },
];
