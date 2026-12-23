"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import type { Course, Snapshot } from "@/lib/types";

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
                      {slot.start}–{slot.end}시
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

// One full-width band per message; white and grey alternate so each section is clearly separate.
function Band({ eyebrow, title, text, href, cta, children }: {
  eyebrow: string;
  title: ReactNode;
  text: string;
  href: string;
  cta: string;
  children: ReactNode;
}) {
  return (
    <section className="homeBand" id={href.slice(1)}>
      <div className="bandInner">
        <div className="bandCopy">
          <span className="eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
          <p>{text}</p>
          <Link className="btn soft lg" href={href}>
            {cta}
          </Link>
        </div>
        <div className="bandVisual">{children}</div>
      </div>
    </section>
  );
}

const EXAMPLE_COURSES = [
  ["20대의논어읽기", "화 15:00–17:00 · 3학점", "팀플 없음"],
  ["영.미문화와영화", "목 16:00–19:00 · 3학점", "과제 적음"],
  ["우리말어원의세계", "수 9:00–12:00 · 3학점", "오전 수업"],
];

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
      <section className="homeBand hero" aria-label="교냥픽 소개">
        <div className="bandInner">
          <div className="bandCopy">
            <h1>
              이번 학기,
              <br />빈 시간에 뭐 듣지?
            </h1>
            <p>비는 시간만 알려 주면 나에게 맞는 교양을 찾아드려요.</p>
            <Link className="btn primary xl" href="/explore">
              교양 찾기
            </Link>
          </div>
          <TimetablePreview pick={byId(account.ranks[0])} />
        </div>
        <a href="#explore" className="nextHint" aria-label="다음 섹션으로">
          <svg width="22" height="14" viewBox="0 0 16 10" aria-hidden="true">
            <path d="M2 2l6 6 6-6" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </section>

      <Band
        eyebrow="교양탐색"
        title={<>시간표 빈칸에<br />딱 맞는 교양만 골라요</>}
        text="시간이 겹치거나 들을 수 없는 과목은 미리 빼 드려요."
        href="/explore"
        cta="추천받기"
      >
        <ul className="plainList sampleCard">
          {EXAMPLE_COURSES.map(([name, meta, tag]) => (
            <li className="listRow" key={name}>
              <div>
                <strong>{name}</strong>
                <span className="muted small">{meta}</span>
              </div>
              <span className="tag">{tag}</span>
            </li>
          ))}
          <li className="muted small">예시 화면이에요</li>
        </ul>
      </Band>
      <Band
        eyebrow="내 리포트"
        title={<>신청하기 전에<br />얼마나 몰리는지 봐요</>}
        text="1·2·3지망을 정하면 모의 경쟁률과 강의평, 성적 비율을 볼 수 있어요. 첫 지망 저장은 무료예요."
        href="/my-report"
        cta="내 지망 정하기"
      >
        <div className="sampleCard sampleRatio">
          <span className="muted">1지망 기준 모의 경쟁률</span>
          <strong>230%</strong>
          <div className="progress">
            <i style={{ width: "46%" }} />
          </div>
          <span className="muted small">예시 화면이에요 · 실제 경쟁률이 아니에요</span>
        </div>
      </Band>
      <Band
        eyebrow="젤리"
        title={<>들었던 교양을 알려 주면<br />젤리를 드려요</>}
        text="젤리 1개로 리포트 하나를 열 수 있어요. 한 번 연 리포트는 지망에 있는 동안 계속 볼 수 있어요."
        href="/jelly"
        cta="무료 젤리 받기"
      >
        <ul className="plainList sampleCard">
          <li className="listRow">
            <div>
              <strong>강의평 2과목 쓰기</strong>
              <span className="muted small">몇 번이든 받을 수 있어요</span>
            </div>
            <b className="accentText">+1개</b>
          </li>
          <li className="listRow">
            <div>
              <strong>이번 학기 지망 알려 주기</strong>
              <span className="muted small">학기마다 한 번</span>
            </div>
            <b className="accentText">+1개</b>
          </li>
        </ul>
      </Band>
    </main>
  );
}
