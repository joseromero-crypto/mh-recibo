-- MH Recibo — Admin → Calendario: how each supplier order was entered in Retool (CSV or by hand) and by whom, per hub and day.
-- Sent by inventario-conf's morning task (scripts/registros.mjs recepcion) from Retool's «Registro de recepción» through the
-- Edge Function rec-recepcion. Only the rows with an entrada. Run once in the Armado CH project (uuqqtksxlgkztenojufm).
-- Touches only rec_recepcion. anon can only SELECT; only the function (service role) writes. No e-mail addresses: the user is
-- stored without its domain (aux.turno.sn).

create table if not exists public.rec_recepcion (
  hub      text not null,             -- app slug (mh-contry …)
  fecha    date not null,             -- «Fecha de solicitud o envío» of the file
  data     jsonb not null,            -- { filas: [[producto, codigo, sku, cantidad, 'Kg'|'Pz', entrada (ISO), por, 'csv'|'mano'|'', oc, envio 0|1], …] }
  leido    timestamptz not null default now(),
  primary key (hub, fecha)
);
alter table public.rec_recepcion enable row level security;
drop policy if exists rec_recepcion_read on public.rec_recepcion;
create policy rec_recepcion_read on public.rec_recepcion for select to anon, authenticated using (true);
revoke all on public.rec_recepcion from anon, authenticated;
grant select on public.rec_recepcion to anon, authenticated;
grant all on public.rec_recepcion to service_role;
