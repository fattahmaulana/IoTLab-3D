import { describe, expect, it } from 'vitest';
import { translateText } from './en-ui';

describe('Penerjemah tampilan', () => {
  it('frasa utuh, spasi tepi dipertahankan', () => {
    expect(translateText('  Jalankan ')).toBe('  Run ');
    expect(translateText('Tidak dikenal sama sekali')).toBeNull();
    expect(translateText('42')).toBeNull();
  });
  it('pola berangka dan nama di dalamnya', () => {
    expect(translateText('9 komponen · 11 kabel')).toBe('9 parts · 11 wires');
    expect(translateText('3× LED')).toBeNull(); // sudah sama dalam Bahasa Inggris
    expect(translateText('2× Tombol')).toBe('2× Button');
    expect(translateText('Jalur − bawah (4)')).toBe('Rail − bottom (4)');
    expect(translateText('Template "Lampu Lalu Lintas" dimuat')).toBe('Template "Traffic Lights" loaded');
  });
});
