"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { DEFAULT_COLOR, applyTheme, normalizeColor, themeVariables } from "@/lib/theme";
import { Icon, api } from "./shared";

export default function ThemeSettings({ notify }: { notify: (text: string, error?: boolean) => void }) {
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [saved, setSaved] = useState(DEFAULT_COLOR);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = normalizeColor(color);
  const dirty = valid !== saved;

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api<{ color: string }>("/api/site-theme");
      setColor(data.color);
      setSaved(data.color);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  async function save() {
    if (!valid || busy || loading || error) return;
    setBusy(true);
    try {
      const data = await api<{ color: string }>("/api/site-theme", { color: valid });
      setColor(data.color);
      setSaved(data.color);
      applyTheme(data.color);
      notify("사이트 색상을 저장했어요. 모든 이용자에게 적용돼요.");
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card themeSettings stack" aria-labelledby="theme-title">
      <div className="themeTitle">
        <span className="filterHeadingIcon"><Icon name="palette" size={24} /></span>
        <div><h2 id="theme-title">사이트 디자인</h2><p className="muted small">대표 색상 하나로 버튼, 메뉴와 그라데이션을 함께 바꿔요.</p></div>
      </div>
      {error && <div className="infoBox" role="alert">{error} <button type="button" className="btn outline small" onClick={() => void load()}>다시 불러오기</button></div>}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <fieldset disabled={loading || busy || !!error}>
          <legend>대표 색상</legend>
          <div className="themeColorControls">
            <input type="color" aria-label="대표 색상 선택" value={valid ?? saved} onChange={(e) => setColor(e.target.value)} />
            <input className="themeHex" aria-label="대표 색상 HEX" aria-describedby="theme-help" aria-invalid={!valid} value={color} maxLength={7} spellCheck={false} autoComplete="off" onChange={(e) => setColor(e.target.value)} />
            <button className="btn subtle" type="button" onClick={() => setColor(DEFAULT_COLOR)}><Icon name="reset" size={16} />기본 색상</button>
          </div>
          <p id="theme-help" className={`small ${valid ? "muted" : "dangerText"}`}>{valid ? "색상을 고르거나 #으로 시작하는 HEX 값을 입력하세요." : "#1a53ff처럼 6자리 HEX 색상을 입력해 주세요."}</p>
        </fieldset>
        <div className="themePreview" style={themeVariables(valid ?? saved) as CSSProperties} aria-label="사이트 색상 미리보기">
          <div className="themePreviewHero"><span>미리보기</span><h3>교냥픽의 새로운 색</h3><p>나에게 맞는 교양을 고르는 방법</p></div>
          <div className="themePreviewBody">
            <div className="themePreviewNav"><span className="selected"><Icon name="compass" size={16} />선택된 메뉴</span><span>일반 메뉴</span><span className="tag soft">강조 배지</span></div>
            <button className="btn primary" type="button" tabIndex={-1}>주요 버튼<Icon name="arrow" size={16} /></button>
            <p className="muted small">선택한 색에 맞춰 배경과 강조색, 버튼 글자의 대비를 자동으로 조정해요.</p>
          </div>
        </div>
        <div className="themeSaveRow">
          <button className="btn primary" disabled={loading || busy || !!error || !valid || !dirty} type="submit"><Icon name="check" size={18} />{busy ? "저장 중…" : "사이트 색상 저장"}</button>
          <span className="muted small" role="status">{loading ? "설정을 불러오는 중…" : dirty ? "미리보기 중 · 저장하면 사이트 전체에 적용돼요." : "현재 사이트에 적용된 색상이에요."}</span>
        </div>
      </form>
    </section>
  );
}
