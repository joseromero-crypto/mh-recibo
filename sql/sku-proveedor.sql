-- MH Recibo — «SKU Proveedor» for the supplier reception CSV (2026-12-22, Jose; tech's Retool upload asks for it).
-- Installed 2026-12-22 (project uuqqtksxlgkztenojufm); safe to run again. Creates one rec_* function and changes no table.
--
-- Invoice Reader's catalog (mv_product_city) isn't readable by the app. This read-only function answers only
-- { SKU Calii: SKU Proveedor } for the SKUs asked, in one city: no prices, no other column. Until it exists the app uses the
-- SKU Proveedor written on the order.
create or replace function public.rec_sku_proveedor(p_ciudad text, p_skus text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(m.sku, btrim(m.sku_proveedor)), '{}'::jsonb)
  from public.mv_product_city m
  where m.city = p_ciudad and m.sku = any(p_skus[1:2000]) and btrim(coalesce(m.sku_proveedor, '')) <> '';
$$;
revoke all on function public.rec_sku_proveedor(text, text[]) from public;
grant execute on function public.rec_sku_proveedor(text, text[]) to anon, authenticated;

-- Check: should answer {"KKB164": "G-BROWNIE", "WUV362": "G-QUESO"}
select public.rec_sku_proveedor('CDMX', array['WUV362','KKB164']);
