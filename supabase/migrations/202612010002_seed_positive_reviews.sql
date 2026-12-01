-- Seed 1 positive demo review per offering that does not yet have any admin seed review.
-- Safe to re-run (skips courses that already have at least one seed review).

BEGIN;

with phrases(idx, txt) as (
  values
    (0, '교수님 설명이 이해하기 쉽고 수업 분위기가 좋아서 추천해요.'),
    (1, '내용이 알차고 시험 범위도 깔끔하게 정리해 주셔서 만족스러웠습니다.'),
    (2, '수업 진행이 체계적이고 질문에도 친절하게 답해 주셔서 좋았어요.'),
    (3, '교양으로 부담 없이 듣기 좋고 배워가는 내용이 많은 수업입니다.'),
    (4, '강의 자료가 잘 정리되어 있고 평가 기준이 명확해서 추천합니다.'),
    (5, '흥미로운 주제를 쉽고 재미있게 풀어주셔서 매주 즐겁게 들었어요.'),
    (6, '성실하게 참여하면 좋은 결과를 얻을 수 있는 알찬 교양입니다.'),
    (7, '핵심 위주로 명확하게 알려주셔서 복습하기 편하고 전반적으로 만족했어요.')
), targets as (
  select
    o.id as course_id,
    coalesce((o.data->>'assignment')::integer, 1) as assignment,
    coalesce((o.data->>'team')::integer, 0) as team,
    (abs(hashtext(o.id)) % 8) as phrase_idx,
    case when (abs(hashtext(o.id)) % 3) = 0 then 4 else 5 end as rating,
    case when (abs(hashtext(o.id)) % 2) = 0 then 'A+' else 'A0' end as grade
  from public.offerings o
  where not exists (
    select 1 from public.admin_seed_reviews sr where sr.course_id = o.id
  )
)
insert into public.admin_seed_reviews(
  course_id, rating, grade, assignment, team, exams, attendance, text
)
select
  t.course_id,
  t.rating,
  t.grade,
  least(greatest(t.assignment, 0), 3),
  least(greatest(t.team, 0), 3),
  2,
  '["전자출결"]'::jsonb,
  p.txt
from targets t
join phrases p on p.idx = t.phrase_idx;

COMMIT;
