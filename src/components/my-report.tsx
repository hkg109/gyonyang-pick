"use client";

import { useState } from "react";
import Link from "next/link";
import { courseMeta, formatMeetings } from "@/lib/catalog";
import type { Course, Mutation, Snapshot } from "@/lib/types";
import { Empty, Icon, date } from "./shared";

// Calls the AI only on request (it costs money); the answer is tied to the candidates it was asked about.
function AdviceBox({ draft }: { draft: (string | null)[] }) {
  const key = JSON.stringify(draft);
  const [answer, setAnswer] = useState<{ key: string; text: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function ask() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ranks: draft }),
      });
      // A route that is not deployed yet returns the app's HTML page instead of JSON.
      const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
      if (!data || !res.ok || typeof data.text !== "string")
        throw new Error(data?.error ?? "지금은 AI 도우미를 쓸 수 없어요.");
      setAnswer({ key, text: data.text });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="aiBox" aria-live="polite">
      <div className="cardHead">
        <strong>AI 지망 도우미</strong>
        <button type="button" className="btn outline small" disabled={loading} onClick={() => void ask()}>
          {loading ? "생각하는 중…" : answer?.key === key ? "다시 물어보기" : "AI에게 물어보기"}
        </button>
      </div>
      {answer?.key === key ? (
        <p>{answer.text}</p>
      ) : (
        <p className="muted small">지금 고른 1·2·3지망 순서가 괜찮은지 모의 경쟁률을 바탕으로 짧게 알려 드려요. 젤리는 쓰지 않아요.</p>
      )}
      {error && <p className="dangerText small">{error}</p>}
      <span className="muted small">모의 경쟁률은 이용자 지망으로 추정한 값이에요. 하루 5번까지 물어볼 수 있어요.</span>
    </div>
  );
}

// "지망에 담기" opens a small menu to choose the rank (design reference p.2).
function PickMenu({ course, onPick }: { course: Course; onPick: (i: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="rowMenu"
      // Safari (iPad/iPhone) does not focus a tapped button, so the blur below would close the menu before the tap lands.
      onMouseDown={(e) => e.preventDefault()}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      <button
        type="button"
        className="btn small soft"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${course.name} 지망에 담기`}
        onClick={() => setOpen(!open)}
      >
        지망에 담기
      </button>
      {open && (
        <div className="rowMenuList below" role="menu">
          {[0, 1, 2].map((i) => (
            <button
              type="button"
              role="menuitem"
              key={i}
              autoFocus={i === 0}
              onClick={() => {
                setOpen(false);
                onPick(i);
              }}
            >
              {i + 1}지망
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MyReportPage({
  state,
  draft,
  setRank,
  dirty,
  busy,
  byId,
  openReport,
  act,
}: {
  state: Snapshot;
  draft: (string | null)[];
  setRank: (rank: number, id: string | null) => void;
  dirty: boolean;
  busy: boolean;
  byId: (id: string | null) => Course | undefined;
  openReport: (course: Course) => Promise<void>;
  act: (action: Mutation, message?: string) => Promise<Snapshot | null>;
}) {
  const account = state.account;
  const waiting = account.favorites.filter((id) => !draft.includes(id));
  const [editing, setEditing] = useState(false);
  const firstSave = !account.saved;
  // Same courses in a new order are free (server rule); only a change of courses costs a jelly.
  const courseSet = (r: (string | null)[]) => JSON.stringify(r.filter(Boolean).sort());
  const reorderOnly = !firstSave && dirty && courseSet(draft) === courseSet(account.ranks);
  const free = firstSave || reorderOnly;
  const losing = account.ranks.filter(
    (id): id is string => !!id && account.unlocked.includes(id) && !draft.includes(id),
  );
  const message = dirty
    ? firstSave
      ? "첫 지망 저장은 무료예요. 젤리 없이 시작하세요."
      : reorderOnly
        ? "같은 과목의 순서만 바꿨어요. 젤리 없이 저장돼요."
        : "변경 사항이 있어요. 저장하면 젤리 1개가 차감돼요. (과목과 순위를 함께 바꿔도 1개)"
    : firstSave
      ? "즐겨찾기에서 1지망부터 순서대로 골라 주세요."
      : state.mode === "guest"
        ? "지망을 저장했어요. 둘러보기 지망은 모의 경쟁률에 반영되지 않아요."
        : "지망을 저장했어요. 바뀐 지망은 다음 모의 경쟁률 집계에 반영돼요.";
  return (
    <>
      <div className="card titleCard">
        <div>
          <h1>내 리포트</h1>
          <p>모의 경쟁률 {date(state.updatedAt)} 갱신</p>
        </div>
      </div>

      <section className="card stack" aria-labelledby="slots">
        <div className="cardHead">
          <div>
            <h2 id="slots">내 지망</h2>
            <p className="muted small">{firstSave ? "첫 저장은 무료예요" : "과목을 바꾸면 젤리 1개, 순서만 바꾸면 무료예요"}</p>
          </div>
          <button
            type="button"
            className="btn outline small"
            aria-pressed={editing}
            onClick={() => setEditing(!editing)}
          >
            {editing ? "완료" : "편집"}
          </button>
        </div>
        <ul className="plainList">
          {draft.map((id, i) => {
            const c = byId(id);
            const savedHere = account.saved && account.ranks[i] === id;
            // Swap with the neighbour using the same setRank rule as PickMenu.
            const move = (to: number) => {
              if (id) setRank(to, id);
            };
            return (
              <li className="wishRow" key={i}>
                <span className="rankNumber" aria-label={`${i + 1}지망`}>{i + 1}</span>
                <div className="wishBody">
                  {c ? (
                    <>
                      <strong>{c.name}</strong>
                      <span className="muted small">
                        {formatMeetings(c)} · {c.professor}
                      </span>
                    </>
                  ) : (
                    <span className="muted">아래 즐겨찾기에서 담아 주세요</span>
                  )}
                </div>
                <div className="wishAction">
                  {c && editing ? (
                    <>
                      <button
                        type="button"
                        className="iconButton small"
                        aria-label={`${c.name} 한 순위 올리기`}
                        disabled={i === 0}
                        onClick={() => move(i - 1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="iconButton small"
                        aria-label={`${c.name} 한 순위 내리기`}
                        disabled={i === 2 || !draft[i + 1]}
                        onClick={() => move(i + 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="iconButton small removeButton"
                        aria-label={`${i + 1}지망에서 빼기`}
                        title="지망에서 빼기"
                        onClick={() => setRank(i, null)}
                      >
                        −
                      </button>
                    </>
                  ) : c && savedHere ? (
                    <button
                      type="button"
                      className={`btn small ${account.unlocked.includes(c.id) ? "outline" : "soft"}`}
                      disabled={busy}
                      onClick={() => void openReport(c)}
                    >
                      {account.unlocked.includes(c.id) ? "다시 보기 · 무료" : "리포트 열기 · 젤리 1개"}
                    </button>
                  ) : c ? (
                    <span className="muted small">저장 후 열람</span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        {dirty && draft.some(Boolean) && <AdviceBox draft={draft} />}
        <div className="saveBar">
          <span className={dirty ? "" : "muted"}>
            {message}
            {dirty && losing.length > 0 && (
              <span className="dangerText block">
                지망에서 빼는 {losing.map((id) => byId(id)?.name).join(", ")} 리포트는 다시 지망에 넣기 전까지 볼 수 없어요.
              </span>
            )}
          </span>
          {dirty || firstSave ? (
            <button
              type="button"
              className="btn primary lg"
              disabled={busy || !dirty || (firstSave && !draft.some(Boolean))}
              onClick={() =>
                void act(
                  { type: "save", ranks: draft, version: account.version },
                  firstSave
                    ? "첫 지망을 무료로 저장했어요."
                    : reorderOnly
                      ? "지망 순서를 바꿨어요. 젤리는 쓰지 않았어요."
                      : "지망을 변경했어요. 젤리 1개를 사용했어요.",
                )
              }
            >
              {busy ? "저장 중…" : free ? "무료로 저장" : "지망 저장 · 젤리 1개"}
            </button>
          ) : (
            <span className="savedBadge"><Icon name="check" />저장됨</span>
          )}
        </div>
      </section>

      <section className="card stack" aria-labelledby="favs">
        <div className="cardHead">
          <h2 id="favs">즐겨찾기 {waiting.length}</h2>
          <Link className="textLink" href="/explore">
            더 찾기
          </Link>
        </div>
        {!account.favorites.length ? (
          <Empty title="아직 찜한 교양이 없어요">
            교양탐색에서 마음에 드는 과목의 발자국을 눌러 주세요.
          </Empty>
        ) : !waiting.length ? (
          <p className="muted">즐겨찾기한 교양을 모두 지망에 담았어요.</p>
        ) : (
          <ul className="plainList">
            {waiting.map((id) => {
              const c = byId(id);
              if (!c) return null;
              return (
                <li className="listRow" key={id}>
                  <div>
                    <strong>{c.name}</strong>
                    <span className="muted small">{courseMeta(c)}</span>
                  </div>
                  <PickMenu course={c} onPick={(i) => setRank(i, id)} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

    </>
  );
}
