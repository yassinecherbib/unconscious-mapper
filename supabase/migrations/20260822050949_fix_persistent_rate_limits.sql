-- Follow-up for the deployed persistent limiter.
-- The original migration used the table name instead of its INSERT alias in
-- the ON CONFLICT expression, which PostgreSQL rejects at runtime.  Recreate
-- the function with the corrected alias and authoritative quotas.

create or replace function public.consume_rate_limit(
  p_user_id uuid,
  p_endpoint text,
  p_max_requests integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bucket timestamptz;
  v_count integer;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if (p_endpoint, p_max_requests, p_window_seconds) not in (
       ('entries', 5, 3600),
       ('chat', 30, 3600),
       ('amplify', 10, 3600)
     ) then
    raise exception 'invalid rate limit endpoint or quota' using errcode = '22023';
  end if;

  v_bucket := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds)
    * p_window_seconds
  );

  insert into public.rate_limit_buckets as b (user_id, endpoint, bucket_start, request_count)
  values (p_user_id, p_endpoint, v_bucket, 1)
  on conflict (user_id, endpoint, bucket_start)
  do update set request_count = b.request_count + 1
  returning request_count into v_count;

  if random() < 0.02 then
    delete from public.rate_limit_buckets
    where bucket_start < clock_timestamp() - make_interval(secs => p_window_seconds * 2);
  end if;

  return coalesce(v_count, 1) <= p_max_requests;
end;
$$;

revoke execute on function public.consume_rate_limit(uuid, text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(uuid, text, integer, integer) to authenticated;
