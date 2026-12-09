import { describe, expect, it } from 'vitest';
import { transformCode } from './transform';
import { friendlyRuntimeError } from './errors';

describe('transformCode', () => {
  it('menjadikan fungsi async dan memberi await pada delay & fungsi buatan', () => {
    const r = transformCode('function setup(){}\nfunction kedip(){ delay(5); }\nfunction loop(){ kedip(); }');
    expect('code' in r && r.code).toBe('async function setup(){}\nasync function kedip(){ (await delay(5)); }\nasync function loop(){ (await kedip()); }');
  });

  it('error sintaks ramah dengan nomor baris', () => {
    const r = transformCode('function setup(){\n  pinMode(13, OUTPUT\n}\nfunction loop(){}');
    expect('error' in r && r.error.line).toBe(3);
  });

  it('mendeteksi gaya bahasa C', () => {
    const r = transformCode('int led = 13;\nvoid setup(){}');
    expect('error' in r && r.error.tip).toMatch(/let/);
  });

  it('wajib ada setup dan loop', () => {
    const r = transformCode('function setup(){}');
    expect('error' in r && r.error.title).toMatch(/loop/);
  });

  it('menolak delay di dalam fungsi panah', () => {
    const r = transformCode('function setup(){ [1].forEach(() => delay(1)); }\nfunction loop(){}');
    expect('error' in r && r.error.title).toMatch(/delay/);
  });

  it('menerjemahkan ReferenceError dengan saran ejaan', () => {
    const e = friendlyRuntimeError('ReferenceError', 'digitalwrite is not defined', 4);
    expect(e.message).toMatch(/belum dibuat, cek ejaan/);
    expect(e.tip).toMatch(/digitalWrite/);
    expect(e.line).toBe(4);
  });
});
