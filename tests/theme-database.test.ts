import { afterAll, beforeAll, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated;
    create table public.operators(user_id text primary key);
    create function public.current_user_id() returns text language sql as $$ select current_setting('test.actor', true) $$;
    insert into public.operators values ('admin');`);
  await db.exec(await readFile(new URL("../supabase/migrations/202612020002_site_theme.sql", import.meta.url), "utf8"));
}, 30000);
afterAll(async () => { await db?.close(); });

it("비회원은 색상을 읽을 수 있지만 일반 이용자는 수정할 수 없다", async () => {
  await db.exec("set role anon");
  expect((await db.query<{ primary_color: string }>("select primary_color from site_settings")).rows[0].primary_color).toBe("#1a53ff");
  await expect(db.exec("update site_settings set primary_color='#000000'")).rejects.toThrow(/permission denied/);
  await expect(db.exec("select admin_set_site_color('#000000')")).rejects.toThrow(/permission denied/);
  await db.exec("reset role; set role authenticated; set test.actor='member'");
  await expect(db.exec("select admin_set_site_color('#000000')")).rejects.toThrow(/운영자/);
  await db.exec("reset role");
});
it("운영자 변경은 저장되고 잘못된 입력은 거부된다", async () => {
  await db.exec("set role authenticated; set test.actor='admin'");
  await db.exec("select admin_set_site_color('#ff8800')");
  await expect(db.exec("select admin_set_site_color('red')")).rejects.toThrow(/HEX/);
  await expect(db.exec("select admin_set_site_color(null)")).rejects.toThrow(/HEX/);
  await db.exec("reset role; set role anon");
  expect((await db.query<{ primary_color: string }>("select primary_color from site_settings")).rows[0].primary_color).toBe("#ff8800");
  await db.exec("reset role");
});
