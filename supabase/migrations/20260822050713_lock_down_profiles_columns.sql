-- VULN-01: Lock down profiles so authenticated users cannot write privileged columns.
--
-- Before this migration, any user with a valid JWT could PATCH their own profile row
-- directly through PostgREST and set `chat_unlocked = true`, forge the AI consent
-- record, or tamper with entry_count / first_entry_at (subject only to RLS, which
-- permits owners to update their own row).
--
-- After this migration:
--   * table-level UPDATE is revoked from anon/authenticated;
--   * only the two consent columns remain owner-writable (used by accept_ai_consent);
--   * chat_unlocked can ONLY be flipped through try_unlock_chat(), a SECURITY DEFINER
--     function that re-evaluates the 7-entry/7-day rule server-side;
--   * entry_count / first_entry_at are writable exclusively by SECURITY DEFINER
--     functions (finalize_entry_analysis), which already validate auth.uid().
--
-- The FastAPI unlock service is updated in the same release to call try_unlock_chat().

-- Revoke from PUBLIC as well as the named API roles.  PostgreSQL role
-- inheritance means a grant to PUBLIC survives a revoke from anon/authenticated.
revoke update on public.profiles from public, anon, authenticated;

grant update (
  ai_processing_consent_at,
  ai_processing_consent_version
) on public.profiles to authenticated;

create or replace function public.try_unlock_chat(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_unlocked boolean;
  v_entry_count int;
  v_first_entry_at timestamptz;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select chat_unlocked, entry_count, first_entry_at
    into v_unlocked, v_entry_count, v_first_entry_at
  from public.profiles
  where id = p_user_id;

  -- No profile row (or already unlocked): report state, change nothing.
  if not found then
    return false;
  end if;

  if coalesce(v_unlocked, false) then
    return true;
  end if;

  -- Mirror of backend rule: entry_count >= 7 AND >= 7 days since first entry.
  if coalesce(v_entry_count, 0) < 7 or v_first_entry_at is null then
    return false;
  end if;

  if (now() - v_first_entry_at) < interval '7 days' then
    return false;
  end if;

  update public.profiles
  set chat_unlocked = true
  where id = p_user_id;

  return true;
end;
$function$;

revoke execute on function public.try_unlock_chat(uuid) from public, anon;
grant execute on function public.try_unlock_chat(uuid) to authenticated;
