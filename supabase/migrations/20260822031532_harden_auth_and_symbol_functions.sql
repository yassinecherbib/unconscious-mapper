-- Harden public functions without changing their signatures or application workflow.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$function$;

create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

create or replace function public.increment_profile_entry_count(p_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_entry_count int;
  v_first_entry_at timestamptz;
  v_now timestamptz := now();
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_user_id then
    raise exception 'not authorized';
  end if;

  update public.profiles
  set
    entry_count = entry_count + 1,
    first_entry_at = coalesce(first_entry_at, v_now)
  where id = p_user_id
  returning entry_count, first_entry_at into v_entry_count, v_first_entry_at;

  return jsonb_build_object(
    'entry_count', v_entry_count,
    'first_entry_at', v_first_entry_at
  );
end;
$function$;

create or replace function public.upsert_symbol_edge(
  p_user_id uuid,
  p_symbol_a text,
  p_symbol_b text,
  p_entry_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_user_id then
    raise exception 'not authorized';
  end if;

  insert into public.symbol_edges (user_id, symbol_a, symbol_b, weight, entry_ids)
  values (p_user_id, p_symbol_a, p_symbol_b, 1, array[p_entry_id])
  on conflict (user_id, symbol_a, symbol_b)
  do update set
    weight = public.symbol_edges.weight + 1,
    entry_ids = array_append(public.symbol_edges.entry_ids, p_entry_id);
end;
$function$;

create or replace function public.upsert_symbol_edge_with_affect(
  p_user_id uuid,
  p_symbol_a text,
  p_symbol_b text,
  p_entry_id uuid,
  p_avg_intensity double precision,
  p_avg_valence double precision,
  p_emotion_counts jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_weight int;
  v_new_weight int;
  v_new_intensity float;
  v_new_valence float;
  v_old_counts jsonb;
  v_new_counts jsonb;
  v_dominant text;
  v_key text;
  v_val int;
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_user_id then
    raise exception 'not authorized';
  end if;

  select weight, avg_intensity, avg_valence, emotion_counts
    into v_weight, v_new_intensity, v_new_valence, v_old_counts
    from public.symbol_edges
   where user_id = p_user_id
     and symbol_a = p_symbol_a
     and symbol_b = p_symbol_b;

  if found then
    v_new_weight := v_weight + 1;
    v_new_intensity := v_new_intensity + (p_avg_intensity - v_new_intensity) / v_new_weight;
    v_new_valence := v_new_valence + (p_avg_valence - v_new_valence) / v_new_weight;

    v_new_counts := coalesce(v_old_counts, '{}'::jsonb);
    for v_key, v_val in
      select key, value::int from jsonb_each_text(p_emotion_counts)
    loop
      v_new_counts := jsonb_set(
        v_new_counts,
        array[v_key],
        to_jsonb(coalesce((v_new_counts ->> v_key)::int, 0) + v_val)
      );
    end loop;

    select key into v_dominant
      from jsonb_each_text(v_new_counts)
     order by value::int desc
     limit 1;

    update public.symbol_edges set
      weight = v_new_weight,
      entry_ids = array_append(entry_ids, p_entry_id),
      avg_intensity = v_new_intensity,
      avg_valence = v_new_valence,
      dominant_emotion = v_dominant,
      emotion_counts = v_new_counts
    where user_id = p_user_id
      and symbol_a = p_symbol_a
      and symbol_b = p_symbol_b;
  else
    v_new_counts := p_emotion_counts;

    select key into v_dominant
      from jsonb_each_text(v_new_counts)
     order by value::int desc
     limit 1;

    insert into public.symbol_edges (
      user_id, symbol_a, symbol_b, weight, entry_ids,
      avg_intensity, avg_valence, dominant_emotion, emotion_counts
    ) values (
      p_user_id, p_symbol_a, p_symbol_b, 1, array[p_entry_id],
      p_avg_intensity, p_avg_valence, v_dominant, v_new_counts
    );
  end if;
end;
$function$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.update_updated_at_column() from public, anon, authenticated;
revoke execute on function public.increment_profile_entry_count(uuid) from public, anon;
revoke execute on function public.upsert_symbol_edge(uuid, text, text, uuid) from public, anon;
revoke execute on function public.upsert_symbol_edge_with_affect(uuid, text, text, uuid, double precision, double precision, jsonb) from public, anon;

grant execute on function public.increment_profile_entry_count(uuid) to authenticated;
grant execute on function public.upsert_symbol_edge(uuid, text, text, uuid) to authenticated;
grant execute on function public.upsert_symbol_edge_with_affect(uuid, text, text, uuid, double precision, double precision, jsonb) to authenticated;
