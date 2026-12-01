"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { Course, Snapshot } from "@/lib/types";
import { Icon, Paw } from "./shared";

// Same breakpoint as the home scroll-snap rule in globals.css.
const PAGED = "(min-width: 641px) and (min-height: 600px)";

// A small wheel turn, swipe or arrow/Page key moves one whole section.
function useSectionPaging() {
  useEffect(() => {
    const media = matchMedia(PAGED);
    let lastMove = 0;
    let lastWheel = 0;
    let touchY: number | null = null;
    const sections = () => [
      ...document.querySelectorAll<HTMLElement>("#content > section, .homeRoot .footer"),
    ];
    // Returns false when the current section is taller than the screen and still has room to scroll natively.
    function go(dir: 1 | -1) {
      const list = sections();
      const y = scrollY;
      const current = list.reduce((best, s, i) =>
        Math.abs(s.offsetTop - y) < Math.abs(list[best].offsetTop - y) ? i : best, 0);
      const box = list[current].getBoundingClientRect();
      if (dir === 1 && box.bottom > innerHeight + 2) return false;
      if (dir === -1 && box.top < -2) return false;
      const target = list[Math.min(list.length - 1, Math.max(0, current + dir))];
      target.scrollIntoView({ behavior: "smooth", block: target.matches(".footer") ? "end" : "start" });
      lastMove = Date.now();
      return true;
    }
    function onWheel(e: WheelEvent) {
      if (!media.matches || Math.abs(e.deltaY) < 4 || document.querySelector("dialog[open]")) return;
      const now = Date.now();
      const streaming = now - lastWheel < 250;
      lastWheel = now;
      // Trackpads keep firing during inertia; ignore that tail instead of skipping two sections.
      if (streaming && now - lastMove < 1500) return e.preventDefault();
      if (go(e.deltaY > 0 ? 1 : -1)) e.preventDefault();
    }
    function onKey(e: KeyboardEvent) {
      const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key] as 1 | -1 | undefined;
      const target = e.target as HTMLElement;
      if (!dir || !media.matches || document.querySelector("dialog[open]")) return;
      if (target.closest("input, select, textarea, [role=tablist]")) return;
      if (Date.now() - lastMove < 600 || go(dir)) e.preventDefault();
    }
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0].clientY);
    function onTouchEnd(e: TouchEvent) {
      if (touchY === null || !media.matches) return;
      const dy = touchY - e.changedTouches[0].clientY;
      touchY = null;
      if (Math.abs(dy) > 30) go(dy > 0 ? 1 : -1);
    }
    addEventListener("wheel", onWheel, { passive: false });
    addEventListener("keydown", onKey);
    addEventListener("touchstart", onTouchStart, { passive: true });
    addEventListener("touchend", onTouchEnd);
    return () => {
      removeEventListener("wheel", onWheel);
      removeEventListener("keydown", onKey);
      removeEventListener("touchstart", onTouchStart);
      removeEventListener("touchend", onTouchEnd);
    };
  }, []);
}

const Next = ({ href }: { href: string }) => (
  <a href={href} className="nextHint" aria-label="다음 섹션으로">
    <span>다음</span>
    <svg width="16" height="10" viewBox="0 0 16 10" aria-hidden="true">
      <path
        d="M2 2l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </a>
);

const DAY = "월화수";
const H = 24; // px per hour in the preview
const BUSY = [
  { day: 0, start: 9, end: 11 },
  { day: 1, start: 10, end: 12 },
  { day: 2, start: 13, end: 15 },
  { day: 0, start: 14, end: 16 },
];
// Shows the user's 1st pick in an empty slot (blue) beside their other classes (gray).
// Falls back to an example slot when the pick has no Mon–Wed class time.
function TimetablePreview({ pick }: { pick?: Course }) {
  const m = pick?.meetings.find((x) => x.day <= 2 && x.start >= 9 && x.end <= 18);
  const slot = m
    ? { day: m.day, start: m.start, end: m.end, name: pick!.name, example: false }
    : { day: 1, start: 15, end: 17, name: "20대의논어읽기", example: true };
  const busy = BUSY.filter((b) => b.day !== slot.day || b.end <= slot.start || b.start >= slot.end);
  const pos = (b: { start: number; end: number }) => ({ top: (b.start - 9) * H, height: (b.end - b.start) * H });
  return (
    <div className="timetableWrap">
      <div className="timetableCard">
        <div className="timetableHead">
          <strong>내 시간표</strong>
          <span>{slot.example ? "예시" : "1지망"}</span>
        </div>
        <div className="timetableGrid">
          <div className="ttHours" aria-hidden="true">
            {[9, 11, 13, 15, 17].map((h) => (
              <span key={h} style={{ top: (h - 9) * H }}>
                {h}
              </span>
            ))}
          </div>
          {[...DAY].map((d, day) => (
            <div className="ttDay" key={d}>
              <b>{d}</b>
              <div className="ttCol" style={{ height: 9 * H }}>
                {busy
                  .filter((b) => b.day === day)
                  .map((b) => (
                    <i key={b.start} className="ttBusy" style={pos(b)} />
                  ))}
                {slot.day === day && (
                  <div className="ttPick" style={pos(slot)}>
                    <strong>{slot.name}</strong>
                    <span>
                      {slot.start}:00 - {slot.end}:00
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="ttLegend">
          <i className="ttBusy" /> 기존 수업 <i className="ttPickDot" /> 빈 시간에 맞는 교양
        </p>
      </div>
      <Mascot />
    </div>
  );
}

// 교냥이: looks and points one front paw toward the recommended slot (upper left).
function Mascot() {
  return (
    <svg className="mascot" viewBox="0 0 120 120" aria-hidden="true">
      <ellipse cx="68" cy="92" rx="30" ry="24" fill="#f4efe6" stroke="#2e3a55" strokeWidth="3" />
      <path d="M98 96c14 2 16-16 6-20" fill="none" stroke="#2e3a55" strokeWidth="3" strokeLinecap="round" />
      {/* raised front paw: navy stroke under a cream stroke gives an outlined arm */}
      <path d="M50 84 C40 72 32 60 25 47" fill="none" stroke="#2e3a55" strokeWidth="15" strokeLinecap="round" />
      <path d="M50 84 C40 72 32 60 25 47" fill="none" stroke="#f4efe6" strokeWidth="9" strokeLinecap="round" />
      <circle cx="23" cy="44" r="8" fill="#f4efe6" stroke="#2e3a55" strokeWidth="3" />
      <path d="M44 44 L48 22 L60 36 Z M76 36 L88 22 L92 44 Z" fill="#f4efe6" stroke="#2e3a55" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="68" cy="52" r="26" fill="#f4efe6" stroke="#2e3a55" strokeWidth="3" />
      <ellipse cx="57" cy="48" rx="5" ry="6.5" fill="#2e3a55" />
      <ellipse cx="76" cy="49" rx="4" ry="5.5" fill="#2e3a55" />
      <circle cx="55.5" cy="46" r="1.6" fill="#fff" />
      <circle cx="74.5" cy="47" r="1.3" fill="#fff" />
      <path d="M64 58 l3 3 3-3" fill="#e8a0a0" stroke="#2e3a55" strokeWidth="2" strokeLinejoin="round" />
      <path d="M52 60 h-10 M52 63 l-9 3 M84 60 h10 M84 63 l9 3" stroke="#2e3a55" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default function HomePage({
  account,
  byId,
}: {
  account: Snapshot["account"];
  byId: (id: string | null) => Course | undefined;
}) {
  useSectionPaging();
  return (
    <main id="content">
      <section className="hero" aria-label="교냥픽 소개">
        <div className="heroGrid">
          <div className="heroCopy">
            <span className="heroBadge">교냥픽 · 한양대학교 수강 신청 도우미</span>
            <h1>
              이번 학기,
              <br />
              <span className="heroQuestion">빈 시간에 뭐 듣지?</span>
            </h1>
            <p>내 시간표의 빈칸에 맞는 교양을 찾고, 1·2·3지망과 모의 경쟁률까지 한 번에 확인하세요.</p>
            <div className="heroButtons">
              <Link className="btn heroPrimary" href="/explore">
                <Icon name="search" />내 시간표에 맞는 교양 찾기
              </Link>
              <Link className="btn heroGhost" href="/my-report">
                내 리포트 보기
              </Link>
            </div>
          </div>
          <TimetablePreview pick={byId(account.ranks[0])} />
        </div>
        <Next href="#banners" />
      </section>

      <section id="banners" className="homeBand" aria-label="바로가기 배너">
        <div className="bandInner">
          <div className="bannerGrid">
            <Link href="/jelly" className="banner">
              <Paw size={44} />
              <strong>무료 젤리 얻기</strong>
              <span>
                들은 교양 강의평 2과목 = 젤리 1개. 모의수강신청 표본으로도 받을
                수 있어요.
              </span>
              <em>젤리로 이동 →</em>
            </Link>
            <Link href="/explore" className="banner">
              <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
                <circle
                  cx="10.5"
                  cy="10.5"
                  r="6.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                />
                <path
                  d="M15.5 15.5L21 21"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
              <strong>인기 교양 검색하러 가기</strong>
              <span>
                가능 시간과 원하는 조건만 고르면 시간이 겹치지 않는 추천안을
                만들어 드려요.
              </span>
              <em>교양탐색으로 이동 →</em>
            </Link>
            <Link href="/my-report" className="banner">
              <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
                <rect
                  x="4.5"
                  y="3.5"
                  width="15"
                  height="18"
                  rx="2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M9 3.5h6v3H9z" fill="currentColor" />
                <path
                  d="M8 11h2M8 14.5h2M8 18h2M12.5 11H16M12.5 14.5H16M12.5 18H16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <strong>
                내 리포트에서
                <br />
                1·2·3지망 정하기
              </strong>
              <span>즐겨찾기한 교양으로 지망을 등록하고 모의 경쟁률을 확인하세요.</span>
              <em>내 리포트로 이동 →</em>
            </Link>
          </div>
          <Next href="#steps-section" />
        </div>
      </section>

      <section id="steps-section" className="homeBand" aria-labelledby="steps">
        <div className="bandInner">
          <div className="card stepsCard">
            <h2 id="steps">이렇게 이용해요</h2>
            <ol className="stepList">
              <li>
                <b>STEP 1 · 교양탐색</b>
                <span>조건을 넣고 추천받은 교양 중 마음에 드는 과목을 즐겨찾기</span>
              </li>
              <li aria-hidden="true" className="stepArrow">
                →
              </li>
              <li>
                <b>STEP 2 · 내 리포트</b>
                <span>
                  즐겨찾기한 교양으로 1·2·3지망 등록
                  <br />
                  (첫 저장 무료 · 변경 시 젤리 1개)
                </span>
              </li>
              <li aria-hidden="true" className="stepArrow">
                →
              </li>
              <li>
                <b>STEP 3 · 리포트</b>
                <span>
                  모의 경쟁률·강의평·성적 비율·과제/팀플 확인
                  <br />
                  (처음 열 때만 젤리 1개)
                </span>
              </li>
            </ol>
            <a href="#content" className="btn outline pillBtn">
              맨 위로 ↑
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
