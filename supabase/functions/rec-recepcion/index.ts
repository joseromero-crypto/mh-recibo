// rec-recepcion: stores one hub-day of Retool's «Registro de recepción» (only the rows with an entrada) in rec_recepcion, for
// Admin → Calendario (CSV or by hand, and by whom). Called only by inventario-conf's morning task (scripts/registros.mjs
// recepcion), which checks hub and day before sending.
//   POST { hub, fecha, filas }   header x-ingest-secret (the project's INGEST_SECRET)
// Writes only rec_recepcion (sql/recepcion.sql). The same hub and day again replaces it. verify_jwt = false: own secret.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { revisar } from './check.js';

const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function permitido(dado: string | null) {
  const es = Deno.env.get('INGEST_SECRET'); if (!dado || !es) return false;
  const [a, b] = await Promise.all([sha(dado), sha(es)]);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const txt = await req.text();
  if (!await permitido(req.headers.get('x-ingest-secret'))) return json({ error: 'no autorizado' }, 401);
  let b; try { b = JSON.parse(txt); } catch { return json({ error: 'JSON no válido' }, 422); }
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Monterrey' }).format(new Date());
  const mal = revisar(b, hoy); if (mal) return json({ error: mal }, 422);
  const { error } = await db.from('rec_recepcion').upsert({ hub: b.hub, fecha: b.fecha, data: { filas: b.filas }, leido: new Date().toISOString() });
  if (error) { console.error('rec-recepcion', error.message); return json({ error: 'no se pudo guardar' }, 500); }
  return json({ hub: b.hub, fecha: b.fecha, filas: b.filas.length });
});
