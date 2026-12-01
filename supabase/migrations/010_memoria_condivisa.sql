-- Guardian 010 — cervello condiviso: correzioni, regole, soluzioni e lezioni nella tabella memory che esiste già.
-- Rieseguibile. Niente tabelle nuove: ambito/ruoli dicono a chi serve, superseded_by + versione fanno lo storico,
-- activity_events fa da registro di controllo, i conflitti sono eventi 'memoria_conflitto'.
-- pgvector non serve ancora: la ricerca full-text italiana (ricerca) + i ruoli bastano per pochi KB di regole.

alter table public.memory drop constraint if exists memory_kind_check;
alter table public.memory add constraint memory_kind_check check (kind in ('obiettivo','decisione','info_progetto','preferenza',
  'risultato','errore','procedura','ripresa','correzione','regola','soluzione','lezione'));

alter table public.memory
  add column if not exists ambito text not null default 'progetto',
  add column if not exists ruoli text[] not null default '{}',     -- categorie dello smistatore (design, codice…) o '*'
  add column if not exists stato text not null default 'attiva',
  add column if not exists chiave text,                            -- argomento: stessa chiave = nuova versione
  add column if not exists versione int not null default 1,
  add column if not exists riservata boolean not null default false, -- dati di un cliente: mai su GitHub
  add column if not exists device_id bigint references public.devices(id) on delete set null;
alter table public.memory drop constraint if exists memory_ambito_check;
alter table public.memory add constraint memory_ambito_check check (ambito in ('globale','ruolo','progetto','cliente'));
alter table public.memory drop constraint if exists memory_stato_check;
alter table public.memory add constraint memory_stato_check check (stato in ('proposta','attiva','archiviata'));
create index if not exists idx_memory_ruoli on public.memory using gin (ruoli) where superseded_by is null;
create index if not exists idx_memory_chiave on public.memory (ambito, chiave) where superseded_by is null;

-- registro di controllo: ogni voce nuova o cambiata lascia un evento
create or replace function public.memory_registro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stato is distinct from old.stato or new.superseded_by is distinct from old.superseded_by then
    insert into public.activity_events (device_id, user_id, project_id, task_id, event_type, message)
    values (new.device_id, new.created_by, new.project_id, new.task_id, 'memoria',
            'Memoria #' || new.id || ' [' || new.kind || '/' || new.ambito || '] ' || new.stato
            || case when new.superseded_by is not null then ' → sostituita da #' || new.superseded_by else '' end);
  end if;
  return new;
end $$;
drop trigger if exists memory_registro on public.memory;
create trigger memory_registro after insert or update on public.memory for each row execute function public.memory_registro();

-- una correzione dal PC: attiva subito se viene da un admin, altrimenti proposta da approvare.
-- Stessa chiave e ambito di una voce attiva = nuova versione; se il testo cambia è segnalato come conflitto.
create or replace function public.bridge_memoria_correggi(p_token text, p_testo text, p_kind text default 'correzione',
  p_ruoli text[] default '{}', p_ambito text default 'ruolo', p_chiave text default null,
  p_project_id bigint default null, p_riservata boolean default false, p_fonte text default 'bridge')
returns json language plpgsql security definer set search_path = public as $$
declare d public.devices; vecchia public.memory; nuova public.memory; admin boolean;
begin
  d := public._device_da_token(p_token);
  if coalesce(trim(p_testo), '') = '' or length(p_testo) > 2000 then raise exception 'Testo vuoto o oltre 2000 caratteri'; end if;
  if p_ambito = 'ruolo' and coalesce(array_length(p_ruoli, 1), 0) = 0 then raise exception 'Ambito ruolo senza ruoli'; end if;
  select exists (select 1 from public.users u where u.id = d.user_id and u.accesso = 'admin') into admin;
  if nullif(trim(p_chiave), '') is not null then
    select * into vecchia from public.memory
      where ambito = p_ambito and chiave = lower(trim(p_chiave)) and superseded_by is null and stato <> 'archiviata'
      order by id desc limit 1 for update;
  end if;
  insert into public.memory (project_id, kind, content, source, created_by, ambito, ruoli, stato, chiave, versione, riservata, device_id)
  values (p_project_id, p_kind, p_testo, left(coalesce(nullif(p_fonte, ''), 'bridge'), 300), d.user_id, p_ambito,
          (select coalesce(array_agg(distinct lower(trim(r))), '{}') from unnest(p_ruoli) r where trim(r) <> ''),
          case when admin then 'attiva' else 'proposta' end, lower(nullif(trim(p_chiave), '')),
          coalesce(vecchia.versione, 0) + 1, p_riservata or p_ambito = 'cliente', d.id)
  returning * into nuova;
  if vecchia.id is not null and admin then
    update public.memory set superseded_by = nuova.id where id = vecchia.id;
  end if;
  if vecchia.id is not null and vecchia.content <> nuova.content then
    insert into public.activity_events (device_id, user_id, project_id, event_type, message)
    values (d.id, d.user_id, nuova.project_id, 'memoria_conflitto',
            'Memoria #' || nuova.id || ' cambia la #' || vecchia.id || ' (chiave ' || nuova.chiave || ')'
            || case when admin then ', la vecchia è sostituita' else ', da approvare' end);
  end if;
  return row_to_json(nuova);
end $$;

-- solo quello che serve a un ruolo: regole globali + voci del suo ruolo + quelle del progetto; mai tutto il cervello
create or replace function public.bridge_memoria_pertinente(p_token text, p_ruolo text, p_q text default null,
  p_project_id bigint default null, p_limite int default 6)
returns setof public.memory language plpgsql stable security definer set search_path = public as $$
begin
  perform public._device_da_token(p_token);
  return query select * from public.memory m
    where m.superseded_by is null and m.stato = 'attiva'
      and m.kind in ('correzione','regola','soluzione','lezione','procedura','preferenza')
      and (m.ambito = 'globale'
           or (m.ambito = 'ruolo' and (lower(p_ruolo) = any(m.ruoli) or '*' = any(m.ruoli)))
           or (p_project_id is not null and m.project_id = p_project_id and m.ambito in ('progetto','cliente')))
    order by (m.ambito = 'globale') desc,
             ts_rank(m.ricerca, plainto_tsquery('italian', coalesce(p_q, ''))) desc, m.created_at desc
    limit least(greatest(coalesce(p_limite, 6), 1), 20);
end $$;

grant execute on function
  public.bridge_memoria_correggi(text,text,text,text[],text,text,bigint,boolean,text),
  public.bridge_memoria_pertinente(text,text,text,bigint,int) to anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'memory') then
    alter publication supabase_realtime add table public.memory;
  end if;
end $$;
