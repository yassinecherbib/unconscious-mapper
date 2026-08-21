alter table public.profiles
  add column if not exists ai_processing_consent_at timestamptz,
  add column if not exists ai_processing_consent_version text;

create or replace function public.store_entry_analysis_failure(
  p_user_id uuid,
  p_entry_id uuid,
  p_failure jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stored boolean := false;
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
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_analysis) <> 'object'
     or p_analysis ? 'error'
     or not (p_analysis ? 'jungian_summary') then
    raise exception 'invalid successful analysis payload' using errcode = '22023';
  end if;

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
security definer
set search_path = ''
as $$
declare
  v_updated boolean := false;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_risk) <> 'object' then
    raise exception 'invalid integration risk payload' using errcode = '22023';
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

with successful_entry_stats as (
  select
    p.id,
    count(e.id)::integer as successful_count,
    min(e.created_at) as first_success_at
  from public.profiles as p
  left join public.entries as e
    on e.user_id = p.id
   and e.analysis is not null
   and jsonb_typeof(e.analysis) = 'object'
   and not (e.analysis ? 'error')
   and e.analysis ? 'jungian_summary'
  group by p.id
)
update public.profiles as p
set entry_count = stats.successful_count,
    first_entry_at = stats.first_success_at
from successful_entry_stats as stats
where p.id = stats.id;
