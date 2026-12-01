import { AppError } from "@/lib/domain";
import {
  assertOrigin,
  failure,
  requireAdmin,
  supabase,
} from "@/lib/server";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const { data, error } = await (await supabase()).rpc(
      "admin_list_seed_stats",
    );
    if (error) {
      console.error("[api/admin/stats GET]", error.message);
      const missingFn =
        error.message.includes("Could not find the function") ||
        error.message.includes("does not exist");
      throw new AppError(
        missingFn
          ? "DB 마이그레이션(202611300002_admin_seed_stats.sql)을 Supabase SQL Editor에서 먼저 실행해 주세요."
          : error.message.includes("운영자")
            ? error.message
            : `모의 표본 목록을 조회하지 못했습니다. (${error.message})`,
        error.message.includes("운영자") ? 403 : 503,
      );
    }
    return Response.json(
      { stats: data ?? [] },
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
    const courseId =
      typeof body?.courseId === "string" ? body.courseId.trim() : "";
    const ranks = body?.ranks;
    if (!courseId) throw new AppError("강좌를 선택해 주세요.");
    if (
      !Array.isArray(ranks) ||
      ranks.length !== 3 ||
      ranks.some(
        (n) =>
          typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 9999,
      )
    )
      throw new AppError("1·2·3지망 표본 수는 0~9999 사이의 정수여야 합니다.");

    const { data, error } = await (await supabase()).rpc(
      "admin_set_course_stats",
      {
        p_course: courseId,
        p_ranks: ranks,
      },
    );
    if (error) {
      console.error("[api/admin/stats POST]", error.message);
      const missingFn =
        error.message.includes("Could not find the function") ||
        error.message.includes("does not exist");
      throw new AppError(
        missingFn
          ? "DB 마이그레이션(202611300002_admin_seed_stats.sql)을 Supabase SQL Editor에서 먼저 실행해 주세요."
          : error.message.includes("운영자") ||
              error.message.includes("강좌") ||
              error.message.includes("표본")
            ? error.message
            : `모의 표본을 저장하지 못했습니다. (${error.message})`,
        error.message.includes("운영자") ? 403 : 400,
      );
    }
    return Response.json(
      { stat: data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
