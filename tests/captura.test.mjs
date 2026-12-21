// Captura: state of each closed supplier order and the combined CSV (CAPTURA-PURE). Run: node tests/captura.test.mjs — synthetic rows.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const block = html.slice(html.indexOf('/* CAPTURA-PURE:BEGIN'), html.indexOf('/* CAPTURA-PURE:END */'));
assert.ok(block.length > 100, 'CAPTURA-PURE block not found');
const { capOrdenes, capJuntar } = new Function(block + '\nreturn { capOrdenes, capJuntar };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const dia = ts => ts.slice(0, 10);
const ev = (id, tipo, o = {}) => Object.assign({ id, session_id: 's', tipo, ts: `2026-12-21T10:${String(id).padStart(2, '0')}:00Z` }, o);
const cap = (id, ok = true, o = {}) => ev(id, 'captura', { accion: 'capturada', ok, ...o });
const des = (id, o = {}) => ev(id, 'captura', { accion: 'descarga', ...o });
const uno = (...e) => capOrdenes(e, dia, '2026-12-21')[0];

test('closed → pend; downloaded → desc; captured → cap; Quitar → back to desc', () => {
  assert.equal(uno(ev(1, 'cerrar')).estado, 'pend');
  assert.equal(uno(ev(1, 'cerrar'), des(2, { cierre: 1 })).estado, 'desc');
  assert.equal(uno(ev(1, 'cerrar'), des(2, { cierre: 1 }), cap(3, true, { cierre: 1 })).estado, 'cap');
  assert.equal(uno(ev(1, 'cerrar'), des(2, { cierre: 1 }), cap(3), cap(4, false)).estado, 'desc');
});
test('downloading a captured order again keeps it captured', () => assert.equal(uno(ev(1, 'cerrar'), cap(2), des(3)).estado, 'cap'));
test('corrected after a mark → pend with the reason, same closing day', () => {
  const a = uno(ev(1, 'cerrar'), des(2, { cierre: 1 }), ev(5, 'cerrar', { ts: '2026-12-22T08:00:00Z' }));
  assert.deepEqual([a.estado, a.cambio, a.dia, a.cid], ['pend', 'desc', '2026-12-21', 5]);
  const b = uno(ev(1, 'cerrar'), cap(2, true, { cierre: 1 }), ev(5, 'cerrar'));
  assert.deepEqual([b.estado, b.cambio], ['pend', 'cap']);
  const c = uno(ev(1, 'cerrar'), cap(2, true, { cierre: 1 }), ev(5, 'cerrar'), des(6, { cierre: 5 }));
  assert.deepEqual([c.estado, c.cambio], ['desc', 'cap']);
  assert.equal(uno(ev(1, 'cerrar'), ev(5, 'cerrar'), cap(6, true, { cierre: 5 })).estado, 'cap');
});
test('marked from a list read before the correction does not count', () => {
  assert.deepEqual([uno(ev(1, 'cerrar'), ev(5, 'cerrar'), cap(6, true, { cierre: 1 }))].map(r => [r.estado, r.cambio])[0], ['pend', 'cap']);
});
test('reabrir / borrar hide it; closed again shows it with the new day', () => {
  assert.equal(uno(ev(1, 'cerrar'), ev(2, 'admin', { accion: 'reabrir' })), undefined);
  assert.equal(uno(ev(1, 'cerrar'), ev(2, 'admin', { accion: 'borrar' })), undefined);
  assert.equal(uno(ev(1, 'cerrar'), ev(2, 'admin', { accion: 'reabrir' }), ev(3, 'cerrar', { ts: '2026-12-23T10:00:00Z' })).dia, '2026-12-23');
});
test('closed before tracking started → sin, until someone marks it', () => {
  const v = { ts: '2026-12-20T10:00:00Z' };
  assert.equal(uno(ev(1, 'cerrar', v)).estado, 'sin');
  assert.equal(uno(ev(1, 'cerrar', v), cap(2)).estado, 'cap');
});
test('row order does not matter; newest close first', () => {
  const r = capOrdenes([cap(9), ev(1, 'cerrar'), ev(3, 'cerrar', { session_id: 't' })], dia, '');
  assert.deepEqual(r.map(x => [x.session_id, x.estado]), [['t', 'pend'], ['s', 'cap']]);
});
test('combined CSV: one header, every row, refuses other columns', () => {
  const H = '"A","B"\r\n';
  assert.equal(capJuntar([H + '"1","x"\r\n"2","y"\r\n', H + '"3","z\r\nw"\r\n']), H + '"1","x"\r\n"2","y"\r\n"3","z\r\nw"\r\n');
  assert.equal(capJuntar([H, H + '"3","z"']), H + '"3","z"\r\n');
  assert.throws(() => capJuntar([H + '"1","x"\r\n', '"A"\r\n"1"\r\n']));
});
console.log(`${n} tests ok`);
