-- Preserve explicit decision saves and keep baseline/preview rows out of the decision list.
alter table public.scenarios
  add column scenario_kind text not null default 'decision'
    check (scenario_kind in ('baseline', 'preview', 'decision')),
  add column saved_at timestamptz,
  add constraint scenarios_baseline_not_saved
    check (scenario_kind <> 'baseline' or saved_at is null);

-- Only the save timestamp is editable. Scenario kind stays fixed after insert.
grant update (saved_at) on public.scenarios to authenticated;
