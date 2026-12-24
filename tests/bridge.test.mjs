// node tests/bridge.test.mjs — the bridge's column mapping (proveedor/apps-script.gs) with the old and new headers of compras' file
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const src = fs.readFileSync(new URL('../proveedor/apps-script.gs', import.meta.url), 'utf8');
const hoy = new Date().toISOString().slice(0, 10);
const Utilities = { formatDate: () => hoy };
const ctx = vm.createContext({ Utilities, console });
vm.runInContext(src + ';this.api={parsearHub_,parsearEntradas_,addDays_};', ctx);
const { parsearHub_, parsearEntradas_, addDays_ } = ctx.api;
const serial = ymd => Math.round((Date.parse(ymd + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000);
const tab = (head, rows) => ({ v: [head, ...rows], d: [head, ...rows.map(r => r.map(x => x == null ? '' : String(x)))] });
const NUEVO = ['Comprador','Hub','Num Oc','Proveedor','Sku Calii','Sku','Item','Cod. Barras','Ud','Pedido','Cajas','Fecha de entrega','Entrada','Status'];
const VIEJO = ['Comprador','Hub','Num Oc','Proveedor','Sku','Item','Cod. Barras','Ud','Pedido','Cajas','Fecha','Entrada','Status'];
const fila = (oc, fecha, status, entrada) => ['Borjas','Con',oc,'Alpura','IAW796','P-77','Leche deslactosada Alpura 1L','7501055901425','Pz',12,1,serial(fecha),entrada,status];
const sinCalii = r => r.filter((_, j) => j !== 4);
const cat = tab(['Ciudad','Key','Cód. de barras','Producto','Proveedor','Kg/Pz','Source price','V Anaquel','Sku Calii','Comprador','','','','Hub','Ciudad'],
  [['Mty','x','7501055901425','Leche deslactosada Alpura 1L','Alpura','Pz',30,20,'IAW796','Borjas','','','','Con','Mty']]);
const prov = tab(['Proveedor Retool','RFC','Razon','Credito','Nombre Corto','Comprador'], [['Alpura','','','','Alpura','Borjas']]);
const refs = { Mty: { comercialDe: {}, tempDe: {}, nuevoDe: {}, avisos: [] } };
const rows = [fila('C1', hoy, 'Programado', 0), fila('C2', hoy, 'Cerrado', 12), fila('C3', addDays_(hoy, -40), 'Programado', 0)];
for (const [head, map] of [[NUEVO, r => r], [VIEJO, sinCalii]]) {
  const o = parsearHub_('mh-contry', { refs, master: { tabs: { 'Base datos Compras': tab(head, rows.map(map)), Catalogo2: cat, Proveedores: prov } } }).ordenes;
  assert.equal(o.length, 1); assert.equal(o[0].num_oc, 'C1'); assert.equal(o[0].fecha_entrega, hoy);
  const l = o[0].lineas[0];
  assert.equal(l.sku_marca, 'P-77'); assert.equal(l.codigo, '7501055901425'); assert.equal(l.pedido, 12); assert.equal(l.cajas, 1);
  assert.equal(l.caducidad_min, addDays_(hoy, 20));
  const e = parsearEntradas_({ tabs: { Resumen: tab(head, rows.map(map)) } })['mh-contry'].ocs;
  assert.deepEqual(Object.keys(e).sort(), ['C1', 'C2'], '30-day limit applies'); assert.equal(e.C2.l[0][2], 12); assert.equal(e.C2.f, hoy);
}
assert.throws(() => parsearHub_('mh-contry', { refs, master: { tabs: { 'Base datos Compras': tab(['Hub','Item'], []), Catalogo2: cat, Proveedores: prov } } }), /encabezados/);
console.log('bridge ok');
