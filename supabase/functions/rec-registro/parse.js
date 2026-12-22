// One hub-day «Registro de inventario» CSV (Retool, whole catalogue) → only the products with an entrada that day.
// Pure: also read by tests/registro.test.mjs. Nothing personal leaves the file (no e-mails, no stock, no sales).

/** RFC 4180: quotes, commas and line breaks inside quotes, CRLF, BOM. */
export function parseCsv(s) {
  const rows = []; let row = [], cell = '', q = false;
  const end = () => { row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; };
  for (let i = s.charCodeAt(0) === 0xfeff ? 1 : 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
    else if (c === '"' && cell === '') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') end();
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) end();
  return rows;
}

/** → { filas: [[producto, codigo, sku, recepcion, 'Kg'|'Pz', 'HH:MM:SS.mmm', repetido 0|1], …] } by time.
 *  A row is there when Retool shows «Actualización recepción», also with 0. repetido = another product of the catalogue
 *  has the same barcode (The Cookie Stop's cookies and Calii's gelatos, 2026-12-22): the code alone doesn't say which. */
export function recepciones(csv) {
  const [head, ...rows] = parseCsv(csv);
  const at = (n) => { const i = (head || []).findIndex((h) => h.trim() === n); if (i < 0) throw new Error('falta la columna ' + n); return i; };
  const P = at('Producto'), B = at('Código de barras'), S = at('sku'), Q = at('Recepción'), K = at('Kg / Pz'), T = at('Actualización recepción');
  const code = (r) => (r[B] || '').replace(/\s+/g, '').replace(/^0+(?=\d)/, '');
  const n = new Map();
  for (const r of rows) { const c = code(r); if (c) n.set(c, (n.get(c) || 0) + 1); }
  const filas = rows.filter((r) => (r[T] || '').trim()).map((r) => [
    r[P].trim(), (r[B] || '').trim(), (r[S] || '').trim(), Math.round((Number(r[Q]) || 0) * 1000) / 1000,
    /^kg$/i.test((r[K] || '').trim()) ? 'Kg' : 'Pz', r[T].trim().slice(11, 23), n.get(code(r)) > 1 ? 1 : 0,
  ]).sort((a, b) => (a[5] < b[5] ? -1 : a[5] > b[5] ? 1 : 0));
  return { filas };
}
