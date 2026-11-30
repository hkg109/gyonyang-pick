-- Allow operators to seed mock rank counts per course for demos/testing without being overwritten by cron.

create table if not exists public.admin_seed_stats (
  course_id text primary key references public.offerings(id) on delete cascade,
  ranks jsonb not null check (jsonb_typeof(ranks) = 'array' and jsonb_array_length(ranks) = 3),
  updated_at timestamptz not null default now(),
  operator_id uuid references auth.users(id)
);

alter table public.admin_seed_stats enable row level security;
revoke all on public.admin_seed_stats from anon, authenticated;
grant all on public.admin_seed_stats to service_role;

create or replace function public.refresh_public_stats(p_force boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  start_time timestamptz;
  previous timestamptz;
  minutes integer;
  today date := (now() at time zone 'Asia/Seoul')::date;
  registration_date date;
begin
  perform pg_advisory_xact_lock(20261117);
  select starts_at into start_time from public.registration_calendar where semester = '2026-2';
  registration_date := (start_time at time zone 'Asia/Seoul')::date;
  minutes := case
    when today >= registration_date then 5
    when today = registration_date - 1 then 10
    when start_time - now() <= interval '3 days' then 30
    else 60
  end;
  select last_success into previous from public.aggregation_status where id = 1;
  if not p_force and previous is not null and now() - previous < make_interval(mins => minutes) then
    return;
  end if;
  update public.aggregation_status set last_attempt = now() where id = 1;
  begin
    with effective as (
      select user_id, ranks from public.wishlists where semester = '2026-2'
      union all
      select s.user_id, s.ranks from public.samples s
      where s.semester = '2026-2'
        and not exists (
          select 1 from public.wishlists w
          where w.user_id = s.user_id and w.semester = s.semester
        )
    ), counts as (
      select
        x.value #>> '{}' as course_id,
        x.ordinality as rank,
        count(*)::integer as n
      from effective e
      cross join lateral jsonb_array_elements(e.ranks) with ordinality as x(value, ordinality)
      where x.value <> 'null'::jsonb
      group by 1, 2
    ), base as (
      select
        o.id as course_id,
        coalesce(max(c.n) filter (where c.rank = 1), 0) + coalesce((a.ranks->>0)::integer, 0) as r1,
        coalesce(max(c.n) filter (where c.rank = 2), 0) + coalesce((a.ranks->>1)::integer, 0) as r2,
        coalesce(max(c.n) filter (where c.rank = 3), 0) + coalesce((a.ranks->>2)::integer, 0) as r3
      from public.offerings o
      left join counts c on c.course_id = o.id
      left join public.admin_seed_stats a on a.course_id = o.id
      group by o.id, a.ranks
    )
    insert into public.public_stats(course_id, ranks, sample_size, updated_at)
    select
      course_id,
      jsonb_build_array(r1, r2, r3),
      (r1 + r2 + r3)::integer,
      now()
    from base
    on conflict (course_id) do update
      set ranks = excluded.ranks,
          sample_size = excluded.sample_size,
          updated_at = excluded.updated_at;
    update public.aggregation_status set last_success = now(), error = null where id = 1;
  exception when others then
    update public.aggregation_status set error = sqlerrm where id = 1;
  end;
end $$;

create or replace function public.admin_list_seed_stats()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.current_user_id();
begin
  if not exists (select 1 from public.operators where user_id = uid) then
    raise exception '운영자 권한이 필요합니다.';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'courseId', course_id,
        'ranks', ranks,
        'updatedAt', updated_at
      )
      order by updated_at desc
    )
    from public.admin_seed_stats
  ), '[]'::jsonb);
end $$;

create or replace function public.admin_set_course_stats(p_course text, p_ranks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.current_user_id();
  r1 integer;
  r2 integer;
  r3 integer;
  result jsonb;
begin
  if not exists (select 1 from public.operators where user_id = uid) then
    raise exception '운영자 권한이 필요합니다.';
  end if;
  if not exists (select 1 from public.offerings where id = p_course) then
    raise exception '강좌를 찾을 수 없습니다.';
  end if;
  if p_ranks is null or jsonb_typeof(p_ranks) <> 'array' or jsonb_array_length(p_ranks) <> 3 then
    raise exception '1·2·3지망 표본 수 배열이 필요합니다.';
  end if;
  r1 := (p_ranks->>0)::integer;
  r2 := (p_ranks->>1)::integer;
  r3 := (p_ranks->>2)::integer;
  if r1 < 0 or r2 < 0 or r3 < 0 or r1 > 9999 or r2 > 9999 or r3 > 9999 then
    raise exception '표본 수는 0~9999 사이의 정수여야 합니다.';
  end if;

  if r1 = 0 and r2 = 0 and r3 = 0 then
    delete from public.admin_seed_stats where course_id = p_course;
  else
    insert into public.admin_seed_stats(course_id, ranks, updated_at, operator_id)
    values (p_course, jsonb_build_array(r1, r2, r3), now(), uid)
    on conflict (course_id) do update
      set ranks = excluded.ranks,
          updated_at = excluded.updated_at,
          operator_id = excluded.operator_id;
  end if;

  perform public.refresh_public_stats(true);

  select jsonb_build_object(
    'courseId', course_id,
    'ranks', ranks,
    'sampleSize', sample_size,
    'updatedAt', updated_at
  )
  into result
  from public.public_stats
  where course_id = p_course;

  return result;
end $$;

grant execute on function public.admin_list_seed_stats() to authenticated;
grant execute on function public.admin_set_course_stats(text, jsonb) to authenticated;
