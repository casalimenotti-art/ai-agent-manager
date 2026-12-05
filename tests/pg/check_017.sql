-- Eseguire esclusivamente su un database locale di prova che contenga i fixture di dati_v1.sql.
begin;
insert into public.memory(kind, content, source, stato, ambito, chiave)
values ('decisione', 'Versione attuale QA', 'fixture 017', 'attiva', 'globale', 'qa017-consenso');

set local role authenticated;
select set_config('request.jwt.claims', '{"email":"m@x.it","role":"authenticated"}', true);
insert into public.memory(kind, content, source, stato, created_by, ambito, chiave)
values ('decisione', 'Versione proposta QA', 'fixture 017', 'attiva', 'menotti', 'globale', 'qa017-consenso');

do $$
declare voce bigint := (select id from public.memory where content = 'Versione proposta QA');
begin
  assert (select stato from public.memory where id = voce) = 'proposta', 'inserimento diretto attivo';
  update public.memory set stato = 'attiva' where id = voce;
  assert not found, 'attivazione diretta da amministratore';
  assert not public.guardian_vota_memoria(voce), 'attivata al primo voto';
  assert not public.guardian_vota_memoria(voce), 'voto ripetuto ha attivato la proposta';
  assert (select count(*) from public.guardian_memoria_voti where memory_id = voce) = 1, 'duplicato';
  perform set_config('request.jwt.claims', '{"email":"n@x.it","role":"authenticated"}', true);
  assert not public.guardian_vota_memoria(voce), 'attivata al secondo voto';
  assert (select superseded_by is null from public.memory where content = 'Versione attuale QA'), 'vecchia versione sostituita troppo presto';
  perform set_config('request.jwt.claims', '{"email":"f@x.it","role":"authenticated"}', true);
  assert public.guardian_vota_memoria(voce), 'la terza conferma non ha attivato';
  assert (select stato from public.memory where id = voce) = 'attiva';
  assert (select superseded_by = voce from public.memory where content = 'Versione attuale QA');
end $$;
reset role;

select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare voce json;
begin
  voce := public.bridge_memoria_correggi('tok1', 'Modifica QA dal bridge', 'correzione', '{}', 'globale', 'qa017-consenso');
  assert voce ->> 'stato' = 'proposta', 'il bridge ha bypassato il voto';
  assert (select superseded_by is null from public.memory where content = 'Versione proposta QA'), 'la proposta bridge ha sostituito la versione attiva';
  assert not exists (select 1 from public.bridge_memory_search('tok1') where content = 'Modifica QA dal bridge'), 'una proposta è già in uso agli agenti';
end $$;
rollback;
