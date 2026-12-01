-- 009 — Consumi per PC, decisioni sui comandi e controllo delle esecuzioni.
begin;

create or replace view public.guardian_utilizzo_pc with (security_invoker = true) as
select d.id as device_id, a.id as agent_id, a.tipo, a.usage, a.last_heartbeat
from public.devices d join public.agents a on a.device_id = d.id;
revoke all on public.guardian_utilizzo_pc from public, anon;
grant select on public.guardian_utilizzo_pc to authenticated;

alter table public.approvals
  add column if not exists comando_dispositivo_id bigint references public.devices(id),
  add column if not exists comando_proprietario text references public.users(id),
  add column if not exists comando_preso_at timestamptz;

create or replace function public.guardian_utente_attivo() returns text
language sql stable security definer set search_path = public as $$
  select id from public.users
  where stato = 'attivo' and lower(email) = lower(auth.jwt() ->> 'email');
$$;
revoke all on function public.guardian_utente_attivo() from public, anon;

drop policy if exists comando_lettura on public.approvals;
create policy comando_lettura on public.approvals as restrictive for select to authenticated
using (comando_dispositivo_id is null or comando_proprietario = public.guardian_utente_attivo());
drop policy if exists comando_inserimento on public.approvals;
create policy comando_inserimento on public.approvals as restrictive for insert to authenticated
with check (comando_dispositivo_id is null and comando_proprietario is null and comando_preso_at is null);
drop policy if exists comando_modifica on public.approvals;
create policy comando_modifica on public.approvals as restrictive for update to authenticated
using (comando_dispositivo_id is null or comando_proprietario = public.guardian_utente_attivo())
with check (comando_dispositivo_id is null or comando_proprietario = public.guardian_utente_attivo());
drop policy if exists comando_cancellazione on public.approvals;
create policy comando_cancellazione on public.approvals as restrictive for delete to authenticated
using (comando_dispositivo_id is null);

create or replace function public.guardian_proteggi_comando() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if old.comando_dispositivo_id is null and new.comando_dispositivo_id is null
     and new.comando_proprietario is null and new.comando_preso_at is null then return new; end if;
  if old.comando_dispositivo_id is null or old.comando_proprietario is distinct from public.guardian_utente_attivo()
     or old.status <> 'richiesta' or new.status not in ('approvata', 'rifiutata')
     or new.decided_by is distinct from public.guardian_utente_attivo()
     or (to_jsonb(old) - array['status','decided_by','decided_at'])
        is distinct from (to_jsonb(new) - array['status','decided_by','decided_at']) then
    raise exception 'Decisione riservata al proprietario del PC' using errcode = '42501';
  end if;
  new.decided_at := now();
  return new;
end $$;
grant execute on function public.guardian_utente_attivo() to authenticated;
drop trigger if exists approvals_proteggi_comando on public.approvals;
create trigger approvals_proteggi_comando before update on public.approvals
for each row execute function public.guardian_proteggi_comando();

create or replace function public.approvals_dopo_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'richiesta' then
    update public.tasks set stato = 'needs_approval'
      where id = new.task_id and stato not in ('completed','failed','cancelled');
    perform public.notifica(new.comando_proprietario, 'approval_requested', 'Da approvare: ' || new.action, 'approvals', new.id::text);
  end if;
  return new;
end $$;

create or replace function public.bridge_richiedi_comandi(p_token text, p_agent_id text, p_task_id bigint,
  p_richieste jsonb, p_cartella text) returns integer
language plpgsql security definer set search_path = public as $$
declare d public.devices; a public.agents; t public.tasks; n integer;
begin
  d := public._device_da_token(p_token); a := public._agente_del_device(d, p_agent_id);
  if a.device_id is distinct from d.id then return 0; end if;
  select * into t from public.tasks where id = p_task_id for update;
  if t.id is null or t.assigned_agent_id is distinct from a.id or t.responsabile is distinct from d.user_id
      or t.stato <> 'running' then return 0; end if;
  if jsonb_typeof(p_richieste) is distinct from 'array' or jsonb_array_length(p_richieste) > 10 then
    raise exception 'Richieste di comando non valide';
  end if;
  insert into public.approvals (task_id, agent_id, requested_by, action, description, reason, impact, action_type, comando_dispositivo_id, comando_proprietario)
  select t.id, a.id, t.created_by, 'Esegui comando sul PC ' || d.nome, x->>'comando',
    left(x->>'giudizio', 400), left(p_cartella, 500), 'comando_pericoloso', d.id, d.user_id
  from jsonb_array_elements(p_richieste) x
  where length(x->>'comando') between 1 and 300
    and (x->>'comando') ~ '^[A-Za-z0-9_./:=@,+ -]+$';
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.bridge_prendi_comandi(p_token text, p_agent_id text, p_task_id bigint)
returns text[] language plpgsql security definer set search_path = public as $$
declare d public.devices; a public.agents; t public.tasks; elenco text[];
begin
  d := public._device_da_token(p_token); a := public._agente_del_device(d, p_agent_id);
  if a.device_id is distinct from d.id then return '{}'; end if;
  select * into t from public.tasks where id = p_task_id for update;
  if t.id is null or t.responsabile is distinct from d.user_id or t.assigned_agent_id is distinct from a.id
      or t.stato <> 'running' then return '{}'; end if;
  with presi as (
    update public.approvals set comando_preso_at = now()
    where task_id = t.id and agent_id = a.id and comando_dispositivo_id = d.id and status = 'approvata'
      and decided_by = d.user_id and comando_preso_at is null
    returning description
  )
  select coalesce(array_agg(description), '{}') into elenco from presi;
  return elenco;
end $$;

create or replace function public.guardian_ferma_task(p_task_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare chi text := public.guardian_utente_attivo(); n integer;
begin
  if chi is null then raise exception 'Accesso Guardian richiesto' using errcode = '42501'; end if;
  update public.tasks set stato = 'cancelled'
  where id = p_task_id and stato not in ('completed', 'failed', 'cancelled')
    and (chi = responsabile or chi = created_by);
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.activity_events(task_id, user_id, event_type, message)
    values (p_task_id, chi, 'task_cancelled', 'Arresto richiesto da ' || chi);
  end if;
  return n > 0;
end $$;

create or replace function public.bridge_stato_esecuzione(p_token text, p_agent_id text, p_task_id bigint)
returns json language plpgsql stable security definer set search_path = public as $$
declare d public.devices; a public.agents; t public.tasks;
begin
  d := public._device_da_token(p_token); a := public._agente_del_device(d, p_agent_id);
  if a.device_id is distinct from d.id then return null; end if;
  select * into t from public.tasks where id = p_task_id and assigned_agent_id = a.id and responsabile = d.user_id;
  if t.id is null then return null; end if;
  return json_build_object('stato', t.stato, 'next_step', t.next_step);
end $$;

create or replace function public.bridge_termina_esecuzione(p_token text, p_agent_id text, p_task_id bigint,
  p_stato text, p_rapporto text, p_prossimo text, p_files text[]) returns boolean
language plpgsql security definer set search_path = public as $$
declare d public.devices; a public.agents; t public.tasks;
begin
  d := public._device_da_token(p_token); a := public._agente_del_device(d, p_agent_id);
  if a.device_id is distinct from d.id then return false; end if;
  if p_stato not in ('completed','blocked') then raise exception 'Esito non valido'; end if;
  update public.tasks set stato = p_stato, result = left(p_rapporto, 1000), next_step = nullif(left(p_prossimo, 1000), ''),
    files_changed = coalesce(p_files,'{}')
  where id = p_task_id and assigned_agent_id = a.id and responsabile = d.user_id and stato = 'running'
  returning * into t;
  update public.agents set stato = 'idle', current_task_id = null where id = a.id and current_task_id = p_task_id;
  if t.id is null then return false; end if;
  insert into public.activity_events (device_id, user_id, agent_id, agent_name, task_id, project_id, event_type, message, files)
  values (d.id, d.user_id, a.id, a.nome, t.id, t.project_id,
    case p_stato when 'completed' then 'task_completed' else 'task_failed' end, 'Task #' || t.id || ' ' || p_stato, t.files_changed);
  return true;
end $$;

revoke all on function public.guardian_ferma_task(bigint) from public, anon;
grant execute on function public.guardian_ferma_task(bigint) to authenticated;
revoke all on function public.bridge_richiedi_comandi(text,text,bigint,jsonb,text),
  public.bridge_prendi_comandi(text,text,bigint), public.bridge_stato_esecuzione(text,text,bigint),
  public.bridge_termina_esecuzione(text,text,bigint,text,text,text,text[]) from public;
grant execute on function public.bridge_richiedi_comandi(text,text,bigint,jsonb,text),
  public.bridge_prendi_comandi(text,text,bigint), public.bridge_stato_esecuzione(text,text,bigint),
  public.bridge_termina_esecuzione(text,text,bigint,text,text,text,text[]) to anon, authenticated;

commit;
