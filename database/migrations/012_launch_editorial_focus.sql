begin;

insert into dispatcher.runtime_config (key, value, description)
values (
  'grok_pass_b_focus_areas',
  '[
    "The most consequential AI stories discussed on X in the window, across companies and categories",
    "Major model releases, product launches, consumer applications, and concrete capability improvements",
    "Funding, earnings, acquisitions, major partnerships, and competitive strategy",
    "Chips, compute availability, data centers, energy, and export controls",
    "Pricing, subscriptions, usage limits, rollout, and accessibility",
    "Independent benchmarks, head-to-head comparisons, and real-world evaluations",
    "Substantive community reactions, developer experiences, regressions, outages, and reliability issues",
    "Meaningful research breakthroughs and open-weight model or ecosystem innovation",
    "Industry controversies, leadership changes, lawsuits, regulation, and policy",
    "Emerging competitors, international AI labs, and promising startups with concrete developments"
  ]'::jsonb,
  'Pass B exploratory discovery focus areas across the AI industry'
)
on conflict (key) do update
set value = excluded.value, description = excluded.description;

commit;
