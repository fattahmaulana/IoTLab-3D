import { parse, type Node } from 'acorn';
import { ancestor } from 'acorn-walk';
import { friendlySyntaxError, type FriendlyError } from './errors';

type AnyNode = Node & Record<string, any>;

const ASYNC_BUILTINS = new Set(['delay', 'delayMicroseconds']);

/**
 * Mengubah kode gaya Arduino agar delay() tidak memblokir:
 * semua fungsi bernama buatan pengguna dijadikan async, dan panggilan ke fungsi itu serta delay() diberi await.
 * Teks hanya disisipi (tanpa baris baru) sehingga nomor baris error tetap sama.
 */
export function transformCode(src: string): { code: string } | { error: FriendlyError } {
  let ast: AnyNode;
  try {
    ast = parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true, allowReturnOutsideFunction: false }) as AnyNode;
  } catch (e) {
    const err = e as SyntaxError & { loc?: { line: number } };
    return { error: friendlySyntaxError(err.message, err.loc?.line ?? 1, src) };
  }

  const topFns = new Set<string>();
  for (const n of ast.body as AnyNode[]) if (n.type === 'FunctionDeclaration') topFns.add(n.id.name);
  for (const required of ['setup', 'loop']) {
    if (!topFns.has(required)) {
      return { error: { title: `Fungsi ${required}() tidak ditemukan`, message: 'Setiap program wajib punya function setup() { } (jalan sekali) dan function loop() { } (diulang terus).', tip: `Tambahkan: function ${required}() { }` } };
    }
  }

  const userFns = new Set<string>();
  ancestor(ast, { FunctionDeclaration(n: AnyNode) { userFns.add(n.id.name); } });

  const edits: { pos: number; text: string }[] = [];
  let error: FriendlyError | undefined;
  ancestor(ast, {
    FunctionDeclaration(n: AnyNode) {
      if (!n.async && !n.generator) edits.push({ pos: n.start, text: 'async ' });
    },
    CallExpression(n: AnyNode, _state: unknown, ancestors: AnyNode[]) {
      if (n.callee.type !== 'Identifier') return;
      const name = n.callee.name as string;
      if (!userFns.has(name) && !ASYNC_BUILTINS.has(name)) return;
      const inner = ancestors.slice(0, -1).reverse().find((a) => /Function/.test(a.type));
      if (inner && inner.type !== 'FunctionDeclaration' && !error) {
        error = {
          title: `${name}() tidak bisa dipakai di sini (baris ${n.loc!.start.line})`,
          message: `${name}() hanya boleh dipanggil di dalam fungsi biasa (function namaFungsi() { }), bukan di dalam fungsi panah (=>) atau fungsi tanpa nama.`,
          tip: 'Pindahkan kode ke dalam function bernama, atau ke loop().',
          line: n.loc!.start.line,
        };
      }
      edits.push({ pos: n.start, text: '(await ' }, { pos: n.end, text: ')' });
    },
  });
  if (error) return { error };

  edits.sort((a, b) => b.pos - a.pos);
  let out = src;
  for (const e of edits) out = out.slice(0, e.pos) + e.text + out.slice(e.pos);
  return { code: out };
}
