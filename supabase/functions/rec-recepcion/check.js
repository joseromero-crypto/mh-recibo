// What rec-recepcion accepts. Pure: also read by tests/recepcion.test.mjs.
const HUBS = ['ch-guadalupe', 'mh-cumbres', 'mh-guadalupe', 'mh-san-nicolas', 'mh-contry', 'mh-avicola', 'mh-zapopan', 'mh-condesa'];
const str = (v, max) => typeof v === 'string' && v.length <= max;

/** → an error text, or '' when { hub, fecha, filas } can be stored. */
export function revisar(b, hoy) {
  if (!b || !HUBS.includes(b.hub)) return 'hub desconocido';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') || Number.isNaN(Date.parse(b.fecha)) || b.fecha >= hoy) return 'fecha no válida';
  if (!Array.isArray(b.filas) || b.filas.length > 6000) return 'filas no válidas';
  for (const f of b.filas) {
    if (!Array.isArray(f) || f.length !== 10) return 'fila no válida';
    const [producto, codigo, sku, q, kgpz, ts, por, via, oc, envio] = f;
    if (!str(producto, 300) || !str(codigo, 60) || !str(sku, 40) || !Number.isFinite(q) || !['Kg', 'Pz'].includes(kgpz) || !str(ts, 40) || Number.isNaN(Date.parse(ts))
      || !str(por, 120) || !['csv', 'mano', ''].includes(via) || !str(oc, 60) || (envio !== 0 && envio !== 1)) return 'fila no válida';
    if (por.includes('@')) return 'los correos no se guardan';
  }
  return '';
}
