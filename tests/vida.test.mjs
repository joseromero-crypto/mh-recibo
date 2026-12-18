// Shelf-life days when the bridge sends no Caducidad mínima (VIDA-PURE). Run: node tests/vida.test.mjs — synthetic data.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const block = html.slice(html.indexOf('/* VIDA-PURE:BEGIN'), html.indexOf('/* VIDA-PURE:END */'));
assert.ok(block.length > 100, 'VIDA-PURE block not found');
const { vidaDias } = new Function(block + '\nreturn { vidaDias };')();

const dias = { '750': 14, 'n:pan prueba': 20, '751': 0 };
assert.equal(vidaDias(dias, '750', 'pan prueba'), 14, 'barcode wins');
assert.equal(vidaDias(dias, '999', 'pan prueba'), 20, 'unknown barcode → exact name');
assert.equal(vidaDias(dias, '', 'pan prueba'), 20, 'no barcode → name');
assert.equal(vidaDias(dias, '999', 'otro'), 0, 'unknown → no date, never a guess');
assert.equal(vidaDias(dias, '751', 'otro'), 0, 'zero days is not a date');
assert.equal(vidaDias(null, '750', 'pan prueba'), 0, 'file missing');
console.log('ok vida');
