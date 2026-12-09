# Reposiciones — plan (2026-12-08, Jose)

A supplier comes back to the hub with our **FDR · Formato de devolución** and, instead of a credit note, delivers what we
were owed. Pilot: **CH Guadalupe** only (`REPOS_HUBS`; also test-hub on localhost and any hub in Modo prueba).

## 1. What can be repaid (Jose)

Only what we **wanted, were charged for and didn't get**: every line of the original reception's FDR whose motivo is

- Rechazo **Fecha corta**, **Producto dañado** or **Otro** (wrong label, odd expiry date… all replaceable), or
- **No llegó** (ordered, invoiced, never arrived).

Never owed: «Más de lo pedido» and «No solicitado» (above the OC or not in it: we never wanted it).
The FDR is built from the closed report + the latest invoice review (`fdrItems`), so the owed list is exactly the FDR's.
No invoice review yet → the FDR lists rejections only, and so does the owed list.

**Owed now** = FDR quantity − what earlier reposiciones of the same reception received (closed, not reopened/deleted).
Several partial reposiciones are allowed; more than owed is never accepted. **No time limit** (Jose).

## 2. Identifying the order: a barcode on the FDR

The FDR prints a Code 128 `FDR{epochMs}` (the original session id's epoch) with the text under it. In Inicio → Proveedor
directo → CH Guadalupe → receptor → «Reposición», the receptor scans it with the scanner (or the camera). The app finds
the `cerrar` whose `session_id` ends in `__{epochMs}` on that hub. A reposición's own FDR (pieces rejected again) prints the
**original** reception's code, since what's owed is counted there.
Fallback for FDRs printed before the code: search closed supplier receptions of the hub by OC number or supplier.

No OCR, no Invoice Reader: the FDR is ours. No new invoice either: the supplier brings only the product (with the FDR or
the old invoice).

## 3. Receiving

- Its own reception: internal área **`pd-{provSlug}--rp`** (`rpArea`, `isRpArea`), so it can be open at the same time as
  the supplier's next OC (same truck) and every pd-* tool (Recepciones, Calendario, Borrar, Admin, alerts) works as is.
- Envío snapshot like a supplier order (`origen:'proveedor'`, `modo:'botones'`, no `factura_primero`) + `reposicion:{
  session_id, fecha, num_oc, proveedor, reporte }`. Lines = owed products, `esperado` = owed now, `motivo_fdr`.
  Pack lines are already in paquetes (`pack_en:'paquetes'`, never asks «¿Qué llegó?»).
- **Caducidad mínima is recalculated from today**: vida = original `caducidad_min` − the OC's delivery date; new = today + vida.
- Same buttons as any supplier reception: Completo / Llegaron menos / Rechazo (rejected again → still owed) / Excedente
  (only the owed quantity is received; the rest goes back). A product not owed → «No viene en la orden», returned.
- No bridge reads (no «Volver a leer la orden», no other OCs), no invoice strip, no invoice comparison at close.
- Close: report `reportes/{hub}/pd-{prov}--rp/…csv`, `cerrar` with `reposicion:true`, `repone:{session_id, fecha, num_oc}`,
  `lineas_todas`; `ocs:[]` so Inicio's order list is untouched. Then the FDR opens if something was rejected again.

## 4. Where it shows

- Original reception (closed view): «Reposición · n de m productos repuestos» box with what's still owed.
- Reposición's closed view: «Reposición de la entrega del …, OC …».
- Admin/Comercial → Proveedores: fill rate stays the **original** delivery's; reposiciones are counted apart
  («Repuesto después»), never improve it (Jose). Calendar entradas check skips reposiciones.
- Credit note / Retool entry: handled by hand on Slack for now (Jose to check). The closed reposición is in Recepciones
  with «Copiar lista para el sistema» like any supplier reception.

## 4b. Constancia de reposición (2026-12-08, Jose)
Every reposición close prints a «Constancia de reposición» instead of an FDR, whatever happened: same letterhead and `FDR…`
code, the original folio, OC, delivery and reposición dates. One table per product: Se debía · Repuesto hoy · Rechazado otra
vez + motivo (caducidad mínima for fecha corta, so the sheet is also the new FDR) · Sigue pendiente (Se debía − Repuesto, or
«Repuesto»). Below it: «Sigue pendiente: n productos» or «Formato FDR… liquidado». Signature box + optional ID photo as in the
FDR. The bar asks for two copies, both signed: the supplier keeps one, ours is stapled to the original FDR (never re-signed).
Reprint: «Constancia de reposición» in the reposición's closed view, «Constancia» in the calendar bar.

## 5. Later

- Credit-note follow-up (who's told, how Retool records it against the OC). Entradas check adding reposiciones to the OC.
- Other hubs.
