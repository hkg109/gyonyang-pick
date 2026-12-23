"use client";

import { Fragment, useRef, useState } from "react";
import Link from "next/link";
import { DEFAULT_FILTERS, SEMESTER, formatMeetings } from "@/lib/catalog";
import type { Course, Filters, Plan, Snapshot } from "@/lib/types";
import { Empty, Icon, Lock, Modal, Paw } from "./shared";

const DAYS = "월화수목금";
const HOURS = Array.from({ length: 13 }, (_, i) => i + 9);
const KINDS = ["대면", "SMART", "e-러닝"] as const;
const KIND_HINTS = { "대면": "캠퍼스에서 들어요", SMART: "온라인과 대면을 섞어 들어요", "e-러닝": "온라인으로 들어요" } as const;

export function ExploreConditions({
  filters,
  setFilters,
  busy,
  onRecommend,
  search,
}: {
  filters: Filters;
  setFilters: (f: Filters) => void;
  busy: boolean;
  onRecommend: () => void;
  search: Parameters<typeof CourseSearch>[0];
}) {
  const toggle = (key: string) =>
    setFilters({
      ...filters,
      available: filters.available.includes(key)
        ? filters.available.filter((x) => x !== key)
        : [...filters.available, key],
    });
  // Drag paints the rectangle between the first and current cell. Starting on an empty cell fills,
  // starting on a filled cell clears; cells outside the rectangle keep their state from drag start.
  const drag = useRef<{ day: number; hour: number; fill: boolean; base: string[] } | null>(null);
  const cellAt = (x: number, y: number) =>
    (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>("[data-cell]")
      ?.dataset.cell;
  function paint(to: string | undefined) {
    const d = drag.current;
    if (!d || !to) return;
    const [day, hour] = to.split("-").map(Number);
    const box = new Set<string>();
    for (let x = Math.min(d.day, day); x <= Math.max(d.day, day); x++)
      for (let h = Math.min(d.hour, hour); h <= Math.max(d.hour, hour); h++) box.add(`${x}-${h}`);
    const kept = d.base.filter((k) => !box.has(k));
    setFilters({ ...filters, available: d.fill ? [...kept, ...box] : kept });
  }
  const [mode, setMode] = useState<"recommend" | "search">("recommend");
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const go = (n: number) => {
    setStep(n);
    // The question replaces the old one, so move focus (and screen readers) to it.
    requestAnimationFrame(() => heading.current?.focus());
  };
  const creditsOk = filters.min >= 1 && filters.max <= 20 && filters.min <= filters.max;
  const steps = [
    {
      title: "언제 수업을 들을 수 있어요?",
      hint: "되는 시간을 누르거나 드래그해 칠해 주세요. 칠한 칸에서 시작하면 지워져요.",
      ok: filters.available.length > 0,
      body: (
        <div className="timeStep">
          <div
            className="timeGrid"
            onPointerDown={(e) => {
              const key = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]")?.dataset.cell;
              if (!key || e.button !== 0) return;
              e.preventDefault();
              const [day, hour] = key.split("-").map(Number);
              drag.current = { day, hour, fill: !filters.available.includes(key), base: filters.available };
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              paint(key);
            }}
            onPointerMove={(e) => drag.current && paint(cellAt(e.clientX, e.clientY))}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <span />
            {[...DAYS].map((d) => (
              <strong key={d}>{d}</strong>
            ))}
            {HOURS.map((hour) => (
              <Fragment key={hour}>
                <span className="hourLabel">{hour}:00</span>
                {[0, 1, 2, 3, 4].map((day) => {
                  const key = `${day}-${hour}`;
                  const on = filters.available.includes(key);
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`timeCell ${on ? "on" : ""}`}
                      aria-label={`${DAYS[day]}요일 ${hour}:00 ${on ? "수업 가능" : "수업 불가"}`}
                      aria-pressed={on}
                      data-cell={key}
                      // Pointer input is handled by the grid drag; detail 0 means Enter/Space.
                      onClick={(e) => e.detail === 0 && toggle(key)}
                    />
                  );
                })}
              </Fragment>
            ))}
          </div>
          <div className="legend">
            <span>
              <i className="on" />
              가능
            </span>
            <span>
              <i />
              불가
            </span>
            <button
              type="button"
              className="btn small outline pushRight"
              onClick={() =>
                setFilters({ ...filters, available: DEFAULT_FILTERS.available })
              }
            >
              전체 선택
            </button>
            <button
              type="button"
              className="btn small outline"
              onClick={() => setFilters({ ...filters, available: [] })}
            >
              전체 해제
            </button>
          </div>
        </div>
      ),
    },
    {
      title: "교양은 몇 학점 들을까요?",
      hint: "최대 20학점까지 고를 수 있어요.",
      ok: creditsOk,
      body: (
        <div className="creditRange">
          <label className="creditField" htmlFor="cmin">
            <span>최소 학점</span>
            <span className="creditInput">
          <input
            id="cmin"
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            value={filters.min || ""}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "") return setFilters({ ...filters, min: 0 });
              const n = Math.min(20, Math.max(0, Math.trunc(Number(raw))));
              setFilters({ ...filters, min: Number.isNaN(n) ? 0 : n });
            }}
            onBlur={() => {
              const min = Math.min(20, Math.max(1, filters.min || 1));
              const max = Math.min(20, Math.max(min, filters.max || min));
              setFilters({ ...filters, min, max });
            }}
            aria-label="최소 학점 (1~20)"
          />
              <span aria-hidden="true">학점</span>
            </span>
          </label>
          <span aria-hidden="true">~</span>
          <label className="creditField" htmlFor="cmax">
            <span>최대 학점</span>
            <span className="creditInput">
          <input
            id="cmax"
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            value={filters.max || ""}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "") return setFilters({ ...filters, max: 0 });
              const n = Math.min(20, Math.max(0, Math.trunc(Number(raw))));
              setFilters({ ...filters, max: Number.isNaN(n) ? 0 : n });
            }}
            onBlur={() => {
              const max = Math.min(20, Math.max(1, filters.max || 1));
              const min = Math.min(max, Math.max(1, filters.min || 1));
              setFilters({ ...filters, min, max });
            }}
            aria-label="최대 학점 (1~20)"
          />
              <span aria-hidden="true">학점</span>
            </span>
          </label>
        </div>
      ),
    },
    {
      title: "어떤 수업이 좋아요?",
      hint: "여러 개 골라도 돼요.",
      ok: filters.kinds.length > 0,
      body: (
        <Options
          name="kinds"
          multiple
          options={KINDS.map((k) => [k, k, KIND_HINTS[k]])}
          selected={filters.kinds}
          onPick={(k) =>
            setFilters({
              ...filters,
              kinds: filters.kinds.includes(k) ? filters.kinds.filter((x) => x !== k) : [...filters.kinds, k],
            })
          }
        />
      ),
    },
    {
      title: "과제는 얼마나 괜찮아요?",
      hint: "추천할 때 먼저 고려할게요.",
      ok: true,
      body: (
        <Options
          name="assignment"
          options={[[0, "적을수록 좋아요"], [1, "보통이면 괜찮아요"], [3, "상관없어요"]]}
          selected={[filters.assignment]}
          onPick={(assignment) => setFilters({ ...filters, assignment })}
        />
      ),
    },
    {
      title: "팀플은 어때요?",
      hint: "추천할 때 먼저 고려할게요.",
      ok: true,
      body: (
        <Options
          name="team"
          options={[[0, "없는 수업이 좋아요"], [3, "상관없어요"]]}
          selected={[filters.team]}
          onPick={(team) => setFilters({ ...filters, team })}
        />
      ),
    },
    {
      title: "언제 듣는 게 더 좋아요?",
      hint: "학년·학과 제한이나 시간이 겹치는 과목은 자동으로 빼 드려요.",
      ok: true,
      body: (
        <Options
          name="time"
          options={[["am", "오전"], ["pm", "오후"], ["any", "상관없어요"]]}
          selected={[filters.time]}
          onPick={(time) => setFilters({ ...filters, time })}
        />
      ),
    },
  ];
  const current = steps[step];
  const last = step === steps.length - 1;
  const ready = !busy && steps.every((s) => s.ok);
  return (
    <>
      <div className="card titleCard">
        <h1>교양탐색</h1>
        <div className="segment" role="group" aria-label="찾는 방법">
          {([["recommend", "추천받기"], ["search", "직접 검색"]] as const).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {mode === "search" ? (
        <CourseSearch {...search} />
      ) : (
        <section className="card stepCard" aria-labelledby="step-title">
          <div className="progress" role="img" aria-label={`${steps.length}단계 중 ${step + 1}단계`}>
            <i style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </div>
          <div>
            <h2 id="step-title" ref={heading} tabIndex={-1}>
              {current.title}
            </h2>
            <p className="muted">{current.hint}</p>
          </div>
          {current.body}
          <div className="stepActions">
            {step > 0 && (
              <button type="button" className="btn outline xl" onClick={() => go(step - 1)}>
                이전
              </button>
            )}
            <button
              type="button"
              className="btn primary xl grow"
              disabled={last ? !ready : !current.ok}
              onClick={() => (last ? onRecommend() : go(step + 1))}
            >
              {!last ? "다음" : busy ? "추천안을 찾고 있어요…" : "추천받기"}
            </button>
          </div>
          {!last && (
            <button type="button" className="linkButton center" disabled={!ready} onClick={onRecommend}>
              {busy ? "추천안을 찾고 있어요…" : "지금 조건으로 바로 추천받기"}
            </button>
          )}
        </section>
      )}
      <p className="muted small center">
        이미 들은 교양이 있나요?{" "}
        <Link className="textLink" href="/reviews">
          강의평 쓰고 젤리 받기
        </Link>
      </p>
    </>
  );
}

// Large tappable answers for one question; native radios/checkboxes keep keyboard and screen reader support.
function Options<T extends string | number>({
  name,
  options,
  selected,
  onPick,
  multiple = false,
}: {
  name: string;
  options: [T, string, string?][];
  selected: T[];
  onPick: (value: T) => void;
  multiple?: boolean;
}) {
  return (
    <div className="optionList" role="group" aria-labelledby="step-title">
      {options.map(([value, label, hint]) => {
        const on = selected.includes(value);
        return (
          <label className={`option ${on ? "on" : ""}`} key={value}>
            <input
              className="srOnly"
              type={multiple ? "checkbox" : "radio"}
              name={name}
              checked={on}
              onChange={() => onPick(value)}
            />
            <span>
              <strong>{label}</strong>
              {hint && <small>{hint}</small>}
            </span>
            {on && <Icon name="check" size={22} />}
          </label>
        );
      })}
    </div>
  );
}

function FavButton({
  course,
  on,
  onToggle,
}: {
  course: Course;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`favButton ${on ? "on" : ""}`}
      aria-pressed={on}
      aria-label={`${course.name} 즐겨찾기 ${on ? "해제" : "추가"}`}
      onClick={onToggle}
    >
      <Paw size={28} />
    </button>
  );
}

const kindGroup = (kind: Course["kind"]) =>
  kind.startsWith("SMART") ? "SMART" : kind.startsWith("e-러닝") ? "e-러닝" : "대면";
const PAGE = 30;

// Search all of this semester's courses by text and/or conditions, outside the recommendation.
export function CourseSearch({
  courses,
  favorites,
  favorite,
  search,
  setSearch,
}: {
  courses: Course[];
  favorites: string[];
  favorite: (id: string) => void;
  search: string;
  setSearch: (s: string) => void;
}) {
  const [kinds, setKinds] = useState<string[]>([]);
  const [lowWork, setLowWork] = useState(false);
  const [noTeam, setNoTeam] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const q = search.trim();
  const active = !!q || kinds.length > 0 || lowWork || noTeam;
  const matches = courses.filter(
    (c) =>
      c.semester === SEMESTER &&
      (!q || `${c.name} ${c.professor} ${c.code} ${c.area}`.includes(q)) &&
      (!kinds.length || kinds.includes(kindGroup(c.kind))) &&
      (!lowWork || c.assignment <= 1) &&
      (!noTeam || c.team === 0),
  );
  const toggleKind = (k: string) => {
    setKinds(kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k]);
    setShown(PAGE);
  };
  return (
    <section className="card searchCard" aria-labelledby="course-search">
      <div className="cardHead">
        <h2 id="course-search">과목 검색</h2>
        <span className="muted small">
          {active ? `${matches.length}개 과목` : "이번 학기 전체 과목에서 찾아요"}
        </span>
      </div>
      <label className="srOnly" htmlFor="q">
        과목명·교수명 검색
      </label>
      <div className="searchField">
        <Icon name="search" />
        <input
          id="q"
          type="search"
          placeholder="과목명·교수명·영역으로 찾아 즐겨찾기할 수 있어요"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setShown(PAGE);
          }}
        />
      </div>
      <div className="searchFilters" role="group" aria-label="검색 조건">
        <div className="searchFilterGroup" role="group" aria-label="강좌 유형">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k}
              className="choice"
              aria-pressed={kinds.includes(k)}
              onClick={() => toggleKind(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="searchFilterGroup" role="group" aria-label="수업 선호">
          <button
            type="button"
            className="choice"
            aria-pressed={lowWork}
            onClick={() => {
              setLowWork(!lowWork);
              setShown(PAGE);
            }}
          >
            과제 적게
          </button>
          <button
            type="button"
            className="choice"
            aria-pressed={noTeam}
            onClick={() => {
              setNoTeam(!noTeam);
              setShown(PAGE);
            }}
          >
            팀플 없는 수업
          </button>
        </div>
        {(active || kinds.length > 0) && (
          <button
            type="button"
            className="searchFilterReset"
            aria-label="검색 조건 초기화"
            title="검색 조건 초기화"
            onClick={() => {
              setSearch("");
              setKinds([]);
              setLowWork(false);
              setNoTeam(false);
              setShown(PAGE);
            }}
          >
            <Icon name="reset" size={15} />
            초기화
          </button>
        )}
      </div>
      {active && (
        <ul className="plainList">
          {matches.length ? (
            matches.slice(0, shown).map((c) => (
              <li className="listRow" key={c.id}>
                <div>
                  <strong>{c.name}</strong>
                  <span className="muted small">
                    {c.professor} · {c.kind} · {c.credits}학점 · {formatMeetings(c)} · {c.area} · 과제{" "}
                    {["없음", "적음", "보통", "많음"][c.assignment]} · 팀플{" "}
                    {["없음", "적음", "보통", "많음"][c.team]}
                  </span>
                </div>
                <FavButton course={c} on={favorites.includes(c.id)} onToggle={() => favorite(c.id)} />
              </li>
            ))
          ) : (
            <li className="muted">조건에 맞는 과목이 없어요.</li>
          )}
          {matches.length > shown && (
            <li>
              <button type="button" className="btn outline full" onClick={() => setShown(shown + PAGE)}>
                {matches.length - shown}개 더 보기
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

export function ExploreResults({
  filters,
  plans,
  tab,
  setTab,
  search,
  setSearch,
  courses,
  account,
  byId,
  favorite,
}: {
  filters: Filters;
  plans: Plan[] | null;
  tab: number;
  setTab: (n: number) => void;
  search: string;
  setSearch: (s: string) => void;
  courses: Course[];
  account: Snapshot["account"];
  byId: (id: string | null) => Course | undefined;
  favorite: (id: string) => void;
}) {
  const [locked, setLocked] = useState<string | null>(null);
  // null means no recommendation was requested yet (e.g. the results URL was opened directly).
  if (!plans)
    return (
      <div className="card">
        <Empty title="먼저 추천 조건을 골라 주세요">
          가능 시간과 원하는 조건을 고르면 추천안을 만들어 드려요.{" "}
          <Link className="textLink" href="/explore">
            조건 고르러 가기 →
          </Link>
        </Empty>
      </div>
    );
  const plan = plans[tab];
  // Reasons every course shares are shown once above the list instead of repeating on each row.
  const reasons = (id: string) => (plan?.reasons[id] ?? "").split(" · ").filter(Boolean);
  const common =
    plan && plan.ids.length > 1
      ? reasons(plan.ids[0]).filter((r) => plan.ids.every((id) => reasons(id).includes(r)))
      : [];
  const chips = [
    `가능 시간 ${filters.available.length}칸`,
    `${filters.min}~${filters.max}학점`,
    filters.kinds.join(" · "),
    ["과제 적게", "과제 보통", "", ""][filters.assignment],
    filters.team === 0 ? "팀플 없는 수업" : "",
    { am: "오전 선호", pm: "오후 선호", any: "" }[filters.time],
  ].filter(Boolean);
  return (
    <>
      <div className="card titleCard">
        <div>
          <h1>이런 교양은 어때요?</h1>
          <p>{chips.join(" · ")}</p>
        </div>
        <Link className="btn outline small" href="/explore">
          조건 다시 고르기
        </Link>
      </div>

      <div className="card stack">
        <div className="cardHead">
          <h2>추천안</h2>
          {plan && (
            <span className="muted small">합계 {plan.credits}학점 · 시간 겹침 없음</span>
          )}
        </div>
        {account.paid && plans.length > 1 ? (
          <div className="tabs" role="tablist" aria-label="추천안 유형">
            {plans.map((p, i) => (
              <button
                type="button"
                role="tab"
                aria-selected={tab === i}
                key={i}
                className={`tab ${tab === i ? "on" : ""}`}
                onClick={() => setTab(i)}
              >
                <strong>{p.label}</strong> · 합계 {p.credits}학점
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="tabs">
              <span className="tab on">
                <strong>{plan?.label ?? "내 성향 맞춤 추천안"}</strong>
              </span>
              {!account.paid && (
                <>
                  <button type="button" className="tab locked" aria-haspopup="dialog" onClick={() => setLocked("안정 추천안")}>
                    안정 추천안 <Lock />
                  </button>
                  <button type="button" className="tab locked" aria-haspopup="dialog" onClick={() => setLocked("도전 추천안")}>
                    도전 추천안 <Lock />
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {plan && (
          <p className="muted">
            {common.length > 0 && `공통점: ${common.join(" · ")}. `}
            {!plan.classified && "아직 모의지원 표본이 적어 안정·도전 분류를 보류했어요."}
          </p>
        )}
        {plan ? (
          <ul className="plainList">
            {plan.ids.map((id) => {
              const c = byId(id)!;
              const own = reasons(id).filter((r) => !common.includes(r));
              const warn = ["e-러닝 C", "e-러닝 D"].includes(c.kind);
              return (
                <li className="courseItem" key={id}>
                  <div className="courseBody">
                    <strong>{c.name}</strong>
                    <span className="muted small">
                      {formatMeetings(c)} · {c.professor} · {c.credits}학점 · {c.kind} · {c.area}
                    </span>
                    {own.length > 0 && <span className="accentText small">{own.join(" · ")}</span>}
                    {warn && (
                      <span className="warnText">
                        학점교류 e-러닝(타입 C·D)은 학기당 1강좌만 들을 수 있고, 매
                        학기 개설되지 않아 재수강이 어려울 수 있어요.
                      </span>
                    )}
                  </div>
                  <FavButton
                    course={c}
                    on={account.favorites.includes(id)}
                    onToggle={() => favorite(id)}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="조건에 맞는 추천안이 없어요">
            가능 시간을 넓히거나 학점·강좌 유형을 조정해 주세요.{" "}
            <Link className="textLink" href="/explore">
              조건 다시 고르기 →
            </Link>
          </Empty>
        )}
        <div className="bottomBar">
          <span className="muted small">
            <Paw size={16} /> 발자국을 누른 과목을 내 리포트에서 지망으로 정할 수 있어요.
          </span>
          <Link href="/my-report" className="btn primary">
            즐겨찾기 {account.favorites.length}개 · 내 리포트로
          </Link>
        </div>
      </div>

      <CourseSearch
        courses={courses}
        favorites={account.favorites}
        favorite={favorite}
        search={search}
        setSearch={setSearch}
      />
      {locked && (
        <Modal title={`${locked}은 잠겨 있어요`} eyebrow="추천안 잠금 해제" onClose={() => setLocked(null)}>
          <p>
            젤리를 한 번 충전하면 <strong>안정·소신·도전 추천안 3개</strong>가 모두 열려요. 안정 추천안은 경쟁 부담이 낮은
            조합, 도전 추천안은 인기 과목을 포함한 조합이에요.
          </p>
          <div className="costTable">
            <div>
              <span>기본</span>
              <b>젤리 5개 · 5,000원</b>
            </div>
            <div>
              <span>더 많이</span>
              <b>젤리 12개 · 10,000원</b>
            </div>
          </div>
          <p className="note">충전한 젤리는 유효기간 없이 리포트 열람과 지망 변경에 쓸 수 있어요.</p>
          <div className="modalActions">
            <button type="button" className="btn outline lg" onClick={() => setLocked(null)}>
              닫기
            </button>
            <Link className="btn primary lg" href="/jelly#charge" onClick={() => setLocked(null)}>
              결제하기
            </Link>
          </div>
        </Modal>
      )}
    </>
  );
}
