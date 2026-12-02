import { AppError } from "@/lib/domain";
import { DEFAULT_COLOR, normalizeColor } from "@/lib/theme";
import { assertLocal, assertOrigin, configured, demoTransaction, failure, requireAdmin, supabase } from "@/lib/server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    if (!configured()) {
      assertLocal(request);
      const color = await demoTransaction((db) => normalizeColor(db.siteColor) ?? DEFAULT_COLOR);
      return Response.json({ color }, { headers });
    }
    const { data, error } = await (await supabase()).from("site_settings").select("primary_color").eq("id", true).single();
    if (error) throw new AppError("사이트 색상 설정을 불러오지 못했어요. DB 마이그레이션을 확인해 주세요.", 503);
    return Response.json({ color: normalizeColor(data.primary_color) ?? DEFAULT_COLOR }, { headers });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    assertOrigin(request);
    await requireAdmin(request, true);
    const color = normalizeColor((await request.json())?.color);
    if (!color) throw new AppError("#1a53ff처럼 6자리 HEX 색상을 입력해 주세요.");
    if (!configured()) {
      assertLocal(request);
      await demoTransaction((db) => { db.siteColor = color; });
      return Response.json({ color }, { headers });
    }
    const { error } = await (await supabase()).rpc("admin_set_site_color", { p_color: color });
    if (error) throw new AppError("색상을 저장하지 못했어요. 운영자 권한과 DB 마이그레이션을 확인해 주세요.", 400);
    return Response.json({ color }, { headers });
  } catch (error) {
    return failure(error);
  }
}
