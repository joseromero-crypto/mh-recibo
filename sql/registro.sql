-- MH Recibo — Admin → Calendario: what each hub entered in Retool, per day, copied from inventario-conf's daily «Registro de
-- inventario» files by the Edge Function rec-registro (supabase/functions/rec-registro). One row per hub and day.
-- Run once in the Supabase SQL editor (Armado CH project, uuqqtksxlgkztenojufm), then deploy the function.
-- Touches only rec_registro. anon can only SELECT; only the function (service role) writes.

create table if not exists public.rec_registro (
  hub      text not null,             -- app slug (mh-contry …)
  fecha    date not null,             -- day of the file
  data     jsonb not null,            -- { filas: [[producto, codigo, sku, recepcion, 'Kg'|'Pz', 'HH:MM:SS.mmm', repetido], …] }
  cargado  timestamptz not null,      -- ic_daily_files.loaded_at of the file copied: another value = copy it again
  leido    timestamptz not null default now(),
  primary key (hub, fecha)
);
alter table public.rec_registro enable row level security;
drop policy if exists rec_registro_read on public.rec_registro;
create policy rec_registro_read on public.rec_registro for select to anon, authenticated using (true);
revoke all on public.rec_registro from anon, authenticated;
grant select on public.rec_registro to anon, authenticated;
grant all on public.rec_registro to service_role;
