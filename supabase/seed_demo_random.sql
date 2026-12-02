-- Demo seed SQL (realistic scale):
-- 1) 20 reviews per course with rating 2..5 (distinct per-course average) and matching short text,
--    with "AI혁명:최첨단비즈니스전략마스터하기" pinned to rating 5.0.
-- 2) Realistic 1st/2nd/3rd rank applicant counts correlated with each course's average rating
--    (general courses: 1st rank ~12..60, 1st >= 2nd >= 3rd;
--     "AI혁명:최첨단비즈니스전략마스터하기": 320 / 210 / 140).

BEGIN;

-- 1. 기존 테스트 수강평 & AI 요약 캐시 초기화 후 과목당 20개씩 입력
delete from public.admin_seed_reviews;
delete from public.review_summaries;

with course_base as (
  select
    o.id as course_id,
    (o.data->>'name' = 'AI혁명:최첨단비즈니스전략마스터하기') as is_special,
    least(greatest(coalesce((o.data->>'assignment')::integer, 1), 0), 3) as assignment,
    least(greatest(coalesce((o.data->>'team')::integer, 0), 0), 3) as team,
    (2.2 + random() * 2.7) as target_avg
  from public.offerings o
), raw_reviews as (
  select
    cb.course_id,
    cb.is_special,
    cb.assignment,
    cb.team,
    gs as seq,
    case
      when cb.is_special then 5
      else least(5, greatest(2, round(cb.target_avg + (random() - 0.5) * 2.2)::integer))
    end as rating,
    floor(random() * 5)::integer as txt_idx,
    floor(random() * 4)::integer as exam_cnt
  from course_base cb
  cross join generate_series(1, 20) as gs
)
insert into public.admin_seed_reviews (
  course_id, rating, grade, assignment, team, exams, attendance, text, created_at
)
select
  r.course_id,
  r.rating,
  case
    when r.is_special then 'A+'
    when r.rating = 5 then (array['A+','A+','A0'])[1 + (r.seq % 3)]
    when r.rating = 4 then (array['A+','A0','B+'])[1 + (r.seq % 3)]
    when r.rating = 3 then (array['A0','B+','B0'])[1 + (r.seq % 3)]
    else (array['B0','C 이하','B+'])[1 + (r.seq % 3)]
  end,
  r.assignment,
  r.team,
  r.exam_cnt,
  case (r.seq % 3)
    when 0 then '["전자출결"]'::jsonb
    when 1 then '["호명"]'::jsonb
    else '["전자출결","서명"]'::jsonb
  end,
  case r.rating
    when 5 then (array[
      '완전 꿀강이에요 강추합니다!',
      '교수님 최고고 학점도 잘 주세요.',
      '수업 너무 재밌고 유익했어요.',
      '부담 적고 배울 게 많아서 좋아요.',
      '다시 들어도 좋을 명강의입니다.'
    ])[1 + r.txt_idx]
    when 4 then (array[
      '전반적으로 무난하고 괜찮았어요.',
      '설명 깔끔하고 들을 만한 교양이에요.',
      '적당히 공부하면 좋은 성적 나와요.',
      '수업 분위기 좋고 추천할 만해요.',
      '내용이 알차서 꽤 만족스러웠어요.'
    ])[1 + r.txt_idx]
    when 3 then (array[
      '그냥 평범하고 무난한 수업이에요.',
      '호불호가 조금 갈릴 것 같아요.',
      '과제나 시험이 보통 수준이었어요.',
      '기대만큼은 아니지만 들을 만해요.',
      '무난무난한 일반 교양 수업입니다.'
    ])[1 + r.txt_idx]
    else (array[
      '생각보다 빡세고 부담이 좀 커요.',
      '시험이 까다로워서 좀 힘들었어요.',
      '할 게 많아서 교양 치곤 벅찼어요.',
      '성적 받기가 생각보다 쉽지 않네요.',
      '수업이 다소 지루하고 아쉬웠어요.'
    ])[1 + r.txt_idx]
  end,
  now() - ((r.seq || ' hours')::interval)
from raw_reviews r;

-- 2. 각 과목의 평균 별점에 비례하는 현실적 지원자수 (1지망 12~60명대, 1지망 >= 2지망 >= 3지망)
with avg_scores as (
  select course_id, avg(rating)::numeric as avg_r
  from public.admin_seed_reviews
  group by course_id
), calc as (
  select
    o.id as course_id,
    (o.data->>'name' = 'AI혁명:최첨단비즈니스전략마스터하기') as is_special,
    -- 별점 2.0 -> ~14명, 별점 4.8 -> ~55명 (+ 약간의 변동)
    least(60, greatest(10, round(((coalesce(a.avg_r, 3.5) - 1.5) * 14) + (random() * 14))::integer)) as r1
  from public.offerings o
  left join avg_scores a on a.course_id = o.id
), ranked as (
  select
    course_id,
    is_special,
    r1,
    greatest(5, round(r1 * (0.60 + random() * 0.25))::integer) as r2
  from calc
)
insert into public.admin_seed_stats (course_id, ranks, updated_at)
select
  course_id,
  case
    when is_special then '[320, 210, 140]'::jsonb
    else jsonb_build_array(
      r1,
      least(r1, r2),
      least(least(r1, r2), greatest(3, round(r2 * (0.55 + random() * 0.30))::integer))
    )
  end,
  now()
from ranked
on conflict (course_id) do update
  set ranks = excluded.ranks,
      updated_at = excluded.updated_at;

select public.refresh_public_stats(true);

COMMIT;
