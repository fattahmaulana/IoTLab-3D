export interface Snippet {
  id: string;
  title: string;
  desc: string;
  code: string;
}

export const snippets: Snippet[] = [
  { id: 'blink', title: 'LED berkedip', desc: 'Nyala-mati setiap 1 detik di pin 13.', code: `function setup() {
  pinMode(13, OUTPUT);
}

function loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
` },
  { id: 'btn-pullup', title: 'Tombol (INPUT_PULLUP)', desc: 'Tombol antara D2 dan GND menyalakan LED pin 13.', code: `function setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
}

function loop() {
  if (digitalRead(2) == LOW) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
  delay(10);
}
` },
  { id: 'btn-pulldown', title: 'Tombol + pull-down', desc: 'Tombol 5V→D2, resistor 10kΩ D2→GND.', code: `function setup() {
  pinMode(2, INPUT);
  pinMode(13, OUTPUT);
}

function loop() {
  digitalWrite(13, digitalRead(2));
  delay(10);
}
` },
  { id: 'fade', title: 'LED redup-terang (PWM)', desc: 'LED di pin 9 perlahan terang lalu redup.', code: `function setup() {
  pinMode(9, OUTPUT);
}

function loop() {
  for (let i = 0; i <= 255; i += 5) {
    analogWrite(9, i);
    delay(20);
  }
  for (let i = 255; i >= 0; i -= 5) {
    analogWrite(9, i);
    delay(20);
  }
}
` },
  { id: 'pot', title: 'Baca potensiometer', desc: 'Tampilkan nilai A0 di Serial Monitor.', code: `function setup() {
  Serial.begin(9600);
}

function loop() {
  let nilai = analogRead(A0);
  Serial.println("Nilai: " + nilai);
  delay(200);
}
` },
  { id: 'servo', title: 'Servo bolak-balik', desc: 'Servo di pin 9 berputar 0° → 180° → 0°.', code: `let servo = new Servo();

function setup() {
  servo.attach(9);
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
  { id: 'ultra', title: 'Ukur jarak', desc: 'Ultrasonik Trig D7, Echo D6; LED nyala jika < 20 cm.', code: `function setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

function loop() {
  let jarak = ultrasonicCm(7, 6);
  Serial.println(jarak + " cm");
  digitalWrite(13, jarak > 0 && jarak < 20 ? HIGH : LOW);
  delay(200);
}
` },
  { id: 'buzzer', title: 'Buzzer berlagu', desc: 'Buzzer di pin 8 memainkan Do-Re-Mi.', code: `const NADA = [262, 294, 330, 349, 392, 440, 494, 523];

function setup() {}

function loop() {
  for (let i = 0; i < NADA.length; i++) {
    tone(8, NADA[i]);
    delay(300);
  }
  noTone(8);
  delay(1000);
}
` },
  { id: 'motor', title: 'Motor maju-mundur', desc: 'L298N: IN1=5, IN2=6, IN3=10, IN4=11.', code: `function setup() {
  pinMode(5, OUTPUT); pinMode(6, OUTPUT);
  pinMode(10, OUTPUT); pinMode(11, OUTPUT);
}

function gerak(a, b, c, d) {
  digitalWrite(5, a); digitalWrite(6, b);
  digitalWrite(10, c); digitalWrite(11, d);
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
  pinMode(13, OUTPUT);
}

function loop() {
  if (millis() - terakhir >= 500) {
    terakhir = millis();
    nyala = !nyala;
    digitalWrite(13, nyala ? HIGH : LOW);
  }
}
` },
];
