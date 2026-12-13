import { describe, expect, it } from "vitest";
import { CATALOG, SEMESTER } from "../src/lib/catalog";
import { decodeGuest, encodeGuest, mutateGuest, newGuest } from "../src/lib/guest";

const [a, b] = CATALOG.filter((c) => c.semester === SEMESTER);
const id = () => crypto.randomUUID();

describe("로그인 없이 둘러보기", () => {
  it("쿠키는 그대로 복원되고, 고치거나 다른 키로 서명하면 거부한다", () => {
    const guest = newGuest(id());
    const value = encodeGuest(guest, "secret");
    expect(decodeGuest(value, "secret")).toEqual(guest);
    const forged = Buffer.from(JSON.stringify({ ...guest, balance: 999, paid: true })).toString("base64url");
    expect(decodeGuest(`${forged}.${value.split(".")[1]}`, "secret")).toBeNull();
    expect(decodeGuest(value, "other")).toBeNull();
    for (const bad of [undefined, "", "x", "x.y"]) expect(decodeGuest(bad, "secret")).toBeNull();
  });
  it("지망 저장과 리포트 열람은 되고, 다른 학생에게 영향을 주는 동작은 막는다", () => {
    const guest = newGuest(id());
    mutateGuest(guest, { type: "favorite", courseId: a.id }, id(), CATALOG);
    mutateGuest(guest, { type: "save", ranks: [a.id, null, null], version: 0 }, id(), CATALOG);
    mutateGuest(guest, { type: "open", courseId: a.id }, id(), CATALOG);
    expect(guest).toMatchObject({ balance: 4, unlocked: [a.id] });
    expect(() => mutateGuest(guest, { type: "open", courseId: b.id }, id(), CATALOG)).toThrow();
    expect(() => mutateGuest(guest, { type: "sample", ranks: [a.id, null, null] }, id(), CATALOG)).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(guest.balance).toBe(4);
  });
  it("쿠키 한도를 넘으면 저장하지 않고 안내한다", () => {
    const guest = newGuest(id());
    guest.favorites = Array.from({ length: 200 }, (_, i) => `hy-seoul-2026-2-${i}`);
    expect(() => encodeGuest(guest, "secret")).toThrow(expect.objectContaining({ status: 409 }));
  });
});
