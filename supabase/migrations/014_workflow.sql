-- 014: Workflow ricorrenti. Il titolare descrive cosa vuole, Guardian fa il piano (nell'HQ), "Avvia" salva qui il piano.
-- Ogni giro del bridge chiama bridge_workflow_dovuti: crea i task del giorno, UNA volta sola anche con 4 PC accesi
-- (for update skip locked + chiave unica workflow/giorno). Nessuna IA nel giro. Mai pubblicazioni da sole:
-- i passi "persona" diventano righe in approvals (flusso "Da approvare" esistente), nessun agente le esegue. Rieseguibile.
create table if not exists public.workflows (
  id bigint generated always as identity primary key,
  user_id text not null default public.my_user_id() references public.users(id),
  titolo text not null check (char_length(titolo) between 1 and 200),
  descrizione text not null check (char_length(descrizione) between 1 and 900),
  piano jsonb not null check (jsonb_typeof(piano) = 'object' and pg_column_size(piano) < 30000),
  frequenza text not null check (frequenza in ('giorno', 'settimana')),
  ora smallint not null default 9 check (ora between 0 and 23),
  giorno_sett smallint check (giorno_sett between 1 and 7),   -- 1 = lunedì (isodow), solo per 'settimana'
  attivo boolean not null default true,
  ultimo_giorno date,                                          -- ultimo giorno (ora di Roma) in cui sono stati creati i task
  created_at timestamptz not null default now(),
  check (frequenza <> 'settimana' or giorno_sett is not null)
);
create table if not exists public.workflow_esecuzioni (
  workflow_id bigint not null references public.workflows(id) on delete cascade,
  giorno date not null,
  primary key (workflow_id, giorno)
);

alter table public.workflows enable row level security;
alter table public.workflow_esecuzioni enable row level security;
drop policy if exists membri_leggono on public.workflows;
create policy membri_leggono on public.workflows for select to authenticated using (public.is_member());
drop policy if exists proprio_inserisce on public.workflows;
create policy proprio_inserisce on public.workflows for insert to authenticated
  with check (public.is_member() and user_id = public.my_user_id());
drop policy if exists proprio_modifica on public.workflows;
create policy proprio_modifica on public.workflows for update to authenticated
  using (user_id = public.my_user_id()) with check (user_id = public.my_user_id());
drop policy if exists proprio_elimina on public.workflows;
create policy proprio_elimina on public.workflows for delete to authenticated using (user_id = public.my_user_id());
revoke all on public.workflows, public.workflow_esecuzioni from anon;
revoke all on public.workflow_esecuzioni from authenticated;
-- dal browser si può solo creare, mettere in pausa (attivo) ed eliminare: il piano non si riscrive
revoke all on public.workflows from authenticated;
grant select, insert, delete on public.workflows to authenticated;
grant update (attivo) on public.workflows to authenticated;
grant usage on sequence public.workflows_id_seq to authenticated;

-- crea i task e le richieste di approvazione di un'esecuzione. Stessa logica di creaTaskDaPiano (catena di dipendenze, "Sblocca:").
-- shortcut: agente = il più scarico tra quelli disponibili con PC visto negli ultimi 120 s (niente specializzazione per categoria), da raffinare se serve.
create or replace function public._workflow_crea_task(w public.workflows, g date) returns void
language plpgsql security definer set search_path = public as $$
declare p jsonb; i int; ids bigint[] := '{}'; ag record; gen int; dip bigint[]; nuovo bigint; figli jsonb := '{}'; k text;
begin
  for p, i in select x.value, (x.ordinality - 1)::int from jsonb_array_elements(w.piano -> 'parti') with ordinality as x loop
    select a.id, a.user_id into ag from public.agents a join public.devices dv on dv.id = a.device_id
      where a.disponibile and a.stato not in ('error', 'offline') and dv.last_seen > now() - interval '120 seconds'
      order by (select count(*) from public.tasks t where t.assigned_agent_id = a.id and t.stato not in ('completed', 'failed', 'cancelled')), a.id limit 1;
    select max(v::int) into gen from jsonb_array_elements_text(coalesce(p -> 'dipende_da', '[]')) v where v::int < i;
    dip := case when gen is not null then array[ids[gen + 1]] else '{}' end;
    insert into public.tasks (titolo, descrizione, priorita, stato, responsabile, assigned_agent_id, depends_on, expected_result, created_by)
    values (left((p ->> 'titolo') || ' · ' || to_char(g, 'DD/MM'), 200), left('Categoria: ' || coalesce(p ->> 'categoria', 'altro') || E'\n' || (p ->> 'prompt'), 4000),
      'media', case when ag.id is null then 'backlog' when cardinality(dip) > 0 then 'planned' else 'ready' end,
      ag.user_id, ag.id, dip, left(p ->> 'risultato_atteso', 300), w.user_id) returning id into nuovo;
    ids := ids || nuovo;
    if cardinality(dip) > 0 then figli := jsonb_set(figli, array[dip[1]::text], coalesce(figli -> dip[1]::text, '[]') || to_jsonb('#' || nuovo)); end if;
  end loop;
  for k in select jsonb_object_keys(figli) loop
    update public.tasks set next_step = 'Sblocca: ' || (select string_agg(v, ', ') from jsonb_array_elements_text(figli -> k) v) where id = k::bigint;
  end loop;
  -- passi che richiedono una persona: solo richiesta "Da approvare", mai eseguiti da un agente
  insert into public.approvals (action, action_type, reason, requested_by)
  select left((x ->> 'titolo') || ' · ' || to_char(g, 'DD/MM'), 200),
    case when (x ->> 'tipo') in ('email','pubblicazione','contatto_cliente','spesa','pagamento','irreversibile','account_esterno') then x ->> 'tipo' else 'altro' end,
    left('Workflow «' || w.titolo || '». ' || coalesce(x ->> 'motivo', 'Serve una persona.') || ' Le bozze sono nei task di oggi.', 1000), w.user_id
  from jsonb_array_elements(coalesce(w.piano -> 'persone', '[]')) x;
end $$;
revoke all on function public._workflow_crea_task(public.workflows, date) from public, anon, authenticated;

create or replace function public.bridge_workflow_dovuti(p_token text) returns int
language plpgsql security definer set search_path = public as $$
declare d public.devices; w public.workflows; adesso timestamp := now() at time zone 'Europe/Rome'; n int := 0;
begin
  d := public._device_da_token(p_token);
  for w in select * from public.workflows
    where attivo and (ultimo_giorno is null or ultimo_giorno < adesso::date) and extract(hour from adesso) >= ora
      -- shortcut: la settimana vale solo nel giorno scelto; se tutti i PC sono spenti quel giorno, si salta fino alla prossima
      and (frequenza = 'giorno' or extract(isodow from adesso) = giorno_sett)
    order by id for update skip locked
  loop
    insert into public.workflow_esecuzioni (workflow_id, giorno) values (w.id, adesso::date) on conflict do nothing;
    if not found then continue; end if;
    update public.workflows set ultimo_giorno = adesso::date where id = w.id;
    begin
      perform public._workflow_crea_task(w, adesso::date);
      n := n + 1;
    exception when others then
      raise warning 'workflow % non eseguito: %', w.id, sqlerrm;  -- un workflow rotto non blocca gli altri; oggi non si ritenta
    end;
  end loop;
  return n;
end $$;
revoke all on function public.bridge_workflow_dovuti(text) from public;
grant execute on function public.bridge_workflow_dovuti(text) to anon, authenticated;
