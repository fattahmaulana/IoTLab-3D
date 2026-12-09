export interface FriendlyError {
  title: string;
  message: string;
  tip?: string;
  line?: number;
}

export const API_NAMES = [
  'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead', 'delay', 'delayMicroseconds', 'millis', 'micros',
  'tone', 'noTone', 'map', 'constrain', 'random', 'abs', 'min', 'max', 'Serial', 'Servo', 'ultrasonicCm',
  'HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'setup', 'loop',
];

function distance(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function suggestName(name: string): string | undefined {
  const lower = name.toLowerCase();
  const exact = API_NAMES.find((n) => n.toLowerCase() === lower);
  if (exact) return exact;
  let best: string | undefined;
  let bestD = 3;
  for (const n of API_NAMES) {
    const d = distance(name, n);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

const C_TYPES = /^\s*(?:const\s+)?(int|float|double|void|long|bool|boolean|byte|char|String|unsigned|uint8_t)\s+\w+/;

/** Pesan error dari runtime (ReferenceError, TypeError, ...) → bahasa Indonesia yang ramah. */
export function friendlyRuntimeError(name: string, message: string, line?: number): FriendlyError {
  const at = line ? ` (baris ${line})` : '';
  let m = /^(\w+) is not defined/.exec(message);
  if (m) {
    const s = suggestName(m[1]);
    return {
      title: `'${m[1]}' belum dibuat${at}`,
      message: `Variabel atau fungsi '${m[1]}' belum dibuat, cek ejaan dan huruf besar/kecilnya.`,
      tip: s && s !== m[1] ? `Mungkin maksudmu '${s}'?` : `Kalau itu variabel, buat dulu: let ${m[1]} = 0;`,
      line,
    };
  }
  m = /^([\w.$[\]]+) is not a function/.exec(message);
  if (m) {
    return { title: `'${m[1]}' bukan fungsi${at}`, message: `Kamu memanggil '${m[1]}(...)' padahal itu bukan fungsi.`, tip: 'Cek ejaan nama fungsi dan pastikan fungsinya sudah dibuat.', line };
  }
  if (/Cannot read propert(y|ies) of (undefined|null)/.test(message)) {
    return { title: `Membaca dari sesuatu yang kosong${at}`, message: 'Kode mencoba mengambil isi dari nilai yang belum ada (undefined).', tip: 'Pastikan variabel sudah diisi sebelum dipakai, misal servo sudah dibuat dengan new Servo().', line };
  }
  if (/Assignment to constant/.test(message)) {
    return { title: `Nilai const tidak bisa diubah${at}`, message: 'Variabel yang dibuat dengan const tidak boleh diganti nilainya.', tip: 'Ganti const menjadi let kalau nilainya perlu berubah.', line };
  }
  if (/call stack/.test(message)) {
    return { title: 'Fungsi memanggil dirinya terus-menerus', message: 'Ada fungsi yang memanggil dirinya sendiri tanpa berhenti.', tip: 'Pastikan ada kondisi berhenti, atau jangan panggil loop() dari dalam loop().', line };
  }
  if (name === 'IoTError') return { title: `Perintah tidak valid${at}`, message, line };
  return { title: `Terjadi kesalahan${at}`, message: `${name}: ${message}`, tip: 'Baca baris yang ditandai dan bandingkan dengan contoh kode.', line };
}

/** Pesan SyntaxError dari parser (acorn) → bahasa Indonesia. */
export function friendlySyntaxError(message: string, line: number, src: string): FriendlyError {
  const lines = src.split('\n');
  const text = lines[line - 1] ?? '';
  const base = message.replace(/\s*\(\d+:\d+\)$/, '');
  if (C_TYPES.test(text)) {
    const t = C_TYPES.exec(text)![1];
    return {
      title: `Gaya bahasa C terdeteksi (baris ${line})`,
      message: `Di IoTLab kita menulis JavaScript bergaya Arduino. Kata '${t}' tidak dikenal di sini.`,
      tip: t === 'void' ? "Ganti 'void setup()' menjadi 'function setup()'." : `Ganti '${t}' dengan 'let'. Contoh: let led = 13;`,
      line,
    };
  }
  if (/Unterminated string/.test(base)) return { title: `Tanda kutip belum ditutup (baris ${line})`, message: 'Teks harus diapit tanda kutip di awal dan akhir, misal "Halo".', tip: 'Tambahkan tanda kutip penutup.', line };
  if (/Unexpected token/.test(base) && line >= lines.length && !text.trim()) {
    return { title: 'Kurung kurawal belum ditutup', message: 'Kode berakhir sebelum semua { ditutup dengan }.', tip: 'Hitung pasangan { dan } — setiap fungsi dan if butuh penutup.', line };
  }
  if (/Unexpected token|Unexpected character/.test(base)) {
    return { title: `Ada tanda baca yang salah (baris ${line})`, message: `Komputer bingung membaca baris ${line}: "${text.trim().slice(0, 60)}".`, tip: 'Cek kurung ( ), kurawal { }, koma, dan titik koma ; di baris ini atau baris sebelumnya.', line };
  }
  if (/Identifier '(\w+)' has already been declared/.test(base)) {
    const n = /'(\w+)'/.exec(base)![1];
    return { title: `'${n}' dibuat dua kali (baris ${line})`, message: `Nama '${n}' sudah dipakai sebelumnya.`, tip: 'Pakai nama lain, atau hapus let/const pada salah satunya.', line };
  }
  return { title: `Penulisan kode salah (baris ${line})`, message: base, tip: 'Bandingkan dengan contoh kode di tab Contoh.', line };
}
