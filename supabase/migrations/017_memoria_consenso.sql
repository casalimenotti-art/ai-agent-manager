-- Memoria dei soci: i contributi del team diventano attivi dopo tre conferme.
-- I checkpoint tecnici del bridge continuano a essere disponibili per la ripresa dei lavori.
create table if not exists public.guardian_memoria_voti (
  memory_id bigint not null references public.memory(id) on delete cascade,
  socio text not null references public.users(id),
  created_at timestamptz not null default now(),
  primary key (memory_id, socio)
);
alter table public.guardian_memoria_voti enable row level security;
revoke all on public.guardian_memoria_voti from anon, authenticated;
grant select on public.guardian_memoria_voti to authenticated;
drop policy if exists soci_leggono on public.guardian_memoria_voti;
create policy soci_leggono on public.guardian_memoria_voti for select to authenticated using (public.is_member());

drop policy if exists admin_modifica on public.memory;

create or replace function public.memory_prima_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null and not (
    new.kind = 'ripresa' and new.stato = 'attiva' and auth.role() is distinct from 'authenticated' and exists (
      select 1 from public.handoffs h where h.task_id = new.task_id and new.source = 'handoff #' || h.id
    )
  ) then
    new.stato := 'proposta';
  end if;
  if new.ambito = 'cliente' then new.riservata := true; end if;
  return new;
end $$;

create or replace function public.guardian_vota_memoria(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  autore text := public.my_user_id();
  voce public.memory;
  conferme int;
begin
  if autore is null or autore not in ('menotti', 'amico1', 'amico2') then
    raise exception 'La conferma spetta ai soci attivi';
  end if;
  select * into voce from public.memory where id = p_id and superseded_by is null for update;
  if not found or voce.stato = 'archiviata' then raise exception 'Proposta non disponibile'; end if;
  if voce.stato = 'attiva' then return true; end if;
  insert into public.guardian_memoria_voti(memory_id, socio) values (p_id, autore) on conflict do nothing;
  select count(*) into conferme from public.guardian_memoria_voti v
    join public.users u on u.id = v.socio
    where v.memory_id = p_id and v.socio in ('menotti', 'amico1', 'amico2') and u.stato = 'attivo';
  if conferme = 3 then
    update public.memory set stato = 'attiva' where id = p_id;
    return true;
  end if;
  return false;
end $$;
revoke all on function public.guardian_vota_memoria(bigint) from public, anon, authenticated;
grant execute on function public.guardian_vota_memoria(bigint) to authenticated;

create or replace function public.bridge_memoria_correggi(p_token text, p_testo text, p_kind text default 'correzione',
  p_ruoli text[] default '{}', p_ambito text default 'ruolo', p_chiave text default null,
  p_project_id bigint default null, p_riservata boolean default false, p_fonte text default 'bridge')
returns json language plpgsql security definer set search_path = public as $$
declare d public.devices; vecchia public.memory; nuova public.memory;
begin
  d := public._device_da_token(p_token);
  if coalesce(trim(p_testo), '') = '' or length(p_testo) > 2000 then raise exception 'Testo vuoto o oltre 2000 caratteri'; end if;
  if p_ambito = 'ruolo' and coalesce(array_length(p_ruoli, 1), 0) = 0 then raise exception 'Ambito ruolo senza ruoli'; end if;
  if nullif(trim(p_chiave), '') is not null then
    select * into vecchia from public.memory
      where ambito = p_ambito and chiave = lower(trim(p_chiave)) and superseded_by is null and stato <> 'archiviata'
      order by id desc limit 1 for update;
  end if;
  insert into public.memory (project_id, kind, content, source, created_by, ambito, ruoli, stato, chiave, versione, riservata, device_id)
  values (p_project_id, p_kind, p_testo, left(coalesce(nullif(p_fonte, ''), 'bridge'), 300), d.user_id, p_ambito,
          (select coalesce(array_agg(distinct lower(trim(r))), '{}') from unnest(p_ruoli) r where trim(r) <> ''),
          'proposta', lower(nullif(trim(p_chiave), '')),
          coalesce(vecchia.versione, 0) + 1, p_riservata or p_ambito = 'cliente', d.id)
  returning * into nuova;
  if vecchia.id is not null and vecchia.content <> nuova.content then
    insert into public.activity_events (device_id, user_id, project_id, event_type, message)
    values (d.id, d.user_id, nuova.project_id, 'memoria_conflitto',
            'Memoria #' || nuova.id || ' cambia la #' || vecchia.id || ' (chiave ' || nuova.chiave || ')'
            || ', da approvare');
  end if;
  return row_to_json(nuova);
end $$;

create or replace function public.bridge_memory_search(p_token text, p_q text default null,
  p_project_id bigint default null, p_task_id bigint default null)
returns setof public.memory language plpgsql stable security definer set search_path = public as $$
begin
  perform public._device_da_token(p_token);
  return query select * from public.memory m
    where m.superseded_by is null and m.stato = 'attiva'
      and (p_project_id is null or m.project_id = p_project_id) and (p_task_id is null or m.task_id = p_task_id)
      and (coalesce(p_q, '') = '' or m.ricerca @@ plainto_tsquery('italian', p_q) or m.content ilike '%' || p_q || '%')
    order by m.created_at desc limit 50;
end $$;
