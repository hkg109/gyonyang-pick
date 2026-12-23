"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { COUNTRIES, DEPARTMENTS } from "@/lib/catalog";
import type { Profile } from "@/lib/types";

export function Paw({
  size = 22,
  color = "currentColor",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color}
      aria-hidden="true"
    >
      <ellipse cx="12" cy="16.5" rx="5.2" ry="4.3" />
      <ellipse cx="5" cy="10.5" rx="2.1" ry="2.7" />
      <ellipse cx="9.3" cy="6" rx="2.1" ry="2.8" />
      <ellipse cx="14.7" cy="6" rx="2.1" ry="2.8" />
      <ellipse cx="19" cy="10.5" rx="2.1" ry="2.7" />
    </svg>
  );
}
export function Lock() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="잠김">
      <rect
        x="3"
        y="7"
        width="10"
        height="7"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
export const number = (n: number) => n.toLocaleString("ko-KR");
export const date = (value: string) =>
  new Date(value).getTime()
    ? new Date(value).toLocaleString("ko-KR", {
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "첫 집계 대기 중";
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "요청을 처리하지 못했어요.");
  return data;
}

export function Modal({
  title,
  eyebrow,
  onClose,
  children,
  wide = false,
  returnFocus,
}: {
  title: string;
  eyebrow?: string;
  returnFocus?: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const old = document.body.style.overflow;
    const opener = returnFocus ?? (document.activeElement as HTMLElement | null);
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
      dialog.close();
      // React removes the dialog before this runs, so the browser cannot restore focus itself.
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "modalWide" : ""}`}
      aria-labelledby="modal-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modalHead">
        <div>
          {eyebrow && <span className="modalEyebrow">{eyebrow}</span>}
          <h2 id="modal-title">{title}</h2>
        </div>
        <button className="iconButton" onClick={onClose} aria-label="닫기">
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <Paw size={32} color="var(--line-strong)" />
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
export function ProfileFields({
  value,
  onChange,
}: {
  value: Profile;
  onChange: (p: Profile) => void;
}) {
  const names = new Intl.DisplayNames(["ko"], { type: "region" });
  return (
    <>
      <label className="field">
        이번 학기 학년
        <select
          value={value.year}
          onChange={(e) => onChange({ ...value, year: Number(e.target.value) })}
        >
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}학년
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        학과
        <select
          value={value.department}
          onChange={(e) => onChange({ ...value, department: e.target.value })}
        >
          {DEPARTMENTS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label className="field">
        국적
        <select
          value={value.nationality}
          onChange={(e) => onChange({ ...value, nationality: e.target.value })}
        >
          {COUNTRIES.map((code) => (
            <option key={code} value={code}>
              {names.of(code)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="field">
        <legend>유학생 여부</legend>
        <div className="radioRow">
          {[
            [false, "해당 없음"],
            [true, "외국인 유학생"],
          ].map(([v, label]) => (
            <label
              key={String(v)}
              className={`radioBox ${value.international === v ? "on" : ""}`}
            >
              <input
                type="radio"
                name="international"
                checked={value.international === v}
                onChange={() => onChange({ ...value, international: !!v })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
export function Choice({
  values,
  value,
  onChange,
  pill = false,
}: {
  values: [string | number, string][];
  value: string | number;
  onChange: (n: string | number) => void;
  pill?: boolean;
}) {
  return (
    <div className="choices">
      {values.map(([n, label]) => (
        <button
          type="button"
          key={n}
          className={`${pill ? "pill" : "choice"} ${value === n ? "on" : ""}`}
          aria-pressed={value === n}
          onClick={() => onChange(n)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function ProfileEditor({
  value,
  busy,
  onSave,
}: {
  value: Profile;
  busy: boolean;
  onSave: (p: Profile) => Promise<void>;
}) {
  const [profile, setProfile] = useState(value);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(profile);
      }}
    >
      <ProfileFields value={profile} onChange={setProfile} />
      <p className="note">
        학번은 받지 않습니다. 학과·학년·국적은 수강 제한 확인에만 사용해요.
      </p>
      <button className="btn primary full" disabled={busy}>
        저장하기
      </button>
    </form>
  );
}

// Small stroke icons (24px grid). Decorative unless a label is given.
const ICONS = {
  palette: "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4c-1-1 0-2 1-2h2a4 4 0 0 0 4-4 8 8 0 0 0-9-8zM7 9h.01M10 6h.01M15 6h.01M18 9h.01",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6",
  graduation: "M2 9l10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v7",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  arrow: "M4 12h16M14 6l6 6-6 6",
  check: "M5 12l4 4L19 6",
  book: "M12 5v16M12 5C9 3 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-6-1-9 1z",
  monitor: "M4 4h16a1 1 0 0 1 1 1v11H3V5a1 1 0 0 1 1-1zM9 21h6M12 16v5M8 8h8M8 11h4",
  play: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM10 8l6 4-6 4z",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM5 21v-2a7 7 0 0 1 14 0v2",
  reset: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  home: "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
  report: "M7 3h10a2 2 0 0 1 2 2v16H5V5a2 2 0 0 1 2-2zM9 9h6M9 13h6M9 17h3",
  pen: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  clipboard: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4",
  gift: "M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
} as const;
export function Icon({ name, size = 18, label }: { name: keyof typeof ICONS; size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
