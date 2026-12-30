// One row per SKU in the downloaded reports (2026-12-29). Run: node tests/reporte.test.mjs
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const block = html.slice(html.indexOf('/* REPORTE-PURE:BEGIN'), html.indexOf('/* REPORTE-PURE:END */'));
assert.ok(block.length > 100, 'REPORTE-PURE block not found');
const { reporteUnaFila, reportePorOc, reporteFolioOc, reporteRepetidos } = new Function(block + '\nreturn { reporteUnaFila, reportePorOc, reporteFolioOc, reporteRepetidos };')();
const estadoDe = (u, e, r) => !(r > 0) ? 'Faltante' : r === e ? 'Completo' : r < e ? 'Parcial' : 'Sobrante';
const P = (cod, ped, rec, estado, o) => Object.assign({ 'Código': cod, Und: 'Pz', Pedido: String(ped), Recibido: String(rec), Excedente: '', Rechazadas: '', Motivo: '',
  Faltante: ped - rec > 0 ? String(ped - rec) : '', Facturar: String(rec), 'Caducidad mínima': '', Estado: estado, Notas: '', 'Pedido en OC': '', 'Folio factura': '', Facturado: '', 'Revisión factura': '' }, o);
const SP = n => P('', 0, 0, 'Facturado sin pedir', { Facturar: '', Facturado: n, 'Folio factura': 'A1', 'Revisión factura': 'Producto no solicitado en OC' });
const una = (rows, claves = rows.map(() => 'K')) => reporteUnaFila(rows, claves, estadoDe);
const pick = (r, ...k) => k.map(x => r[x]);
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok', name); };

test('scanned + billed, not on the OC (Contry Alpura 28 Dec); billed on two rows (Fuze Tea 6 + 12)', () => {
  const [a] = una([P('750', 0, 0, 'No solicitado'), SP('1')]);
  assert.deepEqual(pick(a.r, 'Código', 'Estado', 'Pedido', 'Recibido', 'Facturado', 'Revisión factura', 'Folio factura'), ['750', 'No solicitado', '0', '0', '1', 'Producto no solicitado en OC', 'A1']);
  const o = una([P('750', 0, 0, 'No solicitado'), SP('6'), SP('12')]); assert.equal(o.length, 1); assert.equal(o[0].r.Facturado, '18');
  assert.equal(una([SP('6'), SP('12')])[0].r.Estado, 'Facturado sin pedir');
});
test('other barcode of an ordered product: the order line stays, the code goes to Notas', () => {
  const [a, ...b] = una([P('A', 24, 0, 'Faltante', { Facturado: '24', 'Revisión factura': 'Cobra 24 pz no recibidas' }), P('B', 0, 0, 'No solicitado')]);
  assert.equal(b.length, 0);
  assert.deepEqual(pick(a.r, 'Código', 'Pedido', 'Recibido', 'Faltante', 'Estado', 'Facturado', 'Revisión factura', 'Notas'), ['A', '24', '0', '24', 'Faltante', '24', 'Cobra 24 pz no recibidas', 'También con código B']);
});
test('twice on the OC (Vaquitas, Contry 15 Dec): quantities add up, the received code stays', () => {
  const [a] = una([P('A', 24, 0, 'Faltante', { 'Revisión factura': 'No facturado', 'Caducidad mínima': '30/01/2027' }), P('B', 72, 24, 'Faltante', { Facturado: '24', 'Revisión factura': 'OK', 'Caducidad mínima': '02/01/2027' })]);
  assert.deepEqual(pick(a.r, 'Código', 'Pedido', 'Recibido', 'Faltante', 'Facturar', 'Facturado', 'Revisión factura', 'Caducidad mínima'), ['B', '96', '24', '72', '24', '24', 'OK', '30/01/2027']);
});
test('invoice row of an ordered line without barcode', () => {
  assert.deepEqual(pick(una([P('', 2, 2, 'Completo', { 'Revisión factura': 'Llegó sin facturar' }), SP('2')])[0].r, 'Estado', 'Facturado', 'Revisión factura'), ['Completo', '2', 'OK']);
  assert.equal(una([P('', 150, 0, 'Faltante'), SP('6')])[0].r['Revisión factura'], 'Cobra 6 pz no recibidas');
  assert.deepEqual(pick(una([P('', 5, 5, 'Completo'), SP('')])[0].r, 'Facturado', 'Revisión factura'), ['', 'Cantidad por revisar']);
  assert.equal(una([P('', 176, 202, 'Completo (variación de báscula)', { Und: 'Kg' }), SP('3')])[0].r['Revisión factura'], 'Kg: revisar a mano');
});
test('CH: sent under one code, scanned under the other (Tajín, Zapopan 16 Dec)', () => {
  const C = (c, e, r, s, o) => Object.assign({ 'Código de barras': c, 'Kg/Pz': 'Pz', Armado: '—', Enviado: String(e), Recibido: String(r), Diferencia: String(r - e), Estado: s, 'Notas (correcciones / confirmaciones)': '', 'Origen de la diferencia': 'x', 'Entrega 1': String(r) }, o);
  const [a] = una([C('33', 2, 0, 'Faltante', { Armado: '2' }), C('633', 0, 2, 'No esperado')]);
  assert.deepEqual(pick(a.r, 'Enviado', 'Recibido', 'Diferencia', 'Estado', 'Origen de la diferencia', 'Armado', 'Entrega 1'), ['2', '2', '0', 'Completo', '', '2', '2']);
  assert.equal(una([C('1', 0, 1, 'No esperado'), C('2', 0, 1, 'No esperado')])[0].r.Estado, 'No esperado');
});
test('order kept; other SKUs untouched; different units never added', () => {
  const rows = [P('A', 1, 1, 'Completo'), P('B', 2, 2, 'Completo'), P('C', 0, 0, 'No solicitado'), SP('1')], o = una(rows, ['a', 'b', 'c', 'c']);
  assert.deepEqual(o.map(x => x.i), [0, 1, 2]); assert.equal(o[0].r, rows[0]);
  assert.equal(una([P('A', 1, 1, 'Completo'), P('B', 1, 1, 'Completo', { Und: 'Kg' })]).length, 2);
});
test('2+ OCs: one row per OC, earliest completed first, totals kept', () => {
  const ps = (...a) => a.map(([oc, p, n = p]) => ({ oc, p, n })), K = ['Orden de compra', 'Pedido', 'Recibido', 'Rechazadas', 'Faltante', 'Excedente', 'Facturado', 'Estado', 'Revisión factura'];
  const f = (r, p) => reportePorOc(r, p).map(x => pick(x, ...K));
  assert.deepEqual(f(P('A', 18, 14, 'Faltante', { Facturado: '15', 'Revisión factura': 'x' }), ps(['C1', 12], ['C2', 6])),
    [['C1', '12', '12', '', '', '', '12', 'Completo', 'OK'], ['C2', '6', '2', '', '4', '', '3', 'Faltante', 'Cobra 1 pz no recibidas']]);
  assert.deepEqual(f(P('A', 10, 7, 'Rechazo', { Rechazadas: '3', Motivo: 'Dañada', Faltante: '' }), ps(['C1', 6], ['C2', 4])),
    [['C1', '6', '6', '', '', '', '', 'Completo', ''], ['C2', '4', '1', '3', '', '', '', 'Rechazo', '']]);
  assert.deepEqual(f(P('A', 10, 10, 'Excedente', { Excedente: 'Sí', Facturado: '12' }), ps(['C1', 6], ['C2', 4])).map(x => [x[5], x[6], x[7], x[8]]),
    [['', '6', 'Completo', 'OK'], ['Sí', '6', 'Excedente', 'Cobra 2 pz de más']]);
  assert.deepEqual(f(P('A', '5.00', '5.40', 'Completo (variación de báscula)', { Und: 'Kg', Faltante: '' }), ps(['C1', 2], ['C2', 3])).map(x => x.slice(1, 3).concat(x[7])),
    [['2.00', '2.00', 'Completo'], ['3.00', '3.40', 'Completo (variación de báscula)']]);
  // 12-pack written in piezas: 18 + 18 = 3 paquetes
  const pk = reportePorOc(P('A', 3, 3, 'Completo', { Und: 'Paquete', 'Pedido en OC': '36 piezas' }), ps(['C1', 1.5, 18], ['C2', 1.5, 18]));
  assert.deepEqual(pk.map(r => pick(r, 'Pedido', 'Recibido', 'Pedido en OC')), [['2', '2', '18 piezas'], ['1', '1', '18 piezas']]);
  assert.deepEqual(f(P('A', 4, 4, 'Completo'), ps(['C2', 4])).map(x => x.slice(0, 3)), [['C2', '4', '4']]);   // only on one of the OCs
  assert.deepEqual(f(P('A', 4, 2, 'Faltante', { 'Revisión factura': 'Llegó sin facturar: x' }), ps(['C1', 2], ['C2', 2])).map(x => x[8]), ['Llegó sin facturar: x', 'No facturado']);
});
test('2 OCs with an invoice each: every row carries its own folio', () => {
  const ps = [{ oc: 'C2614186', p: 21, n: 21 }, { oc: 'C2614197', p: 16, n: 16 }], f = v => reportePorOc(P('A', 37, 37, 'Completo', { 'Folio factura': v }), ps).map(r => r['Folio factura']);
  assert.deepEqual(f('RK 281245 (C2614186) / RK 281244 (C2614197)'), ['RK 281245', 'RK 281244']);
  assert.deepEqual(f('RK 281245 (C2614186)'), ['RK 281245', '']);          // the other wasn't readable
  assert.deepEqual(f('RK 1 / RK 2'), ['RK 1 / RK 2', 'RK 1 / RK 2']);      // older reviews
  assert.equal(reporteFolioOc('RK 1 (C1) / RK 2 (C2)', null), 'RK 1 / RK 2');
});
test('products on 2+ rows of the file: what has to be fixed by hand in Retool', () => {
  const R = (sku, oc, rec, o) => ({ 'SKU Calii': sku, Producto: 'P' + sku, Und: 'Pz', 'Orden de compra': oc, Recibido: String(rec), ...o });
  const f = reporteRepetidos([R('A', 'C1', 21), R('B', 'C1', 3), R('C', 'C1', 0), R('A', 'C2', 16), R('C', 'C2', 0), R('', 'C1', '1.10', { Producto: 'X', Und: 'Kg' }), R('', 'C2', '2.20', { Producto: 'x ', Und: 'Kg' })]);
  assert.deepEqual(f.map(x => [x.sku, x.total]), [['A', 37], ['C', 0], ['', 3.3]]);
  assert.deepEqual(f[0].partes, [{ oc: 'C1', n: 21 }, { oc: 'C2', n: 16 }]);
});
console.log(`${n} tests passed`);
