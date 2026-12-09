import type { PlacedComponent, Project, Props, Wire, WorldId } from '@/features/simulation/types';
import { autoWireColor } from './wireColor';

export interface Template {
  id: string;
  title: string;
  level: 'Pemula' | 'Menengah' | 'Mahir';
  description: string;
  world: WorldId;
  project: Project;
}

const c = (id: string, type: string, x: number, z: number, rot = 0, props: Props = {}): PlacedComponent => ({ id, type, x, z, rot, props });

function build(name: string, world: WorldId, components: PlacedComponent[], links: [string, string][], code: string): Project {
  const wires: Wire[] = links.map(([from, to], i) => ({ id: `w${i + 1}`, from, to, color: autoWireColor(components, from, to, i) }));
  return { version: 1, name, components, wires, code: code.trim() + '\n', world };
}

/** LED + resistor di sebelah kanan, anoda menghadap resistor. */
const ledPair = (n: string, pin: string, color: string, x: number, z: number, gnd = 'uno:GND') => ({
  comps: [c(`r${n}`, 'resistor', x, z, 0, { ohms: 220 }), c(`led${n}`, 'led', x + 2.6, z, 2, { color })],
  links: [[`uno:${pin}`, `r${n}:1`], [`r${n}:2`, `led${n}:A`], [`led${n}:K`, gnd]] as [string, string][],
});

const blink = ledPair('1', 'D13', 'red', 0.5, -6);
const btnLed = ledPair('1', 'D13', 'green', 0.5, -6);
const tl = [ledPair('M', 'D12', 'red', 1, -6), ledPair('K', 'D11', 'yellow', 1, -8.5), ledPair('H', 'D10', 'green', 1, -11)];
const gateLeds = [ledPair('M', 'D12', 'red', 4, -7, 'uno:GND3'), ledPair('H', 'D11', 'green', 4, -9.5, 'uno:GND3')];
const lamp = ledPair('1', 'D9', 'yellow', 1, -6);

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
    world: 'home',
    project: build('LED Berkedip', 'home', [c('uno', 'arduino', 0, 0), ...blink.comps], blink.links, `
// LED berkedip setiap 1 detik
const LED = 13;

function setup() {
  pinMode(LED, OUTPUT);   // pin 13 sebagai keluaran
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
    world: 'home',
    project: build('Tombol LED', 'home', [c('uno', 'arduino', 0, 0), c('btn1', 'button', -3, -6), ...btnLed.comps], [
      ['uno:D2', 'btn1:2'], ['btn1:1', 'uno:GND'], ...btnLed.links,
    ], `
// Tombol di pin 2, LED di pin 13
const TOMBOL = 2;
const LED = 13;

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
    world: 'traffic',
    project: build('Lampu Lalu Lintas', 'traffic', [c('uno', 'arduino', 0, 0), ...tl.flatMap((x) => x.comps)], tl.flatMap((x) => x.links), `
const MERAH = 12;
const KUNING = 11;
const HIJAU = 10;

function setup() {
  pinMode(MERAH, OUTPUT);
  pinMode(KUNING, OUTPUT);
  pinMode(HIJAU, OUTPUT);
  Serial.begin(9600);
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
    description: 'Sensor ultrasonik mendeteksi mobil, servo membuka palang, lampu hijau menyala.',
    world: 'gate',
    project: build('Palang Pintu Otomatis', 'gate', [
      c('uno', 'arduino', 0, 0), c('us1', 'ultrasonic', -2, -7, 0, { distance: 150 }), c('sv1', 'servo', -7, 7),
      ...gateLeds.flatMap((x) => x.comps),
    ], [
      ['us1:VCC', 'uno:5V'], ['us1:GND', 'uno:GND'], ['us1:TRIG', 'uno:D7'], ['us1:ECHO', 'uno:D6'],
      ['sv1:VCC', 'uno:5V'], ['sv1:GND', 'uno:GND2'], ['sv1:SIG', 'uno:D9'],
      ...gateLeds.flatMap((x) => x.links),
    ], `
// Palang parkir: buka jika ada mobil < 30 cm
const TRIG = 7;
const ECHO = 6;
const MERAH = 12;
const HIJAU = 11;
let palang = new Servo();

function setup() {
  pinMode(MERAH, OUTPUT);
  pinMode(HIJAU, OUTPUT);
  palang.attach(9);
  tutup();
  Serial.begin(9600);
}

function buka() {
  palang.write(90);
  digitalWrite(HIJAU, HIGH);
  digitalWrite(MERAH, LOW);
}

function tutup() {
  palang.write(0);
  digitalWrite(HIJAU, LOW);
  digitalWrite(MERAH, HIGH);
}

function loop() {
  let jarak = ultrasonicCm(TRIG, ECHO);
  Serial.println("Jarak: " + jarak + " cm");
  if (jarak > 0 && jarak < 30) {
    buka();
    delay(1500); // beri waktu mobil lewat
  } else {
    tutup();
  }
  delay(100);
}
`),
  },
  {
    id: 'robot',
    title: 'Mobil Robot Penghindar',
    level: 'Mahir',
    description: 'Robot maju terus; jika ada halangan dekat, mundur lalu belok.',
    world: 'robot',
    project: build('Robot Penghindar', 'robot', [
      c('uno', 'arduino', 0, 0), c('us1', 'ultrasonic', -2, -7, 0, { distance: 150 }), c('drv', 'l298n', 2, 8.5, 2),
    ], [
      ['us1:VCC', 'uno:5V'], ['us1:GND', 'uno:GND'], ['us1:TRIG', 'uno:D7'], ['us1:ECHO', 'uno:D8'],
      ['drv:GND', 'uno:GND2'], ['drv:IN1', 'uno:D5'], ['drv:IN2', 'uno:D6'], ['drv:IN3', 'uno:D10'], ['drv:IN4', 'uno:D11'],
    ], `
// Robot penghindar halangan
const TRIG = 7;
const ECHO = 8;
const IN1 = 5, IN2 = 6, IN3 = 10, IN4 = 11;

function setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  Serial.begin(9600);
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
    world: 'home',
    project: build('Lampu Pintar', 'home', [c('uno', 'arduino', 0, 0), c('ldr1', 'ldr', -5, 7), ...lamp.comps], [
      ['ldr1:VCC', 'uno:5V'], ['ldr1:GND', 'uno:GND2'], ['ldr1:AO', 'uno:A0'], ...lamp.links,
    ], `
// Lampu pintar: redup saat siang, terang saat malam
const LAMPU = 9; // pin PWM (~)

function setup() {
  pinMode(LAMPU, OUTPUT);
  Serial.begin(9600);
}

function loop() {
  let cahaya = analogRead(A0);              // 0 (gelap) .. 1023 (terang)
  let terang = map(cahaya, 0, 1023, 255, 0); // dibalik: gelap -> lampu terang
  analogWrite(LAMPU, terang);
  Serial.println("Cahaya: " + cahaya + "  Lampu: " + terang);
  delay(200);
}
`),
  },
];

export const emptyProject = (): Project => ({
  version: 1,
  name: 'Proyek Baru',
  components: [c('uno', 'arduino', 0, 0)],
  wires: [],
  code: EMPTY_CODE.trim() + '\n',
  world: 'home',
});

export const cloneProject = (p: Project): Project => JSON.parse(JSON.stringify(p));
