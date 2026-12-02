-- 012: il cervello non è più solo sul PC dell'admin. Qualsiasi PC registrato di un utente attivo (admin o member)
-- può prendere le domande dell'HQ: la prende il primo cervello libero (bridge_prendi_richiesta usa "for update skip locked",
-- e un cervello che sta rispondendo non chiede nuove domande). Così, se Claude del titolare è occupato o al limite,
-- risponde subito il Codex di un socio. Le altre regole (token del PC, PC revocati, utenti sospesi) restano quelle di 006.
create or replace function public._device_cervello(p_token text) returns public.devices
language plpgsql stable security definer set search_path = public as $$
declare d public.devices;
begin
  d := public._device_da_token(p_token);
  if not exists (select 1 from public.users where id = d.user_id and stato = 'attivo') then
    raise exception 'Solo il PC di un utente attivo può fare da cervello' using errcode = '42501';
  end if;
  return d;
end $$;
revoke all on function public._device_cervello(text) from public, anon, authenticated;
