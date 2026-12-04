-- 016 — Il lavoro si divide per quanti PC sono liberi in quel momento.
-- PC libero = battito < 120 s, agente Claude Code o Codex disponibile, senza task running, quota 5h < 95% e settimana < 98%.
-- 1) bridge_prendi_da_pianificare restituisce anche pc_liberi; con 0 PC liberi il lavoro resta in coda.
-- 2) bridge_salva_piano mette ogni parte su un PC libero DIVERSO; una parte può dipendere da più parti (es. "unisci e rivedi").
-- 3) bridge_crea_lavoro: il cervello capisce da solo che una domanda è un lavoro e crea il lavoro da dividere.
begin;

create or replace function public._agenti_liberi() returns setof public.agents
language sql stable security definer set search_path = public as $$
  select a.* from public.agents a join public.devices dv on dv.id = a.device_id
  where a.disponibile and a.tipo in ('claude-code', 'codex') and a.stato not in ('error', 'offline')
    and dv.last_seen > now() - interval '120 seconds'
    and not exists (select 1 from public.tasks t where t.assigned_agent_id = a.id and t.stato = 'running')
    and (case when jsonb_typeof(a.usage -> 'five_hour' -> 'pct') = 'number' then (a.usage -> 'five_hour' ->> 'pct')::numeric else 0 end) < 95
    and (case when jsonb_typeof(a.usage -> 'seven_day' -> 'pct') = 'number' then (a.usage -> 'seven_day' ->> 'pct')::numeric else 0 end) < 98;
$$;

-- Agente libero per una categoria su un PC non ancora usato da questo piano: prima lo specialista, poi il meno carico.
create or replace function public._agente_libero(p_categoria text, p_esclusi bigint[]) returns public.agents
language sql stable security definer set search_path = public as $$
  select a.* from public._agenti_liberi() a
  where not (a.device_id = any(coalesce(p_esclusi, '{}')))
  order by
    case when (a.tipo = 'claude-code' and p_categoria in ('codice', 'sicurezza', 'revisione', 'design'))
           or (a.tipo = 'codex' and p_categoria in ('ricerca', 'idee', 'clienti', 'vendite')) then 0 else 1 end,
    (select count(*) from public.tasks t where t.assigned_agent_id = a.id and t.stato not in ('completed', 'failed', 'cancelled')),
    a.id
  limit 1;
$$;

-- Un elemento per PC libero (massimo 4): nome del PC e motori liberi su quel PC.
create or replace function public._pc_liberi() returns json
language sql stable security definer set search_path = public as $$
  select json_agg(json_build_object('pc', x.nome, 'tipi', x.tipi) order by x.id) from (
    select dv.id, dv.nome, array_agg(distinct a.tipo order by a.tipo) tipi
    from public._agenti_liberi() a join public.devices dv on dv.id = a.device_id
    group by dv.id, dv.nome order by dv.id limit 4) x;
$$;
revoke all on function public._agenti_liberi(), public._agente_libero(text, bigint[]), public._pc_liberi() from public, anon, authenticated;

create or replace function public.bridge_prendi_da_pianificare(p_token text) returns json
language plpgsql security definer set search_path = public as $$
declare d public.devices; t public.tasks; liberi json := public._pc_liberi();
begin
  d := public._device_da_token(p_token);
  if liberi is null then return null; end if;  -- nessun PC libero: resta in coda, lo divide il primo che si libera
  select * into t from public.tasks
    where stato = 'backlog' and assigned_agent_id is null and descrizione like E'Pianifica:\n%'
      and (next_step is null or updated_at < now() - interval '5 minutes')
    order by id limit 1 for update skip locked;
  if t.id is null then return null; end if;
  update public.tasks set next_step = 'Lo sta dividendo il PC ' || d.nome where id = t.id;
  return json_build_object('id', t.id, 'testo', substring(t.descrizione from 12), 'utente', t.created_by, 'pc_liberi', liberi,
    'uso', (select json_object_agg(a.tipo, a.usage) from public.agents a where a.device_id = d.id and a.tipo in ('claude-code', 'codex')));
end $$;

create or replace function public.bridge_salva_piano(p_token text, p_task_id bigint, p_piano jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare d public.devices; g public.tasks; p jsonb; i int; ids bigint[] := '{}'; ag public.agents; dip bigint[]; usati bigint[] := '{}';
  nuovo bigint; figli jsonb := '{}'; k text; cat text; righe text[] := '{}'; x bigint;
begin
  d := public._device_da_token(p_token);
  select * into g from public.tasks where id = p_task_id and stato = 'backlog' and descrizione like E'Pianifica:\n%' for update;
  if g.id is null then return null; end if;
  if jsonb_typeof(p_piano -> 'parti') is distinct from 'array' or jsonb_array_length(p_piano -> 'parti') not between 1 and 4 then
    raise exception 'Piano non valido: servono da 1 a 4 parti';
  end if;
  for p, i in select x.value, (x.ordinality - 1)::int from jsonb_array_elements(p_piano -> 'parti') with ordinality as x loop
    cat := lower(coalesce(p ->> 'categoria', ''));
    if cat not in ('codice','sicurezza','revisione','design','ricerca','idee','clienti','vendite','semplice') then cat := 'semplice'; end if;
    -- dipendenze solo verso parti precedenti (niente cicli), tutte quelle indicate
    select coalesce(array_agg(distinct ids[v::int + 1]), '{}') into dip
      from jsonb_array_elements_text(coalesce(p -> 'dipende_da', '[]')) v where v ~ '^\d+$' and v::int < i;
    -- prima un PC libero non ancora usato da questo piano; se non c'è, il meno carico tra quelli accesi (aspetterà in coda)
    ag := public._agente_libero(cat, usati);
    if ag.id is null then ag := public._agente_per(cat); end if;
    if ag.id is not null then usati := usati || ag.device_id; end if;
    insert into public.tasks (titolo, descrizione, priorita, stato, responsabile, assigned_agent_id, depends_on, expected_result, created_by, project_id)
    values (left(coalesce(nullif(trim(p ->> 'titolo'), ''), 'Parte ' || (i + 1)), 180) || ' · #' || g.id,
      left('Categoria: ' || cat || E'\n' || coalesce(p ->> 'prompt', g.titolo)
        || case when cardinality(dip) > 0 then E'\nLavoro delle parti precedenti sui branch: '
             || (select string_agg('guardian/task-' || y, ', ') from unnest(dip) y) else '' end, 4000), g.priorita,
      case when ag.id is null then 'backlog' when cardinality(dip) > 0 then 'planned' else 'ready' end,
      ag.user_id, ag.id, dip, left(p ->> 'risultato_atteso', 300), g.created_by, g.project_id) returning id into nuovo;
    ids := ids || nuovo;
    righe := righe || ('#' || nuovo || ' → ' || coalesce(ag.nome || ' (' || (select nome from public.devices where id = ag.device_id) || ')', 'in coda'));
    foreach x in array dip loop
      figli := jsonb_set(figli, array[x::text], coalesce(figli -> x::text, '[]') || to_jsonb('#' || nuovo));
    end loop;
  end loop;
  for k in select jsonb_object_keys(figli) loop
    update public.tasks set next_step = 'Sblocca: ' || (select string_agg(v, ', ') from jsonb_array_elements_text(figli -> k) v) where id = k::bigint;
  end loop;
  update public.tasks set stato = 'completed', next_step = null,
    result = left('Diviso dal PC ' || d.nome || ' in ' || cardinality(ids) || ' parti: ' || array_to_string(righe, '; '), 1000)
  where id = g.id;
  insert into public.activity_events (device_id, user_id, task_id, project_id, event_type, message)
  values (d.id, d.user_id, g.id, g.project_id, 'task_diviso', 'Lavoro #' || g.id || ' diviso in ' || cardinality(ids) || ' parti');
  return array_to_string(righe, E'\n');
end $$;

-- Il cervello ha capito che la domanda è un lavoro: crea il lavoro da dividere a nome di chi l'ha chiesto.
create or replace function public.bridge_crea_lavoro(p_token text, p_richiesta_id bigint, p_ordine text) returns bigint
language plpgsql security definer set search_path = public as $$
declare d public.devices; r public.guardian_richieste; nuovo bigint; o text := left(trim(coalesce(p_ordine, '')), 1900);
begin
  d := public._device_cervello(p_token);
  select * into r from public.guardian_richieste where id = p_richiesta_id and stato = 'presa' and device_id = d.id;
  if r.id is null then raise exception 'Richiesta non trovata o non presa da questo PC'; end if;
  if o = '' then raise exception 'Ordine vuoto'; end if;
  insert into public.tasks (titolo, descrizione, priorita, stato, created_by)
  values (left(o, 180) || ' · richiesta ' || r.id, E'Pianifica:\n' || o, 'media', 'backlog', r.user_id) returning id into nuovo;
  return nuovo;
end $$;

-- Come in 006, più il nome del proprietario del PC: sul proprio PC Codex può rispondere al proprietario
-- (prima rispondeva solo a GUARDIAN_CODEX_PER, così i soci senza Claude restavano senza cervello).
create or replace function public.bridge_prendi_richiesta(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare d public.devices; r public.guardian_richieste; nome text;
begin
  d := public._device_cervello(p_token);
  select * into r from public.guardian_richieste where stato = 'nuova' and created_at > now() - interval '5 minutes'
    order by created_at limit 1 for update skip locked;
  if r.id is null then return null; end if;
  update public.guardian_richieste set stato = 'presa', presa_at = now(), device_id = d.id where id = r.id;
  select u.nome into nome from public.users u where u.id = r.user_id;
  return json_build_object('id', r.id, 'testo', r.testo, 'contesto', r.contesto, 'utente', coalesce(nome, r.user_id),
    'proprietario', (select u.nome from public.users u where u.id = d.user_id));
end $$;

revoke all on function public.bridge_crea_lavoro(text, bigint, text) from public;
grant execute on function public.bridge_prendi_da_pianificare(text), public.bridge_salva_piano(text, bigint, jsonb),
  public.bridge_crea_lavoro(text, bigint, text) to anon, authenticated;

commit;
