// Closed supplier receptions vs the daily «Registro de inventario» (Admin → Calendario). Run: node tests/registro.test.mjs
// Evals ENTRADAS-PURE + REGISTRO-PURE of index.html and the CSV reader of the Edge Function rec-registro. The replay needs the
// gitignored fixtures/registro-ch-2026-12-22.json (CH Guadalupe, one day); skipped when missing.
import { readFileSync, existsSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { recepciones } from '../supabase/functions/rec-registro/parse.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const cut = n => { const a = html.indexOf(`/* ${n}:BEGIN`), b = html.indexOf(`/* ${n}:END */`); assert.ok(a > 0 && b > a, n); return html.slice(a, b); };
const { regRevisar } = new Function(cut('ENTRADAS-PURE') + cut('REGISTRO-PURE') + '\nreturn { regRevisar };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const L = (sku_key, producto, recibido, o = {}) => ({ sku_key, producto, kgpz: 'Pz', pedido: recibido, recibido, ...o });
const S = (session_id, lineas_todas, o = {}) => ({ session_id, fecha: '2026-12-10', cierre: '2026-12-10', lineas_todas, ...o });
const F = (producto, codigo, q, hora = '12:00:00.000', o = {}) => [producto, codigo, 'X', q, o.kg ? 'Kg' : 'Pz', hora, o.rep ? 1 : 0];
const uno = (s, dias) => regRevisar([s], dias).get(s.session_id);

test('CSV: only rows with an entrada, zeros kept, repeated barcodes flagged, no e-mails', () => {
  const csv = '\ufeffProducto,Código de barras,sku,Kg / Pz,Recepción,Actualización recepción,Registrado por\r\n'
    + '"Queso ""A"", 1kg",0750,AAA1,kg,2.5,2026-12-10T12:00:01.500-06:00,x@calii.com\nGalleta,767,BBB2,Pz,0,2026-12-10T12:00:00.100-06:00,\nGelato,767,CCC3,Pz,0,,\n';
  assert.deepEqual(recepciones(csv).filas, [['Galleta', '767', 'BBB2', 0, 'Pz', '12:00:00.100', 1], ['Queso "A", 1kg', '0750', 'AAA1', 2.5, 'Kg', '12:00:01.500', 0]]);
  assert.throws(() => recepciones('a,b\n1,2\n'), /falta la columna/);
});
test('equal → verde; renamed product found by its barcode', () => {
  const r = uno(S('a', [L('7501', 'Leche entera', 5), L('7502', 'Refresco lata cola 12pz', 2)]), { '2026-12-10': [F('Leche entera', '7501', 5), F('Refresco cola (12-pack)', '07502', 2)] });
  assert.equal(r.estado, 'verde'); assert.equal(r.dia, '2026-12-10');
});
test('no file yet → espera; file loaded without it → amarillo; entered another day → verde, late', () => {
  const s = S('a', [L('7501', 'Leche', 5)]);
  assert.equal(uno(s, {}).estado, 'espera');
  assert.equal(uno(s, { '2026-12-10': [F('Pan', '9', 5)] }).estado, 'amarillo');
  assert.equal(uno(s, { '2026-12-11': [F('Pan', '9', 5)] }).estado, 'espera');
  const r = uno(s, { '2026-12-10': [], '2026-12-14': [F('Leche', '7501', 5)] });
  assert.equal(r.estado, 'verde'); assert.equal(r.dia, '2026-12-14');
});
test('Cookie Stop: same barcode on another product is not an entrada, and says where it went', () => {
  const s = S('a', [L('767320', 'Galleta artesanal zarzamora Calii 90g', 32), L('767351', 'Galleta artesanal brownie Calii 90g', 32)]);
  const mal = uno(s, { '2026-12-10': [F('Gelato de Glorias Calii 500ml', '767320', 32, '15:00:00.000', { rep: 1 }), F('Gelato de Lotus Calii 500ml', '767351', 0, '15:00:00.010', { rep: 1 })] });
  assert.equal(mal.estado, 'rojo'); assert.equal(mal.difs.length, 2);
  assert.match(mal.difs[0].nota, /Gelato de Glorias.*entrada de 32/); assert.match(mal.difs[1].nota, /Gelato de Lotus.*quedó en 0/);
});
test('entered twice', () => {
  const r = uno(S('a', [L('1', 'Leche', 2), L('2', 'Queso', 3), L('3', 'Crema', 4)]), { '2026-12-10': [F('Leche', '1', 4), F('Queso', '2', 6), F('Crema', '3', 8)] });
  assert.equal(r.estado, 'rojo'); assert.equal(r.doble, true); assert.equal(r.difs[0].dir, 'sin_recibir');
});
test('two receptions of the same product on one day share its total', () => {
  const a = S('a', [L('1', 'Leche', 5), L('2', 'Queso', 3)]), b = S('b', [L('1', 'Leche', 7), L('4', 'Pan', 1)]);
  const ok = regRevisar([a, b], { '2026-12-10': [F('Leche', '1', 12), F('Queso', '2', 3), F('Pan', '4', 1)] });
  assert.equal(ok.get('a').estado, 'verde'); assert.equal(ok.get('b').estado, 'verde');
});
test('one entrada does not cover two receptions', () => {
  const a = S('a', [L('1', 'Leche', 5)]), b = S('b', [L('1', 'Leche', 5)], { fecha: '2026-12-11', cierre: '2026-12-11' });
  const r = regRevisar([a, b], { '2026-12-10': [F('Leche', '1', 5)], '2026-12-11': [] });
  assert.equal(r.get('a').estado, 'verde'); assert.equal(r.get('b').estado, 'amarillo');
});
test('same upload: a product never received, and one probably entered under a similar name', () => {
  const s = S('a', [L('1', 'Leche', 5), L('2', 'Queso', 3), L('3', 'Yoghurt fresa Yoplait 220g', 4)]);
  const r = uno(s, { '2026-12-10': [F('Leche', '1', 5, '12:00:00.000'), F('Queso', '2', 3, '12:00:00.020'), F('Yoghurt fresa Yoplait 1kg', '8', 4, '12:00:00.040'), F('Chicle', '9', 6, '12:00:00.060'), F('Jabón', '10', 6, '17:00:00.000')] });
  assert.deepEqual(r.difs.map(d => d.producto), ['Yoghurt fresa Yoplait 220g', 'Chicle']);
  assert.match(r.difs[0].nota, /1kg/);
});
test('pending from before: today\'s own reception takes its entrada first', () => {
  const v = S('viejo', [L('1', 'Leche', 5), L('2', 'Pan', 3)]), h = S('hoy', [L('1', 'Leche', 5), L('2', 'Pan', 4)], { fecha: '2026-12-12', cierre: '2026-12-12' });
  const r = regRevisar([v, h], { '2026-12-10': [], '2026-12-12': [F('Leche', '1', 5), F('Pan', '2', 4)] });
  assert.equal(r.get('hoy').estado, 'verde'); assert.equal(r.get('viejo').estado, 'amarillo');
  const j = regRevisar([v, h], { '2026-12-10': [], '2026-12-12': [F('Leche', '1', 10), F('Pan', '2', 7)] }); // both uploaded together
  assert.equal(j.get('hoy').estado, 'verde'); assert.equal(j.get('viejo').estado, 'verde'); assert.equal(j.get('viejo').dia, '2026-12-12');
});
test('Saboregio: one line entered the next day; a short line completed later; still missing one stays red', () => {
  const s = S('a', [L('1', 'Deshebrada de pollo', 40), L('2', 'Deshebrada de res', 16), L('3', 'Papas', 24)]);
  const d10 = [F('Deshebrada de res', '2', 10), F('Papas', '3', 24)];
  assert.equal(uno(s, { '2026-12-10': d10 }).difs.length, 2);
  assert.equal(uno(s, { '2026-12-10': d10, '2026-12-11': [F('Deshebrada de pollo', '1', 40)] }).difs.length, 1);
  assert.equal(uno(s, { '2026-12-10': d10, '2026-12-11': [F('Deshebrada de pollo', '1', 40), F('Deshebrada de res', '2', 6)] }).estado, 'verde');
});
test('mix-up anywhere in the file: similar product, same amount, nobody received it', () => {
  const s = S('a', [L('1', 'Milanesa de pollo orgánica Tru 500g', 12)]);
  const r = uno(s, { '2026-12-10': [F('Milanesa de pollo orgánica Tru 1kg', '2', 12), F('Jabón', '3', 12)] });
  assert.equal(r.estado, 'rojo'); assert.match(r.difs[0].nota, /1kg/);
  assert.equal(uno(s, { '2026-12-10': [F('Milanesa de pollo orgánica Tru 1kg', '2', 9)] }).estado, 'amarillo');
});
test('Kg within the scale tolerance; nothing received is left out; old close → sin_detalle', () => {
  assert.equal(uno(S('a', [L('name:pollo', 'Pollo', 10, { kgpz: 'Kg' })]), { '2026-12-10': [F('Pollo', '', 10.4, '12:00:00.000', { kg: 1 })] }).estado, 'verde');
  assert.equal(uno(S('a', [L('1', 'Leche', 0)]), {}), undefined);
  assert.equal(uno(S('a', undefined), {}).estado, 'sin_detalle');
});

const fx = join(root, 'fixtures/registro-ch-2026-12-22.json');
if (existsSync(fx)) test('replay CH Guadalupe 22 Dec: every order uploaded and equal but the Bebida Viva reposición', () => {
  const { filas, sesiones } = JSON.parse(readFileSync(fx, 'utf8')), r = regRevisar(sesiones, { '2026-12-22': filas });
  const no = [...r].filter(([, e]) => e.estado !== 'verde');
  assert.equal(r.size, sesiones.length); assert.deepEqual(no.map(([id, e]) => [id.split('__')[1], e.estado]), [['pd-bebida-viva--rp', 'amarillo']]);
}); else console.log('skip replay: fixtures/registro-ch-2026-12-22.json missing');
console.log(n + ' tests passed');
