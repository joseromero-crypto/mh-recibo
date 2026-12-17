// A file added to an open reception (ENVIO-PURE). Run: node tests/envio.test.mjs — synthetic lines, no business data.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const block = html.slice(html.indexOf('/* ENVIO-PURE:BEGIN'), html.indexOf('/* ENVIO-PURE:END */'));
assert.ok(block.length > 100, 'ENVIO-PURE block not found');
const { envioComparar, envioJuntar } = new Function(block + '\nreturn { envioComparar, envioJuntar };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const dia = t => t.slice(0, 10);
const D1 = '2026-12-09T15:00:00-06:00', D1b = '2026-12-09T18:00:00-06:00', D2 = '2026-12-10T12:00:00-06:00';
const L = (sku_key, esperado, act = D1, rowIndex = 0) => ({ sku_key, producto: sku_key, esperado, actualizacion_envio: act, rowIndex });
const cur = [L('a', 12, D1, 0), L('b', 2, D1, 5)];
const q = (ls, k) => ls.find(l => l.sku_key === k).esperado;
const cuenta = K => [K.nuevos.length, K.iguales.length, K.corregidos.length, K.dudas.length];

test('1-product export of the same salida adds nothing (Condesa 2026-12-16)', () => {
  assert.deepEqual(cuenta(envioComparar(cur, [L('b', 2)], dia)), [0, 1, 0, 0]);
  assert.deepEqual(envioJuntar(cur, [L('b', 2)], false, dia), cur);
});
test("second day's file: new products go after the loaded ones", () => {
  const r = envioJuntar(cur, [L('c', 3, D2), L('d', 1, D2)], false, dia);
  assert.deepEqual(r.map(l => [l.sku_key, l.rowIndex]), [['a', 0], ['b', 5], ['c', 6], ['d', 7]]);
});
test('same-day fix: the later quantity wins, an older export never does', () => {
  assert.equal(q(envioJuntar(cur, [L('a', 10, D1b)], true, dia), 'a'), 10);
  assert.equal(q(envioJuntar([L('a', 10, D1b)], [L('a', 12, D1)], true, dia), 'a'), 10);
});
test('another day: asked; summed or the newest', () => {
  assert.deepEqual(cuenta(envioComparar(cur, [L('a', 5, D2)], dia)), [0, 0, 0, 1]);
  assert.equal(q(envioJuntar(cur, [L('a', 5, D2)], true, dia), 'a'), 17);
  assert.equal(q(envioJuntar(cur, [L('a', 5, D2)], false, dia), 'a'), 5);
  assert.equal(q(envioJuntar([L('a', 5, D2)], [L('a', 12, D1)], false, dia), 'a'), 5);
});
test('a salida already summed is never summed again', () => {
  const r = envioJuntar(cur, [L('a', 5, D2)], true, dia);
  for (const f of [L('a', 5, D2), L('a', 12, D1)]) assert.equal(q(envioJuntar(r, [f], true, dia), 'a'), 17);
});
test('day 1 loaded, then day 1 + day 2 chosen together: day 1 counts once', () => {
  const both = { ...L('a', 17, D2), salidas: [D1, D2] };
  assert.equal(q(envioJuntar(cur, [both], true, dia), 'a'), 17);
});
test('inputs are not changed', () => { assert.equal(cur[0].esperado, 12); assert.equal(cur.length, 2); });
console.log(`${n} tests passed`);
