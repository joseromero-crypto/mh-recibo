// Invoice vs OC vs recibido (facturaProveedor-plan §7). Run: node tests/factura.test.mjs
// Evals the FACTURA-PURE block of index.html (single-file app, no build). The Arca case needs the gitignored fixtures
// (fixtures/arca-*.json, real business data); it is skipped when they are missing.
import { readFileSync, existsSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const block = html.slice(html.indexOf('/* FACTURA-PURE:BEGIN'), html.indexOf('/* FACTURA-PURE:END */'));
assert.ok(block.length > 100, 'FACTURA-PURE block not found');
const { facNormCode, facComparar, facMismoProveedor, facLigadas, facInicio, facObjetivo, facCierre, facFolios, facFacturas, facFilasDe, facFolioDe, fdrPartes, facRepetidos, facSinLectura, facElegirBody, facRecalcPares, facRecalcAplicar, facNombreChoca, facLeyoMenos, facParecido, facEnPiezas, facFotosOc, facFoliosOc, facFolioLimpio, facFolioTxt } =
  new Function(block + '\nreturn { facNormCode, facComparar, facMismoProveedor, facLigadas, facInicio, facObjetivo, facCierre, facFolios, facFacturas, facFilasDe, facFolioDe, fdrPartes, facRepetidos, facSinLectura, facElegirBody, facRecalcPares, facRecalcAplicar, facNombreChoca, facLeyoMenos, facParecido, facEnPiezas, facFotosOc, facFoliosOc, facFolioLimpio, facFolioTxt };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };

test('normCode = Invoice Reader lean/match.ts', () => {
  assert.equal(facNormCode('001177'), '1177');
  assert.equal(facNormCode('000'), '0');
  assert.equal(facNormCode('*138'), '138');
  assert.equal(facNormCode('ab-12 3'), 'AB123');
  assert.equal(facNormCode('0A12'), '0A12');   // not all digits: zeros stay
  assert.equal(facNormCode(null), '');
  assert.equal(facNormCode(7501055310487), '7501055310487');
});

test('supplier names', () => {
  assert.ok(facMismoProveedor('Arca Continental', 'DISTRIBUIDORA ARCA CONTINENTAL'));
  assert.ok(facMismoProveedor('LALA', 'Grupo Lala S.A.B. de C.V.'));
  assert.ok(!facMismoProveedor('Alpura', 'Arca Continental'));
});

test('suppliers whose invoice is not read (Mission: handwritten tickets)', () => {
  for (const p of ['Mission Foods', 'MISSION FOODS MEXICO', 'Mission Foods México S. de R.L.', 'Gruma (Mission)', 'mission'])
    assert.equal(facSinLectura(p), 'Mission: ticket escrito a mano', p);
  for (const p of ['Artemisa', 'Misión Distribuidora', 'Commission Foods', 'Gruma', 'Bimbo', '', null, undefined])
    assert.equal(facSinLectura(p), null, String(p));
});

test('picks sent back to Invoice Reader (elegir): when and what', () => {
  const base = { sessionId: 'mh-condesa__pd-bimbo__2026-12-09__1', readId: 'r1', sourceRow: 4, fila: { sourceRow: 4, sku: null, confident: false } };
  const body = { action: 'elegir', sessionId: base.sessionId, readId: 'r1', sourceRow: 4, sku: 'BIM123' };
  // a suggested candidate tapped, or a product found with «Buscar en la orden»: same call, the OC line's SKU Calii
  assert.deepEqual(facElegirBody({ ...base, pick: '7501000123456', sku: 'BIM123' }), body);
  // changed later to another product: sent again; the same product again: not
  assert.deepEqual(facElegirBody({ ...base, pick: '7501000999999', sku: 'BIM999', enviado: 'BIM123' }).sku, 'BIM999');
  assert.equal(facElegirBody({ ...base, pick: '7501000123456', sku: 'BIM123', enviado: 'BIM123' }), null);
  // a sure row corrected to another product: sent; accepting the sure product: not
  const segura = { sourceRow: 4, sku: 'BIM555', confident: true };
  assert.deepEqual(facElegirBody({ ...base, fila: segura, pick: '7501000123456', sku: 'BIM123' }), body);
  assert.equal(facElegirBody({ ...base, fila: segura, pick: '7501000555555', sku: 'BIM555' }), null);
  // OC-only / hand-added line (no read row), «No está en la orden», cleared pick, no SKU: nothing sent
  assert.equal(facElegirBody({ ...base, readId: null, pick: '7501000123456', sku: 'BIM123' }), null);
  assert.equal(facElegirBody({ ...base, sourceRow: null, pick: '7501000123456', sku: 'BIM123' }), null);
  assert.equal(facElegirBody({ ...base, pick: 'no_oc', sku: '' }), null);
  assert.equal(facElegirBody({ ...base, pick: null, sku: 'BIM123' }), null);
  assert.equal(facElegirBody({ ...base, pick: '7501000123456', sku: '' }), null);
});

const fx = f => join(root, 'fixtures', f);
if (['arca-C2642861-envio.json', 'arca-DNL-5695519398-record.json', 'arca-C2642861-cerrar.json'].every(f => existsSync(fx(f)))) {
  test('Arca DNL 5695519398 vs OC C2642861: zero flags', () => {
    const envio = JSON.parse(readFileSync(fx('arca-C2642861-envio.json'), 'utf8'));
    const rec = JSON.parse(readFileSync(fx('arca-DNL-5695519398-record.json'), 'utf8'));
    const { lineas_todas } = JSON.parse(readFileSync(fx('arca-C2642861-cerrar.json'), 'utf8'));
    assert.equal(rec.rows.length, 19);
    assert.ok(rec.rows.every(r => r.confident));
    const r = facComparar({ lines: envio.lines, todas: lineas_todas, rows: rec.rows });
    assert.equal(r.lineas.length, 19, 'every row linked to its own OC line');
    assert.ok(r.lineas.every(x => x.filas.length === 1));
    assert.ok(r.lineas.every(x => x.facturado === x.recibido), 'piezas = recibido on every line');
    assert.ok(r.lineas.every(x => x.facturado <= x.pedido), 'none billed over esperado');
    assert.equal(r.piezas.facturadas, 223);
    assert.equal(r.no_solicitados.length, 0);
    assert.equal(r.no_identificados.length, 0);
    assert.equal(r.flagged.length, 0);
    assert.ok(r.limpia);
    const billed = new Set(r.lineas.map(x => x.sku_key));
    const notBilled = envio.lines.filter(l => !billed.has(l.sku_key));
    assert.equal(notBilled.length, 6);
    const rcv = new Map(lineas_todas.map(t => [t.sku_key, t.recibido]));
    assert.ok(notBilled.every(l => rcv.get(l.sku_key) === 0), 'the 6 not billed were received 0: no flag');
  });
} else console.log('skip Arca (fixtures/arca-*.json missing)');

// Synthetic order: every case of §7 in one invoice.
const L = (sku_key, producto, esperado, extra = {}) => ({ sku_key, barcode: sku_key, producto, kgpz: 'Pz', esperado, sku_marca: '', ...extra });
const lines = [
  L('7500000000011', 'Yoghurt fresa 1L', 10, { sku_marca: '001177' }),
  L('7500000000028', 'Yoghurt durazno 1L', 6),
  L('7500000000035', 'Queso panela 400g', 4),
  L('7500000000042', 'Jamón pavo', 2, { kgpz: 'Kg' }),
  L('7500000000059', 'Leche entera 1L', 12, { sku_marca: 'X9' }),
  L('7500000000066', 'Leche light 1L', 12, { sku_marca: 'X9' }),   // shares sku_marca with the line above
  L('7500000000073', 'Crema 200ml', 8),
  L('name:mantequilla', 'Mantequilla', 5),
];
const T = (sku_key, pedido, recibido, kgpz = 'Pz') => ({ sku_key, pedido, recibido, kgpz });
const todas = [T('7500000000011', 10, 6), T('7500000000028', 6, 6), T('7500000000035', 4, 4), T('7500000000042', 2, 1.8, 'Kg'),
  T('7500000000059', 12, 12), T('7500000000066', 12, 12), T('7500000000073', 8, 8), T('name:mantequilla', 5, 0)];
const R = (sourceRow, matchKeys, piezas, extra = {}) => ({ sourceRow, matchKeys, piezas, confident: true, quantityOk: true, productName: 'P' + sourceRow,
  printedDescription: '', printedCodes: [], candidates: [], ...extra });
const rows = [
  R(1, ['1177'], 12),                                   // leading zeros: OC '001177' → billed 12, pedido 10, recibido 6
  R(2, ['7500000000097'], 6, { productName: 'Yoghurt mango 1L' }), // wrong flavor, confident, not on the OC
  R(3, ['ZZ123'], 3, { confident: false, productName: null, candidates: [{ sku: 'ABC', name: 'Crema', score: 0.6, barcodes: ['7500000000073'], supplierSku: null }] }),
  R(4, ['7500000000035'], null, { quantityOk: false }),  // quantity unreadable
  R(5, ['7500000000042'], 2),                           // Kg line
  R(6, ['X9'], 12),                                     // matches two OC lines → ambiguous
  R(7, ['7500000000028'], 4),                           // 4 of 6, all fine
  R(8, ['7500000000028'], 2),                           // second row billing the same line: 6 total
];

test('synthetic: every case', () => {
  const r = facComparar({ lines, todas, rows });
  const by = Object.fromEntries(r.lineas.map(x => [x.sku_key, x]));
  const y = by['7500000000011'];
  assert.deepEqual([y.facturado, y.pedido, y.recibido, y.de_mas, y.no_fisico], [12, 10, 6, 2, 4]);
  assert.equal(r.no_solicitados.length, 1);
  assert.equal(r.no_solicitados[0].producto, 'Yoghurt mango 1L');
  assert.equal(r.no_identificados.length, 2);
  const [u, amb] = r.no_identificados;
  assert.equal(u.sourceRow, 3); assert.equal(u.ambiguo, false); assert.deepEqual(u.sugeridas, ['7500000000073']);
  assert.equal(amb.sourceRow, 6); assert.equal(amb.ambiguo, true); assert.deepEqual(amb.sugeridas, ['7500000000059', '7500000000066']);
  assert.equal(by['7500000000035'].revisar, 'cantidad'); assert.equal(by['7500000000035'].de_mas, undefined);
  assert.equal(by['7500000000042'].revisar, 'kg'); assert.equal(by['7500000000042'].no_fisico, undefined);
  const d = by['7500000000028'];
  assert.deepEqual([d.facturado, d.de_mas, d.no_fisico, d.filas.join()], [6, 0, 0, '7,8']);
  assert.ok(!by['name:mantequilla'], 'missing and not billed: not a flag');
  // received but not billed: the ambiguous pair (row 6 unresolved) and the crema (row 3 unresolved)
  assert.deepEqual(r.sin_facturar.map(x => x.sku_key), ['7500000000059', '7500000000066', '7500000000073']);
  assert.deepEqual(r.conteo, { no_solicitado: 1, de_mas: 1, no_fisico: 1, por_revisar: 2, no_identificado: 2, sin_facturar: 3 });
  assert.deepEqual(r.flagged.map(x => x.sku_key), ['7500000000011', '7500000000035', '7500000000042']);
  assert.equal(r.piezas.de_mas, 2); assert.equal(r.piezas.no_fisico, 4);
  assert.equal(r.piezas.facturadas, 12 + 6 + 3 + 12 + 4 + 2, 'pieces only: the Kg row and the unread quantity are out');
  assert.ok(!r.limpia);
});

test('synthetic: picks resolve no identificado', () => {
  const r = facComparar({ lines, todas, rows, picks: { 3: '7500000000073', 6: 'no_oc' } });
  assert.equal(r.no_identificados.length, 0);
  const c = r.lineas.find(x => x.sku_key === '7500000000073');
  assert.deepEqual([c.facturado, c.de_mas, c.no_fisico], [3, 0, 0]);
  assert.equal(r.no_solicitados.length, 2);
  assert.equal(r.no_solicitados[1].a_mano, true);
  // a pick pointing to a line that isn't in the order is ignored
  assert.equal(facComparar({ lines, todas, rows, picks: { 3: 'nope' } }).no_identificados.length, 2);
});

test('repeated pick: different invoice products on one OC line ask; one product billed twice does not', () => {
  const oc = [L('7501055901425', 'Leche deslactosada Alpura 1L', 12), L('7501056215538', 'Leche deslactosada Alpura 1L (4 Pack)', 12)];
  const row = (n, k, d) => ({ sourceRow: n, matchKeys: k, printedCodes: k.map(value => ({ value })), printedDescription: d, piezas: 12, quantityOk: true, candidates: [] });
  const run = (rs, picks) => facRepetidos({ lineas: facComparar({ lines: oc, todas: [], rows: rs, picks }).lineas, rows: rs, picks });
  const rs = [row(7, ['LEES025'], 'LECHE DESL PQ C4 1L'), row(9, ['LEES645'], 'LECHE SEMI DESLAC 1L')];
  const one = run(rs, { 7: '7501055901425', 9: '7501055901425' });   // Contry, as it happened
  assert.equal(one.length, 1); assert.deepEqual(one[0].filas.map(f => f.sourceRow), [7, 9]);
  assert.equal(run(rs, { 7: '7501056215538', 9: '7501055901425' }).length, 0, 'the right picks');
  assert.equal(run(rs, { 7: '7501055901425' }).length, 0, 'only one picked so far');
  assert.equal(run(rs, { 7: 'no_oc', 9: 'no_oc' }).length, 0);
  // one row linked by its code, the other by hand
  const m = [row(1, ['7501055901425'], 'LECHE A'), rs[0]];
  assert.equal(run(m, { 7: '7501055901425' }).length, 1);
  // same code, or no codes and the same text: one product billed twice
  assert.equal(run([row(1, ['X1'], 'A'), row(2, ['X1'], 'B')], { 1: '7501055901425', 2: '7501055901425' }).length, 0);
  assert.equal(run([row(1, [], 'Leche  x'), row(2, [], 'LECHE X')], { 1: '7501055901425', 2: '7501055901425' }).length, 0);
  // both linked by code: nobody picked anything
  assert.equal(run([row(1, ['7501055901425', 'A'], 'A'), row(2, ['7501055901425'], 'B')], {}).length, 0);
});

test('synthetic: billed for a line received 0', () => {
  const r = facComparar({ lines, todas, rows: [R(1, ['MANTEQUILLA'], 5)] });
  assert.equal(r.no_solicitados.length, 1, "a 'name:' sku_key is never a code");
  const r2 = facComparar({ lines: [L('123', 'A', 5)], todas: [T('123', 5, 0)], rows: [R(1, ['123'], 5)] });
  assert.deepEqual([r2.lineas[0].de_mas, r2.lineas[0].no_fisico], [0, 5]);
});

test('reads already linked to another reception', () => {
  const E = (session_id, detalle) => ({ session_id, detalle });
  const evs = [E('a', { read_id: 'r1' }), E('b', { read_id: 'r2' }), E('b', { read_id: 'r3' }), E('c', { read_id: 'r4' }), E('c', { manual: true, motivo: 'x' }), E('me', { read_id: 'r5' })];
  assert.deepEqual([...facLigadas(evs, 'me')].sort(), ['r1', 'r3'], "b moved to r3 (r2 free), c went manual (r4 free), my own r5 stays visible");
});

// Factura primero (2026-11-23): the invoice is compared with the OC first; the physical check looks for facObjetivo.
test('factura primero: start → targets → close', () => {
  const oc = [L('A1', 'Leche', 10), L('B2', 'Queso', 6), L('C3', 'Crema', 4), L('D4', 'Jamón', 2, { kgpz: 'Kg' }), L('E5', 'Yoghurt', 5)];
  const inv = [R(1, ['A1'], 8), R(2, ['B2'], 9), R(3, ['D4'], 2), R(4, ['Z9'], 3, { productName: 'Mango' })];
  const c = facComparar({ lines: oc, todas: [], rows: inv });   // nothing received yet
  const ini = facInicio(c);
  assert.ok(ini.lineas.every(x => !('no_fisico' in x) && !('recibido' in x)), 'no no_fisico at the start');
  assert.equal(ini.conteo.no_fisico, undefined); assert.equal(ini.piezas.no_fisico, undefined);
  assert.deepEqual(ini.no_solicitados.map(x => [x.producto, x.codigos.join()]), [['Mango', 'Z9']]);
  assert.ok(!ini.limpia);
  const by = new Map(ini.lineas.map(x => [x.sku_key, x]));
  assert.deepEqual(facObjetivo(by.get('A1'), 10), { obj: 8, fac: 8, de_mas: 0 }, 'billed less: look for 8');
  assert.deepEqual(facObjetivo(by.get('B2'), 6), { obj: 6, fac: 9, de_mas: 3 }, 'billed more: never above the OC');
  assert.deepEqual(facObjetivo(by.get('D4'), 2), { obj: 2, revisar: 'kg', fac: 2 }, 'Kg: against the OC');
  assert.deepEqual(facObjetivo(undefined, 4), { obj: 0, nofac: true }, 'not billed: nothing to look for');
  // Close: A1 got 7 of 8 billed, B2 6, crema not billed but 4 arrived, jamón 1.9 kg, yoghurt not billed nor received
  const todas = [T('A1', 10, 7), T('B2', 6, 6), T('C3', 4, 4), T('D4', 2, 1.9, 'Kg'), T('E5', 5, 0)];
  const f = facCierre(ini, todas), fb = new Map(f.lineas.map(x => [x.sku_key, x]));
  assert.deepEqual([fb.get('A1').no_fisico, fb.get('A1').de_mas], [1, 0]);
  assert.deepEqual([fb.get('B2').no_fisico, fb.get('B2').de_mas], [0, 3]);
  assert.equal(fb.get('D4').revisar, 'kg'); assert.equal(fb.get('D4').no_fisico, undefined);
  assert.deepEqual(f.sin_facturar, [{ sku_key: 'C3', producto: 'C3', kgpz: 'Pz', recibido: 4 }]);
  assert.deepEqual(f.conteo, { no_solicitado: 1, de_mas: 1, no_fisico: 1, por_revisar: 1, no_identificado: 0, sin_facturar: 1 });
  assert.deepEqual([f.piezas.no_fisico, f.piezas.de_mas], [1, 3]);
  assert.ok(!f.limpia);
  // Same numbers as comparing at the close the old way
  const old = facComparar({ lines: oc, todas, rows: inv });
  assert.deepEqual(f.lineas, old.lineas); assert.deepEqual(f.conteo, old.conteo); assert.deepEqual(f.piezas, old.piezas);
});

test('one invoice per OC in one read (Cumbres, Qualtia 2026-12-29): photo → OC, folio per OC', () => {
  const L = (k, a, b) => ({ sku_key: k, por_oc: [['C1', a], ['C2', b]].filter(x => x[1]).map(([oc, n]) => ({ oc, n })) });
  const lines = [L('ham', 21, 16), L('q', 18, 17), L('saus', 10, 10), L('only1', 3), L('only2', 0, 3)];
  const R = (sourceRow, photo, piezas) => ({ sourceRow, photo, piezas });
  const rows = [R(1, 1, 21), R(2, 1, 18), R(3, 1, 1), R(4, 1, 3), R(5, 2, 16), R(6, 2, 17), R(7, 2, 1), R(8, 2, 3)];
  const X = (sku_key, facturado, ...filas) => ({ sku_key, facturado, filas });
  const lineas = [X('ham', 37, 1, 5), X('q', 35, 2, 6), X('saus', 20, 3, 7), X('only1', 3, 4), X('only2', 3, 8)]; // saus: billed 1 + 1 cases of 10
  const g = facFotosOc(rows, lineas, lines);
  assert.deepEqual(g, [{ oc: 'C1', fotos: [1] }, { oc: 'C2', fotos: [2] }]);
  assert.deepEqual(facFoliosOc({ reference: 'RK 281245', rows }, g), {});                                    // one folio read: asked
  assert.deepEqual(facFoliosOc({ reference: 'RK 281245 / RK 281244', rows }, g), { C1: 'RK 281245', C2: 'RK 281244' });
  // Same products and quantities in both OCs, one invoice for both, one OC, older reader: not clear → nothing
  assert.equal(facFotosOc([R(1, 1, 10), R(2, 2, 10)], [X('saus', 20, 1, 2)], lines), null);
  assert.equal(facFotosOc([R(1, 1, 37), R(2, 2, 35)], [X('ham', 37, 1), X('q', 35, 2)], lines), null);
  assert.equal(facFotosOc(rows, lineas, lines.map(({ sku_key }) => ({ sku_key }))), null);
  assert.equal(facFotosOc(rows.map(x => ({ ...x, photo: undefined })), lineas, lines), null);
  assert.equal(facFolioLimpio(' B / 0096 (x) '), 'B/0096 x');
  assert.equal(facFolioTxt({ reference: 'A 1' }), 'A 1');
  assert.equal(facFolioTxt({ folios_oc: { C1: 'RK 1', C2: 'RK 2' } }), 'RK 1 (C1) / RK 2 (C2)');
});

test('two invoices in one upload: only the chosen photos are compared', () => {
  assert.deepEqual(facFolios('RK 262247 / RK 262246'), ['RK 262247', 'RK 262246']);
  assert.deepEqual(facFolios('RK/262247'), ['RK/262247']);
  assert.deepEqual(facFolios(null), []);
  const row = (sourceRow, photo, piezas) => ({ sourceRow, photo, piezas, quantityOk: true, confident: true, matchKeys: ['777'], productName: 'X', candidates: [], printedCodes: [] });
  const r = { reference: 'RK 262247 / RK 262246', rows: [row(1, 1, 30), row(2, 2, 30)] };
  const f = facFacturas(r);
  assert.deepEqual(f.grupos.map(g => [g.foto, g.folio, g.piezas]), [[1, 'RK 262247', 30], [2, 'RK 262246', 30]]);
  const lines = [{ sku_key: '777', barcode: '777', producto: 'X', kgpz: 'Pz', esperado: 30 }];
  assert.equal(facComparar({ lines, rows: facFilasDe(r, null) }).lineas[0].de_mas, 30);   // what Cumbres saw
  assert.equal(facComparar({ lines, rows: facFilasDe(r, [1]) }).lineas[0].de_mas, 0);
  assert.equal(facFolioDe(r, [1]), 'RK 262247');
  assert.equal(facFolioDe(r, null), 'RK 262247 / RK 262246');
  assert.equal(facFacturas({ reference: 'A 1', rows: r.rows }), null);                      // one folio, two pages
  assert.equal(facFacturas({ reference: r.reference, rows: [{ ...row(1, 1, 5), photo: undefined }] }), null); // older reader
  assert.equal(facFacturas({ reference: r.reference, rows: [...r.rows, row(3, 3, 1)] }).grupos[0].folio, null); // 2 folios, 3 photos
  const e = (d) => [{ session_id: 'a', detalle: { read_id: 'r1', ...d } }];
  assert.ok(facLigadas(e({}), 'b').has('r1'));
  assert.ok(!facLigadas(e({ fotos: [1] }), 'b').has('r1'));
});

test('FDR: facturado − recibido, whatever the reason', () => {
  const x = (facturado, pedido, recibido) => ({ facturado, pedido, recibido, de_mas: Math.max(0, facturado - pedido), no_fisico: Math.max(0, Math.min(facturado, pedido) - recibido) });
  assert.deepEqual(fdrPartes(x(5, 5, 2), 0), { rechazo: 0, no_llego: 3, de_mas: 0, a_mano: false });
  assert.deepEqual(fdrPartes(x(9, 9, 7), 1), { rechazo: 1, no_llego: 1, de_mas: 0, a_mano: false });
  assert.deepEqual(fdrPartes(x(60, 30, 30), 0), { rechazo: 0, no_llego: 0, de_mas: 30, a_mano: false });
  assert.equal(fdrPartes(x(8, 12, 8), 2).rechazo, 0);          // rejected pieces the invoice doesn't charge
  for (let f = 0; f < 8; f++) for (let p = 0; p < 8; p++) for (let rec = 0; rec <= Math.min(f, p); rec++) for (let rj = 0; rj < 5; rj++) {
    const o = fdrPartes(x(f, p, rec), rj); assert.equal(o.rechazo + o.no_llego + o.de_mas, f - rec);
  }
  assert.deepEqual(fdrPartes({ revisar: 'kg', facturado: 4 }, 1), { rechazo: 1, no_llego: 0, de_mas: 0, a_mano: true });
});

test('quantity re-checked with the picked product (CH Guadalupe D&D Carlos V 2026-12-09)', () => {
  // OC 10 Pz; the invoice row «DULCE CARLOS V SIN AZUCAR 10/17GR» Pza 1, code 07-0199 not in Masterview: no product, «sure» 1.
  const lines = [{ sku_key: '7501058617736', barcode: '7501058617736', producto: 'Chocolate con leche sin azúcar Carlos V 17g', kgpz: 'Pz', esperado: 10 },
    { sku_key: '7501058638083', barcode: '7501058638083', producto: 'Chocolate con leche original Carlos V 18g', kgpz: 'Pz', esperado: 176 }];
  const row = { sourceRow: 38, matchKeys: ['70199'], piezas: 1, confident: false, quantityOk: true, printedCodes: [{ value: '07-0199' }], candidates: [], notes: ['elegir producto (sin código coincidente)'] };
  const sure = { sourceRow: 40, matchKeys: ['7501058638083'], piezas: 176, confident: true, quantityOk: true, printedCodes: [{ value: '7501058638083' }], candidates: [], notes: [] };
  const picks = { 38: '7501058617736' };
  // Before: the pick took the read's «sure» 1 → 9 short.
  let c = facComparar({ lines, rows: [row, sure], picks });
  assert.deepEqual([c.lineas[0].facturado, c.dudas.length], [1, 0]);
  // Only the unsure-product row is sent, with the line's SKU Calii; the sure row isn't.
  const pares = facRecalcPares([row, sure], c.lineas, k => k === '7501058617736' ? 'TLC308' : 'WUO233');
  assert.deepEqual(pares, [{ sourceRow: 38, sku: 'TLC308' }]);
  // Waiting or failed: unsure, never the read's 1.
  for (const estado of ['pend', 'error']) {
    c = facComparar({ lines, rows: facRecalcAplicar([row, sure], pares, { estado }), picks });
    assert.deepEqual([c.lineas[0].revisar, c.dudas.map(d => d.sourceRow)], ['cantidad', [38]]);
  }
  // Invoice Reader's answer: «¿1 piezas o 1 caja de 10 (= 10 pz)?» → the OC's 10 settles it.
  const got = { estado: 'ok', rows: new Map([[38, { sourceRow: 38, piezas: 1, quantityOk: false, retoolUnit: 'pieza', packKind: null,
    notes: ['elegir producto (sin código coincidente)', 'la factura dice 10 por unidad: ¿1 piezas o 1 caja de 10 (= 10 pz)?; el catálogo compra por caja de 10'] }]]) };
  const rows = facRecalcAplicar([row, sure], pares, got);
  assert.match(rows[0].notes[0], /caja de 10/);
  assert.equal(rows[1], sure);
  c = facComparar({ lines, rows, picks });
  assert.deepEqual([c.lineas[0].facturado, c.lineas[0].cantidad_oc, c.dudas.length], [10, true, 0]);
  // A line with no SKU Calii can't be re-checked: sent without it, the row stays unsure.
  assert.deepEqual(facRecalcPares([row], c.lineas, () => ''), [{ sourceRow: 38, sku: '' }]);
});

test('invoice in cases = the OC\'s Cajas (GEPP Zapopan 2026-12-11: 7 Up 2.5L OC 8, Cajas 1, read 1)', () => {
  const L = (k, p, e, cajas) => ({ sku_key: k, barcode: k, producto: p, kgpz: 'Pz', esperado: e, cajas });
  const R = (sourceRow, k, piezas, extra = {}) => ({ sourceRow, matchKeys: [k], piezas, confident: true, quantityOk: true, productName: 'P', printedCodes: [], candidates: [], ...extra });
  const lines = [L('7501022014639', 'Refresco 7 Up 2.5L', 8, 1), L('7501022015551', 'Refresco Manzanita Sol 2.5L', 8, 1), L('7501022014585', 'Refresco 7 Up 600ml', 12, 1),
    L('7501055300075', 'Refresco Coca Cola 2.5L', 16, 2), L('7501086801138', 'Agua natural Epura 5L', 28)];
  // read = Cajas → OC pieces, «la factura imprime» keeps the read number; read = OC stays; no Cajas stays
  let c = facComparar({ lines, rows: [R(3, '7501022014639', 1), R(8, '7501022015551', 1, { quantityOk: false }), R(9, '7501022014585', 12), R(10, '7501055300075', 2), R(11, '7501086801138', 1)] });
  assert.deepEqual(c.lineas.map(x => [x.facturado, x.factura_imprime, x.revisar, x.de_mas]),
    [[8, 1, undefined, 0], [8, 1, undefined, 0], [12, undefined, undefined, 0], [16, 2, undefined, 0], [1, undefined, undefined, 0]]);
  assert.deepEqual(c.lineas[0].cajas_oc, { cajas: 1, caja: 8 });
  assert.equal(c.dudas.length, 0); assert.equal(c.piezas.facturadas, 45);
  // other small numbers stay as read (1 on Cajas 2), a typed quantity is never scaled, a 0 is still unread
  c = facComparar({ lines, rows: [R(10, '7501055300075', 1), R(3, '7501022014639', 1)], picks: { q3: 1 } });
  assert.deepEqual(c.lineas.map(x => [x.facturado, x.cajas_oc]), [[1, undefined], [1, undefined]]);
  c = facComparar({ lines, rows: [R(3, '7501022014639', 0)] });
  assert.deepEqual([c.lineas[0].revisar, c.dudas.length], ['cantidad', 1]);
  // Cajas = OC (Arca writes it so) or OC not a multiple: never scaled
  c = facComparar({ lines: [L('1', 'X 600ml', 12, 12), L('2', 'Y 1L', 10, 3)], rows: [R(1, '1', 12), R(2, '2', 3)] });
  assert.deepEqual(c.lineas.map(x => x.facturado), [12, 3]);
});

test('unsure quantity (Avícola, Bachoco Huevo 2026-11-25): the OC settles it, else the auxiliar does', () => {
  const L = (k, p, e) => ({ sku_key: k, barcode: k, producto: p, kgpz: 'Pz', esperado: e });
  const lines = [L('7501101525018', 'Huevo blanco Bachoco caja 18pz', 40), L('7501101525513', 'Huevo blanco Bachoco caja 30pz', 20), L('7501101524202', 'Huevo 12pz', 30)];
  const R = (sourceRow, k, piezas, note) => ({ sourceRow, matchKeys: [k], piezas, confident: true, quantityOk: false, productName: 'P', printedCodes: [{ value: 'c' + sourceRow }],
    candidates: [], packKind: 'contenido', retoolUnit: 'pieza', notes: note ? [note] : [] });
  // real read: 40 and 20 under «Pieza/Caja», both unsure → equal to the OC: settled, nothing asked
  const real = [R(1, '7501101525018', 40, '¿40 piezas o 40 cajas (= 800 pz)? El catálogo compra por caja de 20'), R(2, '7501101525513', 20, '¿20 piezas o 20 cajas (= 200 pz)? El catálogo compra por caja de 10')];
  let r = facComparar({ lines, rows: real });
  assert.equal(r.dudas.length, 0);
  assert.deepEqual(r.lineas.map(x => [x.facturado, x.revisar, x.cantidad_oc]), [[40, undefined, true], [20, undefined, true]]);
  assert.equal(r.conteo.por_revisar, 0); assert.equal(r.piezas.facturadas, 60);
  // the case reading from the note adds up to the OC: 3 cajas de 10 = 30
  r = facComparar({ lines, rows: [R(3, '7501101524202', 3, '¿3 piezas o 3 cajas (= 30 pz)? El catálogo compra por caja de 10')] });
  assert.deepEqual([r.lineas[0].facturado, r.dudas.length], [30, 0]);
  // neither adds up → asked; unread → asked; answered → compared with the typed number
  const odd = [R(1, '7501101525018', 2, '¿2 piezas o 2 cajas (= 40 pz)? x'), R(2, '7501101525513', 1, '¿1 piezas o 1 cajas (= 10 pz)? El catálogo compra por caja de 10'), R(3, '7501101524202', null)];
  r = facComparar({ lines, rows: odd });
  assert.deepEqual(r.dudas.map(d => [d.sourceRow, d.piezas, d.alt, d.caja]), [[2, 1, 10, 10], [3, null, null, null]]);
  assert.equal(r.lineas[0].facturado, 40);
  assert.deepEqual(r.lineas.slice(1).map(x => [x.revisar, x.facturado]), [['cantidad', null], ['cantidad', null]]);
  r = facComparar({ lines, rows: odd, picks: { q2: 10, q3: 30 } });
  assert.equal(r.dudas.length, 0);
  assert.deepEqual(r.lineas.slice(1).map(x => [x.facturado, x.de_mas, x.cantidad_mano]), [[10, 0, true], [30, 0, true]]);
  assert.equal(r.piezas.facturadas, 80);
  // Kg and pack lines keep «revisar a mano»
  r = facComparar({ lines: [{ ...lines[0], kgpz: 'Kg' }], rows: [R(1, '7501101525018', 40)] });
  assert.deepEqual([r.lineas[0].revisar, r.dudas.length], ['kg', 0]);
});

test('columns disagree (GPE Arca 2026-11-30): «CAJAS c × n pz/caja = m, pero PIEZAS dice p» always asks', () => {
  const L = (k, p, e) => ({ sku_key: k, barcode: k, producto: p, kgpz: 'Pz', esperado: e });
  const R = (sourceRow, k, piezas, note) => ({ sourceRow, matchKeys: [k], piezas, confident: true, quantityOk: false, productName: 'P', printedCodes: [{ value: 'c' + sourceRow }],
    candidates: [], packKind: null, retoolUnit: 'pieza', notes: note ? [note] : [] });
  const lines = [L('7501055321681', 'Refresco Coca Cola Sin Azúcar 2.5L', 24), L('7501055310487', 'Agua natural Ciel 5L', 12)];
  const rows = [R(4, '7501055321681', 3, 'CAJAS 1 × 8 pz/caja = 8, pero PIEZAS dice 3'), R(3, '7501055310487', 24, 'CAJAS 3 × 4 pz/caja = 12, pero PIEZAS dice 24')];
  let r = facComparar({ lines, rows });
  // 3 × 8 = 24 = OC, but that 3 belonged to the next row: asked anyway, with «Son 3 cajas de 8 = 24 piezas» offered
  assert.deepEqual(r.dudas.map(d => [d.sourceRow, d.piezas, d.alt, d.caja]), [[4, 3, 24, 8], [3, 24, 96, 4]]);
  assert.deepEqual(r.lineas.map(x => [x.facturado, x.revisar]), [[null, 'cantidad'], [null, 'cantidad']]);
  r = facComparar({ lines, rows, picks: { q4: 24, q3: 12 } });
  assert.deepEqual(r.lineas.map(x => [x.facturado, x.de_mas]), [[24, 0], [12, 0]]);
});

test('quantity 0 is a misread, and a read mostly without quantities is bad (CH Guadalupe D&D 2026-12-09)', () => {
  const L = (k, e, kgpz = 'Pz') => ({ sku_key: k, barcode: k, producto: 'Producto ' + k, kgpz, esperado: e });
  const R = (sourceRow, k, piezas) => ({ sourceRow, matchKeys: [k], piezas, confident: true, quantityOk: true, productName: 'P', printedCodes: [{ value: k }],
    candidates: [], packKind: null, retoolUnit: 'pieza', notes: [] });
  // one row read 0 on a 6-row invoice: asked like an unread quantity (no «Son 0 piezas»), the line is not «cobra 0»
  const lines = [1, 2, 3, 4, 5, 6].map(i => L('75010000000' + i, 10 * i));
  let rows = lines.map((l, i) => R(i + 1, l.sku_key, i === 2 ? 0 : l.esperado));
  let r = facComparar({ lines, rows });
  assert.deepEqual(r.dudas.map(d => [d.sourceRow, d.piezas]), [[3, null]]);
  assert.deepEqual([r.lineas[2].revisar, r.lineas[2].facturado], ['cantidad', null]);
  assert.equal(r.lectura_mala, null); assert.equal(r.limpia, false);
  // typed answer, 0 included, settles it
  r = facComparar({ lines, rows, picks: { q3: 0 } });
  assert.deepEqual([r.dudas.length, r.lineas[2].facturado], [0, 0]);
  // D&D: nearly every row 0 → lectura_mala; typing them shrinks it until it's gone
  rows = lines.map((l, i) => R(i + 1, l.sku_key, i < 5 ? 0 : l.esperado));
  r = facComparar({ lines, rows });
  assert.deepEqual(r.lectura_mala, { vacias: 5, filas: 6 }); assert.equal(r.dudas.length, 5);
  assert.equal(facComparar({ lines, rows, picks: { q1: 10, q2: 20 } }).lectura_mala.vacias, 3);
  assert.equal(facComparar({ lines, rows, picks: { q1: 10, q2: 20, q3: 30 } }).lectura_mala, null);
  // null counts too; Kg rows count; fewer than 4 rows never flags
  rows = lines.map((l, i) => R(i + 1, l.sku_key, i < 3 ? null : l.esperado));
  assert.deepEqual(facComparar({ lines, rows }).lectura_mala, { vacias: 3, filas: 6 });
  const kg = [L('7502', 3, 'Kg'), L('7503', 2, 'Kg'), L('7504', 1, 'Kg'), L('7505', 1, 'Kg')];
  r = facComparar({ lines: kg, rows: kg.map((l, i) => R(i + 1, l.sku_key, i < 2 ? 0 : l.esperado)) });
  assert.deepEqual([r.lectura_mala, r.lineas[0].revisar, r.lineas[0].facturado], [{ vacias: 2, filas: 4 }, 'kg', null]);
  assert.equal(facComparar({ lines, rows: [R(1, lines[0].sku_key, 0), R(2, lines[1].sku_key, 0), R(3, lines[2].sku_key, 0)] }).lectura_mala, null);
});

test('name check on a code link (2026-12-11): text naming another product or size asks, a pick answers', () => {
  const ch = facNombreChoca;
  // real Arca / Alpura text against the product received: no alarm (g and ml read alike)
  for (const [t, p] of [['T CH AGUA Mineral 1.50 L NR PET 6', 'Agua mineral Topo Chico 1.5L'], ['ADES FRUTAL MANZAN 946 ML NR TPK 3', 'Leche de soya sabor manzana Ades 946ml'],
    ['LECHE DESL PQ C4 1L', 'Leche deslactosada Alpura 1L (4 Pack)'], ['YOGHURT BEB FRESA DESL 220G', 'Yoghurt bebible de fresa deslactosado Alpura 220ml'],
    ['COCA-COLA 2.50 L NR PET 8', 'Refresco Coca Cola 2.5L'], ['', 'Algo'], ['Mantequilla', 'Mantequilla']]) assert.equal(ch(t, p), null, t);
  assert.equal(ch('COCA-COLA 355 ML NR LAT 24', 'Refresco Coca Cola 235ml (8-Pack)'), 'tamano');
  assert.equal(ch('FRUTSI UVA 250 ML', 'Jugo de durazno Del Valle 250ml'), 'palabra');
  const oc = [{ sku_key: '111', producto: 'Refresco Coca Cola 235ml (8-Pack)', esperado: 10 }, { sku_key: '222', producto: 'Refresco Coca Cola 355ml (12-pack)', esperado: 5 }];
  const rows = [{ sourceRow: 1, matchKeys: ['111'], piezas: 5, confident: true, quantityOk: true, printedDescription: 'COCA-COLA 355 ML NR LAT 24', printedCodes: [], candidates: [] }];
  const a = facComparar({ lines: oc, todas: [], rows });
  assert.equal(a.lineas.length, 0); assert.equal(a.no_identificados.length, 1);
  assert.deepEqual([a.no_identificados[0].sugeridas, a.no_identificados[0].choca.motivo], [['111'], 'tamano']);
  assert.equal(facComparar({ lines: oc, todas: [], rows, picks: { 1: '222' } }).lineas[0].sku_key, '222');
  assert.equal(facComparar({ lines: oc, todas: [], rows, picks: { 1: '111' } }).lineas[0].sku_key, '111');
  assert.equal(facComparar({ lines: oc, todas: [], rows, porNombre: false }).lineas[0].sku_key, '111');   // automatic re-comparison
});

test('invoice read less than what arrived (2026-12-11): leyo_menos, never de más / no_fisico', () => {
  const oc = [{ sku_key: '111', producto: 'Galletas 100g', esperado: 10 }];
  const rows = [{ sourceRow: 1, matchKeys: ['111'], piezas: 6, confident: true, quantityOk: true, printedDescription: '', printedCodes: [], candidates: [] }];
  const x = facComparar({ lines: oc, todas: [{ sku_key: '111', pedido: 10, recibido: 10 }], rows }).lineas[0];
  assert.deepEqual([x.facturado, x.de_mas, x.no_fisico, x.leyo_menos], [6, 0, 0, 4]);
  const y = facCierre({ lineas: [{ sku_key: '111', pedido: 10, facturado: 6, kgpz: 'Pz' }] }, [{ sku_key: '111', pedido: 10, recibido: 8 }]).lineas[0];
  assert.deepEqual([y.no_fisico, y.leyo_menos], [0, 2]);
  assert.equal(facLeyoMenos(6, 12, 10), 4); assert.equal(facLeyoMenos(6, 5, 10), 0);
});

test('name suggestions among unbilled OC lines (Condesa Fudsend 2026-12-11)', () => {
  const L = (k, p, q) => ({ sku_key: k, producto: p, esperado: q, kgpz: 'Pz', barcode: k });
  const oc = [L('818290016935', 'Crema para café vainilla Chobani 710ml', 6), L('851168001039', 'Tahini regular Al Arz 453g', 12),
    L('818290015365', 'Yoghurt griego 20g proteína mango Chobani 190g', 12), L('818290019097', 'Yoghurt griego durazno 0% azúcar Chobani 150g', 12),
    L('818290018311', 'Yoghurt griego mora azul 0% azúcar Chobani 150g', 12)];
  const row = (n, keys, txt, piezas = null, confident = false) => ({ sourceRow: n, matchKeys: keys, piezas, confident, quantityOk: true, printedDescription: txt, printedCodes: keys.map(v => ({ value: v })), candidates: [] });
  const rows = [row(1, ['818290016935'], 'CREMA VAINILLA', 6, true), row(2, ['818290015365'], 'MANGO', 12, true),
    row(7, ['1928'], '12/5.3oz Zero Sugar Yogurt Peach'), row(8, ['1923'], '12/5.3 Chobani Zero Yogurt Blueberry')];
  const c = facComparar({ lines: oc, todas: [], rows });
  const by = Object.fromEntries(c.no_identificados.map(x => [x.sourceRow, x]));
  assert.equal(by[7].parecidas[0], '818290019097');   // durazno first: azúcar + yogurt + peach→durazno + 5.3 oz = 150 g
  assert.equal(by[8].parecidas[0], '818290018311');   // mora azul first
  for (const x of c.no_identificados) {
    assert.deepEqual(x.sugeridas, []);                 // codes only: facAjena never sees name likeness
    assert.ok(!x.parecidas.includes('818290015365'));  // mango is billed by row 2
    assert.ok(!x.parecidas.includes('851168001039'));  // tahini shares nothing
  }
  assert.ok(facParecido('5.3 oz yogurt', 'Yogur 150 g') >= 3);
  assert.equal(facParecido('EXHIBIDOR PROMOCIONAL', 'Yoghurt griego durazno Chobani 150g'), 0);
});

test('«¿Llegaron n piezas?» Sí: a line read as cases goes back to the invoice number (Zapopan Arca 2026-12-15)', () => {
  const L = (k, p, e, cajas) => ({ sku_key: k, barcode: k, producto: p, kgpz: 'Pz', esperado: e, cajas });
  const R = (n, k, piezas) => ({ sourceRow: n, matchKeys: [k], piezas, confident: true, quantityOk: true, productName: 'P', printedCodes: [], candidates: [] });
  const lines = [L('21136010480', 'Agua mineral Topo Chico 1.5L', 36, 6), L('7501055310487', 'Agua natural Ciel 5L', 48, 12)];
  const rows = [R(2, '21136010480', 6), R(5, '7501055310487', 8)];
  const ini = facInicio(facComparar({ lines, rows }));
  assert.deepEqual([ini.lineas[0].facturado, ini.piezas.facturadas], [36, 44]);
  const todas = ya => [{ sku_key: '21136010480', pedido: 36, recibido: 6, fac_piezas: ya }, { sku_key: '7501055310487', pedido: 48, recibido: 8 }];
  // not answered: 30 «no llegó»; answered: billed 6, nothing missing, in the close and in a later re-comparison
  assert.equal(facCierre(ini, todas()).lineas[0].no_fisico, 30);
  for (const c of [facCierre(ini, todas(6)), facComparar({ lines, todas: todas(6), rows })]) {
    assert.deepEqual([c.lineas[0].facturado, c.lineas[0].no_fisico, c.lineas[0].de_mas, c.lineas[0].cajas_oc, c.piezas.facturadas, c.limpia], [6, 0, 0, undefined, 14, true]);
    assert.deepEqual(fdrPartes(c.lineas[0], 0), { rechazo: 0, no_llego: 0, de_mas: 0, a_mano: false });
  }
  assert.equal(ini.lineas[0].facturado, 36);                                  // the start's event isn't mutated
  assert.deepEqual(facObjetivo(facEnPiezas(ini.lineas[0], 6), 36), { obj: 6, fac: 6, de_mas: 0 });
  assert.equal(facEnPiezas(ini.lineas[0], 5), ini.lineas[0]);                 // another number: left as it was
  assert.equal(facEnPiezas(ini.lineas[1], 8), ini.lineas[1]);                 // never read as cases
});

test('invoice row with no code in common: exact name of one OC line (Zapopan Mojica 2026-12-10)', () => {
  const l = { sku_key: 'name:cajeta clasica mojica 500g', barcode: '', producto: 'Cajeta clásica Mojica 500g', kgpz: 'Pz', esperado: 2 };
  const R = o => Object.assign({ sourceRow: 1, matchKeys: ['CM5'], piezas: 2, confident: true, quantityOk: true, productName: 'Cajeta clásica Mojica 500g ', printedCodes: [], candidates: [] }, o);
  const c = (lines, r, picks) => facComparar({ lines, todas: [{ sku_key: l.sku_key, pedido: 2, recibido: 2 }], rows: [r], picks });
  const ok = c([l], R()); assert.deepEqual([ok.lineas.length, ok.no_solicitados.length, ok.limpia], [1, 0, true]);
  assert.equal(c([l], R({ productName: 'Cajeta clásica Mojica 300g' })).no_solicitados.length, 1);   // another size: no
  assert.equal(c([l], R({ confident: false })).no_identificados.length, 1);                          // not sure: asked as before
  assert.equal(c([l], R(), { 1: 'no_oc' }).no_solicitados.length, 1);                                // the receptor's answer wins
  assert.equal(c([l, { ...l, sku_key: '99', barcode: '99' }], R()).no_solicitados.length, 1);        // two lines: nobody knows
});

test('billed in kg, ordered in pieces (CH Guadalupe Buchakas 2026-12-28)', () => {
  const L = (k, p, e) => ({ sku_key: k, barcode: k, producto: p, kgpz: 'Pz', esperado: e });
  const R = (k, kg, o) => Object.assign({ sourceRow: 1, matchKeys: [k], piezas: kg, confident: true, quantityOk: false, productName: 'P', printedUnit: 'KG', printedCodes: [], candidates: [],
    notes: [`facturado en kg (${kg} kg): elige el producto y confirma si Retool lo cuenta en kg o en piezas`] }, o);
  const c = (l, rows, picks) => facComparar({ lines: [l], rows, picks });
  // the converted kilos are the OC: settled, nothing asked, and the line remembers the kilos printed
  let r = c(L('1', 'Asado de puerco Calii 500g', 40), [R('1', 20)]);
  assert.deepEqual([r.dudas.length, r.lineas[0].facturado, r.lineas[0].factura_kg, r.lineas[0].de_mas], [0, 40, 20, 0]);
  // they aren't: asked with the conversion; either answer is taken as pieces
  r = c(L('1', 'Asado de puerco Calii 500g', 40), [R('1', 15)]);
  assert.deepEqual(r.dudas[0].kg, { kg: 15, g: 500, pz: 30 });
  assert.deepEqual([30, 15].map(q => { const x = c(L('1', 'Asado de puerco Calii 500g', 40), [R('1', 15)], { q1: q }).lineas[0]; return [x.facturado, x.factura_kg]; }), [[30, 15], [15, undefined]]);
  assert.equal(c(L('1', 'Molida de res 1.5 kg', 4), [R('1', 6.06)]).lineas[0].facturado, 4);
  // no weight, or «(5pz)»: asked without a conversion. Pieces rows are untouched
  assert.deepEqual(c(L('1', 'Burritos Calii 250g (5pz)', 60), [R('1', 20)]).dudas[0].kg, { kg: 20, g: null, pz: null });
  assert.equal(c(L('1', 'Asado Calii 500g', 40), [R('1', 15, { printedUnit: 'PZ', notes: ['¿15 piezas o cajas?'] })]).dudas[0].kg, undefined);
});

console.log(`${n} tests passed`);
