// rec-registro: copies what each hub entered in Retool («Recepción») from inventario-conf's daily «Registro de inventario»
// files into rec_registro, for Admin → Calendario. Reads ic_daily_files and the private bucket ic-registros; writes only
// rec_registro (sql/registro.sql). Takes no input: every call copies the newest files that are missing or were loaded again
// (at most LOTE) and answers { hechos, faltan, errores }. Calling it twice does nothing the second time.
// verify_jwt stays on: the app calls it with its anon key.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { recepciones } from './parse.js';

const LOTE = 8; // files per call (CPU limit of a function)
const DIAS = 45;
const DESDE = '2026-12-21'; // the day before REG_DESDE of index.html: nothing older is used
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, apikey',
};
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const hace = new Date(Date.now() - DIAS * 86_400_000).toISOString().slice(0, 10), desde = hace > DESDE ? hace : DESDE;
  const [a, b] = await Promise.all([
    db.from('ic_daily_files').select('hub_slug, local_date, loaded_at, file_path').gte('local_date', desde).order('local_date', { ascending: false }),
    db.from('rec_registro').select('hub, fecha, cargado').gte('fecha', desde),
  ]);
  if (a.error || b.error) { console.error('rec-registro', a.error?.message, b.error?.message); return json({ error: 'no se pudo leer' }, 500); }
  const ya = new Map(b.data!.map((r) => [`${r.hub}|${r.fecha}`, Date.parse(r.cargado)]));
  const faltan = a.data!.filter((f) => f.file_path && ya.get(`${f.hub_slug}|${f.local_date}`) !== Date.parse(f.loaded_at));
  let hechos = 0;
  const errores: string[] = [];
  for (const f of faltan.slice(0, LOTE)) {
    try {
      const { data, error } = await db.storage.from('ic-registros').download(f.file_path);
      if (error) throw error;
      const csv = await new Response(data!.stream().pipeThrough(new DecompressionStream('gzip'))).text();
      const w = await db.from('rec_registro').upsert({ hub: f.hub_slug, fecha: f.local_date, data: recepciones(csv), cargado: f.loaded_at, leido: new Date().toISOString() });
      if (w.error) throw w.error;
      hechos++;
    } catch (e) {
      console.error('rec-registro', f.file_path, (e as Error).message);
      errores.push(`${f.hub_slug} ${f.local_date}`);
    }
  }
  return json({ hechos, faltan: faltan.length - hechos, errores });
});
