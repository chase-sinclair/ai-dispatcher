-- ============================================================================
-- The AI Dispatcher — Migration 002: Qualify column references in approve_draft_version
-- Fixes PL/pgSQL OUT parameter `draft_id` shadowing `telegram_action_tokens.draft_id`.
-- ============================================================================

create or replace function dispatcher.approve_draft_version(
  p_action_nonce text,
  p_approver_id bigint,
  p_chat_id bigint,
  p_destination_account text,
  p_publish_mode text,
  p_approval_ttl_hours integer default 24
)
returns table (
  approval_id bigint,
  job_id bigint,
  draft_id bigint,
  draft_version_id bigint,
  version integer,
  payload_hash text,
  mode text
)
language plpgsql
security invoker
set search_path = dispatcher, pg_catalog
as $$
#variable_conflict use_column
declare
  v_token dispatcher.telegram_action_tokens%rowtype;
  v_draft dispatcher.drafts%rowtype;
  v_version dispatcher.draft_versions%rowtype;
  v_approval_id bigint;
  v_job_id bigint;
  v_expires_at timestamptz;
begin
  select t.* into v_token
  from dispatcher.telegram_action_tokens as t
  where t.action_nonce = p_action_nonce
  for update;

  if not found then
    raise exception 'Invalid approval token' using errcode = 'invalid_parameter_value';
  end if;

  if v_token.action_type <> 'approve' then
    raise exception 'Token % is not an approval token', p_action_nonce using errcode = 'check_violation';
  end if;

  if v_token.consumed_at is not null then
    raise exception 'Approval token already consumed' using errcode = 'unique_violation';
  end if;

  if v_token.expires_at <= now() then
    raise exception 'Approval token expired' using errcode = 'check_violation';
  end if;

  if v_token.chat_id <> p_chat_id then
    raise exception 'Chat ID mismatch for approval token' using errcode = 'insufficient_privilege';
  end if;

  select d.* into v_draft
  from dispatcher.drafts as d
  where d.id = v_token.draft_id
  for update;

  if v_draft.status not in ('AWAITING_REVIEW', 'QA_PASSED') then
    raise exception 'Draft % cannot be approved from status %', v_draft.id, v_draft.status
      using errcode = 'check_violation';
  end if;

  select dv.* into v_version
  from dispatcher.draft_versions as dv
  where dv.id = v_token.draft_version_id;

  if v_draft.current_version <> v_version.version then
    raise exception 'Stale approval rejected: draft % is now at v%, token was for v%',
      v_draft.id, v_draft.current_version, v_version.version
      using errcode = 'check_violation';
  end if;

  if not v_version.qa_passed then
    raise exception 'Cannot approve draft version %: QA did not pass', v_version.id
      using errcode = 'check_violation';
  end if;

  if v_version.payload_hash <> v_token.expected_payload_hash then
    raise exception 'Payload hash mismatch for draft version %', v_version.id
      using errcode = 'data_exception';
  end if;

  if p_publish_mode <> 'dry_run' and (v_draft.is_fixture or v_version.is_fixture) then
    raise exception 'Fixture gate blocked non-dry-run publish mode % for fixture draft %',
      p_publish_mode, v_draft.id
      using errcode = 'insufficient_privilege';
  end if;

  update dispatcher.telegram_action_tokens as t
  set consumed_at = now()
  where t.draft_id = v_draft.id
    and t.consumed_at is null;

  v_expires_at := now() + make_interval(hours => greatest(p_approval_ttl_hours, 1));

  insert into dispatcher.approvals (
    draft_id, draft_version_id, version, payload_hash,
    approver_id, chat_id, action_nonce, decision,
    destination_account, publish_mode, expires_at
  ) values (
    v_draft.id, v_version.id, v_version.version, v_version.payload_hash,
    p_approver_id, p_chat_id, p_action_nonce, 'APPROVED',
    p_destination_account, p_publish_mode, v_expires_at
  )
  returning id into v_approval_id;

  insert into dispatcher.publish_jobs (
    draft_id, draft_version_id, approval_id, environment,
    account_id, mode, payload, payload_hash, idempotency_key, state
  ) values (
    v_draft.id, v_version.id, v_approval_id, v_draft.environment,
    p_destination_account, p_publish_mode, v_version.payload, v_version.payload_hash,
    format('%s:draft:%s:v%s:%s', v_draft.environment, v_draft.id, v_version.version, v_version.payload_hash),
    'QUEUED'
  )
  returning id into v_job_id;

  update dispatcher.drafts as d
  set status = 'APPROVED'
  where d.id = v_draft.id;

  return query
  select v_approval_id, v_job_id, v_draft.id, v_version.id, v_version.version, v_version.payload_hash, p_publish_mode;
end;
$$;
