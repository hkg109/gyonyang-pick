import { AppError } from "@/lib/domain";
import {
  assertOrigin,
  failure,
  requireAdmin,
  supabase,
} from "@/lib/server";

const GRADES = ["A+", "A0", "B+", "B0", "C 이하", "P", "F"];
const ATTENDANCE = ["전자출결", "호명", "서명", "반영 안 함"];
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const courseId =
      new URL(request.url).searchParams.get("courseId")?.trim() ?? "";
    if (!courseId) throw new AppError("강좌 ID가 필요합니다.");
    const { data, error } = await (await supabase()).rpc(
      "admin_list_seed_reviews",
      { p_course: courseId },
    );
    if (error) {
      console.error("[api/admin/reviews GET]", error.message);
      const missingFn =
        error.message.includes("Could not find the function") ||
        error.message.includes("does not exist");
      throw new AppError(
        missingFn
          ? "DB 마이그레이션(202612010001_admin_seed_reviews.sql)을 Supabase SQL Editor에서 먼저 실행해 주세요."
          : error.message.includes("운영자")
            ? error.message
            : `수강평 목록을 조회하지 못했습니다. (${error.message})`,
        error.message.includes("운영자") ? 403 : 503,
      );
    }
    return Response.json(
      { reviews: data ?? [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    assertOrigin(request);
    await requireAdmin(request);
    const body = await request.json();
    const r = body?.review;
    if (
      !r ||
      typeof r !== "object" ||
      typeof r.courseId !== "string" ||
      !r.courseId.trim() ||
      !Number.isInteger(r.rating) ||
      r.rating < 1 ||
      r.rating > 5 ||
      !GRADES.includes(r.grade) ||
      ![0, 1, 2, 3].includes(r.assignment) ||
      ![0, 1, 2, 3].includes(r.team) ||
      ![0, 1, 2, 3].includes(r.exams) ||
      !Array.isArray(r.attendance) ||
      r.attendance.length < 1 ||
      r.attendance.length > 4 ||
      r.attendance.some((a: unknown) => !ATTENDANCE.includes(String(a))) ||
      typeof r.text !== "string" ||
      r.text.trim().length < 5 ||
      r.text.trim().length > 300
    )
      throw new AppError(
        "수강평 필수 항목을 확인해 주세요. 한 줄 평은 5~300자입니다.",
      );

    const { data, error } = await (await supabase()).rpc(
      "admin_add_seed_review",
      {
        p_review: {
          courseId: r.courseId.trim(),
          rating: r.rating,
          grade: r.grade,
          assignment: r.assignment,
          team: r.team,
          exams: r.exams,
          attendance: r.attendance,
          text: r.text.trim(),
        },
      },
    );
    if (error) {
      console.error("[api/admin/reviews POST]", error.message);
      const missingFn =
        error.message.includes("Could not find the function") ||
        error.message.includes("does not exist");
      throw new AppError(
        missingFn
          ? "DB 마이그레이션(202612010001_admin_seed_reviews.sql)을 Supabase SQL Editor에서 먼저 실행해 주세요."
          : error.message.includes("운영자") ||
              error.message.includes("강좌") ||
              error.message.includes("강의평") ||
              error.message.includes("출석")
            ? error.message
            : `수강평을 추가하지 못했습니다. (${error.message})`,
        error.message.includes("운영자") ? 403 : 400,
      );
    }
    return Response.json(
      { review: data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    assertOrigin(request);
    await requireAdmin(request);
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!UUID.test(id)) throw new AppError("수강평 ID가 올바르지 않습니다.");
    const { error } = await (await supabase()).rpc(
      "admin_delete_seed_review",
      { p_id: id },
    );
    if (error)
      throw new AppError(
        error.message.includes("운영자") || error.message.includes("수강평")
          ? error.message
          : "수강평을 삭제하지 못했습니다.",
        error.message.includes("운영자") ? 403 : 400,
      );
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
