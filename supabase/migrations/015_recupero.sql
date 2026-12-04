-- 015 — Guardian non si ferma se un PC si spegne.
-- 1) bridge_recupera_orfani: ogni PC acceso, a ogni giro, rimette in coda i task di un PC spento (> 10 min senza battito)
--    e li passa a un agente acceso. Così il lavoro va avanti finché almeno un PC è acceso.
-- 2) bridge_prendi_da_pianificare / bridge_salva_piano: il lavoro grande lo divide il cervello di un PC, non il browser.
begin;

-- Agente acceso e libero per una categoria: prima lo specialista, poi il meno carico. Solo Claude Code e Codex.
-- shortcut: ignora resets_at delle quote e la riserva gratuita di Codex (che smistatore.ts considera); da allineare se serve.
create or replace function public._agente_per(p_categoria text, p_escludi bigint default null)
returns public.agents language sql stable security definer set search_path = public as $$
  select a.* from public.agents a join public.devices dv on dv.id = a.device_id
  where a.disponibile and a.tipo in ('claude-code', 'codex') and a.stato not in ('error', 'offline')
    and dv.last_seen > now() - interval '120 seconds' and dv.id is distinct from p_escludi
    and (case when jsonb_typeof(a.usage -> 'five_hour' -> 'pct') = 'number' then (a.usage -> 'five_hour' ->> 'pct')::numeric else 0 end) < 95
    and (case when jsonb_typeof(a.usage -> 'seven_day' -> 'pct') = 'number' then (a.usage -> 'seven_day' ->> 'pct')::numeric else 0 end) < 98
  order by
    case when (a.tipo = 'claude-code' and p_categoria in ('codice', 'sicurezza', 'revisione', 'design'))
           or (a.tipo = 'codex' and p_categoria in ('ricerca', 'idee', 'clienti', 'vendite')) then 0 else 1 end,
    (select count(*) from public.tasks t where t.assigned_agent_id = a.id and t.stato not in ('completed', 'failed', 'cancelled')),
    a.id
  limit 1;
$$;
revoke all on function public._agente_per(text, bigint) from public, anon, authenticated;

create or replace function public.bridge_recupera_orfani(p_token text) returns int
language plpgsql security definer set search_path = public as $$
declare d public.devices; t record; ag public.agents; n int := 0; cat text;
begin
  d := public._device_da_token(p_token);
  -- a) in esecuzione su un PC spento: si libera l'agente e il task riparte dal branch del task
  for t in select tk.*, dv.nome as pc from public.tasks tk
      left join public.agents a on a.id = tk.assigned_agent_id left join public.devices dv on dv.id = a.device_id
    where tk.stato = 'running' and (dv.last_seen is null or dv.last_seen < now() - interval '10 minutes')
    for update of tk skip locked
  loop
    update public.agents set stato = 'offline', current_task_id = null where id = t.assigned_agent_id and current_task_id = t.id;
    cat := coalesce(substring(t.descrizione from '^Categoria: (\w+)'), 'semplice');
    ag := public._agente_per(cat);
    update public.tasks set stato = 'ready',
      assigned_agent_id = coalesce(ag.id, t.assigned_agent_id), responsabile = coalesce(ag.user_id, t.responsabile),
      next_step = left('Ripreso: il PC ' || coalesce(t.pc, '?') || ' si è spento a metà. Se esiste, riparti dal lavoro già salvato sul branch guardian/task-'
        || t.id || '.' || coalesce(E'\n' || t.next_step, ''), 1000)
    where id = t.id;
    insert into public.activity_events (device_id, user_id, agent_id, task_id, project_id, event_type, message)
    values (d.id, d.user_id, ag.id, t.id, t.project_id, 'task_ripreso',
      'Task #' || t.id || ' ripreso: ' || coalesce(t.pc, 'un PC') || ' è spento' || coalesce(', passa a ' || ag.nome, ', aspetta un PC acceso'));
    n := n + 1;
  end loop;
  -- b) pronti ma fermi: agente su un PC spento, oppure nessun agente perché quando è nato erano tutti spenti
  for t in select tk.* from public.tasks tk
      left join public.agents a on a.id = tk.assigned_agent_id left join public.devices dv on dv.id = a.device_id
    where (tk.stato = 'ready' and tk.assigned_agent_id is not null and (dv.last_seen is null or dv.last_seen < now() - interval '10 minutes'))
       or (tk.stato = 'backlog' and tk.assigned_agent_id is null and tk.descrizione ~ '^Categoria: \w+')
    for update of tk skip locked
  loop
    ag := public._agente_per(coalesce(substring(t.descrizione from '^Categoria: (\w+)'), 'semplice'));
    if ag.id is null then continue; end if;
    update public.tasks set assigned_agent_id = ag.id, responsabile = ag.user_id,
      stato = case when t.stato = 'ready' then 'ready'
                   when exists (select 1 from public.tasks p where p.id = any(t.depends_on) and p.stato <> 'completed') then 'planned'
                   else 'ready' end
    where id = t.id;
    insert into public.activity_events (device_id, user_id, agent_id, task_id, project_id, event_type, message)
    values (d.id, d.user_id, ag.id, t.id, t.project_id, 'task_assigned', 'Task #' || t.id || ' passato a ' || ag.nome || ' (PC acceso)');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Lavoro grande scritto dalla dashboard: stato backlog, senza agente, descrizione "Pianifica:\n<prompt del piano>".
-- Lo prende il cervello di un PC; se quel PC si spegne, dopo 5 minuti lo riprende un altro.
create or replace function public.bridge_prendi_da_pianificare(p_token text) returns json
language plpgsql security definer set search_path = public as $$
declare d public.devices; t public.tasks;
begin
  d := public._device_da_token(p_token);
  select * into t from public.tasks
    where stato = 'backlog' and assigned_agent_id is null and descrizione like E'Pianifica:\n%'
      and (next_step is null or updated_at < now() - interval '5 minutes')
    order by id limit 1 for update skip locked;
  if t.id is null then return null; end if;
  update public.tasks set next_step = 'Lo sta dividendo il PC ' || d.nome where id = t.id;
  return json_build_object('id', t.id, 'testo', substring(t.descrizione from 12), 'utente', t.created_by,
    'uso', (select json_object_agg(a.tipo, a.usage) from public.agents a where a.device_id = d.id and a.tipo in ('claude-code', 'codex')));
end $$;

-- Crea le parti (stessa logica di creaTaskDaPiano e _workflow_crea_task) e chiude il lavoro grande.
create or replace function public.bridge_salva_piano(p_token text, p_task_id bigint, p_piano jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare d public.devices; g public.tasks; p jsonb; i int; ids bigint[] := '{}'; ag public.agents; gen int; dip bigint[];
  nuovo bigint; figli jsonb := '{}'; k text; cat text; righe text[] := '{}';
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
    ag := public._agente_per(cat);
    select max(v::int) into gen from jsonb_array_elements_text(coalesce(p -> 'dipende_da', '[]')) v where v ~ '^\d+$' and v::int < i;
    dip := case when gen is not null then array[ids[gen + 1]] else '{}' end;
    insert into public.tasks (titolo, descrizione, priorita, stato, responsabile, assigned_agent_id, depends_on, expected_result, created_by, project_id)
    values (left(coalesce(nullif(trim(p ->> 'titolo'), ''), 'Parte ' || (i + 1)), 180) || ' · #' || g.id,
      left('Categoria: ' || cat || E'\n' || coalesce(p ->> 'prompt', g.titolo), 4000), g.priorita,
      case when ag.id is null then 'backlog' when cardinality(dip) > 0 then 'planned' else 'ready' end,
      ag.user_id, ag.id, dip, left(p ->> 'risultato_atteso', 300), g.created_by, g.project_id) returning id into nuovo;
    ids := ids || nuovo;
    righe := righe || ('#' || nuovo || ' → ' || coalesce(ag.nome, 'in coda'));
    if cardinality(dip) > 0 then figli := jsonb_set(figli, array[dip[1]::text], coalesce(figli -> dip[1]::text, '[]') || to_jsonb('#' || nuovo)); end if;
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

revoke all on function public.bridge_recupera_orfani(text), public.bridge_prendi_da_pianificare(text),
  public.bridge_salva_piano(text, bigint, jsonb) from public;
grant execute on function public.bridge_recupera_orfani(text), public.bridge_prendi_da_pianificare(text),
  public.bridge_salva_piano(text, bigint, jsonb) to anon, authenticated;

commit;
