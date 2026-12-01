begin;
insert into users(id, nome, email) values
  ('qa-owner', 'Proprietario', 'qa-owner@example.test'),
  ('qa-other', 'Altro socio', 'qa-other@example.test');
insert into devices(user_id, nome, token_hash)
select u, n, encode(sha256(convert_to(t, 'UTF8')), 'hex') from (values
  ('qa-owner', 'QA PC', 'qa-pc-owner'), ('qa-other', 'QA altro PC', 'qa-pc-other'),
  ('qa-owner', 'QA secondo PC', 'qa-pc-secondo')) as x(u,n,t);
select bridge_agent_register('qa-pc-owner', 'qa-agent', 'QA agente', 'claude-code');
select bridge_agent_state('qa-pc-owner', 'qa-agent', 'idle', null, null, '{"five_hour":{"pct":17}}');
insert into tasks(titolo,responsabile,created_by,stato,assigned_agent_id)
  values ('QA comando', 'qa-owner', 'qa-other','ready', 'qa-agent'),
         ('QA arresto', 'qa-owner', 'qa-owner','ready', 'qa-agent');
select set_config('qa.comando', id::text, true) from tasks where titolo = 'QA comando';
select set_config('qa.arresto', id::text, true) from tasks where titolo = 'QA arresto';
set local role anon;
do $$
declare t bigint := current_setting('qa.comando')::bigint;
begin
  perform bridge_claim_task('qa-pc-owner','qa-agent',t);
  assert bridge_richiedi_comandi('qa-pc-owner','qa-agent',t,
    '[{"comando":"npm install three","giudizio":"DUBBIO: installa da un registro"},
      {"comando":"npm install foo; git push","giudizio":"DUBBIO"}]', '/lavori/task') = 1;
end $$;
reset role;
do $$
begin
  assert exists (select from notifications where user_id='qa-owner' and kind='approval_requested');
  assert not exists (select from notifications where user_id='qa-other' and kind='approval_requested');
  assert (select stato from tasks where titolo='QA comando') = 'needs_approval';
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"email":"qa-other@example.test"}', true);
do $$
begin
  assert not exists (select from approvals where agent_id='qa-agent');
  update approvals set status='approvata', decided_by='qa-other' where agent_id='qa-agent';
  assert not found;
  assert not guardian_ferma_task(current_setting('qa.arresto')::bigint);
end $$;
select set_config('request.jwt.claims', '{"email":"qa-owner@example.test"}', true);
do $$
begin
  assert exists (select from guardian_utilizzo_pc where agent_id='qa-agent' and usage->'five_hour'->>'pct'='17');
  begin
    update approvals set description='npm install altro', status='approvata', decided_by='qa-owner' where agent_id='qa-agent';
    raise exception 'Il comando approvato è modificabile';
  exception when insufficient_privilege then null;
  end;
  update approvals set status='approvata', decided_by='qa-owner' where agent_id='qa-agent';
  assert found;
end $$;
reset role;

set local role anon;
do $$
declare t bigint := current_setting('qa.comando')::bigint;
begin
  perform bridge_claim_task('qa-pc-owner','qa-agent',t);
  assert bridge_prendi_comandi('qa-pc-secondo','qa-agent',t) = '{}'::text[];
  assert bridge_prendi_comandi('qa-pc-owner','qa-agent',t) = array['npm install three'];
  assert bridge_prendi_comandi('qa-pc-owner','qa-agent',t) = '{}'::text[];
  assert bridge_termina_esecuzione('qa-pc-owner','qa-agent',t,'completed','Completato','Passo','{}');
  perform bridge_claim_task('qa-pc-owner','qa-agent',current_setting('qa.arresto')::bigint);
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"qa-owner@example.test"}', true);
do $$
begin
  assert guardian_ferma_task(current_setting('qa.arresto')::bigint);
end $$;
reset role;
set local role anon;
do $$
declare t bigint := current_setting('qa.arresto')::bigint;
begin
  assert (bridge_stato_esecuzione('qa-pc-owner','qa-agent',t)->>'stato') = 'cancelled';
  assert not bridge_termina_esecuzione('qa-pc-owner','qa-agent',t,'completed','Troppo tardi','Passo','{}');
end $$;
reset role;
rollback;
select 'CHECK 009 OK';
