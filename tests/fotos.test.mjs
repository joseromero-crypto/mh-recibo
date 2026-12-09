// Admin → Fotos con problemas (Invoice Reader action `fotosProblemas`). Run: node tests/fotos.test.mjs
// Evals the FOTOS-PURE block of index.html. Synthetic answer in the reader's shape (no business data).
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const block = html.slice(html.indexOf('/* FOTOS-PURE:BEGIN'), html.indexOf('/* FOTOS-PURE:END */'));
assert.ok(block.length > 100, 'FOTOS-PURE block not found');
const { fpVista, FP_KEYS } = new Function(block + '\nreturn { fpVista, FP_KEYS };')();

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };

const data = {
  generado: '2026-12-08T18:00:00Z', since: '2026-11-08T18:00:00Z', days: 30,
  labels: { sinTotal: 'No se ve el total', chueca: 'Foto chueca o doblada', noCuadra: 'El total no cuadra', noLeida: 'No se pudo leer' },
  groups: [
    { hub: 'mh-contry', who: 'Ana', reads: 10, withProblems: 3, counts: { sinTotal: 2, chueca: 1 } },
    { hub: 'mh-cumbres', who: 'Luis', reads: 4, withProblems: 2, counts: { noCuadra: 2 } },
    { hub: 'mh-contry', who: 'Marta', reads: 5, withProblems: 0, counts: {} },
  ],
  issues: [
    { at: '2026-12-08T15:00:00Z', hub: 'mh-contry', who: 'Ana', supplier: 'Lala', reference: 'F1', problems: ['sinTotal', 'chueca'] },
    { at: '2026-12-07T15:00:00Z', hub: 'mh-cumbres', who: 'Luis', supplier: 'Arca', reference: 'F2', problems: ['noCuadra', 'desconocido'] },
  ],
};

test('every hub: groups kept in the reader\'s order, counts filled with 0, totals added', () => {
  const v = fpVista(data, null);
  assert.deepEqual(v.hubs, ['mh-contry', 'mh-cumbres']);
  assert.deepEqual(v.groups.map(g => g.who), ['Ana', 'Luis', 'Marta']);
  assert.deepEqual(v.keys, FP_KEYS);
  assert.equal(v.groups[0].counts.noLeida, 0);
  assert.deepEqual(v.tot, { reads: 19, withProblems: 5, counts: { sinTotal: 2, chueca: 1, noCuadra: 2, noLeida: 0 } });
  assert.equal(v.days, 30);
});

test('one hub filters both the table and the list', () => {
  const v = fpVista(data, 'mh-cumbres');
  assert.deepEqual(v.groups.map(g => g.who), ['Luis']);
  assert.deepEqual(v.issues.map(i => i.reference), ['F2']);
  assert.deepEqual(v.hubs, ['mh-contry', 'mh-cumbres'], 'the hub buttons stay');
});

test('a problem key without a label is dropped', () => {
  assert.deepEqual(fpVista(data, null).issues[1].problems, ['noCuadra']);
});

test('reader not deployed yet (error / wrong shape) → null → «Todavía no disponible»', () => {
  assert.equal(fpVista(null), null);
  assert.equal(fpVista({ error: 'acción desconocida' }), null);
  assert.equal(fpVista({ groups: [] }), null);
});

test('empty answer is usable (nothing to show)', () => {
  const v = fpVista({ groups: [], issues: [], days: 30 }, null);
  assert.equal(v.groups.length, 0); assert.equal(v.tot.reads, 0);
});

console.log(`${n} tests passed`);
