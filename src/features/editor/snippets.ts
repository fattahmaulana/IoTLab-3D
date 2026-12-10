export interface Snippet {
  id: string;
  title: string;
  desc: string;
  code: string;
}

export const snippets: Snippet[] = [
  { id: 'blink', title: 'LED berkedip', desc: 'Nyala-mati setiap 1 detik di GPIO 2 (LED biru papan).', code: `function setup() {
  pinMode(2, OUTPUT);
}

function loop() {
  digitalWrite(2, HIGH);
  delay(1000);
  digitalWrite(2, LOW);
  delay(1000);
}
` },
  { id: 'btn-pullup', title: 'Tombol (INPUT_PULLUP)', desc: 'Tombol antara GPIO 4 dan GND menyalakan LED GPIO 2.', code: `function setup() {
  pinMode(4, INPUT_PULLUP);
  pinMode(2, OUTPUT);
}

function loop() {
  if (digitalRead(4) == LOW) {
    digitalWrite(2, HIGH);
  } else {
    digitalWrite(2, LOW);
  }
  delay(10);
}
` },
  { id: 'btn-pulldown', title: 'Tombol + pull-down', desc: 'Tombol 3V3→GPIO 4, resistor 10kΩ GPIO 4→GND.', code: `function setup() {
  pinMode(4, INPUT);
  pinMode(2, OUTPUT);
}

function loop() {
  digitalWrite(2, digitalRead(4));
  delay(10);
}
` },
  { id: 'fade', title: 'LED redup-terang (PWM)', desc: 'LED di GPIO 23 perlahan terang lalu redup.', code: `function setup() {
  pinMode(23, OUTPUT);
}

function loop() {
  for (let i = 0; i <= 255; i += 5) {
    analogWrite(23, i);
    delay(20);
  }
  for (let i = 255; i >= 0; i -= 5) {
    analogWrite(23, i);
    delay(20);
  }
}
` },
  { id: 'pot', title: 'Baca potensiometer', desc: 'Tampilkan nilai GPIO 34 (0–4095) di Serial Monitor.', code: `function setup() {
  Serial.begin(115200);
}

function loop() {
  let nilai = analogRead(34);
  Serial.println("Nilai: " + nilai);
  delay(200);
}
` },
  { id: 'servo', title: 'Servo bolak-balik', desc: 'Servo di GPIO 13 berputar 0° → 180° → 0°.', code: `let servo = new Servo();

function setup() {
  servo.attach(2);
}

function loop() {
  for (let sudut = 0; sudut <= 180; sudut += 10) {
    servo.write(sudut);
    delay(50);
  }
  for (let sudut = 180; sudut >= 0; sudut -= 10) {
    servo.write(sudut);
    delay(50);
  }
}
` },
  { id: 'ultra', title: 'Ukur jarak', desc: 'Ultrasonik Trig 5, Echo 18; LED nyala jika < 20 cm.', code: `function setup() {
  pinMode(2, OUTPUT);
  Serial.begin(115200);
}

function loop() {
  let jarak = ultrasonicCm(5, 18);
  Serial.println(jarak + " cm");
  digitalWrite(2, jarak > 0 && jarak < 20 ? HIGH : LOW);
  delay(200);
}
` },
  { id: 'buzzer', title: 'Buzzer berlagu', desc: 'Buzzer di GPIO 19 memainkan Do-Re-Mi.', code: `const NADA = [262, 294, 330, 349, 392, 440, 494, 523];

function setup() {}

function loop() {
  for (let i = 0; i < NADA.length; i++) {
    tone(19, NADA[i]);
    delay(300);
  }
  noTone(19);
  delay(1000);
}
` },
  { id: 'motor', title: 'Motor maju-mundur', desc: 'L298N: IN1=27, IN2=26, IN3=25, IN4=33.', code: `function setup() {
  pinMode(27, OUTPUT); pinMode(26, OUTPUT);
  pinMode(25, OUTPUT); pinMode(33, OUTPUT);
}

function gerak(a, b, c, d) {
  digitalWrite(27, a); digitalWrite(26, b);
  digitalWrite(25, c); digitalWrite(33, d);
}

function loop() {
  gerak(HIGH, LOW, HIGH, LOW); // maju
  delay(1500);
  gerak(LOW, HIGH, LOW, HIGH); // mundur
  delay(1500);
}
` },
  { id: 'millis', title: 'Kedip tanpa delay', desc: 'Pakai millis() agar loop tetap responsif.', code: `let terakhir = 0;
let nyala = false;

function setup() {
  pinMode(2, OUTPUT);
}

function loop() {
  if (millis() - terakhir >= 500) {
    terakhir = millis();
    nyala = !nyala;
    digitalWrite(2, nyala ? HIGH : LOW);
  }
}
` },
];
