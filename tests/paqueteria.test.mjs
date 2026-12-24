// Paquetería: what's in the hub, waiting or reviewed (PAQ-PURE). Run: node tests/paqueteria.test.mjs — synthetic rows.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const block = html.slice(html.indexOf('/* PAQ-PURE:BEGIN'), html.indexOf('/* PAQ-PURE:END */'));
assert.ok(block.length > 100, 'PAQ-PURE block not found');
const { paqArmar } = new Function(block + '\nreturn { paqArmar };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const ts = id => `2026-12-23T10:${String(id).padStart(2, '0')}:00Z`;
const llego = (id, sid, ocs) => ({ id, session_id: sid, ts: ts(id), fecha: '2026-12-23', receptor: 'A', detalle: { accion: 'llego', proveedor: 'X', ocs, num_oc: ocs } });
const quitar = (id, sid) => ({ id, session_id: sid, ts: ts(id), fecha: '2026-12-23', detalle: { accion: 'quitar' } });
const rec = (id, sid, tipo, o = {}) => ({ id, session_id: sid, area: 'pd-x', tipo, ts: ts(id), ...o });

test('marked, nothing else → waiting, and its OC is in the hub', () => {
  const r = paqArmar([llego(1, 'p', ['A'])], []);
  assert.equal(r.list[0].estado, 'pend'); assert.equal(r.enHub.get('A').id, 'p');
});
test('marked by mistake → gone, and it can be marked again', () => {
  assert.equal(paqArmar([llego(1, 'p', ['A']), quitar(2, 'p')], []).list.length, 0);
  assert.equal(paqArmar([llego(1, 'p', ['A']), quitar(2, 'p'), llego(3, 'q', ['A'])], []).enHub.get('A').id, 'q');
});
test('reception open → being reviewed; closed → reviewed, off the hub list; reopened → being reviewed again', () => {
  const p = [llego(1, 'p', ['A'])], ab = rec(2, 's', 'abrir', { ocs: ['A'] }), ce = rec(3, 's', 'cerrar', { ocs: ['A'] });
  assert.equal(paqArmar(p, [ab]).list[0].estado, 'abierta');
  const c = paqArmar(p, [ab, ce]);
  assert.deepEqual([c.list[0].estado, c.list[0].revisada, c.list[0].detalle[0].sid, c.enHub.size], ['revisada', ts(3), 's', 0]);
  assert.equal(paqArmar(p, [ab, ce, rec(4, 's', 'admin', { accion: 'reabrir' })]).list[0].estado, 'abierta');
});
test('reception deleted → waiting again', () => {
  assert.equal(paqArmar([llego(1, 'p', ['A'])], [rec(2, 's', 'abrir', { ocs: ['A'] }), rec(3, 's', 'admin', { accion: 'borrar' })]).list[0].estado, 'pend');
});
test('two OCs, one reviewed → still waiting; both → reviewed on the last close', () => {
  const p = [llego(1, 'p', ['A', 'B'])], a = rec(2, 's', 'cerrar', { ocs: ['A'] }), b = rec(5, 't', 'cerrar', { ocs: ['B'] });
  const r = paqArmar(p, [a]);
  assert.deepEqual([r.list[0].estado, r.list[0].cerradas, r.enHub.has('A'), r.enHub.has('B')], ['pend', 1, false, true]);
  assert.deepEqual([paqArmar(p, [a, b]).list[0].estado, paqArmar(p, [b, a]).list[0].revisada], ['revisada', ts(5)]);
});
test('order swapped inside the reception (reemplazo) → the OCs it ended with count', () => {
  const r = paqArmar([llego(1, 'p', ['A'])], [rec(2, 's', 'abrir', { ocs: ['A'] }), rec(3, 's', 'reemplazo', { ocs: ['A', 'B'] }), rec(4, 's', 'cerrar', { ocs: ['A', 'B'] })]);
  assert.equal(r.list[0].estado, 'revisada');
});
test('a reposición or another OC never reviews the package', () => {
  assert.equal(paqArmar([llego(1, 'p', ['A'])], [rec(2, 's', 'cerrar', { ocs: ['A'], area: 'pd-x--rp' }), rec(3, 't', 'cerrar', { ocs: ['Z'] })]).list[0].estado, 'pend');
});
console.log(n + ' tests passed');
