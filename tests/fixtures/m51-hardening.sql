-- Synthetic acceptance checks. Execute only against an isolated database.
begin;
insert into dispatcher.runtime_config(key,value) values
 ('environment','"development"'), ('dry_run','true'), ('publishing_enabled','false'),
 ('publish_mode','"dry_run"'), ('x_account_handle','"@fixture"'),
 ('x_expected_user_id','"123456"'), ('monthly_budget_usd','1')
on conflict(key) do update set value=excluded.value;

set local role dispatcher_n8n;
do $$
declare
  first_id bigint;
  denied record;
  changed integer;
begin
  if current_user <> 'dispatcher_n8n' or exists (
    select from pg_roles where rolname=current_user and (rolsuper or rolbypassrls)
  ) then raise exception 'fixture runtime role is privileged'; end if;
  update dispatcher.runtime_config set value='true' where key='publishing_enabled';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'runtime could flip a publishing kill switch'; end if;
  select reservation_id into first_id from dispatcher.reserve_provider_budget('xai','fixture',null,0.6,5);
  if first_id is null then raise exception 'first reservation denied'; end if;
  select * into denied from dispatcher.reserve_provider_budget('gemini','fixture',null,0.6,5);
  if denied.allowed or denied.reason <> 'total_monthly_budget_exceeded' then
    raise exception 'aggregate budget did not count sibling provider';
  end if;
  perform dispatcher.reconcile_provider_budget(first_id,0,'RELEASED');
  insert into dispatcher.workflow_runs(workflow_name,environment,status)
    values ('m51-billing-fixture','development','RUNNING') returning id into first_id;
  insert into dispatcher.grok_attempts(run_id,stage) values(first_id,'a');
  select * into denied from dispatcher.reserve_provider_budget('xai','fixture',null,0.2,5);
  if denied.allowed or denied.reason <> 'unresolved_xai_billing' then
    raise exception 'unresolved billing did not hold further xAI spending';
  end if;
  perform dispatcher.expire_stale_records(24);
  perform dispatcher.recover_stale_runtime_state(30);
  if exists (select from dispatcher.claim_intended_publish_job('development','@fixture',false,300,987654321)) then
    raise exception 'incorrect intended job was claimed';
  end if;
end $$;
reset role;

do $$
declare
  eid bigint;
  did bigint;
  dvid bigint;
  aid bigint;
  jid bigint;
  rid bigint;
  h text := repeat('f',64);
  payload jsonb := '{"mode":"single_long","text":"Synthetic unpublished post."}';
begin
  insert into dispatcher.news_events(event_key,company,category,headline,original_summary,occurred_at,verification_status,claims)
  values ('fixture-current-evidence','Ecosystem','research','fixture','fixture',now(),'confirmed',
    '[{"id":"claim","text":"Synthetic claim","evidence_ids":["proof"]}]') returning id into eid;
  insert into dispatcher.evidence(event_id,evidence_ref,authorized_source_ref,source_type,published_at,verified_at,
    supported_claim_ids,rights_class,retention_until)
  values (eid,'proof','https://example.org/report','rss',now(),now(),'["claim"]','permitted_primary',now()+interval '1 day');
  if not dispatcher.event_evidence_current(eid,1) then raise exception 'valid evidence rejected'; end if;
  update dispatcher.evidence set supported_claim_ids='[]' where event_id=eid;
  if dispatcher.event_evidence_current(eid,1) then raise exception 'wrong claim/evidence association'; end if;
  update dispatcher.evidence set supported_claim_ids='["claim"]' where event_id=eid;
  insert into dispatcher.drafts(series,window_start,window_end,current_version,status,created_at)
    values ('general',now()-interval '1 hour',now(),1,'APPROVED',clock_timestamp()) returning id into did;
  insert into dispatcher.draft_versions(draft_id,version,text,payload,payload_hash,included_events,claim_map,qa_passed,model_id,prompt_version)
    values(did,1,payload->>'text',payload,h,'[{"event_id":"fixture-current-evidence","version":1}]',
      '[{"bullet":1,"claim_ids":["claim"],"evidence_ids":["proof"]}]',true,'fixture','fixture')
    returning id into dvid;
  insert into dispatcher.approvals(draft_id,draft_version_id,version,payload_hash,approver_id,chat_id,action_nonce,
    decision,destination_account,publish_mode,expires_at)
    values(did,dvid,1,h,1,1,'fixture-nonce','APPROVED','@fixture','single_long',now()+interval '5 min') returning id into aid;
  insert into dispatcher.publish_jobs(draft_id,draft_version_id,approval_id,environment,account_id,mode,payload,payload_hash,idempotency_key)
    values(did,dvid,aid,'development','@fixture','single_long',payload,h,'fixture-job') returning id into jid;
  select reservation_id into rid from dispatcher.reserve_provider_budget('x','04 - Safe Publisher',null,0.02,5);
  update dispatcher.runtime_config set value=to_jsonb(jid) where key='m51_supervised_job_id';
  if exists(select from dispatcher.claim_intended_publish_job('development','@fixture',true,300,jid)) then
    raise exception 'dry-run switch allowed a live claim';
  end if;
  update dispatcher.runtime_config set value=case key when 'dry_run' then 'false'::jsonb
    when 'publish_mode' then '"single_long"'::jsonb else 'true'::jsonb end
  where key in ('dry_run','publish_mode','publishing_enabled');
  if not exists(select from dispatcher.claim_intended_publish_job('development','@fixture',true,300,jid)) then
    raise exception 'approved synthetic job could not be claimed';
  end if;
  update dispatcher.news_events set version=2 where id=eid;
  if exists(select from dispatcher.clear_supervised_x_write(jid,h,'123456','@fixture',rid)) then
    raise exception 'stale evidence version authorized a send';
  end if;
  update dispatcher.news_events set version=1 where id=eid;
  if exists(select from dispatcher.clear_supervised_x_write(jid,h,'999999','@fixture',rid)) then
    raise exception 'wrong account authorized a send';
  end if;
  if not exists(select from dispatcher.clear_supervised_x_write(jid,h,'123456','@fixture',rid) where payload_text=payload->>'text') then
    raise exception 'valid synthetic job could not clear the last gate';
  end if;
  if exists(select from dispatcher.clear_supervised_x_write(jid,h,'123456','@fixture',rid)) then
    raise exception 'duplicate write was authorized';
  end if;
end $$;
rollback;
