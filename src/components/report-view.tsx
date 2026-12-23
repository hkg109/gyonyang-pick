"use client";

import { useState } from "react";
import { sectionLabel } from "@/lib/catalog";
import type { Report } from "@/lib/types";
import { date } from "./shared";

type AiSummary = { text: string; reviewCount: number; updatedAt: string };
const GRADE_KEYS = ["A+", "A0", "B+", "B0", "C 이하"] as const;
const AMOUNT =["없음", "적음", "보통", "많음"];
const EXAMS = ["없음", "1회", "2회", "3회 이상"];
// Most common answer among reviews, or null when nobody answered.
const mode = <T,>(values: T[]) =>
  values.length
    ? [...values].sort(
        (a, b) => values.filter((v) => v === b).length - values.filter((v) => v === a).length,
      )[0]
    : null;

export default function ReportView({
  report,
  busy,
  onReport,
}: {
  report: Report;
  busy: boolean;
  onReport: (id: string) => Promise<void>;
}) {
  const { course, stats, reviews } = report;
  const [allReviews, setAllReviews] = useState(false);
  // `summary` comes from the backend from the AI summary API (docs/admin-api.md 4.1).
  const summary = (report as Report & { summary?: AiSummary | null }).summary;
  const sufficient = stats.ranks[0] >= 5 && course.capacity > 0;
  const ratio = course.capacity ? Math.round((stats.ranks[0] / course.capacity) * 100) : null;
  const level =
    ratio === null ? "정원 정보 없음" : ratio < 100 ? "낮음" : ratio <= 300 ? "보통" : "높음";
  const rating =
    report.rating !== null
      ? report.rating.toFixed(1)
      : course.example
        ? course.rating?.toFixed(1)
        : null;
  const grades = report.grades.length
    ? report.grades
    : course.grades.length
      ? course.grades
      : [];
  // Design reference p.2: one 100% bar per source, grades A+ → C 이하 in fixed order and colour.
  // School data only has A 이상 / B대 / C 이하, so its A and B parts take the A+ and B+ colours.
  const graded = reviews.map((r) => r.grade).filter((g) => (GRADE_KEYS as readonly string[]).includes(g));
  const gradeRows = [
    {
      label: "이용자 강의평",
      note: graded.length ? `${graded.length}명 응답 · P/F 제외` : "",
      segs: graded.length
        ? GRADE_KEYS.map((key, i) => ({ key, cls: `g5-${i}`, v: (graded.filter((g) => g === key).length / graded.length) * 100 }))
        : null,
    },
    {
      label: course.example ? "시연용 예시" : "이전 학기 · 학교 자료",
      note: course.grades.length ? "A·B 세부 등급 없음" : "",
      segs: course.grades.length
        ? [
            { key: "A 이상", cls: "g5-0", v: course.grades[0] },
            { key: "B대", cls: "g5-2", v: course.grades[1] },
            { key: "C 이하", cls: "g5-4", v: course.grades[2] },
          ]
        : null,
    },
  ];
  const max = Math.max(...stats.ranks, 1);
  const fromReviews = reviews.length > 0;
  const facts: [string, string][] = [
    ["과제 빈도", AMOUNT[mode(reviews.map((r) => r.assignment)) ?? course.assignment]],
    ["팀플", AMOUNT[mode(reviews.map((r) => r.team)) ?? course.team]],
    ["시험 횟수", fromReviews ? EXAMS[mode(reviews.map((r) => r.exams))!] : "데이터 없음"],
    ["출석 평가", mode(reviews.flatMap((r) => r.attendance)) ?? "데이터 없음"],
  ];
  return (
    <div className="report">
      <p className="muted">
        {course.professor} · {sectionLabel(course.section)} · {course.kind} · {course.credits}학점
      </p>
      {report.example && (
        <p className="softNotice">
          과목·교수와 기본 수업 정보는 시연용 예시입니다. 모의지원 인원과 작성된 강의평은 실제
          입력을 반영해요.
        </p>
      )}
      <dl className="summary" aria-label="한 줄 요약">
        {[
          ["경쟁", sufficient ? level : "표본 부족"],
          ["만족도", rating ? `${rating} / 5` : "없음"],
          ["A 이상", grades.length ? `${Math.round(grades[0])}%` : "없음"],
          ["팀플", facts[1][1]],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <section className="card stack">
        <div className="cardHead">
          <h3>모의 경쟁률</h3>
          <span className="muted small">
            표본 {stats.sampleSize}명 · {date(stats.updatedAt)} 갱신
          </span>
        </div>
        <div className="competition">
          <div className="ratioBox">
            <span className="muted small">1지망 기준 정원 대비</span>
            <strong>
              {sufficient
                ? ratio !== null && ratio > 500
                  ? "500% 이상"
                  : `${ratio}%`
                : "표본 부족"}
            </strong>
            <span className={`levelBadge ${sufficient ? level : ""}`}>
              {sufficient ? level : "1지망 5명 미만"}
            </span>
          </div>
          <div className="rankBars">
            {stats.ranks.map((n, i) => (
              <div className="barRow" key={i}>
                <span>{i + 1}지망</span>
                <div className="barTrack">
                  <i
                    className={`r${i}`}
                    style={{ width: `${sufficient ? Math.max(2, (n / max) * 100) : 0}%` }}
                  />
                </div>
                <b>{sufficient ? `${n}명` : "—"}</b>
              </div>
            ))}
            <p className="muted small">
              정원 {course.capacity || "정보 없음"}명 · 구간: 낮음 100% 미만 / 보통 100~300% / 높음
              300% 초과
            </p>
          </div>
        </div>
        <p className="muted small">
          교냥픽 이용자의 1·2·3지망과 모의수강신청 표본으로 추정한 값이며 실제 경쟁률이 아닙니다.
        </p>
      </section>

      {summary && (
        <section className="card stack">
          <h3>AI 강의평 요약</h3>
          <p>{summary.text}</p>
          <span className="muted small">
            강의평 {summary.reviewCount}건을 AI가 요약했어요 · {date(summary.updatedAt)} · 원문과 다를 수 있어요.
          </span>
        </section>
      )}

      <section className="card stack">
        <div className="cardHead">
          <h3>성적 비율</h3>
          <span className="muted small">한 줄이 100%</span>
        </div>
        <div className="gradeRows">
          {gradeRows.map((row) => (
            <div className="gradeRow" key={row.label}>
              <span className="gradeLabel">
                {row.label}
                <small>{row.note}</small>
              </span>
              {row.segs ? (
                <div>
                  <div className="gradeBar5" role="img" aria-label={`${row.label} 성적 비율 ${row.segs.map((g) => `${g.key} ${Math.round(g.v)}%`).join(", ")}`}>
                    {row.segs.map((g) => (
                      <i key={g.key} className={g.cls} style={{ flexGrow: g.v }} />
                    ))}
                  </div>
                  <p className="muted small">{row.segs.map((g) => `${g.key} ${Math.round(g.v)}%`).join(" · ")}</p>
                </div>
              ) : (
                <span className="muted small">정보 없음</span>
              )}
            </div>
          ))}
        </div>
        <p className="gradeLegend">
          {GRADE_KEYS.map((k, i) => (
            <span key={k}>
              <i className={`g5-${i}`} />
              {k}
            </span>
          ))}
        </p>
      </section>

      <section className="card stack">
        <div className="cardHead">
          <h3>과제 · 팀플 · 시험 · 출석</h3>
          {!fromReviews && <span className="muted small">{course.example ? "시연용 기본 수업 정보" : "강의평이 쌓이기 전에는 강좌 기본 정보"}</span>}
        </div>
        <div className="factGrid">
          {facts.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="card stack">
        <div className="cardHead">
          <h3>강의평</h3>
          <span className="muted small">교냥픽 이용자 {reviews.length}건</span>
        </div>
        <p className="bigScore">
          <strong>{rating ?? "—"}</strong>
          <span>/ 5 {fromReviews ? "만족도 평균" : course.example ? "시연용 예시 평가" : "아직 강의평이 없어요"}</span>
        </p>
        {reviews.length ? (
          <ul className="plainList">
            {(allReviews ? reviews : reviews.slice(0, 3)).map((r) => (
              <li className="listRow" key={r.id}>
                <div>
                  <span>{r.text}</span>
                  <span className="muted small">만족도 {r.rating} / 5</span>
                </div>
                <button
                  type="button"
                  className="linkButton muted small"
                  disabled={busy}
                  onClick={() => void onReport(r.id)}
                >
                  신고
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">아직 작성된 강의평이 없어요.</p>
        )}
        {!allReviews && reviews.length > 3 && (
          <button type="button" className="btn outline full" onClick={() => setAllReviews(true)}>
            강의평 {reviews.length - 3}개 더 보기
          </button>
        )}
      </section>

      <p className="muted small center">이 과목이 지망에 있는 동안은 추가 젤리 없이 다시 볼 수 있어요.</p>
    </div>
  );
}
