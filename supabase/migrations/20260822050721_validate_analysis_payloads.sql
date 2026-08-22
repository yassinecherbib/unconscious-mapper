-- VULN-02: Validate analysis JSONB payloads inside the database.
--
-- These RPCs are granted to `authenticated`, so any logged-in user can call them
-- directly with PostgREST, bypassing the FastAPI/Pydantic layer entirely. Before
-- this migration they accepted near-arbitrary JSON of unbounded size and shape,
-- allowing users to store oversized or hostile payloads into entries.analysis
-- (stored garbage, self-XSS fodder, prompt-injection material) and to corrupt
-- derived state.
--
-- The checks below mirror backend/app/models.py (AnalysisResult, AnalysisFailure,
-- IntegrationRiskResult) so that legitimate writes from the API continue to pass
-- while direct tampering is rejected with 22023. If a field is added to those
-- models, update both sides together.

create or replace function public.store_entry_analysis_failure(
  p_user_id uuid,
  p_entry_id uuid,
  p_failure jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stored boolean := false;
  v_key text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_failure) <> 'object'
     or not (p_failure ? 'error')
     or not (p_failure ? 'retryable')
     or not (p_failure ? 'message') then
    raise exception 'invalid analysis failure payload' using errcode = '22023';
  end if;

  for v_key in select jsonb_object_keys(p_failure)
  loop
    if v_key not in ('error', 'retryable', 'message') then
      raise exception 'unexpected failure field: %', v_key using errcode = '22023';
    end if;
  end loop;

  if p_failure->>'error' not in (
       'analysis_timeout', 'rate_limited', 'provider_unavailable',
       'invalid_output', 'analysis_failed'
     )
     or jsonb_typeof(p_failure->'retryable') <> 'boolean'
     or jsonb_typeof(p_failure->'message') <> 'string'
     or length(p_failure->>'message') not between 1 and 240 then
    raise exception 'invalid analysis failure payload' using errcode = '22023';
  end if;

  update public.entries as e
  set analysis = p_failure
  where e.id = p_entry_id
    and e.user_id = p_user_id
    and (e.analysis is null or e.analysis ? 'error')
  returning true into v_stored;

  return coalesce(v_stored, false);
end;
$$;

create or replace function public.finalize_entry_analysis(
  p_user_id uuid,
  p_entry_id uuid,
  p_analysis jsonb
)
returns table(finalized boolean, entry_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_finalized boolean := false;
  v_entry_count integer := 0;
  v_key text;
  v_item jsonb;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_analysis) <> 'object'
     or p_analysis ? 'error'
     or not (p_analysis ? 'jungian_summary') then
    raise exception 'invalid successful analysis payload' using errcode = '22023';
  end if;

  -- Top-level key allowlist (mirrors AnalysisResult).
  for v_key in select jsonb_object_keys(p_analysis)
  loop
    if v_key not in (
      'symbols', 'archetypes', 'emotions', 'themes', 'compensation_axis',
      'ego_strength_signal', 'lysis_assessment', 'jungian_summary',
      'connections_to_previous', 'symbol_archetype_attributions'
    ) then
      raise exception 'unexpected analysis field: %', v_key using errcode = '22023';
    end if;
  end loop;

  -- jungian_summary: required string, 1..1500 chars.
  if jsonb_typeof(p_analysis->'jungian_summary') <> 'string'
     or length(p_analysis->>'jungian_summary') not between 1 and 1500 then
    raise exception 'invalid jungian_summary' using errcode = '22023';
  end if;

  -- symbols: required array of 0..8 well-formed symbol objects.  The backend
  -- AnalysisResult model permits an empty list when the material is thin.
  if jsonb_typeof(p_analysis->'symbols') <> 'array'
     or jsonb_array_length(p_analysis->'symbols') > 8 then
    raise exception 'invalid symbols array' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_analysis->'symbols')
  loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item->'name') <> 'string'
       or length(v_item->>'name') not between 1 and 100
       or jsonb_typeof(v_item->'category') <> 'string'
       or length(v_item->>'category') not between 1 and 40
       or jsonb_typeof(v_item->'significance') <> 'string'
       or length(v_item->>'significance') not between 1 and 500 then
      raise exception 'invalid symbol entry' using errcode = '22023';
    end if;
  end loop;

  -- archetypes: array of at most 3.
  if jsonb_typeof(p_analysis->'archetypes') <> 'array'
     or jsonb_array_length(p_analysis->'archetypes') > 3 then
    raise exception 'invalid archetypes array' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_analysis->'archetypes')
  loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item->'name') <> 'string'
       or length(v_item->>'name') not between 1 and 80
       or jsonb_typeof(v_item->'confidence') <> 'number'
       or (v_item->>'confidence')::double precision not between 0 and 1
       or jsonb_typeof(v_item->'evidence') <> 'string'
       or length(v_item->>'evidence') not between 1 and 500 then
      raise exception 'invalid archetype entry' using errcode = '22023';
    end if;
    if coalesce(jsonb_typeof(v_item->'projection_status'), 'absent') not in ('absent', 'null', 'string')
       or (
         jsonb_typeof(v_item->'projection_status') = 'string'
         and v_item->>'projection_status' not in ('projected', 'integrating', 'ambiguous')
       ) then
      raise exception 'invalid archetype projection_status' using errcode = '22023';
    end if;
  end loop;

  -- emotions: array of at most 4.
  if jsonb_typeof(p_analysis->'emotions') <> 'array'
     or jsonb_array_length(p_analysis->'emotions') > 4 then
    raise exception 'invalid emotions array' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_analysis->'emotions')
  loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item->'name') <> 'string'
       or length(v_item->>'name') not between 1 and 80
       or jsonb_typeof(v_item->'valence') <> 'number'
       or (v_item->>'valence')::double precision not between -1 and 1
       or jsonb_typeof(v_item->'intensity') <> 'number'
       or (v_item->>'intensity')::double precision not between 0 and 1 then
      raise exception 'invalid emotion entry' using errcode = '22023';
    end if;
  end loop;

  -- themes: array of at most 5 short strings.
  if jsonb_typeof(p_analysis->'themes') <> 'array'
     or jsonb_array_length(p_analysis->'themes') > 5 then
    raise exception 'invalid themes array' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_analysis->'themes')
  loop
    if jsonb_typeof(v_item) <> 'string'
       or length(v_item #>> '{}') not between 1 and 200 then
      raise exception 'invalid theme entry' using errcode = '22023';
    end if;
  end loop;

  -- connections_to_previous: array of at most 5 UUID strings.
  if jsonb_typeof(p_analysis->'connections_to_previous') <> 'array'
     or jsonb_array_length(p_analysis->'connections_to_previous') > 5 then
    raise exception 'invalid connections_to_previous array' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_analysis->'connections_to_previous')
  loop
    if jsonb_typeof(v_item) <> 'string'
       or v_item #>> '{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'invalid connection reference' using errcode = '22023';
    end if;
  end loop;

  -- Optional scalars.
  if coalesce(jsonb_typeof(p_analysis->'compensation_axis'), 'absent') not in ('absent', 'null', 'string')
     or (
       jsonb_typeof(p_analysis->'compensation_axis') = 'string'
       and length(p_analysis->>'compensation_axis') > 800
     ) then
    raise exception 'invalid compensation_axis' using errcode = '22023';
  end if;

  if coalesce(jsonb_typeof(p_analysis->'ego_strength_signal'), 'absent') not in ('absent', 'null', 'number')
     or (
       jsonb_typeof(p_analysis->'ego_strength_signal') = 'number'
       and (p_analysis->>'ego_strength_signal')::double precision not between 1 and 6
     ) then
    raise exception 'invalid ego_strength_signal' using errcode = '22023';
  end if;

  if coalesce(jsonb_typeof(p_analysis->'lysis_assessment'), 'absent') not in ('absent', 'null', 'string')
     or (
       jsonb_typeof(p_analysis->'lysis_assessment') = 'string'
       and p_analysis->>'lysis_assessment' not in ('resolved', 'unresolved', 'ambiguous')
     ) then
    raise exception 'invalid lysis_assessment' using errcode = '22023';
  end if;

  -- symbol_archetype_attributions: optional array of at most 8.
  if coalesce(jsonb_typeof(p_analysis->'symbol_archetype_attributions'), 'absent') not in ('absent', 'null', 'array') then
    raise exception 'invalid symbol_archetype_attributions type' using errcode = '22023';
  end if;
  if jsonb_typeof(p_analysis->'symbol_archetype_attributions') = 'array'
     and jsonb_array_length(p_analysis->'symbol_archetype_attributions') > 8 then
    raise exception 'invalid symbol_archetype_attributions length' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(
      case jsonb_typeof(p_analysis->'symbol_archetype_attributions')
        when 'array' then p_analysis->'symbol_archetype_attributions'
        else '[]'::jsonb
      end
    )
  loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item->'symbol') <> 'string'
       or length(v_item->>'symbol') not between 1 and 100
       or jsonb_typeof(v_item->'archetype') <> 'string'
       or length(v_item->>'archetype') not between 1 and 80
       or jsonb_typeof(v_item->'confidence') <> 'number'
       or (v_item->>'confidence')::double precision not between 0 and 1
       or jsonb_typeof(v_item->'evidence') <> 'string'
       or length(v_item->>'evidence') not between 1 and 500 then
      raise exception 'invalid attribution entry' using errcode = '22023';
    end if;
  end loop;

  update public.entries as e
  set analysis = p_analysis
  where e.id = p_entry_id
    and e.user_id = p_user_id
    and (e.analysis is null or e.analysis ? 'error')
  returning true into v_finalized;

  if coalesce(v_finalized, false) then
    update public.profiles as p
    set entry_count = p.entry_count + 1,
        first_entry_at = coalesce(p.first_entry_at, now())
    where p.id = p_user_id
    returning p.entry_count into v_entry_count;
  else
    select p.entry_count
      into v_entry_count
    from public.profiles as p
    where p.id = p_user_id;
  end if;

  return query
  select coalesce(v_finalized, false), coalesce(v_entry_count, 0);
end;
$$;

create or replace function public.attach_entry_integration_risk(
  p_user_id uuid,
  p_entry_id uuid,
  p_risk jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_updated boolean := false;
  v_flag jsonb;
  v_flag_name text;
  v_key text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_risk) <> 'object' then
    raise exception 'invalid integration risk payload' using errcode = '22023';
  end if;

  for v_key in select jsonb_object_keys(p_risk)
  loop
    if v_key not in (
      'spiritual_inflation', 'ego_dissolution_without_regrounding',
      'shadow_bypassing', 'premature_closure',
      'integration_guidance', 'overall_risk_level'
    ) then
      raise exception 'unexpected risk field: %', v_key using errcode = '22023';
    end if;
  end loop;

  foreach v_flag_name in array array[
    'spiritual_inflation',
    'ego_dissolution_without_regrounding',
    'shadow_bypassing',
    'premature_closure'
  ]
  loop
    v_flag := p_risk -> v_flag_name;
    if jsonb_typeof(v_flag) <> 'object' then
      raise exception 'missing or invalid risk flag: %', v_flag_name using errcode = '22023';
    end if;

    for v_key in select jsonb_object_keys(v_flag)
    loop
      if v_key not in ('present', 'severity', 'form', 'evidence') then
        raise exception 'unexpected field in %: %', v_flag_name, v_key using errcode = '22023';
      end if;
    end loop;

    if jsonb_typeof(v_flag->'present') <> 'boolean' then
      raise exception 'invalid present flag in %', v_flag_name using errcode = '22023';
    end if;

    if coalesce(jsonb_typeof(v_flag->'severity'), 'absent') not in ('absent', 'null', 'string')
       or (jsonb_typeof(v_flag->'severity') = 'string' and length(v_flag->>'severity') > 40)
       or coalesce(jsonb_typeof(v_flag->'form'), 'absent') not in ('absent', 'null', 'string')
       or (jsonb_typeof(v_flag->'form') = 'string' and length(v_flag->>'form') > 40)
       or coalesce(jsonb_typeof(v_flag->'evidence'), 'absent') not in ('absent', 'null', 'string')
       or (jsonb_typeof(v_flag->'evidence') = 'string' and length(v_flag->>'evidence') > 500) then
      raise exception 'invalid flag detail in %', v_flag_name using errcode = '22023';
    end if;
  end loop;

  if jsonb_typeof(p_risk->'overall_risk_level') <> 'string'
     or p_risk->>'overall_risk_level' not in ('none', 'low', 'moderate', 'high') then
    raise exception 'invalid overall_risk_level' using errcode = '22023';
  end if;

  if jsonb_typeof(p_risk->'integration_guidance') <> 'string'
     or length(p_risk->>'integration_guidance') > 4000 then
    raise exception 'invalid integration_guidance' using errcode = '22023';
  end if;

  update public.entries as e
  set analysis = e.analysis || jsonb_build_object('integration_risk', p_risk)
  where e.id = p_entry_id
    and e.user_id = p_user_id
    and e.analysis is not null
    and not (e.analysis ? 'error')
  returning true into v_updated;

  return coalesce(v_updated, false);
end;
$$;

revoke all on function public.store_entry_analysis_failure(uuid, uuid, jsonb) from public, anon;
revoke all on function public.finalize_entry_analysis(uuid, uuid, jsonb) from public, anon;
revoke all on function public.attach_entry_integration_risk(uuid, uuid, jsonb) from public, anon;
grant execute on function public.store_entry_analysis_failure(uuid, uuid, jsonb) to authenticated;
grant execute on function public.finalize_entry_analysis(uuid, uuid, jsonb) to authenticated;
grant execute on function public.attach_entry_integration_risk(uuid, uuid, jsonb) to authenticated;
