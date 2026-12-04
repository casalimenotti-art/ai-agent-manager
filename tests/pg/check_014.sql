\set ON_ERROR_STOP 1
-- tok1 = PC di menotti, n@x.it = amico1 (membro). Un agente online con il PC di tok1.
select bridge_agent_register('tok1', 'wf-agente', 'WF agente', 'claude-code');
update devices set last_seen = now() where user_id = 'menotti';
update agents set stato = 'idle', disponibile = true where id = 'wf-agente';
set role authenticated;
select set_config('request.jwt.claims','{"email":"n@x.it"}',false);
insert into workflows (titolo, descrizione, piano, frequenza, ora) values ('10 reel al giorno', 'ogni giorno 10 reel per Meta Ads',
  '{"parti":[{"titolo":"Idee reel","categoria":"ricerca","prompt":"Scrivi 10 idee. Fatto quando: elenco.","dipende_da":[]},
             {"titolo":"Bozze reel","categoria":"design","prompt":"Prepara 10 bozze. Solo bozze.","dipende_da":[0]}],
    "persone":[{"titolo":"Approva e pubblica su Meta Ads","tipo":"pubblicazione","motivo":"Pubblicare costa e va fatto da una persona."}]}', 'giorno', 0);
do $$ begin
  begin insert into workflows (user_id, titolo, descrizione, piano, frequenza) values ('menotti', 'a nome di altri', 'x', '{}', 'giorno'); raise exception 'FAIL impersonazione';
  exception when insufficient_privilege or check_violation then null; end;
  begin update workflows set piano = '{}'; raise exception 'FAIL riscrittura piano';
  exception when insufficient_privilege then null; end;
  begin insert into workflows (titolo, descrizione, piano, frequenza) values ('x', 'x', '{}', 'settimana'); raise exception 'FAIL settimana senza giorno';
  exception when check_violation then null; end;
  begin perform 1 from workflow_esecuzioni; raise exception 'FAIL esecuzioni leggibili';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
-- due PC chiamano nello stesso giorno: i task si creano una volta sola
do $$ declare a int; b int; begin
  a := bridge_workflow_dovuti('tok1');
  b := bridge_workflow_dovuti('tok2');
  assert a = 1 and b = 0, 'una sola esecuzione al giorno';
  assert bridge_workflow_dovuti('tok1') = 0, 'non si ripete';
end $$;
reset role;
do $$ declare t1 bigint; t2 bigint; begin
  select id into t1 from tasks where titolo like 'Idee reel · %';
  select id into t2 from tasks where titolo like 'Bozze reel · %';
  assert (select stato from tasks where id = t1) = 'ready' and (select assigned_agent_id from tasks where id = t1) = 'wf-agente', 'primo task pronto, assegnato';
  assert (select stato from tasks where id = t2) = 'planned' and (select depends_on from tasks where id = t2) = array[t1], 'secondo aspetta il primo';
  assert (select next_step from tasks where id = t1) = 'Sblocca: #' || t2, 'sblocca';
  assert (select count(*) from approvals where action like 'Approva e pubblica su Meta Ads%' and action_type = 'pubblicazione' and status = 'richiesta') = 1, 'da approvare';
  assert (select count(*) from tasks where titolo ilike '%pubblica%') = 0, 'nessun task di pubblicazione agli agenti';
  -- in pausa: nessuna esecuzione
  update workflows set ultimo_giorno = current_date - 1, attivo = false;
  assert bridge_workflow_dovuti('tok1') = 0, 'in pausa';
end $$;
