-- 013: RAM e CPU dei PC (e RAM usata da Ollama), mandate dal bridge a ogni giro.
-- Funzione separata da bridge_heartbeat: i bridge vecchi continuano a funzionare senza aggiornarsi.
alter table public.devices add column if not exists telemetria jsonb;
grant select (telemetria) on public.devices to authenticated;

create or replace function public.bridge_telemetria(p_token text, p_dati jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare d public.devices;
begin
  d := public._device_da_token(p_token);
  if jsonb_typeof(p_dati) is distinct from 'object' then raise exception 'Telemetria non valida' using errcode = '22023'; end if;
  -- solo numeri noti, entro limiti sensati: niente testo libero dal PC
  update public.devices set telemetria = (
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) || jsonb_build_object('al', now())
    from jsonb_each(p_dati) as e(k, v)
    where k in ('ram_tot_mb', 'ram_usata_mb', 'cpu_pct', 'ollama_mb') and jsonb_typeof(v) = 'number'
      and (v::text)::numeric between 0 and 10000000
  ) where id = d.id;
end $$;
revoke all on function public.bridge_telemetria(text, jsonb) from public;
grant execute on function public.bridge_telemetria(text, jsonb) to anon, authenticated;
