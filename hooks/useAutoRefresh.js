"use client";

import { useEffect, useRef } from "react";

export const AUTO_REFRESH_INTERVAL_SECONDS = 1;
export const AUTO_REFRESH_INTERVAL_TEXT = AUTO_REFRESH_INTERVAL_SECONDS === 1
  ? "every second"
  : `every ${AUTO_REFRESH_INTERVAL_SECONDS} seconds`;
const refreshIntervalMs = AUTO_REFRESH_INTERVAL_SECONDS * 1000;

export default function useAutoRefresh(refresh) {
  const refreshRef = useRef(refresh);
  const refreshingRef = useRef(false);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    let active = true;

    async function refreshIfVisible() {
      if (!active || document.visibilityState !== "visible" || refreshingRef.current) return;

      refreshingRef.current = true;
      try {
        await refreshRef.current({ silent: true });
      } finally {
        refreshingRef.current = false;
      }
    }

    const timer = window.setInterval(refreshIfVisible, refreshIntervalMs);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, []);
}
