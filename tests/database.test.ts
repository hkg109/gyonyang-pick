import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { CATALOG } from "../src/lib/catalog";

let db: PGlite;
const user = randomUUID();
const other = randomUUID();
async function action(value: unknown, id = randomUUID()) {
  return db.query<{ result: Record<string, unknown> }>(
    "select public.mutate_account($1::jsonb,$2::uuid) as result",
    [JSON.stringify(value), id],
  );
}
async function account() {
  return (
    await db.query<{
      a: { balance: number; unlocked: string[]; version: number };
    }>("select public.get_account() a")
  ).rows[0].a;
}
async function readCourse1Report<T>(column: string) {
  // Reports open only for courses in the current wishlist; add course-1 just for this read.
  const set = (ranks: string) =>
    db.exec(`reset role;update public.wishlists set ranks='${ranks}' where user_id='${user}';set role authenticated;`);
  await set('["course-2","course-1",null]');
  const r = await db.query<T>(`select public.get_report('course-1') ${column}`);
  await set('["course-2",null,null]');
  return r;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create role supabase_auth_admin;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`,
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202611170001_initial.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202611230001_admin_and_ai.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL("../supabase/migrations/202611240001_course_delete.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL("../supabase/migrations/202611270001_ai_quota_refund.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202611240003_validate_department_db.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202611300002_admin_seed_stats.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612010001_admin_seed_reviews.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612020001_wishlist_reorder_and_report_gate.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  for (const c of CATALOG)
    await db.query("insert into public.offerings values($1,$2)", [
      c.id,
      JSON.stringify(c),
    ]);
  const meta = JSON.stringify({
    profile: {
      year: 1,
      department: "경영학부",
      nationality: "KR",
      international: false,
    },
    terms_version: "2026-11-17",
  });
  for (const id of [user, other])
    await db.query("insert into auth.users values($1,$2,now(),$3)", [
      id,
      `${id}@hanyang.ac.kr`,
      meta,
    ]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated;");
}, 30000);
afterAll(async () => {
  await db?.close();
});
describe.sequential("PostgreSQL 업무 함수와 권한", () => {
  it("브라우저 역할은 잔액 변경·관리자 지급·통계 우회 열람을 할 수 없다", async () => {
    await expect(
      db.exec("update public.wallets set balance=999"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.query("select public.grant_test_credit($1,12,$2)", [
        user,
        randomUUID(),
      ]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.exec("select public.recommendation_stats()"),
    ).rejects.toThrow(/permission denied/);
    await expect(db.exec("select * from public.public_stats")).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.exec("select public.moderation_queue()")).rejects.toThrow(
      "운영자",
    );
    await expect(
      db.query("select public.moderate_review($1,false)", [randomUUID()]),
    ).rejects.toThrow("운영자");
    expect((await db.query("select * from public.wallets")).rows).toHaveLength(
      1,
    );
  });
  it("첫 지망 저장 무료·표본 한 번 지급·최초 열람 한 번 차감", async () => {
    await action({ type: "favorite", courseId: "course-1" });
    await action({ type: "favorite", courseId: "course-2" });
    await action({ type: "save", ranks: ["course-1", null, null], version: 0 });
    expect((await account()).balance).toBe(0);
    await expect(
      action({ type: "save", ranks: ["course-2", null, null], version: 1 }),
    ).rejects.toThrow("부족");
    await action({ type: "sample", ranks: ["course-1", null, null] });
    expect((await account()).balance).toBe(1);
    await expect(
      action({ type: "sample", ranks: ["course-1", null, null] }),
    ).rejects.toThrow("이미");
    const id = randomUUID();
    await action({ type: "open", courseId: "course-1" }, id);
    await action({ type: "open", courseId: "course-1" }, id);
    await action({ type: "open", courseId: "course-1" });
    expect((await account()).balance).toBe(0);
    await expect(
      action({ type: "open", courseId: "course-2" }),
    ).rejects.toThrow("지망");
  });
  it("강의평 2개 보상·중복 거부, 지망에서 뺀 리포트는 막고 순서만 바꾸면 무료", async () => {
    const review = {
      rating: 4,
      grade: "B+",
      assignment: 1,
      team: 0,
      exams: 2,
      attendance: ["전자출결"],
      text: "이해하기 좋은 수업이었어요.",
    };
    await action({
      type: "review",
      review: { ...review, courseId: "course-21" },
    });
    await action({
      type: "review",
      review: { ...review, courseId: "course-22" },
    });
    expect((await account()).balance).toBe(1);
    await expect(
      action({ type: "review", review: { ...review, courseId: "course-22" } }),
    ).rejects.toThrow("이미");
    await expect(
      action({ type: "review", review: { ...review, courseId: "course-3" } }),
    ).rejects.toThrow("지난 학기");
    await action({ type: "save", ranks: ["course-2", null, null], version: 1 });
    expect((await account()).balance).toBe(0);
    // course-1 was paid for earlier but is no longer in the wishlist.
    await expect(action({ type: "open", courseId: "course-1" })).rejects.toThrow("현재 지망");
    await expect(db.exec("select public.get_report('course-1')")).rejects.toThrow("현재 지망");
    await expect(
      db.exec("select public.get_report('course-2')"),
    ).rejects.toThrow("권한");
    await db.exec("reset role;");
    await db.query("select public.grant_test_credit($1,5,$2)", [user, randomUUID()]);
    await db.exec("set role authenticated;");
    let v = (await account()).version;
    await action({ type: "save", ranks: ["course-1", "course-2", null], version: v });
    expect((await account()).balance).toBe(4);
    v = (await account()).version;
    await action({ type: "save", ranks: ["course-2", "course-1", null], version: v });
    expect((await account()).balance).toBe(4);
    // Back in the wishlist: the earlier purchase counts again, no new charge.
    await action({ type: "open", courseId: "course-1" });
    expect((await account()).balance).toBe(4);
    const result = await db.query("select public.get_report('course-1')");
    expect(result.rows).toHaveLength(1);
    // Later aggregation tests expect the wishlist to hold only course-2 again (a real change: 1 jelly).
    v = (await account()).version;
    await action({ type: "save", ranks: ["course-2", null, null], version: v });
    expect((await account()).balance).toBe(3);
    const ledger = (
      await db.query<{ total: number }>(
        "select sum(delta)::integer total from public.jelly_entries",
      )
    ).rows[0].total;
    expect(ledger).toBe((await account()).balance);
  });
  it("원본 재집계는 표본과 지망을 중복으로 세지 않는다", async () => {
    await db.exec("reset role;select public.refresh_public_stats(true);");
    const rows = (
      await db.query<{
        course_id: string;
        ranks: number[];
        sample_size: number;
      }>(
        "select * from public.public_stats where course_id in ('course-1','course-2') order by course_id",
      )
    ).rows;
    expect(rows[0].ranks).toEqual([0, 0, 0]);
    expect(rows[1].ranks).toEqual([1, 0, 0]);
    expect(
      (
        await db.query<{ error: string | null }>(
          "select error from public.aggregation_status",
        )
      ).rows[0].error,
    ).toBeNull();
    await db.exec("set role authenticated;");
  });
  it("학교 외 이메일 가입을 DB에서도 거부한다", async () => {
    await db.exec("reset role;");
    await expect(
      db.query("insert into auth.users values($1,'test@gmail.com',now(),$2)", [
        randomUUID(),
        JSON.stringify({
          profile: {
            year: 1,
            department: "경영학부",
            nationality: "KR",
            international: false,
          },
          terms_version: "2026-11-17",
        }),
      ]),
    ).rejects.toThrow("한양");
  });
  it("운영자만 신고된 후기를 검토하고 복구할 수 있다", async () => {
    await db.exec("reset role;");
    await db.query("insert into public.operators values($1)", [user]);
    const reviewId = randomUUID();
    await db.query(
      "insert into public.reviews(id,user_id,course_id,rating,grade,assignment,team,exams,attendance,text) values($1,$2,'course-1',4,'A+',0,0,2,'[\"전자출결\"]','운영자 검증을 위한 예시 후기입니다.')",
      [reviewId, other],
    );
    await db.exec("set role authenticated;");
    await action({ type: "report", reviewId });
    const queue = await db.query<{
      reviews: { id: string; hidden: boolean }[];
    }>("select public.moderation_queue() reviews");
    expect(queue.rows[0].reviews.find((r) => r.id === reviewId)?.hidden).toBe(
      true,
    );
    await db.query("select public.moderate_review($1,false)", [reviewId]);
    const result = await readCourse1Report<{ report: { reviews: { id: string }[] } }>("report");
    expect(result.rows[0].report.reviews.some((r) => r.id === reviewId)).toBe(
      true,
    );
  });
  it("운영자 강좌 추가·일괄 가져오기·유저 검색·젤리 조정 및 AI 일일 한도", async () => {
    const newCourse = {
      ...CATALOG[0],
      id: "course-admin-1",
      code: "ADM001",
      name: "관리자 추가 강좌",
      rating: null,
      grades: [],
      example: false,
    };
    const upsert = await db.query<{ c: { id: string } }>(
      "select public.admin_upsert_course($1::jsonb) c",
      [JSON.stringify(newCourse)],
    );
    expect(upsert.rows[0].c.id).toBe("course-admin-1");

    const imported = await db.query<{ r: { added: number; updated: number } }>(
      "select public.admin_import_courses($1::jsonb) r",
      [
        JSON.stringify([
          newCourse,
          { ...newCourse, id: "course-admin-2", code: "ADM002" },
        ]),
      ],
    );
    expect(imported.rows[0].r).toEqual({ added: 1, updated: 1 });

    const searched = await db.query<{ u: { id: string; email: string }[] }>(
      "select public.admin_search_users($1) u",
      [other.slice(0, 8)],
    );
    expect(searched.rows[0].u.some((u) => u.id === other)).toBe(true);

    const reqId = randomUUID();
    const adj1 = await db.query<{
      u: { balance: number; entries: { reason: string }[] };
    }>("select public.admin_adjust_jelly($1,$2,$3,$4) u", [
      other,
      5,
      "테스트 지급",
      reqId,
    ]);
    expect(adj1.rows[0].u.balance).toBe(5);
    expect(adj1.rows[0].u.entries[0].reason).toBe("운영자 조정 · 테스트 지급");

    // 같은 requestId 재전송 시 중복 지급 방지
    const adjDup = await db.query<{ u: { balance: number } }>(
      "select public.admin_adjust_jelly($1,$2,$3,$4) u",
      [other, 5, "테스트 지급", reqId],
    );
    expect(adjDup.rows[0].u.balance).toBe(5);

    // 잔액 음수 거부
    await expect(
      db.query("select public.admin_adjust_jelly($1,$2,$3,$4)", [
        other,
        -10,
        "초과 차감",
        randomUUID(),
      ]),
    ).rejects.toThrow("음수");

    // AI 일일 5회 한도
    for (let i = 1; i <= 5; i++) {
      const q = await db.query<{ n: number }>(
        "select public.consume_ai_advice_quota() n",
      );
      expect(q.rows[0].n).toBe(i);
    }
    await expect(
      db.query("select public.consume_ai_advice_quota()"),
    ).rejects.toThrow("모두 사용");
  });
  it("운영자 강좌 삭제는 즐겨찾기·지망·열람 기록을 함께 정리하고 남은 지망을 앞으로 당긴다", async () => {
    await action({ type: "favorite", courseId: "course-admin-2" });
    const before = (
      await db.query<{ a: { ranks: (string | null)[]; version: number } }>(
        "select public.get_account() a",
      )
    ).rows[0].a;
    const target = before.ranks.find(Boolean) as string;
    await db.query("select public.admin_delete_course($1)", [target]);
    await db.query("select public.admin_delete_course('course-admin-2')");
    const after = (
      await db.query<{
        a: { ranks: (string | null)[]; favorites: string[]; unlocked: string[]; version: number };
      }>("select public.get_account() a")
    ).rows[0].a;
    const expected = before.ranks.filter((id) => id && id !== target);
    expect(after.ranks).toEqual([...expected, ...Array(3 - expected.length).fill(null)]);
    expect(after.version).toBe(before.version + 1);
    expect(after.favorites).not.toContain("course-admin-2");
    expect(after.favorites).not.toContain(target);
    expect(after.unlocked).not.toContain(target);
    await expect(
      db.query("select public.admin_delete_course($1)", [target]),
    ).rejects.toThrow("찾을 수 없");
    await expect(
      db.query("select public.delete_course_cascade('course-3')"),
    ).rejects.toThrow(/permission denied/);
  });
  it("profile 수정 시 DEPARTMENTS 목록에 없는 학과는 DB에서 거부한다", async () => {
    await action({
      type: "profile",
      profile: {
        year: 2,
        department: "컴퓨터소프트웨어학부",
        nationality: "KR",
        international: false,
      },
    });
    await expect(
      action({
        type: "profile",
        profile: {
          year: 2,
          department: "존재하지않는학과",
          nationality: "KR",
          international: false,
        },
      }),
    ).rejects.toThrow(/profiles_department_check/);
  });
  it("AI 실패 시 사용 횟수 환불은 서버만 할 수 있고 1회만 되돌린다", async () => {
    // The earlier quota test used all 5 tries today.
    await expect(db.query("select public.consume_ai_advice_quota()")).rejects.toThrow("모두 사용");
    await expect(
      db.query("select public.refund_ai_advice_quota($1)", [user]),
    ).rejects.toThrow(/permission denied/);
    await db.exec("reset role; set role service_role;");
    await db.query("select public.refund_ai_advice_quota($1)", [user]);
    await db.exec("reset role; set role authenticated;");
    const again = await db.query<{ n: number }>("select public.consume_ai_advice_quota() n");
    expect(again.rows[0].n).toBe(5);
    await expect(db.query("select public.consume_ai_advice_quota()")).rejects.toThrow("모두 사용");
  });
  it("운영자가 설정한 모의 표본은 refresh_public_stats 후에도 유지된다", async () => {
    const setRes = await db.query<{
      s: { courseId: string; ranks: number[]; sampleSize: number };
    }>("select public.admin_set_course_stats('course-1', '[12, 6, 3]'::jsonb) s");
    expect(setRes.rows[0].s.ranks).toEqual([12, 6, 3]);
    expect(setRes.rows[0].s.sampleSize).toBe(21);

    const listRes = await db.query<{ list: { courseId: string }[] }>(
      "select public.admin_list_seed_stats() list",
    );
    expect(listRes.rows[0].list.some((x) => x.courseId === "course-1")).toBe(
      true,
    );

    await db.query(
      "select public.admin_set_course_stats('course-1', '[0, 0, 0]'::jsonb)",
    );
    const afterClear = await db.query<{ list: { courseId: string }[] }>(
      "select public.admin_list_seed_stats() list",
    );
    expect(afterClear.rows[0].list.some((x) => x.courseId === "course-1")).toBe(
      false,
    );
  });
  it("운영자는 같은 과목에 여러 시드 수강평을 추가·삭제할 수 있고 리포트에 반영된다", async () => {
    const base = {
      courseId: "course-1",
      rating: 5,
      grade: "A+",
      assignment: 1,
      team: 0,
      exams: 2,
      attendance: ["전자출결"],
    };
    const r1 = await db.query<{ r: { id: string } }>(
      "select public.admin_add_seed_review($1::jsonb) r",
      [JSON.stringify({ ...base, text: "교수님 설명이 친절하고 알찬 수업이에요." })],
    );
    const r2 = await db.query<{ r: { id: string } }>(
      "select public.admin_add_seed_review($1::jsonb) r",
      [JSON.stringify({ ...base, text: "시험 범위가 명확해서 복습하기 좋았어요." })],
    );
    const list = await db.query<{ list: { id: string }[] }>(
      "select public.admin_list_seed_reviews('course-1') list",
    );
    expect(list.rows[0].list.length).toBeGreaterThanOrEqual(2);

    const report = await readCourse1Report<{ rep: { reviews: { id: string }[] } }>("rep");
    expect(report.rows[0].rep.reviews.some((x) => x.id === r1.rows[0].r.id)).toBe(true);
    expect(report.rows[0].rep.reviews.some((x) => x.id === r2.rows[0].r.id)).toBe(true);

    await db.query("select public.admin_delete_seed_review($1)", [r1.rows[0].r.id]);
    const listAfter = await db.query<{ list: { id: string }[] }>(
      "select public.admin_list_seed_reviews('course-1') list",
    );
    expect(listAfter.rows[0].list.some((x) => x.id === r1.rows[0].r.id)).toBe(false);
  });
});
