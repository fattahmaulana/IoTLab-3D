import type { PlacedComponent, Project, Props, Wire } from '@/features/simulation/types';
import { PITCH } from './parts/breadboard.part';
import { autoWireColor } from './wireColor';

export interface Template {
  id: string;
  title: string;
  level: 'Pemula' | 'Menengah' | 'Mahir';
  description: string;
  project: Project;
}

const c = (id: string, type: string, x: number, z: number, rot = 0, props: Props = {}): PlacedComponent => ({ id, type, x, z, rot, props });

function build(name: string, components: PlacedComponent[], links: [string, string][], code: string): Project {
  const wires: Wire[] = links.map(([from, to], i) => ({ id: `w${i + 1}`, from, to, color: autoWireColor(components, from, to, i) }));
  return { version: 1, name, components, wires, code: code.trim() + '\n' };
}

/** Breadboard di atas ESP32 (lubang kolom 1–24, baris a–j). */
const BB = { x: 0, z: -7.5 };
const BB_ROW: Record<string, number> = { a: -5, b: -4, c: -3, d: -2, e: -1, f: 1, g: 2, h: 3, i: 4, j: 5 };
/** Titik meja sebuah lubang breadboard, mis. hole(3, 'b'). */
const hole = (col: number, row: string): [number, number] => [BB.x + (col - 12.5) * PITCH, BB.z + BB_ROW[row] * PITCH];
const board = () => c('bb', 'breadboard', BB.x, BB.z);

/**
 * LED + resistor 220 Ω tertancap di breadboard mulai kolom `col` (memakai 7 kolom):
 * GPIO → a{col} → resistor (b{col}–b{col+4}) → anoda LED (d{col+4}) · katoda (d{col+6}) → a{col+6} → GND.
 */
const ledPair = (n: string, pin: string, color: string, col: number, gnd = 'esp:GND') => {
  const [rx, rz] = hole(col + 2, 'b');
  const [lx, lz] = hole(col + 5, 'd');
  return {
    comps: [c(`r${n}`, 'resistor', rx, rz, 0, { ohms: 220 }), c(`led${n}`, 'led', lx, lz, 2, { color })],
    links: [[`esp:${pin}`, `bb:a${col}`], [`bb:a${col + 6}`, gnd]] as [string, string][],
  };
};

const blink = ledPair('1', 'G2', 'red', 3);
const btnLed = ledPair('1', 'G2', 'green', 3);
const tl = [ledPair('M', 'G25', 'red', 1), ledPair('K', 'G26', 'yellow', 9), ledPair('H', 'G27', 'green', 17)];
const gateLeds = [ledPair('M', 'G25', 'red', 3), ledPair('H', 'G26', 'green', 13)];
const lamp = ledPair('1', 'G23', 'yellow', 3);

export const EMPTY_CODE = `
function setup() {
  // Kode di sini berjalan sekali saat mulai
}

function loop() {
  // Kode di sini diulang terus-menerus
}
`;

export const templates: Template[] = [
  {
    id: 'blink',
    title: 'LED Berkedip',
    level: 'Pemula',
    description: 'Program "Halo Dunia" elektronika: LED menyala dan mati setiap 1 detik.',
    project: build('LED Berkedip', [c('esp', 'esp32', 0, 0), board(), ...blink.comps], blink.links, `
// LED berkedip setiap 1 detik
const LED = 2; // GPIO 2: LED luar + LED biru di papan

function setup() {
  pinMode(LED, OUTPUT);   // GPIO 2 sebagai keluaran
}

function loop() {
  digitalWrite(LED, HIGH); // nyalakan
  delay(1000);             // tunggu 1 detik
  digitalWrite(LED, LOW);  // matikan
  delay(1000);
}
`),
  },
  {
    id: 'button',
    title: 'Tombol Menyalakan LED',
    level: 'Pemula',
    description: 'Tekan tombol, LED menyala. Memakai INPUT_PULLUP sehingga tidak perlu resistor tambahan untuk tombol.',
    project: build('Tombol LED', [c('esp', 'esp32', 0, 0), board(), c('btn1', 'button', hole(14, 'g')[0] + 0.75, hole(14, 'g')[1]), ...btnLed.comps], [
      ['esp:G4', 'bb:j17'], ['bb:j14', 'esp:GND'], ...btnLed.links,
    ], `
// Tombol di GPIO 4, LED di GPIO 2
const TOMBOL = 4;
const LED = 2;

function setup() {
  pinMode(TOMBOL, INPUT_PULLUP); // tidak ditekan = HIGH, ditekan = LOW
  pinMode(LED, OUTPUT);
}

function loop() {
  if (digitalRead(TOMBOL) == LOW) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(10);
}
`),
  },
  {
    id: 'traffic',
    title: 'Lampu Lalu Lintas',
    level: 'Menengah',
    description: 'Tiga LED bergantian: merah, hijau, kuning — seperti di perempatan jalan.',
    project: build('Lampu Lalu Lintas', [c('esp', 'esp32', 0, 0), board(), ...tl.flatMap((x) => x.comps), c('road1', 'road', 0, 7, 0, { mode: 'lampu' })], tl.flatMap((x) => x.links), `
const MERAH = 25;
const KUNING = 26;
const HIJAU = 27;

function setup() {
  pinMode(MERAH, OUTPUT);
  pinMode(KUNING, OUTPUT);
  pinMode(HIJAU, OUTPUT);
  Serial.begin(115200);
}

function nyala(pin, lama) {
  digitalWrite(MERAH, LOW);
  digitalWrite(KUNING, LOW);
  digitalWrite(HIJAU, LOW);
  digitalWrite(pin, HIGH);
  delay(lama);
}

function loop() {
  Serial.println("Merah: berhenti");
  nyala(MERAH, 3000);
  Serial.println("Hijau: jalan");
  nyala(HIJAU, 3000);
  Serial.println("Kuning: hati-hati");
  nyala(KUNING, 1000);
}
`),
  },
  {
    id: 'gate',
    title: 'Palang Pintu Otomatis',
    level: 'Mahir',
    description: 'Mobil mendekat → sensor ultrasonik mendeteksinya → servo mengangkat palang dan lampu hijau menyala → palang turun setelah mobil lewat.',
    project: build('Palang Pintu Otomatis', [
      c('esp', 'esp32', 0, 0), board(), c('road1', 'road', 2, 9, 0, { mode: 'palang' }),
      // Sensor di tepi jalan ±4 cm sebelum palang, menghadap jalan: mobil terdeteksi saat mendekat.
      // Tiang palang tepat di sisi jalan; palangnya melintang menutup jalan saat 0°.
      c('us1', 'ultrasonic', -0.5, 5.4, 2, { distance: 150 }), c('sv1', 'servo', 4.25, 6.5, 1, { arm: 'palang' }),
      ...gateLeds.flatMap((x) => x.comps),
    ], [
      ['us1:VCC', 'esp:VIN'], ['us1:GND', 'esp:GND'], ['us1:TRIG', 'esp:G5'], ['us1:ECHO', 'esp:G18'],
      ['sv1:VCC', 'esp:VIN'], ['sv1:GND', 'esp:GND2'], ['sv1:SIG', 'esp:G13'],
      ...gateLeds.flatMap((x) => x.links),
    ], `
// Palang parkir otomatis
// Sensor di tepi jalan (sebelum palang) mendeteksi mobil yang MENDEKAT,
// palang terangkat lebih dulu, lalu tetap terbuka sampai mobil benar-benar lewat.
const TRIG = 5;
const ECHO = 18;
const MERAH = 25;
const HIJAU = 26;
const BATAS = 30;     // cm: ada mobil di depan sensor
const TAHAN = 2000;   // ms: tunggu mobil lewat sebelum palang turun
let palang = new Servo();
let terakhirAda = -TAHAN;

function setup() {
  pinMode(MERAH, OUTPUT);
  pinMode(HIJAU, OUTPUT);
  palang.attach(13);
  tutup();
  Serial.begin(115200);
}

function buka() {
  palang.write(90);          // palang tegak
  digitalWrite(HIJAU, HIGH);
  digitalWrite(MERAH, LOW);
}

function tutup() {
  palang.write(0);           // palang mendatar menutup jalan
  digitalWrite(HIJAU, LOW);
  digitalWrite(MERAH, HIGH);
}

function loop() {
  let jarak = ultrasonicCm(TRIG, ECHO);
  if (jarak > 0 && jarak < BATAS) {
    if (millis() - terakhirAda > TAHAN) Serial.println("Mobil datang (" + jarak + " cm): buka palang");
    terakhirAda = millis();
    buka();
  } else if (millis() - terakhirAda > TAHAN) {
    tutup();                 // sudah 2 detik tanpa mobil: aman ditutup
  }
  delay(100);
}
`),
  },
  {
    id: 'robot',
    title: 'Mobil Robot Penghindar',
    level: 'Mahir',
    description: 'Robot di arena maju terus; jika sensor melihat halangan < 25 cm, ia mundur lalu belok. Motor mengikuti driver L298N.',
    project: build('Robot Penghindar', [
      c('esp', 'esp32', 0, 0), c('us1', 'ultrasonic', -2, -7, 0, { distance: 150 }), c('drv', 'l298n', 2, 8.5, 2),
      // Robot mobil miniatur di arena: motornya mengikuti L298N, sensornya mengisi jarak HC-SR04.
      c('arena1', 'arena', 20, 1),
    ], [
      ['us1:VCC', 'esp:VIN'], ['us1:GND', 'esp:GND'], ['us1:TRIG', 'esp:G5'], ['us1:ECHO', 'esp:G18'],
      ['drv:GND', 'esp:GND2'], ['drv:IN1', 'esp:G27'], ['drv:IN2', 'esp:G26'], ['drv:IN3', 'esp:G25'], ['drv:IN4', 'esp:G33'],
    ], `
// Robot penghindar halangan
const TRIG = 5;
const ECHO = 18;
const IN1 = 27, IN2 = 26, IN3 = 25, IN4 = 33;

function setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  Serial.begin(115200);
}

function motor(kiriMaju, kiriMundur, kananMaju, kananMundur) {
  digitalWrite(IN1, kiriMaju);
  digitalWrite(IN2, kiriMundur);
  digitalWrite(IN3, kananMaju);
  digitalWrite(IN4, kananMundur);
}

function loop() {
  let jarak = ultrasonicCm(TRIG, ECHO);
  if (jarak > 0 && jarak < 25) {
    Serial.println("Halangan " + jarak + " cm! Menghindar...");
    motor(LOW, HIGH, LOW, HIGH); // mundur
    delay(400);
    motor(HIGH, LOW, LOW, HIGH); // belok kanan
    delay(450);
  } else {
    motor(HIGH, LOW, HIGH, LOW); // maju
  }
  delay(50);
}
`),
  },
  {
    id: 'smartlamp',
    title: 'Lampu Pintar Otomatis',
    level: 'Menengah',
    description: 'Makin gelap di luar, makin terang lampunya. Memakai sensor cahaya dan PWM.',
    project: build('Lampu Pintar', [c('esp', 'esp32', 0, 0), board(), c('ldr1', 'ldr', -5, 7), c('sun1', 'sun', -9.5, 7), ...lamp.comps], [
      ['ldr1:VCC', 'esp:3V3'], ['ldr1:GND', 'esp:GND2'], ['ldr1:AO', 'esp:G34'], ...lamp.links,
    ], `
// Lampu pintar: redup saat siang, terang saat malam
const LAMPU = 23; // semua pin keluaran ESP32 bisa PWM

function setup() {
  pinMode(LAMPU, OUTPUT);
  Serial.begin(115200);
}

function loop() {
  let cahaya = analogRead(34);               // 0 (gelap) .. 4095 (terang)
  let terang = map(cahaya, 0, 4095, 255, 0); // dibalik: gelap -> lampu terang
  analogWrite(LAMPU, terang);
  Serial.println("Cahaya: " + cahaya + "  Lampu: " + terang);
  delay(200);
}
`),
  },
  {
    id: 'stepper',
    title: 'Motor Stepper Bolak-balik',
    level: 'Menengah',
    description: 'Putar motor stepper 90° lalu kembali, langkah demi langkah. Lihat LED A–D di driver menyala bergantian.',
    project: build('Motor Stepper', [c('esp', 'esp32', 0, 0), c('st1', 'stepper', 6.8, 0.5)], [
      ['st1:IN1', 'esp:G19'], ['st1:IN2', 'esp:G18'], ['st1:IN3', 'esp:G5'], ['st1:IN4', 'esp:G17'],
      ['st1:GND', 'esp:GND'], ['st1:VCC', 'esp:VIN'],
    ], `
// Motor stepper: putar 90° searah jarum jam, lalu kembali
const PIN = [19, 18, 5, 17]; // IN1, IN2, IN3, IN4 di driver ULN2003
// Urutan kumparan setengah langkah: tiap baris = satu langkah kecil
const POLA = [
  [1, 0, 0, 0], [1, 1, 0, 0], [0, 1, 0, 0], [0, 1, 1, 0],
  [0, 0, 1, 0], [0, 0, 1, 1], [0, 0, 0, 1], [1, 0, 0, 1],
];
let fase = 0;

function setup() {
  for (let i = 0; i < 4; i++) pinMode(PIN[i], OUTPUT);
  Serial.begin(115200);
}

// jumlah positif = searah jarum jam, negatif = berlawanan
function langkah(jumlah) {
  const arah = jumlah > 0 ? 1 : -1;
  for (let n = 0; n < Math.abs(jumlah); n++) {
    fase = (fase + arah + 8) % 8;
    for (let i = 0; i < 4; i++) digitalWrite(PIN[i], POLA[fase][i]);
    delay(3); // makin kecil, makin cepat (minimal ±2 ms)
  }
}

function loop() {
  Serial.println("Putar 90 derajat");
  langkah(1024); // 4096 langkah = 1 putaran penuh
  delay(500);
  Serial.println("Kembali");
  langkah(-1024);
  delay(500);
}
`),
  },
];

export const emptyProject = (): Project => ({
  version: 1,
  name: 'Proyek Baru',
  components: [c('esp', 'esp32', 0, 0)],
  wires: [],
  code: EMPTY_CODE.trim() + '\n',
});

export const cloneProject = (p: Project): Project => JSON.parse(JSON.stringify(p));
