-- 016: 4 PC accesi, 2 occupati (uno con un task running, uno al limite) → il lavoro va su 2 PC diversi, in parallelo.
-- Si può lanciare anche sul database vero: tutto dentro una transazione annullata alla fine.
begin;
update agents set disponibile = false;  -- solo per questa prova: contano soltanto i PC finti
insert into users(id, nome, email) values ('qa16', 'QA 016', 'qa16@example.test');
insert into devices(user_id, nome, token_hash, last_seen)
select 'qa16', n, encode(sha256(convert_to(t, 'UTF8')), 'hex'), now() from (values
  ('QA16 PC1', 'qa16-1'), ('QA16 PC2', 'qa16-2'), ('QA16 PC3', 'qa16-3'), ('QA16 PC4', 'qa16-4')) as x(n, t);
insert into agents(id, user_id, device_id, nome, tipo, stato, disponibile, usage)
select a, 'qa16', (select id from devices where nome = n), a, tipo, 'idle', true, u::jsonb from (values
  ('qa16-claude1', 'QA16 PC1', 'claude-code', '{"five_hour":{"pct":10}}'),
  ('qa16-codex2', 'QA16 PC2', 'codex', '{"five_hour":{"pct":10}}'),
  ('qa16-claude3', 'QA16 PC3', 'claude-code', '{"five_hour":{"pct":10}}'),
  ('qa16-codex4', 'QA16 PC4', 'codex', '{"five_hour":{"pct":97}}')) as x(a, n, tipo, u);
insert into tasks(titolo, responsabile, created_by, stato, assigned_agent_id)
  values ('QA16 occupato', 'qa16', 'qa16', 'running', 'qa16-claude3');
insert into tasks(titolo, descrizione, created_by, stato)
  values ('QA16 sito Smash Tag', E'Pianifica:\nfai il sito per Smash Tag', 'qa16', 'backlog');

do $$
declare p json; righe text; g bigint; a public.tasks; b public.tasks; u public.tasks; r bigint; nuovo bigint;
begin
  p := bridge_prendi_da_pianificare('qa16-1');
  assert json_array_length(p -> 'pc_liberi') = 2, 'PC liberi: ' || (p -> 'pc_liberi')::text;
  g := (p ->> 'id')::bigint;
  righe := bridge_salva_piano('qa16-1', g, '{"parti":[
    {"titolo":"Ricerca","categoria":"ricerca","prompt":"BRIEF.md","dipende_da":[]},
    {"titolo":"Codice","categoria":"codice","prompt":"struttura","dipende_da":[]},
    {"titolo":"Unisci e rivedi","categoria":"revisione","prompt":"unisci","dipende_da":[0,1]}]}');
  select * into a from tasks where titolo = 'Ricerca · #' || g;
  select * into b from tasks where titolo = 'Codice · #' || g;
  select * into u from tasks where titolo = 'Unisci e rivedi · #' || g;
  assert a.assigned_agent_id = 'qa16-codex2' and a.stato = 'ready', 'ricerca: ' || a.assigned_agent_id;
  assert b.assigned_agent_id = 'qa16-claude1' and b.stato = 'ready', 'codice: ' || b.assigned_agent_id;
  assert u.stato = 'planned' and u.depends_on @> array[a.id, b.id], 'unione: ' || u.stato;
  assert u.descrizione like '%guardian/task-' || a.id || '%' and a.next_step like 'Sblocca: #' || u.id;
  assert (select stato from tasks where id = g) = 'completed';

  -- nessun PC libero: il lavoro resta in coda
  update agents set disponibile = false where user_id = 'qa16';
  insert into tasks(titolo, descrizione, created_by, stato) values ('QA16 in coda', E'Pianifica:\naltro', 'qa16', 'backlog');
  assert bridge_prendi_da_pianificare('qa16-1') is null;

  -- il cervello capisce che è un lavoro: crea il lavoro da dividere a nome di chi chiede
  insert into guardian_richieste(user_id, testo, stato, device_id)
    values ('qa16', 'mi fai il sito di Smash Tag?', 'presa', (select id from devices where nome = 'QA16 PC1')) returning id into r;
  nuovo := bridge_crea_lavoro('qa16-1', r, 'fai il sito per Smash Tag');
  assert (select descrizione from tasks where id = nuovo) = E'Pianifica:\nfai il sito per Smash Tag';
  assert (select created_by from tasks where id = nuovo) = 'qa16';
end $$;
select 'check_016 ok';
rollback;
