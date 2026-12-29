// CSV or by hand (Admin → Calendario): regVia of index.html and what the Edge Function rec-recepcion accepts.
// Run: node tests/recepcion.test.mjs
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { revisar } from '../supabase/functions/rec-recepcion/check.js';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');
const cut = n => { const a = html.indexOf(`/* ${n}:BEGIN`), b = html.indexOf(`/* ${n}:END */`); assert.ok(a > 0 && b > a, n); return html.slice(a, b); };
const { regVia } = new Function(cut('ENTRADAS-PURE') + cut('REGISTRO-PURE') + '\nreturn { regVia };')();
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const L = (k, producto, recibido, o = {}) => ({ sku_key: k, producto, kgpz: 'Pz', recibido, ...o });
const F = (producto, codigo, q, por, oc = '', o = {}) => [producto, codigo, 'X', q, 'Pz', '2026-12-26T10:00:00.000-06:00', por, por.startsWith('aux.') ? 'mano' : 'csv', oc, o.envio ? 1 : 0];
const orden = { num_oc: ['C1'], lineas_todas: [L('1', 'Leche', 5), L('2', 'Queso', 3), L('3', 'Crema', 4), L('4', 'Yogurt', 0)] };

test('uploaded by CSV: its OC, lines with nothing received included', () => {
  const v = regVia(orden, [F('Leche', '1', 5, 'Aux Recibo', 'C1'), F('Queso', '2', 3, 'Aux Recibo', 'C1'), F('Crema', '3', 4, 'Aux Recibo', 'C1'), F('Yogurt', '4', 0, 'Aux Recibo', 'C1'), F('Pan', '9', 5, 'aux.x')]);
  assert.deepEqual([v.via, v.csv, v.mano, v.por], ['csv', 4, 0, []]);
});
test('uploaded, one line edited later by a user', () => {
  const v = regVia(orden, [F('Leche', '1', 5, 'Aux Recibo', 'C1'), F('Queso', '2', 3, 'Aux Recibo', 'C1'), F('Crema', '3', 6, 'aux.x')]);
  assert.deepEqual([v.via, v.mano, v.por], ['mixta', 1, [['aux.x', 1]]]);
});
test('typed: every user, most lines first', () => {
  const v = regVia(orden, [F('Leche', '1', 5, 'aux.a'), F('Queso', '2', 3, 'aux.b'), F('Crema', '3', 4, 'aux.b')]);
  assert.deepEqual([v.via, v.por], ['mano', [['aux.b', 2], ['aux.a', 1]]]);
});
test('not found: another OC, CH shipments, a few loose products', () => {
  assert.equal(regVia(orden, [F('Leche', '1', 5, 'Aux Recibo', 'C2')]), null);
  assert.equal(regVia(orden, [F('Leche', '1', 5, 'aux.a', '', { envio: 1 }), F('Queso', '2', 3, 'aux.a', '', { envio: 1 })]), null);
  assert.equal(regVia(orden, [F('Leche', '1', 5, 'aux.a')]), null);
  assert.equal(regVia({ num_oc: ['C1'] }, []), null);
});
test('the function refuses e-mails, today and odd rows', () => {
  const b = { hub: 'mh-contry', fecha: '2026-12-26', filas: [F('Leche', '1', 5, 'aux.a')] };
  assert.equal(revisar(b, '2026-12-29'), '');
  assert.match(revisar({ ...b, filas: [F('Leche', '1', 5, 'aux.a@calii.com')] }, '2026-12-29'), /correos/);
  assert.match(revisar(b, '2026-12-26'), /fecha/);
  assert.match(revisar({ ...b, hub: 'x' }, '2026-12-29'), /hub/);
  assert.match(revisar({ ...b, filas: [['a']] }, '2026-12-29'), /fila/);
});
console.log(n, 'tests ok');
