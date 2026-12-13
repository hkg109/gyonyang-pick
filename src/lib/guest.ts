import { createHmac, timingSafeEqual } from "node:crypto";
import { addEntry, AppError, mutate, newAccount } from "./domain";
import type { Account, Course, Mutation } from "./types";

// A guest (no login) lives only in this signed cookie: nothing is written to the DB, so guests never
// touch the mock-competition numbers. Signed so a visitor cannot edit the jelly balance or paid flag.
export const GUEST_COOKIE = "gyonyang_guest";
const GUEST_JELLY = 5;
const MAX_COOKIE = 3800; // browsers drop cookies over 4096 bytes

const sign = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(`guest:${payload}`).digest("base64url");

export function newGuest(id: string): Account {
  const account = { ...newAccount(id), email: "로그인 없이 둘러보는 중" };
  addEntry(account, GUEST_JELLY, "둘러보기용 젤리");
  return account;
}
export function encodeGuest(account: Account, secret: string) {
  const payload = Buffer.from(JSON.stringify({ ...account, receipts: {} })).toString("base64url");
  const value = `${payload}.${sign(payload, secret)}`;
  if (value.length > MAX_COOKIE)
    throw new AppError("둘러보기에서는 더 담을 수 없어요. 로그인하면 제한 없이 쓸 수 있어요.", 409);
  return value;
}
export function decodeGuest(value: string | undefined, secret: string): Account | null {
  const [payload, signature] = (value ?? "").split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}
export function mutateGuest(account: Account, action: Mutation, requestId: string, catalog: Course[]) {
  // These feed data shared with other students, so they need a verified school account.
  if (["sample", "review", "report"].includes(action.type))
    throw new AppError("표본 제출·강의평 작성·신고는 로그인 후 할 수 있어요.", 403);
  mutate(account, action, requestId, catalog);
}
