"use client";

import { Fragment, useRef, useState } from "react";
import Link from "next/link";
import { DEFAULT_FILTERS, SEMESTER } from "@/lib/catalog";
import type { Course, Filters, Plan, Snapshot } from "@/lib/types";
import { Choice, Empty, Icon, Lock, Modal, Paw } from "./shared";

const DAYS = "월화수목금";
const HOURS = Array.from({ length: 13 }, (_, i) => i + 9);
const KINDS = ["대면", "SMART", "e-러닝"] as const;
const KIND_ICONS = { "대면": "book", SMART: "monitor", "e-러닝": "play" } as const;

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
  return (
    <>
      <div className="card titleCard">
        <div>
          <span className="stepLabel">STEP 1 / 2 · 조건 고르기</span>
          <h1>교양탐색</h1>
          <p>조건을 고르면 시간이 겹치지 않는 교양 추천안을 만들어 드려요.</p>
        </div>
        <Link className="btn outline" href="/reviews">
          이미 들은 교양이 있나요? 강의평 입력하고 무료 젤리 받기 →
        </Link>
      </div>
      <CourseSearch {...search} />
      <div className="exploreLayout">
        <section className="card timeCard" aria-labelledby="tt">
          <div className="cardHead">
            <h2 id="tt">수업 가능 시간</h2>
            <span className="muted">{filters.available.length}칸 선택</span>
          </div>
          <p className="muted narrowText">
            수업을 들을 수 있는 시간을 누르거나 드래그해서 한 번에 칠하세요. 칠한 칸에서
            시작하면 지워져요. 칠하지 않은 시간에는 과목을 넣지 않아요.
          </p>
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
              수업 가능
            </span>
            <span>
              <i />
              수업 불가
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
        </section>
        <aside className="card filterCard" aria-label="추천 조건">
          <div className="filterHeading">
            <span className="filterHeadingIcon"><Icon name="sliders" size={22} /></span>
            <div>
              <h2>내 추천 조건</h2>
              <p>나에게 맞는 수업 스타일을 골라보세요.</p>
            </div>
          </div>
          <section className="filterSection">
            <div className="filterSectionHeading">
              <h3><Icon name="graduation" size={19} />들을 교양 학점</h3>
              <span className="tag soft">최대 20학점</span>
            </div>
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
              <span className="creditSeparator" aria-hidden="true">~</span>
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
          </section>
          <fieldset className="filterSection">
            <legend className="filterSectionHeading">
              <span><Icon name="book" size={18} />강좌 유형</span>
              <span className="filterHint">복수 선택 가능</span>
            </legend>
            <div className="courseTypeOptions">
              {KINDS.map((kind) => {
                const on = filters.kinds.includes(kind);
                return (
                  <label className={`courseTypeOption ${on ? "on" : ""}`} key={kind}>
                    <input
                      className="srOnly"
                      type="checkbox"
                      aria-label={kind}
                      checked={on}
                      onChange={() =>
                        setFilters({
                          ...filters,
                          kinds: on
                            ? filters.kinds.filter((k) => k !== kind)
                            : [...filters.kinds, kind],
                        })
                      }
                    />
                    <Icon name={KIND_ICONS[kind]} size={23} />
                    <strong>{kind}</strong>
                    <span>{kind === "대면" ? "캠퍼스 수업" : kind === "SMART" ? "온·오프라인" : "온라인 강의"}</span>
                    <span className="courseTypeCheck" aria-hidden="true"><Icon name="check" size={12} /></span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset className="filterSection preferenceSection">
            <legend className="filterSectionHeading"><span><Icon name="sliders" size={18} />선호 조건</span></legend>
            <div className="preferenceRow">
            <span className="preferenceLabel"><Icon name="clipboard" size={18} />과제 부담</span>
            <Choice
              values={[
                [0, "적게"],
                [1, "보통"],
                [3, "상관없음"],
              ]}
              value={filters.assignment}
              onChange={(n) => setFilters({ ...filters, assignment: Number(n) })}
            />
            </div>
            <div className="preferenceRow">
            <span className="preferenceLabel"><Icon name="user" size={18} />팀플</span>
            <Choice
              values={[
                [0, "없는 수업"],
                [3, "상관없음"],
              ]}
              value={filters.team}
              onChange={(n) => setFilters({ ...filters, team: Number(n) })}
            />
            </div>
            <div className="preferenceRow">
            <span className="preferenceLabel"><Icon name="clock" size={18} />선호 시간대</span>
            <Choice
              values={[
                ["am", "오전"],
                ["pm", "오후"],
                ["any", "상관없음"],
              ]}
              value={filters.time}
              onChange={(n) => setFilters({ ...filters, time: n as Filters["time"] })}
            />
            </div>
          </fieldset>
          <div className="filterRules">
            <strong><Icon name="shield" size={17} />이 조건은 자동으로 확인해요</strong>
            <ul>
              <li>가능 시간·시간 충돌·학점 범위</li>
              <li>e-러닝 C·D 합계 1강좌 · 유학생 e-러닝 1개</li>
              <li>학년·학과·국적·P/F 수강 제한</li>
            </ul>
          </div>
          <button
            type="button"
            className="btn primary full xl pushDown filterRecommend"
            disabled={
              busy ||
              !filters.available.length ||
              !filters.kinds.length ||
              filters.min < 1 ||
              filters.max > 20 ||
              filters.min > filters.max
            }
            onClick={onRecommend}
          >
            <Icon name="compass" size={19} />
            {busy ? "추천안을 찾고 있어요…" : "이 조건으로 추천받기"}
            <Icon name="arrow" size={18} />
          </button>
        </aside>
      </div>
    </>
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
      <Paw size={34} />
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
          {active ? `${matches.length}개 과목` : "조건을 고르거나 검색어를 입력하면 전체 과목에서 찾아요"}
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
              className="choice searchFilterChip"
              aria-pressed={kinds.includes(k)}
              onClick={() => toggleKind(k)}
            >
              <Icon name={kinds.includes(k) ? "check" : KIND_ICONS[k]} size={17} />
              {k}
            </button>
          ))}
        </div>
        <span className="searchFilterDivider" aria-hidden="true" />
        <div className="searchFilterGroup" role="group" aria-label="수업 선호">
          <button
            type="button"
            className="choice searchFilterChip"
            aria-pressed={lowWork}
            onClick={() => {
              setLowWork(!lowWork);
              setShown(PAGE);
            }}
          >
            <Icon name={lowWork ? "check" : "clipboard"} size={17} />
            과제 적게
          </button>
          <button
            type="button"
            className="choice searchFilterChip"
            aria-pressed={noTeam}
            onClick={() => {
              setNoTeam(!noTeam);
              setShown(PAGE);
            }}
          >
            <Icon name={noTeam ? "check" : "user"} size={17} />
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
                    {c.professor} · {c.kind} · {c.credits}학점 · {c.area} · 과제{" "}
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
      <div className="card titleCard column">
        <div className="rowBetween">
          <div>
            <span className="stepLabel">STEP 2 / 2 · 추천안</span>
            <h1>교양 추천안</h1>
          </div>
          <Link className="btn outline" href="/explore">
            ← 조건 다시 고르기
          </Link>
        </div>
        <div className="chips">
          {chips.map((c) => (
            <span className="chip" key={c}>
              {c}
            </span>
          ))}
        </div>
      </div>

      <CourseSearch
        courses={courses}
        favorites={account.favorites}
        favorite={favorite}
        search={search}
        setSearch={setSearch}
      />

      <div className="card stack">
        <div className="cardHead">
          <h2>추천안</h2>
          {plan && (
            <span className="muted">합계 {plan.credits}학점 · 시간 충돌 없음</span>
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
            {!account.paid && (
              <div className="unlockBanner">
                <span>테스트 충전 이력이 있으면 추천안 최대 3개가 열려요.</span>
                <Link href="/jelly" className="btn outline small">
                  젤리 알아보기
                </Link>
              </div>
            )}
          </>
        )}
        {plan && (
          <p className="softNotice">
            {plan.classified
              ? "선호 조건과 모의지원 표본을 참고한 추천안이에요."
              : "아직 모의지원 표본이 적어 안정·도전 분류를 보류했어요."}
          </p>
        )}
        {plan ? (
          <ul className="plainList">
            {plan.ids.map((id) => {
              const c = byId(id)!;
              const warn = ["e-러닝 C", "e-러닝 D"].includes(c.kind);
              return (
                <li className="courseItem" key={id}>
                  <div className="courseBody">
                    <div className="courseTitle">
                      <strong>{c.name}</strong>
                      <span className="tag">{c.kind}</span>
                      <span className="tag">{c.area}</span>
                    </div>
                    <span className="muted">
                      {c.credits}학점 ·{" "}
                      {c.meetings
                        .map((m) => `${DAYS[m.day]} ${m.start}:00–${m.end}:00`)
                        .join(" / ") || "정해진 수업 시간 없음"}{" "}
                      · {c.professor}
                    </span>
                    {plan.reasons[id] && (
                      <span className="reason">추천 이유 · {plan.reasons[id]}</span>
                    )}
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
          <span>
            모의 경쟁률은 교양탐색에서 보여주지 않아요. <Paw size={16} /> 즐겨찾기한
            과목은 내 리포트에서 1·2·3지망 후보가 됩니다.
          </span>
          <Link href="/my-report" className="btn primary">
            즐겨찾기 {account.favorites.length}개 · 내 리포트로
          </Link>
        </div>
      </div>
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
