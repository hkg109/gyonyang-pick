"use client";

import { useState } from "react";
import Link from "next/link";
import type { Course, Snapshot } from "@/lib/types";
import { Icon } from "./shared";

export default function JellyPage({
  account,
  busy,
  onHistory,
  onSample,
}: {
  account: Snapshot["account"];
  busy: boolean;
  onHistory: () => void;
  onSample: () => void;
}) {
  const reviewed = account.reviews.filter((r) => !r.hidden).length % 2;
  return (
    <>
      <div className="card titleCard">
        <div>
          <h1>젤리 {account.balance}개</h1>
          <p>리포트를 열거나 지망 과목을 바꿀 때 써요. 유효기간은 없어요.</p>
        </div>
        <button type="button" className="btn outline small" onClick={onHistory}>
          전체 내역 보기
        </button>
      </div>

      <section className="card stack" aria-labelledby="free">
        <h2 id="free">무료로 받기</h2>
        <ul className="plainList">
          <li className="listRow">
            <Icon name="pen" size={24} />
            <div>
              <strong>강의평 2과목 쓰고 1개</strong>
              <span className="muted small">
                {reviewed ? "한 과목만 더 쓰면 받아요" : "몇 번이든 받을 수 있어요"} · 같은 강좌는 한 번만
              </span>
            </div>
            <Link className="btn primary small" href="/reviews">
              강의평 입력하기
            </Link>
          </li>
          <li className="listRow">
            <Icon name="clipboard" size={24} />
            <div>
              <strong>지망 후보 알려 주고 1개</strong>
              <span className="muted small">학기마다 한 번 · 익명으로 집계해요</span>
            </div>
            <button
              type="button"
              className="btn soft small"
              disabled={busy || !!account.sample}
              onClick={onSample}
            >
              {account.sample ? "이번 학기 보상 받음 ✓" : "지망 후보 입력하기"}
            </button>
          </li>
          <li className="listRow">
            <Icon name="gift" size={24} />
            <div>
              <strong>친구 추천</strong>
              <span className="muted small">다음 버전에서 열려요</span>
            </div>
            <span className="tag">준비 중</span>
          </li>
        </ul>
      </section>

      <section className="card stack" aria-labelledby="usage">
        <h2 id="usage">이렇게 써요</h2>
        <div className="costTable">
          {[
            ["첫 지망 저장", "무료"],
            ["지망 순서만 바꾸기", "무료"],
            ["지망 과목 바꾸기", "1개"],
            ["리포트 처음 열기", "1개"],
            ["지망에 있는 리포트 다시 보기", "무료"],
          ].map(([label, cost]) => (
            <div key={label}>
              <span>{label}</span>
              <b className={cost === "무료" ? "accentText" : ""}>{cost}</b>
            </div>
          ))}
        </div>
      </section>

      <section className="card stack" aria-labelledby="charge">
        <div className="cardHead">
          <h2 id="charge">충전하기</h2>
          <span className="tag">결제 준비 중</span>
        </div>
        <div className="costTable">
          <div>
            <span>젤리 5개</span>
            <b>5,000원</b>
          </div>
          <div>
            <span>젤리 12개 · 개당 약 833원</span>
            <b>10,000원</b>
          </div>
        </div>
        <p className="muted small">
          {account.paid
            ? "충전 이력이 있어 추천안 3개가 모두 열려 있어요."
            : "한 번 충전하면 교양탐색 추천안 3개가 모두 열려요."}{" "}
          지금은 무료 시범 운영 중이라 실제 결제는 없고, 테스트 젤리는 운영자가 지급해요.
        </p>
      </section>
    </>
  );
}

export function SampleForm({
  courses,
  initial,
  busy,
  onSubmit,
}: {
  courses: Course[];
  initial: (string | null)[];
  busy: boolean;
  onSubmit: (r: (string | null)[]) => Promise<void>;
}) {
  const [ranks, setRanks] = useState(initial);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit(ranks);
      }}
    >
      <p className="muted">
        이번 학기에 수강하고 싶은 교양을 알려 주세요. 제출하면 젤리 1개를 받아요.
      </p>
      {[0, 1, 2].map((i) => (
        <label className="field" key={i}>
          {i + 1}지망
          <select
            value={ranks[i] ?? ""}
            required={i === 0}
            onChange={(e) =>
              setRanks((old) => old.map((id, j) => (j === i ? e.target.value || null : id)))
            }
          >
            <option value="">{i === 0 ? "교양을 선택해 주세요" : "선택 안 함"}</option>
            {courses.map((c) => (
              <option
                key={c.id}
                value={c.id}
                disabled={ranks.some((id, j) => j !== i && id === c.id)}
              >
                {c.name} · {c.professor}
              </option>
            ))}
          </select>
        </label>
      ))}
      <p className="infoBox">
        개인별 지망은 공개되지 않고, 과목별 합산 통계로만 표시돼요. 저장한 지망이
        있으면 표본과 중복 집계하지 않아요.
      </p>
      <button className="btn primary full lg" disabled={busy}>
        제출하고 젤리 1개 받기
      </button>
    </form>
  );
}
