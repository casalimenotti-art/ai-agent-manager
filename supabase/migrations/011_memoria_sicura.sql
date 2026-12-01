-- Guardian 011 — memoria: solo l'admin approva, modifica o cancella. Rieseguibile.
-- Prima (002) ogni membro poteva riscrivere qualsiasi voce e saltare l'approvazione.

drop policy if exists membri_tutto on public.memory;
drop policy if exists membri_leggono on public.memory;
drop policy if exists membri_inseriscono on public.memory;
drop policy if exists admin_modifica on public.memory;
drop policy if exists admin_cancella on public.memory;
create policy membri_leggono on public.memory for select to authenticated using (public.is_member());
create policy membri_inseriscono on public.memory for insert to authenticated
  with check (public.is_member() and created_by = public.my_user_id());
create policy admin_modifica on public.memory for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_cancella on public.memory for delete to authenticated using (public.is_admin());

-- dalla dashboard una voce di un non admin nasce sempre "proposta" (il bridge passa dalla RPC, che decide da sé)
create or replace function public.memory_prima_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() = 'authenticated' and not public.is_admin() then new.stato := 'proposta'; end if;
  if new.ambito = 'cliente' then new.riservata := true; end if;
  return new;
end $$;
drop trigger if exists memory_prima_insert on public.memory;
create trigger memory_prima_insert before insert on public.memory for each row execute function public.memory_prima_insert();

-- quando una voce con chiave diventa attiva (subito o approvata dopo) sostituisce le versioni più vecchie
create or replace function public.memory_sostituisci() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stato = 'attiva' and new.chiave is not null and (tg_op = 'INSERT' or old.stato <> 'attiva') then
    update public.memory set superseded_by = new.id
      where ambito = new.ambito and chiave = new.chiave and id < new.id and superseded_by is null;
  end if;
  return new;
end $$;
drop trigger if exists memory_sostituisci on public.memory;
create trigger memory_sostituisci after insert or update on public.memory for each row execute function public.memory_sostituisci();
