// SKU Calii by name first (SKU-PURE). Run: node tests/sku.test.mjs
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const block = html.slice(html.indexOf('/* SKU-PURE:BEGIN'), html.indexOf('/* SKU-PURE:END */'));
assert.ok(block.length > 100, 'SKU-PURE block not found');
const { skuIndice, skuResolver } = new Function(block + '\nreturn { skuIndice, skuResolver };')();
const G = 'galleta artesanal suave con chispas de chocolate turin calii 90g', S = 'sorbet de frutos del bosque calii 500ml';
const ix = skuIndice([[G, 'XHP418'], [S, 'IQL498'], ['hamburguesas premium campo regio 720g 4pz', 'QXJ655'],
  ['datiles rellenos de crema de cacahuate calii 12pz', 'LSE394'], ['hojarascas artesanales calii 200g', 'EMM584'],
  ['pan prueba 2 pack', 'AAA111'], ['pan prueba 2pz', 'BBB222'], ['leche de almendra sin azucar ades 946ml', 'SKZ961']]);
const r = (n, nuevo, sku, en) => skuResolver(ix, { n, nuevo, entrada: sku ? { sku, n: en } : null });
assert.equal(r(G, '', 'IQL498', S), 'XHP418', 'shared barcode: the name wins');
assert.equal(r('hamburguesas premium campo regio 720g 4 pack'), 'QXJ655', 'renamed pack, no barcode');
assert.equal(r('pan prueba 2 pza'), '', 'two products under one variant: nobody knows');
const H = 'hojarascas artesanales calii 220g';
assert.equal(r(H, 'LSE394'), '', 'new-products SKU of another product (shared barcode) is refused');
assert.equal(r(H, 'LSE394', 'EMM584', 'hojarascas artesanales calii 200g'), 'EMM584', 'then the barcode, names agree');
assert.equal(r('kefir natural bebible lala 220g', 'HDI104'), 'HDI104', 'new product Masterview does not have yet');
assert.equal(r('leche de soya sin endulzar ades 946ml', '', 'SKZ961', 'leche de almendra sin azucar ades 946ml'), '', 'barcode of another product');
assert.equal(r('', 'X', 'Y', 'z'), '', 'no name');
console.log('ok sku');
