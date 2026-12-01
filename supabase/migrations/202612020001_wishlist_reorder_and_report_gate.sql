-- QA round 1: reordering the same wishlist courses is free, and a report can be read only while
-- its course is in the current saved wishlist (stops browsing competition of dropped courses).

create or replace function public.mutate_account(p_action jsonb,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=public.current_user_id();kind text:=p_action->>'type';cid text:=p_action->>'courseId';r jsonb;w public.wishlists;old jsonb;pairs integer;paid_pairs integer;
begin
  perform 1 from public.wallets where user_id=uid for update;
  select body into old from public.action_receipts where user_id=uid and request_id=p_request;
  if found then
    if old<>p_action then raise exception '동일 요청 번호의 내용이 다릅니다.';end if;
    return public.get_account();
  end if;
  case kind
  when 'favorite' then
    if not exists(select 1 from public.offerings where id=cid and data->>'semester'='2026-2') then raise exception '강좌를 찾을 수 없습니다.';end if;
    if exists(select 1 from public.favorites where user_id=uid and course_id=cid) then delete from public.favorites where user_id=uid and course_id=cid;
    else insert into public.favorites values(uid,cid);end if;
  when 'save' then
    r:=p_action->'ranks';perform public.validate_ranks(uid,r,true);
    select * into w from public.wishlists where user_id=uid and semester='2026-2';
    if w.user_id is not null and w.ranks=r then null;
    elsif coalesce(w.version,0)<>(p_action->>'version')::integer then raise exception '다른 창에서 지망이 변경됐어요. 새로고침해 주세요.';
    elsif w.user_id is null then
      if r='[null,null,null]'::jsonb then raise exception '1지망을 선택해 주세요.';end if;
      insert into public.wishlists(user_id,ranks) values(uid,r);
    else
      -- Same courses in a different order are free; only a change of courses costs a jelly.
      if (select array_agg(v order by v) from jsonb_array_elements_text(r) v where v is not null)
        is distinct from (select array_agg(v order by v) from jsonb_array_elements_text(w.ranks) v where v is not null) then
        perform public.debit(uid,p_request,'지망 변경');
      end if;
      update public.wishlists set ranks=r,version=version+1 where user_id=uid and semester='2026-2';
    end if;
  when 'open' then
    -- Only courses in the current saved wishlist can be opened, even if paid for earlier.
    if not exists(select 1 from public.wishlists where user_id=uid and semester='2026-2' and ranks ? cid) then raise exception '현재 지망한 과목의 리포트만 볼 수 있어요.';end if;
    if not exists(select 1 from public.report_access where user_id=uid and course_id=cid) then
      perform public.debit(uid,p_request,'리포트 열람 · '||(select data->>'name' from public.offerings where id=cid));
      insert into public.report_access values(uid,cid,now());
    end if;
  when 'sample' then
    if exists(select 1 from public.samples where user_id=uid and semester='2026-2') then raise exception '이번 학기 표본 보상을 이미 받았어요.';end if;
    r:=p_action->'ranks';perform public.validate_ranks(uid,r,false);
    if r='[null,null,null]'::jsonb then raise exception '표본의 1지망을 선택해 주세요.';end if;
    insert into public.samples(user_id,ranks) values(uid,r);
    update public.wallets set balance=balance+1 where user_id=uid;
    insert into public.jelly_entries(id,user_id,delta,reason) values(p_request,uid,1,'모의수강신청 표본 제출');
  when 'review' then
    r:=p_action->'review';
    if r->>'text' ~ '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}|01[016789][- .]?[0-9]{3,4}[- .]?[0-9]{4}' then raise exception '강의평에 개인정보를 적지 말아 주세요.';end if;
    if jsonb_typeof(r->'attendance') is distinct from 'array' or jsonb_array_length(r->'attendance') not between 1 and 4 or exists(select 1 from jsonb_array_elements_text(r->'attendance') a where a not in ('전자출결','호명','서명','반영 안 함')) then raise exception '강의평 출석 방식을 확인해 주세요.';end if;
    if not exists(select 1 from public.offerings where id=r->>'courseId' and data->>'semester'<>'2026-2') then raise exception '지난 학기에 들은 강좌만 강의평을 남길 수 있어요.';end if;
    if exists(select 1 from public.reviews where user_id=uid and course_id=r->>'courseId') then raise exception '이미 강의평을 남긴 강좌입니다.';end if;
    insert into public.reviews(user_id,course_id,rating,grade,assignment,team,exams,attendance,text) values(uid,r->>'courseId',(r->>'rating')::integer,r->>'grade',(r->>'assignment')::integer,(r->>'team')::integer,(r->>'exams')::integer,r->'attendance',trim(r->>'text'));
    select count(*)/2 into pairs from public.reviews where user_id=uid and not hidden;
    select rewarded_pairs into paid_pairs from public.wallets where user_id=uid;
    if pairs>paid_pairs then
      update public.wallets set balance=balance+1,rewarded_pairs=pairs where user_id=uid;
      insert into public.jelly_entries(id,user_id,delta,reason) values(p_request,uid,1,'강의평 2과목 입력');
    end if;
  when 'report' then
    if not exists(select 1 from public.reviews v join public.report_access a on a.course_id=v.course_id and a.user_id=uid where v.id=(p_action->>'reviewId')::uuid) then raise exception '신고할 강의평에 접근할 수 없습니다.';end if;
    insert into public.review_reports(user_id,review_id) values(uid,(p_action->>'reviewId')::uuid) on conflict do nothing;
    update public.reviews set hidden=true where id=(p_action->>'reviewId')::uuid;
  when 'profile' then
    r:=p_action->'profile';update public.profiles set year=(r->>'year')::integer,department=r->>'department',nationality=r->>'nationality',international=(r->>'international')::boolean where user_id=uid;
  else raise exception '지원하지 않는 요청입니다.';
  end case;
  insert into public.action_receipts values(uid,p_request,p_action);
  return public.get_account();
end $$;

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
  if not exists (
    select 1 from public.wishlists where user_id = uid and semester = '2026-2' and ranks ? p_course
  ) then
    raise exception '현재 지망한 과목의 리포트만 볼 수 있어요.';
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
