-- VULN-03: Replace the in-memory rate limiter with a persistent, atomic one.
--
-- The previous limiter kept per-user request timestamps in a process-local dict:
--   * Render free-tier spin-downs/restarts silently reset every limit;
--   * check-then-append raced under concurrent requests (burst bypass);
--   * the dict grew without bound (one key per user ever seen).
--
-- This migration adds a fixed-window counter table plus a SECURITY DEFINER
-- consume_rate_limit() function. The upsert increment is atomic, so concurrent
-- requests serialize on the row and cannot exceed the cap. The backend calls
-- this RPC instead of tracking state locally. Counters survive restarts because
-- they live in Postgres.
--
-- rate_limit_buckets is RLS-enabled with no policies and all direct grants
-- revoked: only consume_rate_limit() can read/write it.

create table if not exists public.rate_limit_buckets (
  user_id uuid not null,
  endpoint text not null,
  bucket_start timestamptz not null,
  request_count integer not null default 0,
  primary key (user_id, endpoint, bucket_start)
);

alter table public.rate_limit_buckets enable row level security;

revoke all on public.rate_limit_buckets from anon, authenticated;

create index if not exists rate_limit_buckets_cleanup_idx
  on public.rate_limit_buckets (bucket_start);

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

  if p_max_requests is null or p_max_requests < 1
     or p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'invalid rate limit parameters' using errcode = '22023';
  end if;

  -- Keep the quota authoritative in the database.  Otherwise a caller could
  -- invoke the public RPC with a larger limit than the backend configuration.
  if (p_endpoint, p_max_requests, p_window_seconds) not in (
       ('entries', 5, 3600),
       ('chat', 30, 3600),
       ('amplify', 10, 3600)
     ) then
    raise exception 'invalid rate limit endpoint or quota' using errcode = '22023';
  end if;

  -- Fixed-window bucket: floor(epoch / window) * window.
  v_bucket := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds)
    * p_window_seconds
  );

  insert into public.rate_limit_buckets as b (user_id, endpoint, bucket_start, request_count)
  values (p_user_id, p_endpoint, v_bucket, 1)
  on conflict (user_id, endpoint, bucket_start)
  do update set request_count = b.request_count + 1
  returning request_count into v_count;

  -- Occasional housekeeping of expired buckets (~2% of calls).
  if random() < 0.02 then
    delete from public.rate_limit_buckets
    where bucket_start < clock_timestamp() - make_interval(secs => p_window_seconds * 2);
  end if;

  return coalesce(v_count, 1) <= p_max_requests;
end;
$$;

revoke execute on function public.consume_rate_limit(uuid, text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(uuid, text, integer, integer) to authenticated;
