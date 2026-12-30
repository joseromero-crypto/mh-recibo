# MH Recibo — notes for Claude Code

Reception app for Calii micro hubs: receive the inter-hub shipments assembled at CH Guadalupe. Replaces the
"Calii | MH {hub} | Recepción … Scanner" Google Sheets.

**Read `mhRecibo-v1-plan.md` before building anything.** It is the spec; build it phase by phase (§10).

## Shape
- Single `index.html` (HTML + CSS + vanilla JS). No framework, no build step, no package.json. `sw.js`
  network-first. Spanish UI. Netlify publish dir `.`, no build command.
- **Calii Theme v1** (2026-11-02): rules in `~/Desktop/sorting-hub/Claude outputs/THEME.md` (Sorting Hub is the
  reference). White page, Plus Jakarta Sans, `--c-*` tokens at the top of the `<style>`; the app's old token names
  (`--green`, `--orange`, `--red`, `--gray-*`) are aliases so JS inline styles follow. Teal = the one primary action or
  key value (the basket on the product card; Registrar and modal confirms are ink); attention = ink; `--c-danger` only
  for errors/deletes. No emoji in buttons/labels (inline SVG icons for keyboard/camera/torch/close). No new hues.
- Helpers are copied once from `~/Desktop/armado-CH/index.html` (read-only). Never edit the armado-CH or
  sorting-hub repos from here.

## Supabase — SHARED with Armado CH (production)
- Project `uuqqtksxlgkztenojufm` (Armado CH's). This app owns only bucket `recibo` and tables `rec_*`.
- It only **reads** Armado's `picks` table, `solcitudesarmado/reports/*` and the public `masterview` bucket.
  Never write, alter or delete anything outside `recibo` / `rec_*`.
- Sorting positions: read-only from bucket `sorting-hub` in this same project (Sorting Hub migrated here 2026-10-29).
  **One exception (Jose, 2026-12-01; `acomodo-plan.md` §2, built 2026-12-02):** the Acomodo step inserts rows into
  `sh_eventos` (`origen:'recibo'`) and `sh_posiciones` (Sorting Hub moved its suggestions from `posiciones/*.json` files
  to this table), so Sorting Hub's report and Actividad pick them up. Insert only (`shInsert` refuses any other table),
  never update or delete there, never touch the `sorting-hub` bucket (`sorting/`, `flags/`, `posiciones-estado/`).
- Product photos (Masterview): read-only from the public bucket `masterview` (`latest.json`, `version.txt`), uploaded only
  in Invoice Reader. `loadImageDB`: `masterview/`, then the last cached copy whatever its version, then the bundled
  `imagedb.json` (a full copy of `latest.json`). Cached in Cache Storage `calii-masterview`, not localStorage; `sw.js`
  keeps that cache on activate. The stored version is version.txt + `MV_SHAPE`: bump it when the app reads a new field
  (Invoice Reader added `skuByName` on 2026-11-25 without moving version.txt, so phones kept a copy without it). Read entries through `imgUrl`/`imgName`/`pickEntry(key, hubCity())`: `map` first, then `alt`. `getImgUrl`: barcode → exact name →
  none, never a guess; a barcode whose Masterview name shares no word with the product's is skipped (`nameClash`).
- New tables need explicit `grant`s in the same SQL that creates them (Supabase change, 2026-10-30).
- **Local runs write to prod.** Use `hub='test-hub'` or stub write helpers before testing write flows.

## Rules that must survive any change
1. Receiver inputs: barcode + quantity (product pick only when there's no barcode). **Except proveedor directo in modo botones**
   (proveedorDirecto-plan §6.6): the order is shown and each line is answered with a tap.
2. No cheap exits: no bulk accept / confirm-all. Discrepancies acknowledged one by one.
7. Nothing remembered between visits: always open on Inicio (no saved hub/área/name/page).
3. Blocking modals only where plan §7.5 allows them.
4. `rec_events` is append-only and the source of truth; corrections are `ajuste` rows.
5. Dates via `serverNow()` + America/Monterrey helpers — never the device clock.
6. Never write to Retool.
8. Everything that physically arrived is received, whatever its date or state. Fecha corta never lowers Recibido or
   changes the estado: those pieces are received, then registered as merma (MNA) and separated.
   **CH only.** Proveedor directo rejects instead: unfit pieces are set aside, never counted, and go back on the truck
   (proveedorDirecto-plan §3.9, §4).

## Status (2026-10-30)
- **Phases 0–5b built; full QA run with both real files passed (see HANDOFF.md)**. "Empezar sin archivo" is
  switched off (`SIN_ARCHIVO_ENABLED`) on Jose's request: receptors must upload before scanning.
- Phases 0–5b were tested on test-hub (localhost, phone width). Phase 6 (real-device QA at MH Contry next to
  the Google Sheet) is the next step and needs people + phones. See `HANDOFF.md` for the overnight session log.
- Supabase answers **HTTP 400** (not 404) for a missing storage object.
- Sorting Hub files exist only for `mh-contry` and `mh-condesa`; other hubs show "sin posición".
- Until `receptores.json` exists, Inicio falls back to a free-text name. Shape: `{ "mh-contry": ["Nombre", …] }`.
- **Prod is clean (2026-10-30):** all test data was deleted before launch (`rec_events`, `rec_alert_config`, every
  file except `recibo/config/`). The app is live at https://mh-recibo.joseromero.co; Receptores are filled in,
  PIN file exists, `v1-alerts-rpc.sql` is run. Alert schedules and the Apps Script wait for the real launch. Any
  new local test writes to prod again: use test-hub and tell Jose what to clean up.

## Proveedor directo (proveedorDirecto-plan.md — phases 1–5 built 2026-11-13)
- Supplier deliveries straight to the hub. Orders come read-only from an Apps Script web app
  (`proveedor/apps-script.gs`, reference copy; Jose deploys it). It reads the master «Fill Rate Oc Nacional» («Base
  datos Compras» = open orders of every hub, one orden per Num Oc; «Catalogo2» V Anaquel → caducidad) plus one hub file
  per city for Temp and Comercial. Deployed 2026-11-13 (Jose's account): `PD_URL`/`PD_TOKEN` in index.html. The token is
  public by design (no login), so the bridge is locked down instead: `proveedor/appsscript.json` limits it to
  `spreadsheets.readonly` (tabs read through the Sheets API advanced service, `libro_`; SpreadsheetApp needs edit rights)
  and it returns **no phone numbers** (names only; no «Llamar» links). Code change → Jose pastes it and deploys a New
  version of the same deployment (URL stays). Live read ~8 s fresh, ~2 s cached (30 s).
  **Saved copy (2026-11-23):** a 1-minute timer in the same script (`refrescarTodo`, 05:00–22:59 Mty; set up with
  `instalarTimer`) builds every hub at once (master read once, reference files cached 30 min) and writes
  `rec_pd_snapshot` (one row per hub: data, hash, leido, revisado = server time, ms) through `rec_pd_snapshot_put`, which
  needs `SB_SECRET` (kept in the private table `rec_pd_secret`, never in git; `sql/pd-snapshot.sql`). Unchanged hubs only
  get `revisado` moved. `pdFetch` reads the copy first (`pdSnapshot`): `fresh` reads (Empezar, Cerrar) accept it ≤ 2.5 min
  old, lists ≤ 10 min; older, missing or unreachable → the script live. `live:true` skips it: «Volver a leer la orden» in
  Inicio and Recibir and «Agregar a esta recepción» (compras may have just fixed the sheet). Demo answers the copy from
  the fake bridge. Localhost reads
  `fixtures/proveedor_mh-contry.json` (gitignored); `?pdlive=1` uses the live URL. test-hub borrows mh-contry.
  **Renamed columns (2026-12-23):** compras renamed «Fecha» to «Fecha de entrega» (and added «Sku Calii») in «Base datos
  Compras» and «Resumen»; every hub lost its orders. `ALIAS` in the script maps other names to ours: add a renamed column
  there. Added or moved columns are harmless. `node tests/bridge.test.mjs`.
- Each supplier is an internal área `pd-{provSlug}` (§6.0): same folders, sessions, closing, deleting. `areaName()`
  shows the supplier name (`PD_NAMES`); never show `pd-…` to a receptor.
- Inicio: ¿De dónde viene? CH Guadalupe | Proveedor directo → Hub → ¿Quién recibe? → ¿Qué proveedor llegó?
  (`pdStepHtml`). With ≥ 5 suppliers the list is collapsed (2026-12-01): «Buscar proveedor u OC» (supplier name or Num Oc)
  + «Ver OC programadas (n)» (n = pending OCs) / «Ocultar la lista»; open receptions stay visible. `pdFiltrar` hides buttons in place
  after every render (`INI.pdQ`, `INI.pdTodos`, `data-fijo`); «Otro proveedor» results aren't filtered. One query (`pdSesiones`) finds open pd receptions and which OCs a closed one covered
  (`abrir`/`cerrar` `detalle.ocs` = pdKey list: num_oc, or `{provSlug}|{fecha}`). No order → no reception (§3.5).
- **OCs due in more than 14 days: search only (2026-12-21, Jose; Condesa received Retto with its OC moved to 6 Jan, 16 days ahead, and
  nobody could find it; 29 of 240 open OCs were hidden, 26 of them dated 6 Jan).** The bridge used to drop them; now it sends every
  Programado OC from today − 14 on, no upper limit. The app decides: `pdLejos(o)` (> `PD_DIAS_LISTA`=14 days ahead) → never in the list, in
  «Ver OC programadas (n)», in «También hay otra orden» or in the Bimbo/Marinela note; found by «Buscar proveedor u OC» (button
  `data-lejos`; the search also shows on hubs with < 5 suppliers when there is one) and by «Otro proveedor», with the month in the date.
  A line under the list says how many there are. «¿Ya llegó esta orden?» covers the start. Modo prueba: «Granolas Prueba».
- Empezar recepción (`pdEmpezar`) re-reads the supplier with `&fresh=1`, sums the ticked OCs per sku_key and writes
  `envios/{slug}/pd-{prov}/{fecha}__{epochMs}.json` with `origen:'proveedor'`, `orden:{proveedor, ocs, num_oc,
  fechas_entrega, leido, comercial, comprador}`; lines carry `caducidad_min`, `temp`, `sku_marca`. No CSV. No phones anywhere. The CH stale-file modal skips these.
- Recibir (`isPd()`): the receptor types only the pieces they accept (unfit ones are set aside, not counted). Card
  shows a Temp chip (`tempLabel`) and Caducidad mínima from the order line (`caducidadMin` reads `caducidad_min`).
  **Counted from the reception date (2026-12-10, Quesos Chi-K at CH Guadalupe: OC dated 15 Dec arrived 10 Dec, 15 Dec +
  27 = 11 Jan rejected good cheese):** the bridge gives Fecha de entrega + V Anaquel; `pdBuildEnvio` re-counts the same
  days from `session_fecha` (`pdCadRecibo`) and keeps the bridge's date as `caducidad_oc`. `rpCaducidad` reads vida from
  session_fecha when `caducidad_oc` is there (older envíos: from fechas_entrega). Modo prueba: «Abarrotes Prueba» late OC.
  No Fecha corta / Dañadas buttons, no recent-list Separar (that is CH's MNA). `guardQty`: typo guard, then count >
  Pedido (Kg: CH tolerance) → `c.exc` renders «Separa {n} para rechazo» on the card (`pdExcHtml`) with «Ya separé»
  (`detalle.excedente_ok` = n) or «Corregir la cantidad»; n = min(this scan, total − Pedido). Not in the order →
  `notInEnvio` opens the card as «No solicitado · se rechaza» (no modal), same alert with Pedido 0, `detalle.pns`.
- **Caducidad mínima without Catalogo2 (2026-12-18, stopgap)** — compras is moving its files and «Catalogo2» was emptied (137
  rows left), so the bridge sent no dates (nor Temp) to any hub. `vidaOrdenes` (end of `pdFetch`) fills only blank
  `caducidad_min` = Fecha de entrega + days from `recibo/config/vida-anaquel/{monterrey|saltillo|guadalajara|cdmx}.json`
  `{ dias:{ barcode | 'n:'+normName → days } }` (`vidaDias` in VIDA-PURE, `node tests/vida.test.mjs`; hub → city `VIDA_CIUDAD`,
  never another city's); `vidaEnvio` fills open receptions in memory. The files are **static**, written by hand from
  Masterview's «Shelf life min. supplier (days)» (`mv_product_city.raw`, same Supabase project, not anon-readable; `latest.json`
  doesn't carry it) + past receptions for what it lacks; they matched past receptions on 2,602 of 2,620. Not «Shelf life min.
  user», which is much shorter. No date anywhere → «Sin caducidad mínima: revísala a mano». Temp isn't filled. Lasting fix
  pending: Invoice Reader publishes the supplier days in `latest.json`, or the bridge reads the new files. Modo prueba: «Refrescos Prueba».
- **Same name on two devices (2026-12-29, Jose; CH, everyone as Elieth?):** `pdMismoNombre`, first check of `pdEmpezar`: this name has another
  supplier reception open today, last used from another device → «¿Seguro que eres X?»: No → ¿Quién recibe? | Sí → goes on, `abrir`
  `detalle.mismo_nombre {session_id, device_id}`. Only when starting (not Continuar, not reposiciones). Since 8 Dec it would have asked 12 times, only Elieth. A failed read never blocks.
- **Two checks on «Empezar recepción» (2026-12-17, Jose)** — empty receptions were left open by mistake. `pdConfirmaFecha`: a
  ticked OC due ≥ `PD_DIAS_ANTES` (3) days from now asks «¿Ya llegó esta orden de X?» (No ha llegado | Sí, ya llegó; Contry opened
  Sigma's OC of 21 Dec on the 16th; the inline date note wasn't enough). `pdYaRecibida`: re-reads `pdSesiones` (`cerradas` = pdKey
  → closed session); an OC closed on another device after the list was read creates nothing: «Esta orden ya se recibió hoy a las
  hh:mm» → Ver la recepción cerrada (`abrirCerrada`) | Volver (Avícola Qualtia: a computer opened the same OC 15 s after the
  phone closed it). Modo prueba: «Marinela» (OC due in 5 days).
- `pdOrdenDudosa` (3 of the first 5 products not in the order) → advisory banner with contacts + «Volver a leer la
  orden». `pdReleerRecepcion(extraKey)` re-reads the same OCs (`&fresh=1`); a change (or «Agregar a esta recepción»
  for another open OC of the supplier, `S.pdOtras`) writes a new snapshot in the same session + `reemplazo`
  {orden_releida:true}. `pdBuildEnvio` is shared with Empezar. `tempLabel`: ≥15 °C = Ambiente (the sheet says 24 for bread).
- **Contactos always visible (2026-12-04, Jose)** — names only, from the order: Inicio's supplier panel (line above
  «Empezar recepción», and in the open-reception card), Recibir's person icon in the top bar (`#rec-ct`, pd receptions only →
  sheet «Contactos de la orden», `pdContactosAbrir`, reads `S.envio.orden`) and the closed PD view's info card (`I.comercial`/
  `I.comprador` from `cerrar`). `pdContactoLinea(o)`; no comercial → the abastecimiento channel. The warnings keep naming them.
- `pdLeerOrden(extraKey)` (re-read → `{data, cambio}` or `{gone}`) + `pdAplicarOrden` (snapshot + `reemplazo`) are shared by
  «Volver a leer la orden» and Cerrar. No «Cerrar entrega parcial» on pd receptions.
- Resumen y cierre (`renderResumen`/`cerrarRecepcion` hand off to `pdRenderResumen`/`pdCerrar` when `isPd()`). `pdRows()` →
  `pdRow`: count = fold; within Kg tolerance → Recibido = min(count, Pedido); above → Recibido = Pedido, `exc`; below →
  `gap`, answered one by one (order frozen by `pdFreezeOrder`): «No llegaron» / «Rechacé piezas» (1..gap + motivo
  fecha_corta|danada) = `confirmacion {faltante:true, recibido, pedido, rechazadas, motivo}`; rest of gap = Faltante.
  An excess not covered by the scans' `excedente_ok` (Recontar/Corregir skip the card alert) asks «Ya separé» here =
  `confirmacion {excedente:true, recibido, separar}`. Answers are valid only while the count is unchanged (`pdAck`).
  Recibido/Excedente/Faltante are never stored. Then «Antes de que se vaya el camión»: Devolver / Faltan / Facturar.
  PD recount skips CH's over-enviado modal.
- `pdCerrar` re-reads the order (`&fresh=1`): changed → modal «Usar la orden nueva» (back to Resumen) or «Cerrar con la
  orden que tengo» (`orden_cambio_ignorado`); gone or unreachable → closes with the copy. Report
  `reportes/{hub}/pd-{prov}/{session_fecha}_{HH-MM}_{receptor}.csv`, columns `PD_REPORT_COLS`. `cerrar` detalle: `origen:
  'proveedor'`, proveedor, `ocs` (pdKeys — what greys orders in Inicio), num_oc, fechas_entrega, excedente / rechazadas /
  faltantes / no_solicitados (line counts), `lineas_dif` (per line; not `errores`, which Armado CH reads).
  `cerrar` also stores comercial/comprador (names only).
- Recepciones: Inicio step 4 «Recepciones de proveedor cerradas» → `openRecepciones(true)` (`_recepPd`; `listCerradas(hub,'pd')`
  = `area=like.pd-*`). `openRecepcion` spots a PD report by its `Pedido` column (`RV.pd`): rows carry exc/rech/motivo/falt/fac/
  pns; `pdRecepcionHead`; `rvDistinto` for PD = Recibido ≠ Pedido (Recibido is what's registered and invoiced); No
  solicitado lines sit in their own section, never ticked. Default order = the OC's; no pasillo.
- Slack: **none for supplier receptions (Jose, 2026-12-04: Slack only for CH Guadalupe).** `pdSlackMensaje`, `personaTag` and
  Admin → Slack «Proveedor directo: comercial y compras» were removed; saving Admin → Slack writes `{tags, hubs}`.
- Calendario: group «Proveedores» after Abarrotes/Carnes (`.cal-bar.pd` teal-light, dashed white when open), label = supplier
  even on one-day bars; shown only when the month has one. Admin → Recepciones names pd sessions «Proveedor {name}».
- Alerts (`alertas/apps-script.gs`): no schedule for suppliers; from 21:00, for every hub with an active alert row, an open
  pd reception → `sin_cerrar` (área = pd-…), and the digest adds a line per supplier reception of the day.

- **Modo botones (2026-11-13, plan §6.6)** — `pdBotones()` = `isPd()` && envío `modo:'botones'` (set by `pdEmpezar`,
  carried by re-reads). No blind count. Recibir is scan-first (`S.pdTab='scan'`): a scan opens that line alone (`S.pdFoco`) + «Últimos
  revisados»; «Pendientes» / «Todos» open the order as a list with a search (`pdBListRender`, `pdBLineHtml`). Each line gets
  Completo / Faltante (llegaron) / Excedente (flag, Recibido = Pedido) / Rechazo (motivo + n). Answers are `confirmacion`
  `detalle.marca`, latest wins while `pedido` is unchanged (`pdMarcas`, `pdBRows` → same row shape as `pdRow`, so `pdRows`,
  cerrar, report, Slack, Recepciones serve both modes). Scan → `pdBScan` (jump to the line, or flag `no_solicitado`).
  `pdBRenderResumen`. («Copiar lista para el sistema» was removed 2026-12-18, Jose.) Report Excedente = «Sí». Receptions opened
  before keep the count flow.
- **`detalle.via` (2026-12-11, Jose)** on every modo botones marca (`pdMarcar`): escaneo | nombre | nombre_tras_escaneo | lista
  (Pendientes/Todos) | cierre (closing pop-up), from `S.pdVia` set by `pdBScan`/`pdBPick`. Tracking only; after a week, if hubs
  mostly answer from the list, Pendientes becomes a list with no buttons (like Acomodo's «Faltan»).
  **Decided (2026-12-29, Jose; Elieth: 313 products with barcode answered from the list since 11 Dec):** in Pendientes / Todos a
  product with a barcode has no buttons until it's answered («Escanéalo para contestar», `pdBLineHtml(r, true)`); answered ones keep
  «Cambiar», products without barcode keep the buttons. «Buscar por nombre» is on top of both lists. The closing pop-up is unchanged.
- **Live test fixes (Danone at MH Contry, 2026-11-18)** — modo botones: Recibir keeps Completo / Faltante / Excedente / Rechazo; Resumen («Por revisar», lines never scanned) shows **No llegó** (= faltante 0) + Completo
  big, then Llegaron menos / Excedente / Rechazo; Caducidad mínima is a big `.pdb-cad` row; no input autofocus (pdb-n, pd-q,
  pd-rech-n: the receptor taps the field). A scan not in the order focuses a «No viene en la orden» card with «Siguiente»
  (`pdBSiguiente`). **Buscar por nombre** (2026-11-20): scan tab button opens the Sin código sheet; a scanned line (in the order
  or flagged no solicitado) shows «¿No es este producto? Código incorrecto en sistema» (`S.pdCod`, `pdBCodMal`); an unknown code
  opens that search directly. `pickSearch` → `pdBPick`: order line → focused like a scan; outside the order → no solicitado
  (a wrong pns flag is removed). The wrong code rides on the next marca of that line (`detalle.codigo_incorrecto`, metodo
  `codigo_incorrecto`); Admin → Códigos reads `tipo=in.(scan,confirmacion)`. Buttons: «Terminar revisión física» (Recibir) and «Cerrar y comparar contra factura» (Resumen).
  Closed PD view: tabs **Llegó** (default, Recibido > 0) / Completo / Con diferencia / Faltante / Todos; «Terminar e ir al menú
  principal» at the bottom. **Corregir lo recibido** (`rvCorr*`, modo botones, ≤24 h from the session id, not from Admin):
  `pdCargarSesion` reloads the session, a new marca with `detalle.post_cierre`, the report rewritten at the same path and a
  new `cerrar` with `detalle.correccion` (built by `pdCerrarDetalle`, shared with `pdCerrar`); `openRecepcion(info, from,
  {recomparar, csv})` takes the fresh CSV (the storage CDN serves the old one for a while) and `facBoxLoad` compares the
  same invoice read again (`FACV.recomparar`). Invoice result = big `.fac-act` blocks: Regresar (no en OC) / Reportar:
  cobradas que no llegaron / Reportar: más de lo pedido, then Revisar a mano; «Comparando…» loader ≥ `FAC_COMP_MS`.
- **¿Paquete o pieza? (2026-12-01, Jose; Guadalupe: panela light OC 6 → «1», Retool 6; Arca 30 Nov Coca 2.5L 24 → «3»)** —
  modo botones Faltante (also «Llegaron menos» in the closing pop-up) on a Pz line that isn't an N-pack: when the typed
  count n divides the target P evenly **or is half of it or less** (2026-12-02), `pdBGuardar` sets `S.pdForm.caja={n, c, otra}`
  and the form asks «¿Llegaron n piezas sueltas, o n paquetes (cajas)?»: «n paquetes de c piezas» (c = P/n, only when it
  divides) = Completo; «n piezas» = Faltante as typed (`pdBCaja`); «n paquetes de otro tamaño» (or just «n paquetes» with no
  guess; `pdBCajaTamOn`) asks «¿Cuántas piezas trae cada paquete?» → n × k vs P = Completo / Faltante / Excedente
  (`pdBCajaTam`; Arca 4 cases of 12 on an OC of 60 = 48, not «4 de 15»); «Escribir otra cantidad» (`pdBCajaOtra`) goes back.
  All store `detalle.caja_pregunta {tecleado, caja, respuesta}` (+ `tamano:'escrito'` for a typed size). On past data
  (1,839 lines) it would fire on 23, catching the 4 real mistakes (all Guadalupe).
- **Supplier insights (2026-11-13)** — every pd `cerrar` stores `detalle.lineas_todas` (`pdLineasTodas`): one object per
  order line + no solicitados {sku_key, producto, kgpz, pedido, contado, recibido, excedente (pieces, or `true` in modo
  botones), rechazadas, motivo, faltante, no_solicitado}; zero fields omitted. `lineas_dif` stays for old readers. No motivo
  for separated excess (it would cost the receptor a step in both modes). Admin → **Proveedores** (`admProveedores`, view
  only, state `ADM.pvDesde/pvHasta/pvHub/pvSel`, data `PV`): closed `pd-*` sessions by session fecha (latest cerrar; reabrir/
  borrar hide it); closes without `lineas_todas` read their report CSV (`pvLinesFromCsv`, cached in `PV.csv`), else «sin
  detalle» (counted in recepciones/puntualidad only). UI says «producto», never «línea» (one order line of one reception).
  KPIs (`pvKpis`, 2026-11-18, Jose): fill rate por pieza (Σ min(recibido, pedido) ÷ Σ pedido, Pz lines only; Kg lines get
  their own muted line; a Kg-only supplier shows kilos), fill rate por producto (products with no faltante/rechazo ÷
  ordered), rechazo fecha corta por pieza and por producto (÷ pedido, so fill rate + rechazo + faltante = 100 %), and
  incident counts: producto no solicitado, exceso sobre la OC, cobrado y no entregado (latest `factura` event per session,
  `lineas[].no_fisico>0`; shown with how many receptions had the invoice checked). Puntualidad = session fecha vs the
  closest `fechas_entrega`, one muted line in the detail only. Supplier list (worst fill rate first) → detail
  (`pvDetalle`: KPIs, weekly trend Monday-first, receptions, products with per-reception history) and CSVs
  `pvCsv('prov'|'prod'[, provIdx])` with the same KPI columns first.

- **FDR · Formato de devolución (2026-11-23, comercial's form)** — printable return form for supplier receptions only
  (CH never returns: merma MNA). `fdrAbrir` builds it from the closed report (`RV.rows`) + the latest `factura` event
  (`fdrPrep` → `RV.fdrFac`). **Global rule (Jose, 2026-11-24):
  everything charged and not into our system goes on it, whatever the reason.** Per billed OC line `fdrPartes` splits
  facturado − recibido: rechazo (≤ billed; Fecha corta with «Caducidad mínima aceptada», Producto dañado) + «No llegó» + de
  más above the OC (arrived: rejected as «Más de lo pedido»; not arrived: «No solicitado», same as a product outside the
  OC). «No llegó» = ordered, charged, never arrived. Plus every billed product outside the OC, scanned or
  not (full billed quantity). Kg / unread quantity (`a_mano`): nothing received → «No llegó» with Cantidad blank; something
  received → on-screen note to check by hand. Never what the invoice doesn't charge (driver's mistake, no form). No review
  yet → rejections only + a note; a review saved later updates the button (`fdrBtn`, counts products). SKU Proveedor = the OC line's `sku_marca` read from
  the envío snapshot (`info.envio`); folio from the report's «Folio factura». Letterhead `FDR_EMPRESA` + `FDR_LOGO` (inline
  PNG taken from the form). **Rechazo «Otro» (2026-12-08, Jose):** third motivo next to Fecha corta / Dañada in both rechazo
  pickers (`PD_MOTIVO.otro`; caducidad ilegible, doble etiqueta…); the FDR prints «Otro» with Observación blank, written by
  hand. Admin → Proveedores counts it apart (`otroL`, chip «Rechazo otro motivo»), never as fecha corta; no KPI or CSV column. **Rows (2026-12-08, Jose):** only the products that go back (blank rows only for the `fdrAMano`
  products, to write in), so the signature box follows the list ~2 rows below and a short return fits one page. Signature box
  (`.fdr-firmas`, bordered, never split across pages): Calii (receptores printed) / Proveedor, physical signatures, and under
  them the supplier's **ID photo**: the bar above the sheet asks «Tomar foto de identificación» (front only) → `idCamAbrir`: camera full
  screen with a card-shaped frame (85.6 × 54 mm, `ID_RATIO`), «Tomar foto» keeps only the frame (`idCamTomar` maps it through
  object-fit:cover; `idRecorte`, ≤ `ID_PX` wide), then «Usar esta foto» / «Tomar otra» (`idCamVista`/`idCamUsar`). No camera or
  no permission → «Elegir o tomar foto» (picker, center-cropped to the card, `idCamArchivo`). Printed in `#fdr-id` at the
  card's real size (8.56 cm wide), horizontal (`fdrIdPintar`, `fdrIdQuitar`). Held in memory only (`FDR_ID` object URL, dropped by `fdrCerrar`), never
  uploaded: personal data, no private storage. Optional, never blocks Imprimir. Opens by itself
  after `pdCerrar` (`openRecepcion(…, {fdr:true})`) when something goes back; «Formato de devolución · n» above
  «Descargar CSV» (always shown, off when nothing goes back) reprints it. Overlay `#fdr`; «Imprimir» adds `body.fdr-print` so `@media print` shows only the sheet.

## Factura del proveedor (facturaProveedor-plan.md — built 2026-11-17)
- Flags per supplier reception what the invoice charges that we shouldn't pay (we pay only what was ordered AND received,
  in pieces): no solicitado en OC, piezas de más, cobradas no en físico, cantidad por revisar (unsure piezas or Kg line).
- Invoice Reader reads the photos; we only call `POST IR_URL` (`irPost`: start → `irPut` each page → submit → read; list).
  Never its tables or database. CORS admits only the prod origin: **localhost uses `irStub`** (`IR_LOCAL`, fed by gitignored
  `fixtures/factura_stub.json`, the record shape); `?irlive=1` calls the real one (refused by CORS from localhost).
- List names (2026-11-17): `facNombre` shows Invoice Reader's `label` (supplier · folio · day · time · who scanned; `list`
  now includes its default «captura» scans too), with a local fallback for an older reader. «Ver foto cargada»
  (`facVerFoto`) asks IR `photos {sessionId, readId}` for 10-minute links on every tap (any age since 2026-12-04);
  shown on each listed scan and on the saved review. Photos are never cached here.
- Expected use: invoice scanned on the phone in Invoice Reader, count on the laptop here, scan picked from the list at the
  close. The Recibir/Resumen strip is a one-line «Foto de factura» link (`fac-mini`, `facAbrir`) until opened or sent.
- Recibir + Resumen (`pd-*`): status strip `facStripHtml(sid)` (`.fac-strip[data-sid]`, re-rendered by `facRender`), photos ≤8,
  downscaled to 2576 px JPEG q85 (`facReduce`). Status only, never the invoice's content (blind count). State `FAC[sid]`;
  `facEstado` derives subiendo/pendiente/error/fotos/leyendo/lista/fallo/vencida; polls read every 4 s (`facPoll`).
  Unsent photos live in IndexedDB `mr_factura` until submit succeeds (`facSave`/`facDrop`; `enviar` flag = the auxiliar
  pressed send → retried by `facRetryAll` on `online` and app start). 24 h window from the session id's epoch (`facVigente`).
- Closed view (`#fac-box` under `pdRecepcionHead`, only when the close has `lineas_todas`): `facBoxLoad(info)` → state
  `FACV`; `facBoxInner` walks saved → photos → read (page warning when `totals_ok===false` or warnings; picks for no
  identificados) → leyendo/fallo (Comparar a mano from the 2nd failure) → `list` filtered by `facMismoProveedor`, minus reads
  another reception linked (`facLigadas`), a single match as a «Sí, es esta factura» card + photos + Comparar a mano. Saved automatically when nothing is asked. `pdCerrar` is untouched: closing never waits for the invoice.
- Comparison `facComparar` + `facNormCode` (identical to Invoice Reader's lean/match.ts `normCode`) live in the
  `/* FACTURA-PURE:BEGIN … END */` block, no globals: `node tests/factura.test.mjs` evals it (Arca real fixtures, gitignored,
  skipped when missing; synthetic cases always).
- Picker of unidentified rows (2026-11-25, Jose; `fid-*`): one card per row (`facIdHtml`): «En la factura» (text, code, quantity) →
  up to 3 suggestions to tap (photo, name, OC), «Buscar en la orden» / «Es otro de la orden» (sheet `facIdAbrir` with search:
  Sugeridos / Aún sin cobrar en la factura / Ya están en otro renglón) or «No está en la orden». Picked → teal row with Cambiar.
  Nothing is preselected. No native `<select>` here. Planted case: «Lácteos Prueba» LP-0778.
  **Picks go back to Invoice Reader (2026-12-09, Jose):** every pick of an OC product for a read's row (`facPickLinea`) also
  sends recepción `elegir {sessionId, readId, sourceRow, sku = SKU Calii}` (`facElegirMandar`, fire-and-forget, errors only
  to the console; `facElegirBody` in FACTURA-PURE decides: never «No está en la orden», no SKU, a sure row's own product, or
  the same SKU again for that row). Only a suggestion for the next read there. Off in Modo prueba and on localhost.
  **Quantity re-checked with the product (2026-12-10, Jose: once connected to Retool, what the app says is what happens).**
  A row Invoice Reader wasn't sure of the product (`confident` false) got its quantity with no product, so nothing checked
  it against Masterview's caja (CH Guadalupe D&D 2026-12-09: «CARLOS V SIN AZUCAR 10/17GR» Pza 1 came out a sure 1, a box
  of 10 arrived, OC 10; the receptor typed 10 into Retool from a note). `facFilas` now overlays every such row that is tied
  to an OC line (its code or a pick) with Invoice Reader's recepción `recalcular {sessionId, readId, picks:[{sourceRow, sku}]}`
  answer (the read re-matched with those products: piezas, quantityOk, notes (quantity question first), pack fields). Pure
  part in FACTURA-PURE (`facRecalcPares`, `facRecalcAplicar`); glue `facRecalc`/`facRecalcPedir`, one call per read + set
  of pairs, cached in `FACV.recalc`. While waiting, with no SKU Calii for the line, or on an error, those rows are
  `quantityOk` false (asked, or settled by the OC); auto-save and «Guardar» wait («Revisando cantidades…»). The answer's
  «(= N pz)» lets the OC settle it (Carlos V: 10). Off in Modo prueba; the localhost stub returns the rows as read.
- Repeated pick (2026-11-25): `facRepetidos` finds an OC line where a hand pick joined invoice rows with different codes;
  the picks screen shows both rows and won't save until the pick changes or «Sí, son el mismo producto» (`FACV.repOk`, per
  read and set of rows). A warning, not a ban: one product can come under two codes. Automatic re-comparisons never ask.
- Unsure quantity (2026-11-25, Avícola Bachoco Huevo: «40» under «Pieza/Caja», Invoice Reader `quantityOk:false` because its
  catalog buys by the case → the line was «Cantidad por revisar» with no way to enter it). On a Pz line that isn't an N-pack
  (`facComparar`): the read number, or the case reading from the row's note («(= 800 pz)», `facAltPz`), that makes the line
  add up to the OC settles it (`cantidad_oc`); otherwise, or with no number read, it's a `duda` and the picks screen asks
  «¿Cuántas piezas cobra la factura?» (`facDudaHtml`: Son n piezas | Son n cajas de c = m piezas | type it). The answer is
  `FACV.picks['q'+sourceRow]` (saved in `detalle.picks`, line `cantidad_mano`); saving waits for every duda. Kg and pack
  lines keep «revisar a mano». Planted in «Lácteos Prueba» (one settled by the case reading, one asked).
- **Billed in kg, ordered in pieces (2026-12-29, Jose; CH Guadalupe Buchakas 28 Dec: «20 KG» of 500 g products, OC 40, the card offered
  «Son 20 piezas» and 7 products were saved at half).** `facKgPz(row, producto)` (FACTURA-PURE): unit KG or the reader's «facturado en kg»
  → `{kg, g, pz}`, g from the product's name (none with two weights or «(5pz)»). Converted total = OC → settled, not asked; else the card asks «¿Son 15 kg
  o 15 piezas?» and a typed number ends in «Son kg» / «Son piezas» (every duda card says «Son piezas»). Picks stay in pieces; line `factura_kg`
  → «30 pz (la factura imprime 15 kg)». Modo prueba: «Abarrotes Prueba» (one settled, one asked).
- **Name check on code links (2026-12-11, Jose; accuracy review before the Retool connection).** A row linked to an OC line by
  code (`hits.length===1` in `facComparar`) whose printed text shares no word with the OC product's name (prefixes count:
  «DESL» = deslactosada) or prints a size none of the product's sizes match (g and ml alike) goes to the picker instead
  (`facNombreChoca` in FACTURA-PURE; `no_identificados[].choca {motivo:'palabra'|'tamano', producto}`, that line suggested; card
  «El código de este renglón es de X, pero la factura dice otro producto / tamaño»). A pick answers it. Automatic re-comparisons
  pass `porNombre:false` (`facNombreOn()` = !FACV.recomparar) and never ask. 0 alarms on the real Arca read and IR's
  «Sin coincidencia» rows; abbreviated brands with no common word («CC ZERO») will ask (one tap). Flavors aren't checked.
  Modo prueba: «Lácteos Prueba» line 11 («PRODUCTO DISTINTO PRUEBA 999 ML»).
- **«No está en la orden» vs «llegó sin facturar» (2026-12-11, Jose; Condesa Fudsend FCIN 4574: «12/5.3oz Zero Sugar Yogurt
  Peach» / «Blueberry» under supplier codes 1928/1923 were the OC's Chobani durazno / mora azul 0% azúcar 150g; no suggestion,
  the receptor tapped «No está en la orden» on both, then received both as Completo → each yogurt was «no solicitado» AND
  «llegó sin facturar»).** Three guards: (1) `facComparar` adds `no_identificados[].parecidas` = name suggestions among OC lines
  no row bills yet (`facParecido` in FACTURA-PURE: shared words with prefixes, `FAC_EN_ES` English food words, «yoghurt» =
  «yogurt», sizes with oz → g; score ≥ 2, top 3). Kept apart from `sugeridas` (codes), which `facAjena` reads; the card and the
  sheet show both (`facIdSug`). (2) «No está en la orden» while the order has lines no row bills (`facSinCobrar`) → the card
  turns into «¿Seguro que no está en la orden?» listing them (most alike first) to tap, «No, no es ninguno» (`FACV.noOcOk`,
  per read|row) or Volver (`facNoOcHtml`). (3) Physical check (modo botones, factura primero): answering an unbilled line as
  arrived (anything but No llegó) while the start's `factura` has `no_solicitados` → `pdMarcar` doesn't save; the line shows
  «¿Es alguno de estos renglones de la factura?» (`S.pdForm.kind='nooc'`, `pdNoOcHtml`, hand-marked and most alike first, ≤ 6):
  «Sí, es este» (`pdNoOcEs`) re-compares the same read with that pick (like an order re-read: `recomparar`, back to the invoice
  step, the line is answered again); «No, es otro producto» (`pdNoOcNo`) saves the answer with `detalle.no_oc_revisado` = rows
  shown, and that line never asks again. The caller's «✓» toast is muted for that tap (`_toastMute`). Modo prueba: «Lácteos
  Prueba» EXH-01 / LP-0778 and line 7 (Yakult-like, not billed, arrives).
- **La factura leyó menos (2026-12-11, Jose).** Factura primero targets min(facturado, OC); when the invoice reads less than
  the OC (`pdFacBajo`), Excedente (and «Otra cantidad» / «paquetes de otro tamaño» above the target) asks «¿Cuántas llegaron en
  total?» (`pdBExcFac`): ≤ invoice = faltante/completo as usual; above → marca excedente `{recibido:min(n,OC), llegaron:n,
  factura_leyo}`, `pdBRows` sets Recibido = min(llegaron, OC), `exc` = what passes the OC (return list), `facLeyo`; line text and
  the closing pop-up's «Revisa la factura» block say «La factura leyó n, llegaron m: revisa la factura». Before, Recibido stayed at
  the invoice's number and ordered pieces were sent back. `facComparar`/`facCierre` add `leyo_menos` (`facLeyoMenos`) and the
  report's «Revisión factura» says it (`facLineaTxt`); not in `flagged`. Modo prueba: «Lácteos Prueba» line 10 (OC 10, reads 6, 11 arrive).
  **A total equal to the OC isn't an excedente (2026-12-14, Jose):** `pdBExcFac` asks «La factura dice n, la OC dice P · ¿Se
  están recibiendo P piezas?» (`S.pdForm.kind='leyo_oc'`): Sí (`pdBLeyoSi`) = marca **completo** {recibido:P, llegaron:P,
  factura_leyo, oc_confirmada} (`pdBRows` reads it like the excedente case: Recibido = OC, `facLeyo`, «Completo · P · la
  factura leyó n: revisa la factura»); No (`pdBLeyoNo`) = back to typing. **Corregir** (`rvCorrGuardar`) on such a line accepts up
  to the OC: = OC → completo, between → excedente with `factura_leyo` (Faltante vs the OC); before, anything above the invoice
  saved the invoice's number (GEPP: «Corregir» to 8 saved 1 six times). `correccion.despues` = the new Recibido.
  **Correction after a new invoice review (2026-12-29; Condesa HyH, 24 Dec):** rows answered «No está en la orden» at the start and
  matched after the close kept every corrected line as «Llegó sin facturar» (12 of 12 received, 11 differences). `pdFacPost()` = the OC lines the
  review saved after the close bills; `pdBRows` drops `sinFac` for them. Targets still come from the start's review.
  Modo prueba: «Refrescos Prueba» line 9 (toronja, OC 16 Cajas 2 reads 1).
- **Cantidad 0 / lectura mala (2026-12-09, CH Guadalupe D&D: 44 of 47 rows read 0 with no flag → line targets 0, the physical
  check expected nothing; Elieth deleted the reception and rescanned).** `facComparar`: a row reading 0 counts as not read
  (`sinQ`): Pz line → duda «La cantidad no se leyó» (never «Son 0 piezas»), Kg/pack → revisar with facturado null. Half or more
  of the rows (≥ `FAC_MALA_MIN`=4) without a quantity and not typed → `lectura_mala {vacias, filas}`: the box shows
  `facMalaHtml` «Esta lectura de la factura salió mal» before any question (Tomar otra foto / Elegir archivos / Elegir otra
  factura / «Escribir las n cantidades a mano» = `FACV.malaOk` = read_id) and `facAutoGuardar` won't save it. Automatic
  re-comparisons (`recomparar`) never ask. Modo prueba: «Cafés Prueba» (list scan reads 0 on 5 of 6; a photo taken in the
  reception reads right via the invoice's `retoma`, `demoInvDe`).
- Event `factura` (latest wins; `facGuardarDetalle`, through the outbox): read_id, origen, reference, totals_ok, conteo,
  piezas, `lineas` (every billed OC line), no_solicitados, picks — or `{manual:true, motivo}`. Every other reader filters
  on explicit tipos, so it's ignored there. `facReporte` rewrites the report CSV with «Folio factura», «Facturado»,
  «Revisión factura» + rows Estado «Facturado sin pedir» (skipped by `openRecepcion` and `pvLinesFromCsv`).

- **Factura primero (2026-11-23, Jose; facturaProveedor-plan §3b)** — new pd receptions (`envío.factura_primero`, set by
  `pdEmpezar`, carried by re-reads) open Recibir on the invoice step (`pdFacPaso`: scan row hidden, scans refused) with the
  same box as the closed view (`FACV.inicio`, element `#fac-ini`, `facIniEnsure`): pick the Invoice Reader scan or take
  photos → compared against the OC only → event `factura` with `detalle.fase:'inicio'` (`facInicio`: no no_fisico, no
  report) → result + «Empezar revisión física» (`S.facOk`; reopening goes straight to scanning). The physical check then
  looks for `facObjetivo`: min(facturado, OC); Kg / unread quantity → OC; not billed → `autoNofac` row = faltante with no
  question (a scan opens its buttons: received + reported, `sinFac`). Marcas store `objetivo` (+ `nofac`) and hold only
  while it's unchanged. Faltante stays vs the OC (fill rate); `faltFis` = billed but missing. Billed products not in the OC
  are listed on Recibir and a scan of one (`pdFacNs`, by `no_solicitados[].codigos`) is flagged `facturado_sin_pedir` →
  «regrésalo». Camión card «Corregir la factura». `pdCerrar` writes the final `factura` (`pdFacFinal` → `facCierre`,
  `desde_inicio:true`) and the report's invoice columns (`facReporteCsv`) in one upload; `facBoxLoad` ignores `fase:'inicio'`.
  An order re-read that changes lines re-compares the same read (`recomparar`). «Empezar sin factura» (manual inicio) = the
  old check against the OC and the invoice picked at the close. `sin_facturar` (received, not billed) is in every comparison.
  **Mission Foods skips the invoice (2026-12-08, Jose: handwritten tickets, Invoice Reader misreads them → false faltantes /
  excesos):** `FAC_SIN_LECTURA` (FACTURA-PURE, whole-word match on the OC's proveedor, `facSinLectura`) → `renderRecibir`
  saves the manual inicio `factura` itself (motivo «Mission: ticket escrito a mano», `auto:true`) and opens the physical
  check; «Revisar con la factura» still switches back. Add suppliers to that list. Modo prueba: «Mission Foods».

- **Paquetes (2026-11-23, Jose; San Nicolás Arca 2026-11-20: OC 36 «Pz» of a 12-pack, 3 paquetes arrived, «33 cobradas que
  no llegaron»)** — Retool counts the Masterview item; the pack size is only in its name. `packOf` (FACTURA-PURE, a copy of
  Invoice Reader's lean/match.ts: keep the regexes identical): `pack` = «(12-pack)», «4 Pack» → `packN` = N; `contenido`
  («caja 18pz», «6pz», «8 sobres») and Kg → 0, shown as before. On a pack line (modo botones) every quantity is paquetes:
  `pkTxt`/`pkH`/`pkPlano` («3 paquetes»; the «= 36 piezas» note is gone, see «Un paquete = una pieza» below). `packPedido(esperado, N, en)`: not a
  multiple of N → paquetes (Alpura 61 on a 4-pack). A multiple is settled without asking about the order (the receptor
  didn't place it, Jose): first the invoice compared at the start, only when its rows say paquetes (`pack_retool`; `pdPackFactura` → `packEnDe`: billed paquetes nearer oc/N
  → piezas, nearer oc → paquetes; Arca billed 3 on 36 → piezas), else the line shows «¿Qué llegó?» instead of the buttons:
  «3 paquetes» | «36 paquetes» (= Completo, `pdBLlego`) | «Otra cantidad» (count →
  `packEnDe` → Completo / Faltante / Excedente) | «Rechazo» (`pdBRechQ`, `S.pdPackRech`: the same question counting
  what is rejected, then the rechazo form; a count is stored as `llegaron` and `pdBRows` rejects out of min(llegaron, P)) |
  «No llegó» in Resumen. The decision rides on the marca: `pedido` stays the
  OC's number (validity), `pack_n`, `pedido_en` ('piezas'|'paquetes'), `pedido_ret`, `pack_pregunta` (the number was
  ambiguous), `pack_fuente` ('factura'|'llego'|'conteo'|'supuesto'), `pack_dudoso` (not an exact match). `pdPackInfo(l)` → P
  in paquetes (used by `pdBRows`, `pdObjOf`/`pdObjDe`); a line nobody settles (autoNofac) borrows this reception's other
  answer, else piezas (`pdPackHeredado`, `pack_dudoso`). Faltante/Rechazo forms: paquetes only (the Piezas switch is gone; older marcas may carry
  `capturado_pz`). `lineas_todas` adds pack_n, pedido_en, pedido_oc
  (OC number when written in piezas), pack_pregunta, pack_fuente → Admin → Proveedores can list «orden en piezas para producto en paquete».
  Report: Und «Paquete», columns «Paquete de», «Pedido en OC» (read by `openRecepcion`, `pvLinesFromCsv`). Invoice: Invoice
  Reader's rows carry `packKind/packSize/retoolUnit/facturaImprime` and `piezas` in Retool units; `facComparar` adds
  `pack_n`/`factura_imprime` per line and marks a newer-shape row without `retoolUnit:'paquete'` on a pack line «por revisar»
  (old-shape rows compare as before). The start's comparison uses the OC number; `facObjetivo`/`facCierre` redo it with
  the paquetes Pedido. The blind count flow (receptions before 2026-11-14) is unchanged. After-close correction of a line
  nobody settled (off the invoice): the corrected count decides paquetes vs piezas (`rvCorrGuardar`; Contry Alpura, 2026-11-24). Tests: `node tests/pack.test.mjs`
  (San Nicolás replay from gitignored `fixtures/arca-2026-11-20-*.json`); Modo prueba «Refrescos Prueba».

- **Cajas de la OC (2026-12-11, Jose; Arca Ciel 600ml 6-pack: Pedido 108 on 20 Nov, 16 on 30 Nov)** — the bridge now copies
  «Base datos Compras» «Cajas» onto each order line (`cajas`, left out when blank/0); `pdBuildEnvio` keeps it on the envío
  line (summed across OCs, null once one lacks it). On an N-pack line whose Pedido is a multiple of N, `packEnCajas`
  (FACTURA-PURE) settles it before the invoice only when Cajas = Pedido → paquetes (`pack_fuente:'cajas'`, no «¿Qué llegó?»).
  Pedido = Cajas × N is NOT read as piezas: for most suppliers Cajas is their shipping case (live data 2026-12-11: Yakult
  240/24, Dove 180/15, Escudo 72/3), so a case of N packs would look the same; Arca/FEMSA write Cajas = Pedido. Anything else
  falls through as before. `lineas_todas` adds `cajas_oc`. Jose pastes
  `proveedor/apps-script.gs` and deploys a new version; until then no line has `cajas`. Modo prueba: «Refrescos Prueba» line 7.
  **Invoice in cases (2026-12-14, Jose; GEPP Zapopan 11 Dec: 7 Up / Manzanita Sol 2.5L, OC 8, Cajas 1, a sure «1» read →
  target 1, the 8 that arrived could only be recorded as 1):** `facComparar`, on a Pz line that isn't an N-pack: the read total =
  the OC's Cajas exactly, and Pedido a bigger multiple of it → facturado = read × (Pedido ÷ Cajas), no question; `cajas_oc
  {cajas, caja}`, `factura_imprime` = the read («8 pz (la factura imprime 1)»). Any other number stays as read; typed quantities
  and 0 reads are never scaled. Live data: GEPP/Arca write Cajas = their case (Pepsi 2.5L 8 / 1). Modo prueba: «Refrescos
  Prueba» line 8 (lima, OC 8 Cajas 1 reads 1).
  **«¿Llegaron n piezas?» (2026-12-15, Jose; Zapopan Arca Topo Chico 1.5L: the invoice billed 6 pieces, the OC was 36 in 6
  cajas → 36 billed, 6 received, 30 «No llegó» on the FDR):** Faltante on a `cajas_oc` line (`pdFacCajas`) first asks «La factura
  dice 6 · ¿Llegaron 6 piezas?»: «Sí, 6 piezas» | «No, 36 piezas» (both always in piezas, Jose). Sí (`pdBFacSi`, also «Llegó otra cantidad» + typing 6 + «6 piezas») = marca completo `{recibido:n, objetivo:n,
  fac_piezas:n, fac_read}`: the line is billed n (`facEnPiezas` in `pdFacMapa`, `facCierre`; `lineas_todas[].fac_piezas` keeps
  `facComparar` from scaling it again), the rest of the OC is faltante not billed, nothing on the FDR. Holds for that read even if
  the line is answered again. No = Completo; «Llegó otra cantidad» = the usual Faltante form; with either, billed stays in cases. On hold (Jose): deciding it from the
  invoice's two quantity columns, and taking a «(12pz)» read as paquetes on a «(12-Pack)» OC line.
- **Excedente autorizado por compras (2026-12-11, Jose)** — CH Guadalupe only (`EXC_AUT_HUBS`, `excAutOk`: modo botones, not a
  reposición; test-hub on localhost; Modo prueba only when the hub picked is CH Guadalupe). A small muted link
  «Excedente autorizado por compras» (`pdBAutLink`, `.exc-aut-link`) under a line answered Excedente that sends something back
  (Pz flag, or Kg beyond the tolerance, also in the Kg «Ya separé» box). Form (`pdBAutHtml`): the TOTAL that arrived (lo
  pedido + lo de más, said twice), the typed name of who in compras authorized it (≥ 3 letters), then a confirmation
  («Se registran n: P pedidas + x de más… Este total es el que se captura en el sistema»). Marca `excedente` with `llegaron`
  = total and `autorizado {por, extra}`; `pdBRows` → Recibido = total, `excAut`, `autorizo`, estado «Excedente autorizado»,
  nothing in `pdRegresar` / «Si llegó, también regrésalo». Report: Recibido/Facturar = total, Notas name who authorized;
  `lineas_todas` `excedente_autorizado` (pieces) + `autorizo`; `cerrar.excedente_autorizado` (count). Invoice (`facComparar`,
  `facCierre`): on such a line the cap is max(pedido, recibido), so the FDR never returns it as «Más de lo pedido».
- **Un paquete = una pieza (2026-12-08, Jose; Sigma at Cumbres 2026-12-05: Flan Yoplait 2-pack, 5 received and entered as 5,
  flagged «10 vs 5» by the entradas check)** — every number recorded, shown or compared is in Retool units: a pack is one piece.
  Never pack × N: `pkNota` is empty, `pkH`/`pkPlano` = `pkTxt`, «¿Cuántos paquetes llegaron?» offers «3 paquetes» | «36
  paquetes», no Piezas switch, `entRecibidoOC` doesn't multiply (a Retool entrada of 18 for 9 paquetes still flags). Invoice
  Reader contract 1 dropped `piezasSueltas` (ignored in old reads); `facturaImprime` (number printed when it isn't the Retool
  count) → line `factura_imprime` → `facQ` «3 paquetes (la factura imprime 36)». Not touched: the «¿Paquete o pieza?» question
  and the invoice «n cajas de c» dudas on non-pack lines (there the piece IS the Retool unit; they convert cases into it).

- **Bimbo / Marinela (2026-11-24, Jose)** — compras writes both under «Bimbo», each with its own OC and invoice, so they are
  received apart. `PD_SEPARAR` + `pdSepararOrdenes` (in `pdFetch`): an OC ≥80 % Marinela products becomes supplier «Marinela»
  (área `pd-marinela`); an OC mixing both (Zapopan, Condesa) stays «Bimbo». The bridge, its catalog and contactos only know
  `pdBase(name)`; re-reads use `grupo:true` (OCs looked up by key). Invoice list puts first the reads billing something of this
  order; `facAjena` (no row on the order) asks «Esta factura parece de otra orden» before comparing (any supplier).
  Receptions before this stay under `pd-bimbo`. Modo prueba: «Bimbo» and «Marinela».

- **Two invoices in one read (2026-11-24, Cumbres Qualtia RK 262247 + RK 262246: 30 + 30 = «60 facturadas»)** — when
  `reference` lists 2+ folios (`facFolios`) and the rows come from 2+ photos (`row.photo`, Invoice Reader ≥ 2026-11-24), the
  box asks which photos are of this order (`facFacturas`, `facFacturasHtml`, `FACV.fact`; nothing preselected; one invoice
  of several pages = all). Only those rows are compared (`facFilas`); `factura` saves `fotos` + `folios_leidos`, and
  `reference` = the chosen folios. A folio is put on a photo by order, only when the counts match. A read used with some
  photos only isn't hidden from other receptions. «Cambiar qué folios son de esta orden» asks again. Rows without `photo`
  (older reader) → compared whole as before. Planted case: «Refrescos Prueba».

- **One folio per OC (2026-12-30, Jose; Cumbres Qualtia 29 Dec: RK 281245 for C2614186 + RK 281244 for C2614197 in one read, which gave
  only the first folio → all 28 CSV rows said it).** `facFotosOc` (FACTURA-PURE) ties each photo to an OC by its products and
  quantities (`por_oc` + `row.photo`); null when it isn't clear. Folio missing → `facFoliosHtml` asks for each before saving (at the
  start and at the close; «Un folio no se ve en la foto» = blank, never the other one). `factura` saves `folios_oc {oc: folio}`, `reference` = both.
  The stored report's «Folio factura» = «RK 1 (C1) / RK 2 (C2)» (`facFolioTxt`); the download puts each on its OC's rows
  (`reporteFolioOc`). Closed view: «Corregir los folios», or a notice on older reviews. Automatic re-comparisons never ask. Modo prueba:
  «Abarrotes Prueba» with both OCs. The read itself still has one `reference` for all the photos (Invoice Reader).
- **Retool keeps one row per product per day (seen 2026-12-29, same reception):** the CSV had 12 products in both OCs and only the second OC's
  row stayed (73 of 146 pieces missing). Confirmed (2026-12-30, Jose): Retool takes one recepción per product
  and day and doesn't add them up. Rows are NOT joined; tech decides how to handle it. Meanwhile every supplier CSV download (closed view, Captura
  single and combined, Admin → Recepciones) opens `repetidosAviso`: the products on 2+ rows (`reporteRepetidos`, REPORTE-PURE; also across
  the orders of a combined file) with the quantity per OC and the total to type by hand in Retool, «Copiar la lista». Products with
  nothing received are only counted. Two separate CSVs of the same day aren't checked against each other.

- **Retake / re-upload always (2026-11-24, Jose)** — `facOtraFotoHtml` («Tomar o subir otra foto») at every step of the
  box (reading, failed, questions, saved review, list), for 24 h (Invoice Reader's limit; then scan it there and pick it).
  `facNuevaFoto`: the saved review stays until the new read replaces it; «Descartar estas fotos» / «Dejar la revisión
  guardada» go back. `facLectura` never compares an older read by itself while a newer one is being read or failed; the
  list shows this reception's own reads so a retake can be undone. Invoice Reader allows 10 reads per reception.

- **Terminar = pop-up, no review page (2026-11-25, Jose)** — modo botones: «Terminar revisión física» (`openResumen` →
  `pdFinAbrir`) opens a sheet over Recibir (`#pd-fin`, `pdFinRender`): «Sin escanear» (No llegó | Sí llegó per line, one by one,
  answered lines stay in place), «Antes de finalizar, regresa al proveedor» (`pdRegresar`: rechazo, de más, no solicitados
  scanned), «Si llegó, también regrésalo» (billed, not on the OC or above it) and the close button. Replaces `pdBRenderResumen`
  wherever older notes say Resumen for modo botones; the blind-count flow keeps `pdRenderResumen`. The closed view repeats the
  return list on top (`pdRecepcionHead`). While it's open `pdBListRender` draws nothing (same input ids).

- **Varias personas, un proveedor + Kg exacto (2026-12-07, Jose; CH Guadalupe asked to receive big suppliers with 2–3 phones;
  Amor a Mar: OC 3 kg, invoice 3.05, no way to type it)** — modo botones. No line splitting: everyone scans their own products.
  A scan (or name pick) of a line that already has an answer, from this phone or another, shows «Producto ya revisado» +
  `pdBYaTxt` (answer · receptor «(otro teléfono)» by `device_id`, hh:mm) with «Revisar de nuevo» (`pdBCambiar`) / «Siguiente».
  `syncServerEvents()` runs right after every scan/pick and every answer (`pdMarcar`, Recibir only), plus the 15 s tick; a
  form left open when another phone answers stays open with the notice (its save replaces the other answer, latest wins).
  **Kg:** Faltante and Excedente ask «¿Cuántos kg llegaron?» (`pdBKgGuardar`): < OC = faltante, = OC = completo, > OC up to
  `PD_KG_EXC` (15 % since 2026-12-08, pending comercial/compras; `pdKgLim`) = excedente accepted, Recibido = the weight, estado «Completo
  (variación de báscula)», no dif; beyond it «Excede por más de 15% vs lo solicitado por compras» → «Ya separé»
  (`pdBKgSeparado`): Recibido = OC × 1.15, `exc` = the rest (return list / report / FDR like the blind count), marca stores
  llegaron, tolerancia, devolver, separado. `pdBRows` reads it only when `llegaron` is set; older Kg excedente answers keep the
  flag (Recibido = OC). After-close correction accepts Kg up to the limit. Pz unchanged.

- **Productos nuevos (2026-12-08, Jose)** — comercial's «Productos Nuevos Calii 2026» (`NUEVOS_FILE` in the bridge, owner
  Ursula; one tab per city MTY/CDMX/GDL/SAL = CIUDADES key in capitals; read-only, `spreadsheets.readonly` covers it, the
  deploying account needs view access). `nuevos_(ciudad)` (inside `referencia_`, cached with it 30 min): barcode (first
  «Código de Barras» column) or `n:`+name → {SKU Calii, Estatus, días de vida mínimos, Temp}, every Estatus. An order line it
  names gets `nuevo:{sku, estatus}`; its Temp / días fill in only when Inv / Catalogo2 have none. Failure → aviso, orders go on.
  App: `pdBuildEnvio` keeps `nuevo` on the envío line; modo botones rows `nuevo` → green tag «Producto nuevo» on the line (scan,
  lists, closing pop-up) + in a list «si su código no escanea, búscalo con Buscar por nombre». A pick by name after a wrong
  code stores `codigo_incorrecto.sku_nuevo`; Códigos uses Masterview's SKU first, else that one, and tags the row «Producto
  nuevo». Not on the OC = always returned, new or not (Jose). Modo prueba: «Lácteos Prueba» line 6 (SKU NUE001). Jose pastes
  `proveedor/apps-script.gs` and deploys a new version; until then no line carries `nuevo` and nothing changes.

## Reposiciones (reposiciones-plan.md — built 2026-12-08)
- A supplier comes back with our FDR and delivers what we were owed instead of a credit note. Pilot `REPOS_HUBS=['ch-guadalupe']`
  (`rpHubOk`: also test-hub on localhost and any hub in Modo prueba). No time limit (Jose).
- Owed (Jose: wanted, charged, not received) = the original reception's FDR lines (`fdrItems`, which now carry a numeric `n`) with
  motivo Fecha corta / Producto dañado / Otro / No llegó (`RP_MOTIVOS`); never «Más de lo pedido» or «No solicitado». Minus what
  closed reposiciones of that reception received (`rpPrevias`: `cerrar` with `repone.session_id`, latest per session). `rpCargarOrig`.
- FDR prints Code 128 `FDR{epochMs}` of the reception (`fdrCodigo`/`fdrCodigoHtml`; a reposición's FDR → its original), via
  `demoC128`. Inicio → Proveedor directo → hub → receptor → «Reposición» (`rpAbrir`, state `INI.rp`, `rpPanelHtml`): scan field
  `#rp-scan` (Enter or 300 ms pause; camera → `processScan` hands off while Inicio shows the panel) → `rpBuscarCodigo` (`session_id=like.*__{epoch}`,
  same hub only); fallback search by OC/supplier for FDRs printed before the code (`rpBuscarTexto`).
- Its own reception, área **`pd-{prov}--rp`** (`rpArea`, `isRpArea`; `areaName` → «Reposición · {prov}»): can be open beside the
  supplier's next OC. `pdSesiones` puts open ones in `repos` (never in `abiertas`). Envío: `origen:'proveedor'`, `modo:'botones'`, no
  factura_primero, `reposicion:{session_id, fecha, num_oc, proveedor, reporte, folio}`, `orden.ocs:[]`; lines esperado = owed,
  `motivo_fdr`, `pack_en:'paquetes'` (pdPackAnswer never asks), caducidad_min = today + (original caducidad_min − OC delivery date)
  (`rpCaducidad`). `isRp()` skips the bridge (pdRecibirLive, «Volver a leer la orden», pdLeerOrden at close), the invoice strip,
  the «¿Paquete o pieza?» guard; «Se debe» instead of «Pedido». `cerrar` adds `reposicion:true`, `repone:{session_id, fecha, num_oc, folio}`.
- Closed views: original → `#rp-box` «Reposición · n de m productos repuestos» + what's still owed (`rpBoxLoad`); reposición → its
  head card, no invoice box. **Constancia de reposición** (2026-12-08, Jose) replaces its FDR (`fdrAbrir` → `rpConstanciaAbrir`):
  opens after every reposición close, reprinted from «Constancia de reposición» (`fdrBtnHtml`) and the calendar «Constancia» (`calDocsBtns`,
  `c_rp`); per product Se debía / Repuesto hoy / Rechazado otra vez + motivo / Sigue pendiente (`rpConstanciaFilas`, env − rec or «—», no
  network), then «Sigue pendiente: n» or «Formato FDR… liquidado»; two signed copies, ours stapled to the original FDR. Recepciones list tags «reposición». `entDe` skips them.
  Proveedores: reposiciones out of every KPI, «Repuesto después» line (`PV.rp`, `pvRepuesto`). Credit note / Retool: by hand on Slack for now.
- Modo prueba: «Yogures Prueba» closed at CH Guadalupe 2 days ago (`DEMO.st.rpPlantado.code`), panel tab «Comercial» → Reposiciones.

## Acomodo (acomodo-plan.md — phase 1 built 2026-12-02)
- After a supplier reception is closed, the receptor puts away what arrived: one piece of each product scanned, then «Lo puse
  aquí» or «Lo puse en otro lugar» / «¿Dónde lo pusiste?» (Pasillo / Estante / Nivel). `ACOMODO_HUBS=['mh-contry','mh-cumbres']` (Contry pilot; Cumbres added 2026-12-22, Jose),
  supplier receptions only (`acoActivo`; also test-hub on localhost and any hub in Modo prueba). Never blocks the close.
- Entry: box «Acomodar lo recibido · n de m» in the closed PD view under the invoice box (`#aco-box`, `acoBoxHtml`/`acoBoxLoad`,
  state `ACOB`; button hidden for Admin, Comercial and after `ACO_HORAS`=24 h from the close, `acoVigente`, skipped in Modo prueba)
  and «Acomodo n de m» on each supplier row of Recepciones (`acoListaConteos`, one query). Screen `screen-acomodo`
  (`openAcomodo`, state `ACO`, back = `acoVolver` → `renderRecepcion`).
- **Inicio → Acomodo (Jose, 2026-12-04: usually an assembler puts away, not the receptor):** step 1 has a third button
  «Acomodo» under «O acomoda lo que ya se recibió» (shown when `hubsDe('acomodo')` = `acoHubOk` hubs exist) → Hub (pilot hubs only)
  → «¿Quién acomoda?» (open answer, `#aco-nombre` → `acoIniNombre`; not the Receptores list: many assemblers, Jose; tap the
  name to change it) → «¿Qué vas a acomodar?» (`acoIniLoad`/`acoIniHtml`, `INI.aco`): supplier receptions closed in the last
  `ACO_HORAS`, pending first («Por acomodar · n de m»), then «Ya acomodadas» (white `.res-item.aco-fin` + teal tag «Acomodada»). Tap → `openRecepcion(info,
  'acomodo')`, which loads the report and opens Acomodo directly (no closed view, no invoice box). `ACO.desdeIni` → back «← Acomodo»
  / «Volver a la lista» return to Inicio (list reloaded); answers store the person picked (`ACO.quien` → event `receptor` and
  `detalle.quien`; `detalle.recibio` = the reception's receptor). The button in the closed view stays (quien = the receptor).
- Products = `lineas_todas` with recibido > 0 and not no solicitado (`acoProductos`; old closes: report rows). «Sin posición»
  first, then by pasillo-estante-nivel. Position from `fetchSorting(hub)` (`acoPosDe`: barcode, then exact name; complete =
  all three parts; `texto` = Sorting Hub's `posActual`). No sorting → error + retry, nothing can be answered.
- No list by default (Jose, 2026-12-02): tabs «Faltan» / «Hechos» start closed (`ACO.tab=null`, tapping the open one closes it).
  «Faltan» rows show no position and a tap only asks for the scan (`acoPideEscaneo`): the scan is the safety net.
- Scan: `processScan` hands off to `acoScan` while the screen is open (scanner, camera, demo panel); own field `#aco-scan`
  (same 300 ms burst rule, `acoToggleKb`); `focusScan` → `acoFocusScan`. Not in the reception → card «No viene en esta
  recepción» + its sorting position, nothing stored. «Sin código · buscar por nombre» = sheet over this reception only (metodo
  `nombre`). The list never answers by tap (rule 2). Typed position: same as sorting → «usa Lo puse aquí» (`acoPosPart` =
  Sorting Hub's `posPart`); pasillo 1–2 letters (+ 2 digits, B01–B16); estante / nivel numbers.
- Event `rec_events` tipo **`acomodo`** (through the outbox; latest per sku_key wins, `acoRespuestas`): metodo escaneo | nombre,
  detalle {uid, resultado confirmado|cambio|sin, codigo, via, pos_sorting, pos_usada, sorting_version, quien = the reception's
  receptor, sh {evento, posicion} | false, cambia = previous uid, abierto_ts = when the Acomodo screen opened (`ACO.abierto`),
  escaneo_ts = when this piece was scanned or picked (`foco.t`), seg = seconds scan → answer; Jose 2026-12-03, Qualtia test}.
  Every other reader filters on explicit tipos.
- Feed to Sorting Hub (`acoGuardar` → `shQueue` → `shFlush`, queue `mr_sh_pending`, POST with `on_conflict` +
  `resolution=ignore-duplicates`; 22xxx/23xxx dropped and logged): `sh_eventos` confirmado | sugerido (`clave` = codeKey of the
  sorting's barcode, else `n:`+normName) and, for a suggestion, `sh_posiciones` (archivo `{fecha}_{HH-mm}_{hub}_{rand}.json`,
  actual = pos_sorting, `reemplaza:true` when this reception already suggested one for the product). Only hubs in `SH_HUBS`
  (the tables' check constraint): test-hub never feeds. Modo prueba keeps both tables in `DEMO.st.tables`.
- Calendario, Admin and Comercial (2026-12-03, Jose): one extra query per month (`tipo=eq.acomodo`, latest per sku_key) →
  `r.aco = acoResumen(cerrar, answers)` {total, hechos, confirmado, cambio, sin} (null = not an acomodo reception and nothing
  answered). Bar label underlined only when every product was put away (`.cal-bar.aco`; half done = no mark, Jose), tooltip + legend say it; the bar
  detail adds «Acomodo: completo, n productos · x en su lugar · y lugares sugeridos» (`acoTxt`). Query failure → no marker.
- Next (plan §5): position labels `POS-B-4-2` (scan product + scan label). Later: gate before the Retool entry, CH receptions.

## Captura (2026-12-21, Jose)
- Inicio → **Captura** (above Acomodo) → hub (every hub, CH Guadalupe included) → its name is typed to enter (`hubGate`, copied from
  Sorting Hub, asked on every entry) → `screen-captura`: closed supplier orders only, grouped by the day they were **closed**
  (Monterrey date of the first `cerrar`; a correction keeps it, «recibida el …» when the session's fecha differs). State `CAP`, memory only.
  Filters add up: supplier/OC search + Hoy (default) / Ayer / Última semana / Todo / Del–al + Todas / Por capturar / Capturadas. One light
  query with projected columns (`CAP_COLS`, no `lineas_todas`), whole history; `demoPgSelect` understands `alias:detalle->campo`.
- **Tracking is only our own data.** «Resumen» (rec_pd_entradas) is a sheet comercial fills by hand and is going away: never use
  it for this. Events `rec_events` tipo **`captura`** on the order's session: `{accion:'descarga', cierre, desde, lote?, ordenes?}` on every
  download from the hub (also «Descargar CSV» in the closed view, `descargarReporte`; not Admin / Comercial) and
  `{accion:'capturada', ok, cierre}` by hand («Marcar como capturada» / «Quitar»). Downloaded ≠ captured. `cierre` = id of the `cerrar`
  seen: a later correction puts the order back to por capturar with a note. `capOrdenes` / `capJuntar` in `/* CAPTURA-PURE */`
  (`node tests/captura.test.mjs`). **No start date (Jose, 2026-12-21):** per hub, nothing is pending until
  its first order is marked capturada; then every order closed that order's day or later is (`sigue`). Older ones: no tag, not counted.
- «Descargar múltiples órdenes» (sheet, one day; pending never-downloaded orders start ticked, so none before the first capturada): `reporteCsvFijo` of each joined under one header,
  all or nothing. Same columns as the single file: tech's Retool upload depends on them. Then «Marcar las n como capturadas».
- Reposiciones carry an ink band «Reposición · se captura a mano» (`CAP_RP`, list and combined window) and can't go in the combined CSV. Pending: what Retool does with a second
  file of the same OC (the original has those lines at 0, so they may count as duplicates).
- «Ver» = `openRecepcion(info, 'captura')`, back → `capVolver` (filters kept). Reports are read with `?v=` to skip the CDN's old copy.
- Modo prueba: MH Avícola, 3 orders + a reposición today, 2 yesterday; panel tab «Comercial» → Captura.

## Paquetería (2026-12-23, Jose)
- **CH Guadalupe only** (`PAQ_HUBS`, `paqHubOk`; also test-hub on localhost; Modo prueba only when the hub picked is CH Guadalupe). Some
  suppliers ship by parcel carrier: the box is taken in but reviewed later. Inicio → Proveedor directo → hub → receptor → «Paquetería»
  (state `INI.paq`, memory only): same «Buscar proveedor u OC» (`pdFiltrar`), tick the OC (nothing preselected when there are several),
  optional photo of where it was left → «Marcar como en el hub». Below, «En el hub, por revisar»: Revisar (→ the normal supplier panel
  with those OCs ticked) / Ver dónde está / Quitar (marked by mistake).
- **The search shows every pending OC** (Jose, 2026-12-23: leave it so; there's no defined list of paquetería suppliers and nothing on the OC says it).
- «Reposición» and «Paquetería» sit below the search, «Ver OC programadas» and «Otro proveedor», under «¿Es otra cosa?» (Jose, 2026-12-23: add-ons, not the main flow).
- Marking receives nothing. «Revisada» is never marked by hand: it's the normal reception of the same pdKey being closed
  (`paqArmar` in `/* PAQ-PURE */`, `node tests/paqueteria.test.mjs`); reabrir / borrar put it back.
- `rec_events` tipo **`paqueteria`**, own session_id `{hub}__paq__{fecha}__{epochMs}`, área `pd-{prov}`: `{accion:'llego', proveedor, ocs, num_oc,
  fechas_entrega, foto, comercial, comprador}` | `{accion:'quitar'}`. Photo `recibo/paqueteria/{hub}/{fecha}__{epochMs}.jpg` (≤ 1600 px). Written
  online only, no outbox (comercial must see it now); a retry keeps the same id. `paqLeer` failing never blocks the orders (`INI.pd.paq` null).
- Supplier list and panel say «paquete en el hub»; `pdConfirmaFecha` («¿Ya llegó?») skips those OCs.
- **Calendario → «Paquetería»** (`calPaqueteria`, Admin and Comercial, view only; switch «Recepciones | Paquetería» only when the hub is CH
  Guadalupe, `st.calVista`): one bar per package from arrival to review, up to today while it waits. Yellow (`--c-pend`) = in the hub, teal =
  revisada. Tap → arrival, who, photo, «Ver recepción». It replaced a tab in Comercial (Jose, same day). No Slack message.
- Modo prueba: planted once at CH Guadalupe (`DEMO.st.paqPlantado`), panel tab «Comercial» → Paquetería; images are kept there as data URLs.

## Comercial view (comercial-plan.md — phase 1 built 2026-11-25)
- «Comercial» pill top-right of Inicio (`.com-btn`) → `screen-comercial` (`renderComercial`, body `#com-body`, tabs into
  `#com-tab`): Calendario (default) / Proveedores / Códigos. No PIN. State `COM`, reset by `openComercial()` every time it's
  opened from Inicio (rule 7); «← Comercial» from a reception (`backComercial`) keeps it. Admin keeps its own `ADM`.
- The Admin renderers are shared: `admCalendario(el, modo)`, `admProveedores(el, modo)`, `admCodigos(el, modo)` with
  `modo` 'admin' | 'comercial'. `VST(modo)` = state, `vRender(modo)` = re-render, `vEl(modo)` = target. Every handler they
  print passes `'${m}'` (admCalMes, admCalVer, admCodigosCsv, pvFecha, pvRango, pvVer, pvVolver, pvCsv); `pvLoad(st)`/
  `pvDefaults(st)` take the state. `PV`, `_admCal`, `_admCod` stay shared (one screen shows at a time).
- **View only**, except Códigos (the «Sin coincidencia» upload in `recibo/comercial/`) and «marcar en verde» (event `entrada`): nothing else in comercial mode writes. «Ver» opens `openRecepcion(info, 'comercial')`: `rvSoloVer()` → no
  «Corregir lo recibido» (`rvEditable`), no «Terminar», and the invoice box is `facBoxSoloVer` (latest non-inicio `factura`
  review rendered, no list / photos / picks / auto-save; FACV stays null). Slack copy, FDR and CSV stay.
  CSV downloads (Proveedores, Códigos) stay: they are what comercial uses. A new write control in the closed view must
  check `rvSoloVer()`.

- **Factura / FDR from the calendar (2026-12-04, comercial)** — a closed supplier bar's detail (Admin and Comercial) has
  «Factura» and «FDR · n» next to «Ver», both pop-ups over the calendar (never open the reception). `calDocs(i)` loads once
  per bar (`r.docs`): the `factura` events + the report (`rvParse`, shared with `openRecepcion`); `calDocsBtns` greys them
  while loading and when there's no photo / nothing goes back. Factura = `facVerFoto(read_id, sid)` (photos of any age since
  Invoice Reader dropped its 7-day limit, 2026-12-04). FDR = `fdrAbrir(ctx)` with ctx `{info, rows, csv, pd, fdrFac}` (default
  RV), same latest review as `fdrPrep`. Download: «Descargar» under each photo (`facDescargarFoto`: signed link fetched as a
  blob, `factura_{hub}_{proveedor}_{fecha}[_pN].jpg` by `facFotoNombre`; fallback Supabase `?download=`); FDR = Imprimir → PDF.

- **Códigos (phase 2, 2026-11-25; comercial-plan §3a)** — same in Admin and Comercial (`admCodigos` → `codRender`). Each
  row (product + scanned code) proposes the Retool fix **SKU Calii → código del producto físico**. `skuCalii`: Masterview
  `sku` through `codigo_sistema` → `pickEntry` (hub's city; skipped on `nameClash`), else `skuPorNombre`: Masterview's
  top-level `skuByName` (normName → SKU; asked of Invoice Reader 2026-11-25 for products with no barcode, read as
  `S.skuByName`, empty until it ships), then the exact name of a barcode entry. No SKU → «sin SKU» (most Carnes today):
  never exported. **No confirm / discard (Jose, 2026-11-26):** «Descargar CSV para Retool» = every row with a SKU, header
  «SKU Calii», «Código de barras», no BOM (`downloadText(…, true)`); a scanned «code» that isn't ≥6 digits was typed text («smoo»,
  «costilla») → «No es un código de barras», never exported (`codValido`, `codEnCsv`). Under a warning (`codAvisoHtml`: unconfirmed, review the
  file, n sin SKU left out, one scanned code on 2+ SKUs). «CSV completo (para revisar)» keeps every row. The table
  `rec_codigos_fix` (`sql/codigos-fix.sql`) still exists but nothing reads or writes it now. Modo prueba: planted once per test (`DEMO.st.codPlantado`), panel tab «Códigos» lists what to expect.

- **Proveedores · fecha de cada error (phase 3, 2026-11-25; comercial-plan §2)** — shared by Admin and Comercial.
  `pvConDif(l, cob)` = faltante, rechazo, excedente, no solicitado or cobrado y no entregado. Product cards in a supplier's
  detail show «Con diferencia: 24 nov · MH Contry, …» (`pvDifHist`) without opening them; history rows with nothing to
  report are muted (`.pv-hist.ok`). `pvCsv('rec', provIdx|null, m)` = «CSV detalle por recepción» (list and supplier
  detail): one row per product per reception — Fecha, Hub, Proveedor, OC (the reception's, not per line), Código, SKU
  Calii (`skuCalii`), Producto, Und («Paquete» on pack lines), Paquete de, Pedido, Recibido, Faltante, Rechazadas, Motivo
  rechazo, Excedente («Sí» in modo botones), No solicitado, Cobrado y no entregado, Con diferencia; a reception without
  detail gets one row saying so. The by-product CSV adds «Fechas con diferencia». Tested on real data (Modo prueba has no
  closed supplier receptions). Comercial's list of extra columns is still pending.

- **Calendario · entradas en el sistema (phase 4, 2026-11-25; comercial-plan §1)** — whether what a supplier reception
  received was entered in Retool. **The Apps Script only copies**: `refrescarTodo` also reads the master's «Resumen» tab
  when ≥ 60 min passed (07:00–22:59; `entradas_ts`; a failure is logged and retried in 10 min, never stops the orders),
  `parsearEntradas_` keeps the last 30 days per hub `{ desde, ocs:{ "<Num Oc>":{ p, f, l:[[codigo, item, entrada, ud]] } } }`
  (no money, rows without Num Oc skipped, repeated codes summed) and writes `rec_pd_entradas` (one row per hub) through
  `rec_pd_entradas_put` with the same SB_SECRET (`sql/pd-entradas.sql`; `ehash_` props). `probarEntradas` logs,
  `refrescarEntradas` forces a write. Jose runs the SQL and deploys a new version. **The app compares**:
  `entComparar(cerrarDetalle, data)` in `/* ENTRADAS-PURE */` (`node tests/entradas.test.mjs`; fixture
  `fixtures/entradas-2026-11-24.json` = real closes + a «Resumen» rebuilt from the plan's dry run: 4 green, 3 red): Num Oc
  = `num_oc`, line by barcode (`entCodigo`, leading zeros off) else exact name; against **Recibido** in the OC's unit
  (`entRecibidoOC` = Recibido as is: Retool units, never × pack_n); Kg CH tolerance; no solicitado ignored. Estados verde / rojo
  (`difs` dir `sin_entrada` app > Retool, `sin_recibir` Retool > app, incl. Retool lines we don't have) / amarillo (an OC
  not in Resumen; with 2 OCs a line not found isn't flagged while one is missing) / sin_oc (`{prov}|{fecha}` keys) /
  sin_detalle. Calendar bars: `.pd.ok` teal, `.pd.mal` danger, `.pd.esp` `--c-pend` yellow (the one added hue, because the
  plan asks yellow; only these bars and their tag); legend says CH isn't checked. Bar detail lists the differences in two
  groups. **Nothing before Monday 2026-11-23 is checked** (`ENT_DESDE`, Jose: `entDe` returns null → plain bar, not listed).
  Calendar first (hub = one button per hub, `.hub-btns`, wrapping), then below it (Admin and Comercial) `entMananaHtml`:
  every hub, closes with session fecha in the range «Recibidas del … al …» (`st.entDesde/entHasta`, default last 21 days
  but never before ENT_DESDE, `entRango`; repainted alone by `entMananaPintar`), «Por dar entrada» (today included, Jose
  2026-11-25; oldest first) and «Entrada con diferencias», per hub with
  «Copiar mensaje para el hub» (`entCopiar`, header carries the date range, tag from `config/slack.json` `hubs` {slug: '@x'}, edited in Admin → Slack as
  «Hub = @usuario»). Message (2026-11-26): differences read «Favor de confirmar los inventarios de:» + only one line per product, then a closing note (difference app vs Registro de Recepción, notify once confirmed and if a delta came out): «name
  (barcode) (pasillo-estante-nivel)» (`difs[].bc`, raw; no Canasta word, no posición dentro) from the Sorting Hub file (`fetchSorting(hub, false)` → `positionOf(bc, name, so)`; loadSorting
  wraps it). «Por dar entrada» unchanged. **Marcar en verde a mano** (2026-11-26, Jose): the hub fixes a red reception in Retool, which
  «Resumen» never shows, so a red reception (bar detail and morning list, Admin and Comercial — Comercial's second write)
  gets «El hub ya lo corrigió · marcar en verde» → event tipo `entrada` {ok, quien, difs} on its session, latest wins,
  «Quitar» = ok:false (`entMarcar`, `entManualHtml`, read into `ENT.ok` by `entLoad`; `entDe` turns rojo → verde + `manual`; bar label, tag and tooltip get «*»). Permanent: a later «Resumen» read never turns it red again.
  **Desfase (2026-12-04):** `libro_` reads each tab twice (raw values + displayed text, the barcode comes from the second)
  and pairs them by row; a paste in «Resumen» between the two calls stored every barcode on the row above its product (64
  receptions red). `libro_` now checks every text cell agrees (`desfase_`), re-reads up to `LECTURAS`=3 times, else throws
  (nothing written; Resumen retried in 10 min). App side, `entComparar`: a barcode row naming another product loses to a row
  with our exact name; when most lines' barcode and exact-name rows disagree (`desfase`, ≥2), that reception matches by name
  only and leaves unmatched lines/rows unflagged.
  Cache 60 s (`ENT`). Table missing → a setup note, bars as before. Modo prueba: planted once
  (`DEMO.st.entPlantado`: Cremería verde, Botanas rojo, Panadería amarillo at Contry, Botanas sin OC at Cumbres); panel
  tab «Comercial» lists what to expect. CH receptions: pending another source.

- **Códigos · SKU proveedor (phase 5, 2026-11-25; comercial-plan §3b)** — second list in Códigos (`codTabsHtml`, `st.codTipo`
  'barcode' | 'spv'; Admin and Comercial). Invoice rows Invoice Reader couldn't match → Retool needs the supplier code
  under «SKU Proveedor». Source: `spvDesdeApi` = `irPost({action:'sinCoincidencia'})` → `{ rows:[{ proveedor, ciudad, clave,
  codigo_barras, descripcion, motivo, facturas, ultima_vez, hubs:[], articulo_recibo, sku_recibo, sugerencia, sku_sugerido }],
  generado? }` (live since 2026-11-25: 60 rows → 35 with a SKU + 24 sin clave; any error → null → the uploaded file), else the CSV comercial downloads from
  Invoice Reader and uploads here (`spvSubir`, checks Proveedor + Clave proveedor columns, .xlsx refused) to
  `recibo/comercial/sin-coincidencia/{fecha}__{epochMs}.csv`, newest wins. `spvNorm` reads either shape (file column names in
  `SPV_COLS`). `spvAgrupar`: one row per normName(proveedor)|clave, clave without leading «*» (`spvClave`), invoices added,
  hubs joined minus «Pruebas de facturas»; rows without clave → «Sin clave en la factura» (reader problem, no buttons).
  **Simplified (2026-12-09, Jose): a plain list of what was read and didn't match, per supplier.** A read clave + a guessed SKU
  was never safe to load into Retool, so no product guesses, no SKU picking, no Retool CSV, no message: comercial asks the
  supplier and fixes Retool by hand. `spvPorProveedor` → one `<details>` per supplier (claves · facturas · última; open ones
  kept in `st.spvAbierto`), each clave with every printed form (*796 / 796), barcode, invoice text, facturas, última, hubs.
  «Descargar lista (CSV)» (`spvCsv`). **Fixed = gone (no tracking here):** Invoice Reader rebuilds «Sin coincidencia» on every
  call against its Masterview catalog (`mv_product_city`, with Retool's SKU Proveedor), re-matching all its last 200 reads, so a
  clave loaded in Retool drops off after the next Masterview upload there. The tab refetches the live list each time it's
  opened. Modo prueba: `demoIr` answers `sinCoincidencia` from the
  planted rows (`DEMO.data.spvFilas`, file kept as fallback); panel «Invoice Reader ya reconoce Arca 796» (`DEMO.st.spvFijos`).

## Admin → Fotos con problemas (2026-12-08, Jose)
- Invoice Reader's recepción endpoint, `irPost({action:'fotosProblemas'})` (read-only, ~2 s), loaded each time the tab opens,
  never polled (`admFotos`, `ADM.fp`/`ADM.fpHub`). Table per hub × person (lecturas, con problemas, one column per label) +
  list of uploads (fecha, hub, persona, proveedor, folio, problema), hub buttons filter both. `fpVista` in `/* FOTOS-PURE */`
  (`node tests/fotos.test.mjs`). Any error or wrong shape → «Todavía no disponible». Localhost: gitignored
  `fixtures/fotos_problemas.json`, else unavailable; Modo prueba: `demoFotos`.

## Admin → Calendario contra el Registro de inventario (2026-12-22, Jose)
- **Admin only; Comercial stays on «Resumen».** inventario-conf's daily task (07:30, day before, 7 MHs; Jose is adding CH Guadalupe) leaves
  each hub's Retool export in the private bucket `ic-registros` + a row in `ic_daily_files`. Edge Function `rec-registro`
  (`supabase/functions/rec-registro`, read-only on both, no input) copies product, barcode, sku, Recepción, time of the rows
  with an entrada to `rec_registro` (`sql/registro.sql`, one row per hub and day, anon SELECT only). The app calls it once per
  tab from Admin → Calendario (`regSync`) and repaints if something was copied. Table and function live since 2026-12-22 (deployed from Claude, `verify_jwt` on).
- **Copied without opening Admin (2026-12-29, Jose):** `copiarRegistro_` in `proveedor/apps-script.gs`, from the 1-minute timer, every 30
  min from 07:00 (`registro_ts`). Works once Jose pastes and saves the script (the timer runs the saved code). Admin's own call stays.
- A product has one Recepción and one time per day: a later edit replaces the first entry (Contry 23 Dec, Silk sin azúcar: CSV at 13:52, edited to 0 at
  18:05 → rojo while «Resumen» keeps 10).
- The export has **no OC and no receptor** («Registrado por» = who confirmed inventory; «Compra» comes empty): `regRevisar`
  (`/* REGISTRO-PURE */`, `node tests/registro.test.mjs`) matches by products and amounts, all receptions of the hub together (two can share a product's day
  total; one entrada never covers two). **The file of its own day first: not in it = not
  uploaded; then it stays pending and every later file is searched** (`REG_TARDE`=30 days, Jose) among what that day's own
  receptions didn't take: whole order (≥ half of its lines equal) or the exact missing pieces of a line. Found → verde
  «subida tarde, el …». One upload = rows a few ms apart (`REG_RAFAGA_MS`). First real run, CH
  Guadalupe 22 Dec: 11 of 12 orders equal, the reposición not uploaded.
- Mix-ups are looked for in the whole file: same barcode on another product, or a similar name nobody received with the same amount.
- **Barcode alone is not enough:** ~10 per hub are on two products. The Cookie Stop at Condesa (22 Dec): cookies
  7672036003xx = Calii's gelatos; Retool put the entrada on the gelatos. Exact name first; a repeated code never counts as an
  entrada, it becomes the `nota` «Mismo código que «Gelato…»». `doble` = everything at 2× («capturada dos veces»; Danone, Contry, 9 Dec).
- estados: verde / rojo / amarillo («Sin entrada en el sistema») / `espera` (that day's file isn't in: bar without color) / `nada` (2026-12-30, Jose; Guadalupe Hygeia: 0 of 23 received: `entTodas`,
  bar without color, «No se recibió nada · no hay entrada que revisar» in the detail and the legend; Admin only). Works without
  OC number and for reposiciones. No table, hub without files, or before `REG_DESDE` (22 Dec; nothing older is checked or listed in Admin) → «Resumen» as before.
- Marcar en verde from Admin: event `entrada` with `fuente:'registro'` (also on «sin entrada»), ignored by Comercial;
  Comercial's greens do count in Admin. The file is read once: a fix made in Retool on a past date (not a new entrada) needs the manual green.
- Modo prueba: «Panadería Prueba» (Contry) = the same-barcode case, `DEMO.st.tables.rec_registro`.
- **CSV or by hand (2026-12-29, Jose):** hubs must upload the reception CSV to Retool since 22 Dec. «Registro de recepción» tells: a CSV upload leaves
  the receiver's name or position + the OC on each line, typing leaves a user and no OC (a later edit replaces both on that line). inventario-conf's
  7:30 task downloads it after the inventory (`scripts/registros.mjs recepcion`, which proves hub and day) and sends only the rows with an entrada to
  the Edge Function `rec-recepcion` (`x-ingest-secret`, verify_jwt off) → `rec_recepcion` (`sql/recepcion.sql`, hub + day, anon SELECT only,
  **users without @calii.com**). `regVia` (REGISTRO-PURE, `node tests/recepcion.test.mjs`): csv | mixta (CSV, some lines edited later) | mano (≥ half of the
  received lines typed). Admin → Calendario only: a line in the bar detail (`entViaHtml`) and «Cómo se capturó · CSV o a mano» per hub under the
  list (`entViasHtml`, same dates). Read once, the next morning: an order entered later says «no se encontró». Live since 2026-12-29.

## Modo prueba (2026-11-18)
- `?demo={semilla}` runs the whole app unchanged on fake data; Admin → **Modo prueba** opens it in a new tab (no PIN
  inside a test tab). Nothing reaches production: `demoFetch` (top of the script) replaces `window.fetch` and answers
  `rec_*` tables (small PostgREST emulator `demoPgSelect`), the `recibo` bucket (upload/list/delete/public read), Armado
  `picks`, `PD_URL` (`demoOrdenes`) and `IR_URL` (`demoIr`, signed PUTs to `demo:`) from memory. Read-only catalogs still come
  from prod (Masterview, Sorting Hub, `recibo/config/*` when not written in the test). Any other write to Supabase or the
  bridges gets 403. `localStorage` is replaced by an in-memory `MemStorage` (refuses to start if the browser won't allow it);
  IndexedDB uses `mr_factura_demo`. State survives a reload in this tab's sessionStorage (`mr_demo_{seed}`), dies with the tab.
- `demoGenerar` (near BOOT) builds five deliveries from the seed + Masterview (products sold in every city): CH Abarrotes
  (CSV + picks: menos/más/no llegó/fecha corta/dañada/sin código/no en envío/código desconocido), CH Carnes (Kg within and out
  of tolerance), «Lácteos Prueba» (1 OC + invoice: de más, no llegó, rechazos, no solicitado, renglón sin identificar, Kg),
  «Abarrotes Prueba» (2 OCs, one late, shared product) and «Refrescos Prueba» (paquetes: 12-pack OC 36 settled by the invoice, 4-pack
  61, a 12-pack short in piezas, a 6-pack off the invoice that asks «¿Qué llegó?», «caja 18pz», single cans). Same seed = same data on any device.
- Panel (`PRUEBA` tab on the left edge, `demoRender`): Qué llegó (Escanear → `processScan` like the scanner + a chip with the
  quantity), what the app should flag, Archivos (envío CSV into `#envio-file`, invoice image into `facAddFiles`), printable
  list with Code 128 barcodes (`demoC128`, checked with BarcodeDetector), Ajustes (reiniciar / otra semilla / salir).
- **Keeping it working:** any new network call must go through `fetch` (no XHR/sendBeacon); a new `rec_*` table goes in
  `DEMO.st.tables`, a new bucket or bridge needs a branch in `demoFetch`; new IndexedDB names need a demo variant. New
  features are tested by adding a planted case to `demoGenerar` and its `espera` line.

## How the code is laid out (index.html)
- Helpers copied from armado-CH sit at the top, each block labelled. Our additions: `codeKey` (cleanBC + strip
  inner spaces + bcKey — one export has `083078 003623`), `skuKeyOf`, `presentacion`/`nameHtml`, `familyKey` (§7.2).
- **CH Guadalupe as a hub (2026-12-01, Jose)**: `{slug:'ch-guadalupe', soloPd:true}` in `HUBS`; Inicio lists it only under
  Proveedor directo (`hubsDe(origen)`); Admin Respaldos and Alertas (CH envíos) skip it. Bridge hub code «Mty» in «Base datos
  Compras». City via `CITY_SLUG` (→ mh-guadalupe). Sorting Hub file `ch-guadalupe` exists; Invoice Reader knows the hub.
- `test-hub` appears **only on localhost**, borrows MH Contry's sorting and city (`SORTING_SLUG`) and Armado picks (`ARMADO_HUB`).
- City: `hubCity()` reads `hubCities` from the JSON; without it, all city logic is skipped. A code Masterview knows never reaches
  "Código no reconocido" (`resolveCode` makes it a product), so "Este producto no se vende en {Ciudad}" (`noSeVendeEn`) lives in
  the not-in-envío modal. Advisory only.
- Envío upload writes `envios/{slug}/{area}/{fecha}__{epochMs}.csv` (raw) then `.json` (projection: `lines`,
  `catalogo` = non-envío rows for "Sin código", `session_id`, `session_fecha`, `stats`). JSON is written last;
  **active envío = newest `.json` in the folder**. "Empezar sin archivo" writes a placeholder JSON
  (`sinArchivo:true`, no lines, catalog copied from the previous file); the real upload reuses its session and
  opens "Revisar ahora" (`revisarItems()`: scans with `detalle.esperado===null`).
- **Varios archivos, un envío (2026-12-09, Jose: CH sometimes gives salida to one assembly on 2+ days, so one export misses
  products).** Subir envío takes several CSVs (`multiple`, then «Agregar otro archivo del mismo envío»; «Quitar» per file; the
  same text twice is skipped). `parseEnvio([{text,name}])` reads each file with its own columns and sums a product with salida
  in 2+ files (warning `cruzados`, ack «Sí, son salidas distintas: sumarlas»); a product at 0 in one file and sent in another
  is not in `catalogo`. Raw files: `{base}.csv` (= `csvPath`, as before), `{base}__2.csv`…; envío JSON adds `csvPaths`,
  `archivos`, `sourceFile` = names joined « + »; `abrir`/`reemplazo` detalle `csvs`, `archivos`. Borrar (Inicio, Calendario)
  deletes every `csvPaths`. Modo prueba: Archivos → «Cargar en 2 archivos (salida en 2 días)» (`demoEnvioPartido`).
- **A file chosen during an open reception is added by default (2026-12-17, Jose; Condesa Abarrotes 2026-12-16: a 1-product
  export replaced the 364-product file during the final review → 360 false differences, 18 with the right file).** Inicio's
  button is a link «Agregar o corregir archivo» while a reception is open. `preguntaArchivo` (in `doUpload`): says how many
  products each file has and how many already scanned would stay out → Agregar (default) | Reemplazar y dejar fuera n | Es otro
  envío (close first; a new reception when nothing was scanned and it's from an earlier day) | «Seguir con el archivo que ya
  está» when it adds nothing (nothing uploaded). Nothing scanned, same day, no product lost → replaced with no question.
  `envioComparar`/`envioJuntar` (`/* ENVIO-PURE */`, `node tests/envio.test.mjs`) go by each product's «Actualización envío»: a
  salida already counted → ignored; same day, later → corrected quantity; another day → asked (sumar | la más reciente). Summed
  lines keep `salidas` so the same file never adds twice. Envío JSON `agregado_a` (path it was added to; `csvPaths` = only the
  new files), event `reemplazo` with `agregado:true`, `nuevos`, `lineas` = the total. The old-file message (`staleCheck`) asks
  «¿Sigues recibiendo el mismo envío?» (Sí, continuar | No, es otro envío → `openSubir(true)`, closing offered first). Modo
  prueba: Archivos → Solo el día 1 / Solo el día 2 / Archivo de 1 producto. Temporary until envíos are read automatically.
- Upload warning `sin_salida` (2026-11-24, San Nicolás): units in «Envío (nro. de unidades)» but «Envío (peso neto o piezas por
  unidad)» and «Envío (kg o pz)» blank = Retool never computed the salida. Lists the products (no quantities, blind count) and
  copies a message for CH (`copiarSinSalida`). Message only: the line stays out of the envío, nothing is filled in. «Continuar
  sin corregir» lets the upload go on.
- Session reuse (§6.7): sin-archivo reception → always reused; closed or none → new session + `abrir`; open → the question
  above (`preguntaArchivo`): add or replace keep the `session_id` (`reemplazo` event), "Primero cerrar" → Resumen.
- Every event has a client `detalle.uid`; `addEvents` dedupes by it. Outbox `mr_outbox` (server-rejected rows →
  `mr_outbox_failed`), mirror `mr_session_{slug}_{area}_{fecha}`. `fold()` sums `scan` + `ajuste` per `sku_key`.
- Event kinds: `scan` (detalle: esperado true/false/null, kgpz, reatribuido_de, sobrante, hermano_revisado),
  `ajuste` (Corregir: `ref`=scan uid; Recontar: `recuento:true`, `origen`, antes/despues = totals),
  `confirmacion` (`diferencia:true` + `recibido` — valid only while recibido is unchanged; `revisar`;
  `kg_sin_variacion`), `cerrar` (detalle: reporte path, lineas, diferencias, badges, receptores), `admin`
  (`accion`: `reabrir` | `restaurar`), `parcial` (entrega parcial: `entrega` n, `reporte`, `productos`,
  `recibidas_total`, `fecha_entrega`). Closed = latest of cerrar vs admin reabrir (`closedState`, `sessionClosedAt`,
  `listCerradas` all apply the same rule).
- Guards live in `guardQty(card, qty)`, in this order: typo (>3× enviado, or >200 pz / >50 kg AND >1.5× enviado;
  Corregir is primary); over-enviado (Kg: beyond ±max(5%, 0.10 kg)) → "Vuelve a contar" once, then stored with
  `sobrante`; sibling qty>1 confirm (Pz only). Hermanos = `isSibling`: same familyKey, or same first word and
  (one name contains the other | one word swapped). Resumen order is frozen in `S.resumenOrder` on open (rule 2).
- Entregas parciales (any hub; built for Condesa/Zapopan, which get a big shipment tarima by tarima): "Cerrar
  entrega parcial" writes `reportes/{hub}/{area}/{session_fecha}_parcial-{n}_{hoy}_{HH-MM}_{receptor}.csv` + a
  `parcial` event; the session stays open. An event's entrega = 1 + parciales with an earlier ts (`entregaDe`).
  Totals keep adding up (a 5/9 line has 4 left; the over-enviado guard uses the running total). Scans of a closed
  entrega can't use Corregir (final Resumen Recontar still can). With parciales the stale-file modal is skipped,
  Inicio shows "Recepción parcial", Recepciones/Admin list each entrega, the final report adds `Entrega 1..n`
  columns, and the Apps Script only alerts `sin_cerrar` once the last entrega is older than `dias_gracia`.
- Código incorrecto en sistema: link on the card (scanned code → another product), button on the not-in-envío and
  unknown-code modals. Opens the name search (`openSinCodigo(mal)`, `S.codigoMal`); the pick is counted as that
  product with `metodo:'codigo_incorrecto'` and `detalle.codigo_incorrecto` = { escaneado, codigo_sistema (envío/
  Retool barcode), sistema_dice, sistema_dice_codigo }. Admin → Códigos groups them (7 / 30 days) with a CSV for
  comercial. Plain "Sin código" searches are not flagged.
- Borrar envío (Inicio, open reception only): typed "borrar" confirms. Appends `admin` {accion:'borrar', escaneos}
  (events stay — append-only), then deletes that envío's .json/.csv (`sbDeleteEnvio` only accepts `envios/…`).
  `findActiveEnvio` returns none when a `borrar` is newer than the newest file, so an older file never reappears. closedState/sessionClosedAt/listCerradas/Admin/Apps Script treat it as ended.
- Separar (fecha corta + dañadas): the card's quantity is ALWAYS the total that arrived; the "Fecha corta" / "Dañadas"
  buttons below it ask how many OF THAT TOTAL go to merma (MNA) (sum ≤ total, else blocked). Scan detalle: `fecha_corta`
  + `fecha_corta_pz`, `danadas`; old scans with `fecha_corta` alone = the whole scan. Recent list "Separar" edits it
  after the scan: `ajuste` with `cantidad:0` + `detalle.separar` (latest wins, `S.sepByRef`). Read through
  `separadasDe(ev)`, `fechaCortaDe`, `danadasDe`, `separarDe`. Resumen hints at Recontar when recibido + separadas
  covers enviado (4 + 1 when 5 arrived). Report/parcial CSV column `Dañadas`, `cerrar.danadas`, Slack cause `danadas`.
- Caducidad mínima: `parseEnvio` keeps «Vida anaquel usuarios (min. días)» as `vida_dias` (lines and catalogo[3]; files
  uploaded before 2026-11-02 don't have it → no box). Card shows `todayStr()` + días = minimum expiry accepted (no button here: the quantity field stays above the keyboard). Every scan stores `detalle.caducidad_min`; flagged pieces still count as received. `fechaCortaDe(sku)` sums flagged scans (after Corregir). Shown in the recent list,
  Resumen (row note + count), report/parcial CSV columns `Fecha corta`, `Caducidad mínima` + a note, `cerrar.fecha_corta`,
  Recepciones ("Solo fecha corta" filter).
- Blind count: `esperado` is never rendered on Recibir, Sin código, Pendientes, Canastas or Revisar ahora; it
  appears only in Resumen y cierre and Recepciones.
- Multi-device: `syncServerEvents()` reads `id=gt.S.lastId` every 15 s while Recibir/Resumen is visible;
  `onRemoteEvents` reloads a file replaced elsewhere and locks scanning when another phone closed it.
- Armado enrichment (`loadArmado`): Abarrotes only. Abarrotes is assembled one day and received the next morning, and that
  day's assembly starts before the reception closes, so only `order_date` < reception date, within 10 days (`ARMADO_DIAS`),
  and of those the order covering the most envío lines, at least 80 % (`ARMADO_MIN_COINCIDE`; else no Armado data). Latest
  row per (sku, ronda), rondas summed. Receptions closed before 2026-11-06 can hold A from the wrong assembly in
  `cerrar.errores`; Armado CH recomputes it. picks.hub is the display name ("MH Contry"), sku_key is
  cleanBC or `norm:`+name.
- Origen de la diferencia (`clasificarDiferencias`, replaces `origenDif`): A=armado, E=enviado, R=recibido.
  A=R≠E → `captura`; A=E, R>E → `sobrante_armado`; A=E, R<E → `faltante` (armado or traslado, can't tell);
  all differ → `revisar`; no Armado → `sin_armado`. Then an exact −n/+n pair of the same family (`mixUpScore`:
  isSibling, or same first word + ≥2 shared words) becomes one `cruce_armado` / `cruce_captura` / `cruce` with a
  nota. Shown in Resumen, CSV column `Origen de la diferencia`, `cerrar.origenes` (counts) + `cerrar.errores`
  (per delta: armado/enviado/recibido/origen/par) for tracking. "Mensaje para Slack" (closed reception view,
  not parciales) rebuilds it from the report CSV (old reports too) in a fixed format and copies it.
  Two paragraphs: items (A/E/R + cause tag, then fecha corta products), then the CH diagnosis (counts per cause,
  fecha corta included as a cause; weakest step; wrong barcodes stay out, those live in Admin → Códigos) opening with
  the tags from `config/slack.json` `{ tags:[…] }` (Admin → Slack; default `@alberto`; the aux adds the hub
  coordinator and Jose by hand). Tags
  must be Slack @usernames: a pasted "@Alberto Mendoza" mentions @alberto and leaves "Mendoza" as text.
- Admin → Calendario (view only): one hub, one month; each reception is a bar from session `fecha` to the Monterrey date
  of its `cerrar` (teal Abarrotes, ink Carnes; dashed = sin cerrar, reaching today only for that área's newest session;
  `borrar` sessions hidden). An open bar's detail (Admin and Comercial) shows «Avance: n de m productos escaneados · último …» (`admCalAvance`) and one «Entrega parcial n» button per `parcial` (`r.partes` → `openRecepcion`). Legend counts the days of the month each área had a reception. An open bar (Admin only, not Comercial) has
  «Borrar recepción» (`admCalBorrar`, 2026-11-26, misclicked receptions left open for days): same as Inicio's Borrar envío
  (typed «borrar», admin `borrar` event with `desde:'calendario'`, the session's latest envío .json/.csv deleted), never a
  close. `findActiveEnvio` hides a file only when a `borrar` deleted a file named ≥ it (by name, not time), so deleting an
  old abandoned reception doesn't hide the newer open one.
- Admin (§6.8/6.9): PIN in memory only; writes `rec_events` (admin), `config/receptores.json`, `config/slack.json`, envío copies
  (restore), `rec_alert_config` (upsert via `pgUpsert`, `on_conflict=hub,area`). Alerts are written only by the
  Apps Script through the RPCs.
- Recepciones (closed view): tabs Diferencias (default) / Sin diferencia / Todos (`RV.f.vista`, `rvDistinto`), not on
  parciales. Diferencias = Recibido ≠ Enviado, so scale variances count (unlike `isDelta`): they must be typed, not
  approved with the rest. A search, or the fecha corta/dañadas and estado filters, look at all products.
- **Reception CSV downloads have fixed columns (2026-12-16, Jose: tech builds Retool's upload on them).** `reporteCsvFijo`
  runs at download (closed view, Admin → Recepciones), so old reports come out the same too: supplier = `PD_REPORT_COLS` +
  `FAC_COLS`, with `SKU_COLS` right before «Código» (26 since 2026-12-22, invoice columns blank when there's no review), CH = `REPORT_COLS` + «Entregas» (20; «1: 5 · 2: 4» replaces the
  stored `Entrega n` columns), parcial = `PARCIAL_COLS` (15). Stored files are unchanged. Never add, rename or reorder a
  column without telling tech first. **One type per column (2026-12-17, Jose; mixed columns break Retool's upload):** Excedente =
  «Sí» or blank (a known quantity goes to Notas), Armado = number or blank (the stored «—» is dropped). Folio factura, Posición
  and the barcodes are text even when they're all digits.
  **SKU Calii + SKU Proveedor (2026-12-22, tech asked; Condesa The Cookie Stop C2613992: Retool matches by barcode and 11 barcodes
  belong to two products of one city, so it registered gelatos instead of galletas).** Right before «Código» (Jose), supplier files only, worked
  out at download (`reporteCsvSku`, async; every supplier download goes through it). `skuCalii` is now name first (`/* SKU-PURE */`,
  `node tests/sku.test.mjs`): exact name → same name with the pack written another way («(4-pack)» = «(4pz)»: Masterview renames) →
  the order's `nuevo.sku` → the barcode's product; the last two only when the names agree (`skuParecido`), because both were found
  by barcode. 7,747 of 7,747 December lines resolve. Received product without SKU → blank + toast (`skuAviso`), never a guess. SKU
  Proveedor = Masterview's for the hub's city through the RPC `rec_sku_proveedor` (`sql/sku-proveedor.sql`, installed 2026-12-22; returns only
  sku → sku_proveedor), else the OC's `sku_marca` (blank on ~20 % of lines). Modo prueba has no RPC: only the OC's.
- **One row per SKU in every downloaded report (2026-12-29, Jose: a repeated SKU makes Retool's upload fail; 38 products in 27 of 1,020
  receptions).** `reporteUnaFila` (`/* REPORTE-PURE */`, `node tests/reporte.test.mjs`) runs in `reporteCsvSku`, supplier, CH and
  parcial, so old reports come out fixed too; stored files keep every row (readers skip «Facturado sin pedir»). Key = SKU Calii, else exact
  name. Kept row: ordered line (received first) > scanned > billed; quantities add up, the other barcode goes to Notas («También con
  código …»). Retool's id is SKU + OC: the same SKU in two different orders is fine, twice in one OC fails.
  **A reception of 2+ OCs → one row per SKU per OC, never «C1, C2» in one cell** (`reportePorOc`, download only; the stored report stays
  joined). `pdBuildEnvio` keeps `por_oc [{oc, n}]` on each line (only with 2+ OCs). Nobody says which OC a piece came for: the earliest
  delivery is completed first, what's above everything ordered stays on the last OC; products not ordered go on the first one.
  Receptions started before this have no `por_oc` → still joined, with a warning not to upload it (`juntas`, `skuAviso`).
  Modo prueba: «Abarrotes Prueba» with both OCs ticked. Causes fixed at the source: a scan or name pick of
  the same SKU under another barcode opens its line (`lineaMismoSku`; only when exactly one line has that SKU; Guadalupe Arca 17 Dec: Coca
  vidrio 235ml, 24 «No llegó» while its other code was «No solicitado»); an invoice row sure of its product with no code in common
  links to the one OC line with that exact name (`facComparar`, `facNombreClave`; lines without barcode, Mojica at Zapopan).
  Modo prueba: «Refrescos Prueba» line 3 (scanned as 7501055354672), «Cafés Prueba» line 6 (no code on the OC).
- Judgement calls: upload warnings (§5.2) are inline buttons, not modals; Corregir is inline; Sin código /
  Pendientes / Canastas / Revisar ahora are dismissable sheets; scans shorter than 4 chars are ignored; a scanner
  burst (≥8 digits) in the quantity field becomes a new scan; without a file an unknown code can be registered as
  "Código {n}" and the unit is picked on the card.

## Workflow
- Local: `python3 -m http.server 8080` → http://localhost:8080 (not `file://`). Port 8080 is often already taken
  by an armado-CH server on this Mac — use 8081 then. Claude's preview launcher can't read ~/Desktop; start the
  server from the shell and point the browser pane at the URL.
- Real exports go in `fixtures/` (gitignored). Never commit business data.
- Bump `CACHE_NAME` in `sw.js` on every deploy that changes `index.html`.
- Netlify publishes the repo root: any new `.md` doc needs its own 404 rule in `netlify.toml` (no wildcard for it).
- **Never `git push` from the terminal.** Commit locally and stop — Jose pushes with GitHub Desktop.
  Netlify (site `mh-recibo`, https://mh-recibo.joseromero.co) auto-deploys `main`.
