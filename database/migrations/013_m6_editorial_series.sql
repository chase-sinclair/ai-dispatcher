begin;

alter table dispatcher.drafts drop constraint drafts_series_check,
  add constraint drafts_series_check check (series in ('general','weekend','rumors','battle_labs'));
alter table dispatcher.series_schedules drop constraint series_schedules_series_check,
  add constraint series_schedules_series_check check (series in ('general','weekend','rumors','battle_labs'));
alter table dispatcher.workflow_runs drop constraint workflow_runs_series_check,
  add constraint workflow_runs_series_check check (series in ('general','weekend','rumors','battle_labs'));

insert into dispatcher.runtime_config(key, value, description) values
  ('schedule_weekend_enabled', 'false', 'Weekend AI News unattended schedule'),
  ('schedule_rumors_enabled', 'false', 'AI Rumors unattended schedule'),
  ('grok_incremental_enabled', 'true', 'Reuse an eligible overlapping discovery run with the same research focus'),
  ('editorial_manual_published_versions', '[]', 'Externally verified versions published manually after dry-run, as objects with draft_id and version')
on conflict (key) do nothing;

update dispatcher.runtime_config set value = 'false'::jsonb
where key in ('scheduling_enabled','schedule_general_enabled','schedule_battle_labs_enabled',
              'schedule_weekend_enabled','schedule_rumors_enabled','official_background_research_enabled');

alter policy dispatcher_runtime_config_write on dispatcher.runtime_config
  using (key in ('scheduling_enabled','schedule_general_enabled','schedule_battle_labs_enabled',
                 'schedule_weekend_enabled','schedule_rumors_enabled','grok_research_enabled','budget_warn_last_sent_date'))
  with check (key in ('scheduling_enabled','schedule_general_enabled','schedule_battle_labs_enabled',
                      'schedule_weekend_enabled','schedule_rumors_enabled','grok_research_enabled','budget_warn_last_sent_date'));

-- Rebase weekly slots without triggering catch-up from the former cadence.
with cadence(series, weekday, day_offset, local_time) as (values
  ('weekend','MONDAY',0,'08:30'), ('general','WEDNESDAY',2,'08:30'),
  ('rumors','THURSDAY',3,'08:30'), ('battle_labs','FRIDAY',4,'09:00')
), slots as (
  select cadence.*, date_trunc('week', now() at time zone 'America/New_York')
    + make_interval(days => day_offset) + local_time::interval as local_due
  from cadence
)
insert into dispatcher.series_schedules(series, timezone, cadence_config, next_due_at, enabled)
select series, 'America/New_York', jsonb_build_object('day_of_week', weekday, 'local_time', local_time),
  (case when local_due > now() at time zone 'America/New_York' then local_due else local_due + interval '7 days' end)
    at time zone 'America/New_York', false
from slots
on conflict (series) do update set timezone = excluded.timezone, cadence_config = excluded.cadence_config,
  next_due_at = excluded.next_due_at, enabled = false, in_progress_until = null;

-- Share evidence integrity checks while keeping speculation out of the confirmed-news and X API paths.
create function dispatcher.editorial_event_evidence_current(p_event_id bigint, p_version integer, p_series text)
returns boolean language sql stable security invoker
set search_path = dispatcher, pg_catalog as $$
  select exists (
    select from dispatcher.news_events ne
    where ne.id = p_event_id and ne.version = p_version
      and not ne.is_fixture
      and case when p_series = 'rumors' then ne.verification_status = 'attributed_anecdote'
          and ne.verification_metadata ->> 'review' = 'operator_rumor_review'
        else ne.verification_status in ('confirmed','credible_report') end
      and ne.rights_status in ('permitted_primary','licensed_reuse')
      and ne.evidence_rights_tier in ('public_factual_primary','public_factual_secondary')
      and case when jsonb_typeof(ne.claims) = 'array' then jsonb_array_length(ne.claims) > 0 else false end
      and not exists (
        select from jsonb_array_elements(ne.claims) claim
        where nullif(claim ->> 'id','') is null or nullif(claim ->> 'text','') is null
          or case when jsonb_typeof(claim -> 'evidence_ids') = 'array'
               then jsonb_array_length(claim -> 'evidence_ids') = 0 else true end
          or exists (
            select from jsonb_array_elements_text(claim -> 'evidence_ids') ref
            where not exists (
              select from dispatcher.evidence ev
              where ev.event_id = ne.id and ev.event_version = ne.version
                and ev.evidence_ref = ref and ev.supported_claim_ids ? (claim ->> 'id')
                and ev.published_at is not null and ev.verified_at is not null
                and ev.retention_until > now() and not ev.is_fixture
                and ev.authorized_source_ref ~ '^https://[^/@]+/'
                and lower(ev.authorized_source_ref) !~ '^https://([^/]+\.)?(x\.com|twitter\.com|t\.co)/'
                and ev.rights_class in ('permitted_primary','licensed_reuse')
                and (p_series = 'rumors' or not exists (
                  select from dispatcher.source_items si
                  where si.canonical_url = ev.authorized_source_ref
                    and (si.status in ('INSUFFICIENT_EVIDENCE','INVALID_MAPPING','UNASSESSED')
                         or length(coalesce(si.summary_excerpt, '')) < 100)
                ))
            )
          )
      )
  );
$$;

create or replace function dispatcher.event_evidence_current(p_event_id bigint, p_version integer)
returns boolean language sql stable security invoker
set search_path = dispatcher, pg_catalog as $$
  select dispatcher.editorial_event_evidence_current(p_event_id, p_version, 'general');
$$;
revoke all on function dispatcher.editorial_event_evidence_current(bigint, integer, text) from public;
grant execute on function dispatcher.editorial_event_evidence_current(bigint, integer, text) to dispatcher_app;

commit;
