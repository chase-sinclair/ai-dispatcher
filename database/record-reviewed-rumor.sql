-- Operator intake for one attributable rumor, with no model calls. Bind $1 to reviewed JSON.
-- Record what a permitted source shows or reports and keep claims and summary in your own words.
with review as (
  select s.*, cfg.value #>> '{}' as environment,
    'rumor-' || encode(sha256(convert_to(s.url || '|' || s.topic, 'UTF8')), 'hex') as event_key
  from jsonb_to_record($1::jsonb) as s(
    url text, source_name text, source_title text, published_at timestamptz,
    company text, topic text, headline text, summary text, claims text[]
  )
  join dispatcher.runtime_config cfg on cfg.key = 'environment'
  where s.url ~ '^https://[a-zA-Z0-9.-]+/[^[:space:]#]+$'
    and lower(s.url) !~ '^https://([^/]+\.)?(x\.com|twitter\.com|t\.co)/'
    and s.published_at <= now() and s.published_at >= now() - interval '7 days'
    and s.topic ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and nullif(btrim(s.source_name), '') is not null
    and nullif(btrim(s.source_title), '') is not null
    and nullif(btrim(s.company), '') is not null
    and nullif(btrim(s.headline), '') is not null
    and nullif(btrim(s.summary), '') is not null
    and cardinality(s.claims) between 1 and 8
    and not exists (select from unnest(s.claims) claim where nullif(btrim(claim), '') is null)
), packet as (
  select r.*, jsonb_agg(jsonb_build_object('id', r.event_key || '-c' || c.number,
    'text', c.claim, 'evidence_ids', jsonb_build_array(r.event_key || '-source')) order by c.number) as mapped_claims,
    jsonb_agg(r.event_key || '-c' || c.number order by c.number) as claim_ids
  from review r cross join lateral unnest(r.claims) with ordinality as c(claim, number)
  group by r.url, r.source_name, r.source_title, r.published_at, r.company, r.topic,
    r.headline, r.summary, r.claims, r.environment, r.event_key
), inserted as (
  insert into dispatcher.news_events (
    event_key, environment, company, category, headline, original_summary, occurred_at,
    verification_status, claims, rights_status, discovery_provider, evidence_rights_tier,
    story_cluster_key, verification_metadata
  )
  select event_key, environment, company, 'rumor', headline, summary, published_at,
    'attributed_anecdote', mapped_claims, 'licensed_reuse', 'grok_social', 'public_factual_secondary',
    'rumor:' || topic, jsonb_build_object('review','operator_rumor_review','source_name',source_name)
  from packet on conflict (event_key) do nothing
  returning id, event_key, version
), evidence as (
  insert into dispatcher.evidence (
    evidence_ref, event_id, event_version, authorized_source_ref, source_type, published_at,
    verified_at, supported_claim_ids, rights_class, retention_until, discovery_provider,
    evidence_title, verification_notes
  )
  select p.event_key || '-source', i.id, i.version, p.url, 'web', p.published_at,
    now(), p.claim_ids, 'licensed_reuse', now() + interval '90 days', 'grok_social',
    p.source_title, 'Reviewed rumor attribution: ' || p.source_name
  from inserted i join packet p on p.event_key = i.event_key
  returning event_id
)
select i.id, i.event_key, i.version from inserted i join evidence e on e.event_id = i.id;
