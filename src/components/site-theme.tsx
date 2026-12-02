"use client";

import { useEffect } from "react";
import { applyTheme, normalizeColor } from "@/lib/theme";

export default function SiteTheme() {
  useEffect(() => {
    let active = true;
    async function refresh() {
      if (document.visibilityState === "hidden") return;
      try {
        const response = await fetch("/api/site-theme", { cache: "no-store" });
        if (!response.ok) return; // Keep the default palette if settings are temporarily unavailable.
        const color = normalizeColor((await response.json()).color);
        if (active && color) applyTheme(color);
      } catch { /* The default palette remains usable offline. */ }
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return null;
}
