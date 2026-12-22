# Acomodo — plan (draft 2026-12-01)

After a reception, the hub puts away what arrived. **Acomodo** is a step in MH Recibo for that: scan one piece of each
product received, and either confirm it went to the position the sorting says, or say where it actually went. Every
answer reaches the coordinator, who fixes the sorting in Retool.

Status: **phase 1 built 2026-12-02** (shell + list + tap flow + Sorting Hub feed, behind `ACOMODO_HUBS`: MH Contry, plus MH Cumbres since 2026-12-22);
not yet tried at the hub. Phase 4 (position labels) next. Implementation notes in CLAUDE.md «Acomodo».

---

## 0. Why

The sorting goes stale because nobody checks it as part of the job. The worst case is a product that was **out of
stock**: when it comes back, the only way to know where it goes is older pieces still on the shelf, and there are none.
Sorting Hub answers "where does this go?" when someone remembers to open it. Acomodo makes the check part of every
reception, product by product, while the pieces are in the receptor's hands.

Goal of the pilot: **every product received has a position confirmed or a correction suggested**, and the coordinator
gets a short list of fixes instead of finding out weeks later.

## 1. What already exists (reuse, don't rebuild)

**Sorting Hub** (`~/Desktop/sorting-hub`, read-only from here):
- Result card per scan with the big position (`pasillo-estante-nivel`, «Congelador» for B01–B16).
- «Posición correcta» (event `confirmado`) and «Sugerir cambio» / «Sugerir posición» (`tipo: 'cambio' | 'sin'`, typed
  Pasillo / Estante / Nivel).
- Every scan / confirmation / suggestion is a row in table **`sh_eventos`** (`tipo` escaneo | confirmado | sugerido;
  `clave` = bcKey or `n:`+normName; `origen`, `device`, `sorting_version`). Suggestions also go to
  `sorting-hub/posiciones/{fecha}_{HH-mm}_{slug}_{rand}.json` (since 2026-12: table `sh_posiciones`, one row per
  suggestion, `archivo` = that same name; the feed writes there).
- **Coordinator report** inside each hub's screen (Posiciones sugeridas, CSV) and **self-resolution**: a suggestion
  leaves the list when a new sorting upload puts the product at a suggested position (`posiciones-estado/{slug}.json`).
  Actividad (`sh_actividad()`) already counts confirmations and suggestions per hub.

**MH Recibo**: `fetchSorting` / `positionOf` already read the hub's sorting (bucket `sorting-hub`, cached by
`version.txt`); the closed PD view has `lineas_todas` (what was received, per product); Entradas already prints
positions in the hub message.

So the coordinator side is done. Acomodo is a **new entry point** that feeds the same report, driven by the reception's
list of products instead of by someone remembering to open Sorting Hub.

## 2. Where acomodo writes — **decided: option A** (Jose, 2026-12-01)

CLAUDE.md says this app never writes outside `recibo` / `rec_*`. Acomodo only pays off if the coordinator sees it in the
report they already use, so Jose approved option A: acomodo (and only acomodo) inserts into `sh_eventos` and writes
`sorting-hub/posiciones/*.json`. Never updates or deletes there, never touches `sorting/`, `flags/` or
`posiciones-estado/`. Options considered:

| | How | Cost |
|---|---|---|
| **A (recommended)** | Exception for this feature: MH Recibo inserts into `sh_eventos` (confirmado / sugerido, `origen:'recibo'`) and writes the same `posiciones/` JSON. Anon already has insert there; no Sorting Hub change. | One new rule in CLAUDE.md. Sorting Hub's report and Actividad pick it up as-is. |
| B | MH Recibo writes only `rec_events` (`acomodo`); Sorting Hub's report also reads those. | A change in the Sorting Hub repo (its own session). Two sources for one report. |
| C | Own report inside MH Recibo (Admin / Comercial). | Coordinator checks two places; resolution logic copied. |

Either way MH Recibo also writes its own `rec_events` row (`acomodo`), so the reception knows what's done (§4).

## 3. Flow (phase 1: scan product + tap)

### 3.1 Where it starts
- Pilot: **MH Contry, proveedor directo only** (decided 2026-12-01: supplier receptions live there, sorting file
  published). Switch: `ACOMODO_HUBS` (MH Cumbres added 2026-12-22), `ACOMODO_PD_ONLY = true`.
- Starts **after the close** only (decided 2026-12-01). Not automatic and never blocking the close (like the invoice: closing never waits).
- After `pdCerrar`, the closed view shows a card **«Acomodar lo recibido · 0 de 24»** above the product list. Inicio step 4
  (closed supplier receptions) shows the same count next to each reception of the day, so the acomodo can be picked up
  later or on another phone (state lives in events, rule 7 holds).
- Later: tie it to «Por dar entrada» (Entradas) so a reception isn't marked ready for Retool until acomodo is done (§6).

### 3.2 The list
- Products with **Recibido > 0** from `lineas_todas` (no solicitados, rejected, No llegó are out: they didn't stay).
- Each row: photo, name, quantity received (paquetes on pack lines), position from the sorting or **«Sin posición»**.
- Order: «Sin posición» first (the real gap), then by pasillo so the walk follows the aisles.
- No list by default (Jose, 2026-12-02): the screen opens on the scan field, the counter «12 de 24» and two closed tabs
  «Faltan · n» / «Hechos · n». «Faltan» shows photo, name and quantity but **no position**, and a tap only says «Escanea
  una pieza de este producto para ver su lugar»: a list with positions would let the receptor put things away by reading
  it and skip the scan, which is the only check that they handled the product. Positions appear only on the scanned card
  and in «Hechos».
- **No bulk confirm** (rule 2). Each product needs its own scan.

### 3.3 Scan one piece
Scan-first, same scanner input as Recibir (`processScan` debounce, camera, typed). The scan opens that product's card:
- **Has a position:** big position block (Sorting Hub's look). Buttons:
  - **«Lo puse aquí»** → confirmado.
  - **«Lo puse en otro lugar»** → Pasillo / Estante / Nivel → sugerido `cambio`. Same position as the sorting is refused.
- **Sin posición / partial:** «Este producto no tiene posición. ¿Dónde lo pusiste?» → Pasillo / Estante / Nivel →
  sugerido `sin`. Required: the only way to finish this product.
- **Product not in this reception:** «No viene en esta recepción» + its position (helpful), nothing recorded here.
- **No barcode / unreadable:** «Buscar por nombre» limited to this reception's products. Recorded with `metodo:
  'nombre'` so the coordinator can tell weak confirmations apart.
- Inputs: Pasillo uppercase letter(s) (B01–B16 accepted), Estante / Nivel digits. Validation copies Sorting Hub's
  `posNorm` so a suggestion resolves the same way.
- Each answer can be given or changed until 24 h after the close (built: from the `cerrar` ts; latest wins, like marcas).

### 3.4 Who
~~The receptor who received it puts it away (decided 2026-12-01).~~ **Changed 2026-12-04 (Jose):** it's usually an assembler.
Inicio has its own «Acomodo» button → hub → «¿Quién acomoda?» (typed name, not the Receptores list) → the supplier receptions still to put away (closed in the last
24 h). The person picked is `quien`; the reception's receptor is kept as `recibio`. The button in the closed reception stays.

## 4. Data

`rec_events`, tipo **`acomodo`**, one per answer, latest per sku_key wins:
```
detalle: { uid, sku_key, producto, codigo, resultado: 'confirmado'|'cambio'|'sin',
           pos_sorting: 'B-4-2'|null, pos_usada: 'B-4-2', metodo: 'escaneo'|'nombre'|'etiqueta',
           sorting_version, quien }
```
Plus (option A) the matching `sh_eventos` row (`origen:'recibo'`, `clave` = bcKey / `n:`+normName, same
`client_id` as `detalle.uid` so a retry inserts once) and, for `cambio`/`sin`, the `posiciones/` JSON in Sorting Hub's
shape `{tipo, producto, codigo, pasillo, estante, nivel, actual, hub, ts}`. Through the outbox, so it works offline.

Demo: `acomodo` lives in `rec_events` already emulated; option A needs `sh_eventos` in `DEMO.st.tables` and a
`sorting-hub/posiciones/` write branch in `demoFetch` (today a 403). Planted case: one confirmed, one moved, one sin
posición, one no barcode.

## 5. Phase 2: position labels (scan product + scan position)

A tap can be given without looking. A label on every position makes the answer physical:
- **Label**: Code 128 with a prefix that can't be a product barcode, e.g. `POS-B-4-2`: one label per
  Pasillo-Estante-Nivel, not per posición dentro (decided 2026-12-01). Same
  label in every hub (positions are hub-local anyway). Printable sheets from the app: every distinct position in the
  hub's sorting + a blank grid for the rest (`demoC128` already draws Code 128; checked with BarcodeDetector).
- **Flow**: scan product → «Escanea la etiqueta del lugar» → scan label:
  - Label = sorting position → confirmado, `metodo:'etiqueta'`. Done, no tap.
  - Label ≠ sorting → «Su lugar es B-4-2». **«Lo muevo a B-4-2»** (then scan that label) or **«Se queda en C-1-3»**
    (= `cambio` with the scanned position, nothing typed).
  - Sin posición → the label fills it (= `sin`).
- Tap-only stays as fallback for a missing / damaged label (`metodo:'escaneo'`), visible to the coordinator.
- Sorting Hub could adopt the same labels later (its own session).

## 6. Later (not in the pilot)
- **Gate before Retool entry** — what exactly waits on acomodo **[?]**: Entradas «Por dar entrada» shows «acomodo
  pendiente», or the hub message includes it. Jose: "we'll work on that logic later".
- **CH receptions** (Abarrotes, Carnes) once the PD pilot holds. Carnes (Kg) probably by product, not by piece.
- Admin / Comercial: % of received products confirmed per hub and week; time per product.
- OOS signal: a product whose last reception was long ago is the most likely to have no shelf reference. Could order
  the list by it if we ever get stock data. Not now.

## 7. Pilot metrics
- Products received vs answered (coverage), by resultado.
- «Sin posición» and «cambio» per reception → suggestions resolved by the next sorting uploads (Sorting Hub's
  «actualizadas»).
- Median time per product (scan → answer), to see what acomodo costs the hub. Stored from 2026-12-03 on each `acomodo`
  event: `abierto_ts` (screen opened), `escaneo_ts` (piece scanned), `seg` (scan → answer). The first test (Qualtia, Contry,
  2026-12-03, before this) only has answer times: 22 products in 20 min, median 39 s between answers, 4 suggestions (82 %
  of positions right), started 3 h 27 min after the close.

## 8. Phases
1. **Shell + list + tap flow** (§3, §4) behind the hub/PD switch, Modo prueba planted case.
2. **Feed Sorting Hub** (§2 option chosen) and check the report / resolution with a test-hub suggestion.
3. **Pilot** at one hub, a week next to how they do it today.
4. **Position labels** (§5): print sheet, label the pilot hub, switch the flow.
5. Gate before Retool, CH, reporting (§6).

## 9. Open questions **[?]**
1. ~~Write to `sh_eventos` / `posiciones/` from here?~~ Yes, option A (2026-12-01).
2. ~~Pilot hub~~ MH Contry. Its sorting file covers every product, PD included (Jose, 2026-12-01).
3. ~~Who does acomodo~~ The same receptor.
4. ~~Start before the close?~~ No: after the close only.
5. ~~Label granularity~~ Pasillo-Estante-Nivel. Jose prints and sticks them at Contry.
