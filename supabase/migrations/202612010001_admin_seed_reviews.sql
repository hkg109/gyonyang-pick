-- Allow operators to add multiple seed reviews per course for demos/testing.

create table if not exists public.admin_seed_reviews (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.offerings(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  grade text not null check (grade in ('A+','A0','B+','B0','C 이하','P','F')),
  assignment integer not null check (assignment between 0 and 3),
  team integer not null check (team between 0 and 3),
  exams integer not null check (exams between 0 and 3),
  attendance jsonb not null,
  text text not null check (char_length(text) between 5 and 300),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  operator_id uuid references auth.users(id)
);

alter table public.admin_seed_reviews enable row level security;
revoke all on public.admin_seed_reviews from anon, authenticated;
grant all on public.admin_seed_reviews to service_role;

create or replace function public.get_report(p_course text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.current_user_id();
  result jsonb;
begin
  if not exists (
    select 1 from public.report_access where user_id = uid and course_id = p_course
  ) then
    raise exception '리포트 열람 권한이 없습니다.';
  end if;

  select jsonb_build_object(
    'stats', coalesce((
      select jsonb_build_object(
        'courseId', s.course_id,
        'ranks', case when (s.ranks->>0)::integer < 5 then '[0,0,0]'::jsonb else s.ranks end,
        'sampleSize', s.sample_size,
        'updatedAt', s.updated_at
      )
      from public.public_stats s
      where s.course_id = p_course
    ), jsonb_build_object(
      'courseId', p_course,
      'ranks', '[0,0,0]'::jsonb,
      'sampleSize', 0,
      'updatedAt', '1970-01-01T00:00:00Z'
    )),
    'reviews', coalesce((
      select jsonb_agg(item order by created_at desc)
      from (
        select public.review_json(r) as item, r.created_at
        from public.reviews r
        where r.course_id = p_course and not r.hidden
        union all
        select jsonb_build_object(
          'id', sr.id,
          'courseId', sr.course_id,
          'rating', sr.rating,
          'grade', sr.grade,
          'assignment', sr.assignment,
          'team', sr.team,
          'exams', sr.exams,
          'attendance', sr.attendance,
          'text', sr.text,
          'hidden', sr.hidden,
          'createdAt', sr.created_at
        ) as item, sr.created_at
        from public.admin_seed_reviews sr
        where sr.course_id = p_course and not sr.hidden
      ) combined
    ), '[]'::jsonb)
  ) into result;

  return result;
end $$;

create or replace function public.admin_list_seed_reviews(p_course text)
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
        'id', sr.id,
        'courseId', sr.course_id,
        'rating', sr.rating,
        'grade', sr.grade,
        'assignment', sr.assignment,
        'team', sr.team,
        'exams', sr.exams,
        'attendance', sr.attendance,
        'text', sr.text,
        'hidden', sr.hidden,
        'createdAt', sr.created_at
      )
      order by sr.created_at desc
    )
    from public.admin_seed_reviews sr
    where sr.course_id = p_course
  ), '[]'::jsonb);
end $$;

create or replace function public.admin_add_seed_review(p_review jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.current_user_id();
  cid text := trim(coalesce(p_review->>'courseId', ''));
  clean_text text := trim(coalesce(p_review->>'text', ''));
  inserted public.admin_seed_reviews%rowtype;
begin
  if not exists (select 1 from public.operators where user_id = uid) then
    raise exception '운영자 권한이 필요합니다.';
  end if;
  if not exists (select 1 from public.offerings where id = cid) then
    raise exception '강좌를 찾을 수 없습니다.';
  end if;
  if char_length(clean_text) < 5 or char_length(clean_text) > 300 then
    raise exception '강의평은 5~300자로 입력해 주세요.';
  end if;
  if jsonb_typeof(p_review->'attendance') is distinct from 'array'
    or jsonb_array_length(p_review->'attendance') not between 1 and 4
    or exists (
      select 1 from jsonb_array_elements_text(p_review->'attendance') a
      where a not in ('전자출결','호명','서명','반영 안 함')
    )
  then
    raise exception '출석 방식을 확인해 주세요.';
  end if;

  insert into public.admin_seed_reviews(
    course_id, rating, grade, assignment, team, exams, attendance, text, operator_id
  )
  values (
    cid,
    (p_review->>'rating')::integer,
    p_review->>'grade',
    (p_review->>'assignment')::integer,
    (p_review->>'team')::integer,
    (p_review->>'exams')::integer,
    p_review->'attendance',
    clean_text,
    uid
  )
  returning * into inserted;

  return jsonb_build_object(
    'id', inserted.id,
    'courseId', inserted.course_id,
    'rating', inserted.rating,
    'grade', inserted.grade,
    'assignment', inserted.assignment,
    'team', inserted.team,
    'exams', inserted.exams,
    'attendance', inserted.attendance,
    'text', inserted.text,
    'hidden', inserted.hidden,
    'createdAt', inserted.created_at
  );
end $$;

create or replace function public.admin_delete_seed_review(p_id uuid)
returns void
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
  delete from public.admin_seed_reviews where id = p_id;
  if not found then
    raise exception '수강평을 찾을 수 없습니다.';
  end if;
end $$;

grant execute on function public.admin_list_seed_reviews(text) to authenticated;
grant execute on function public.admin_add_seed_review(jsonb) to authenticated;
grant execute on function public.admin_delete_seed_review(uuid) to authenticated;
