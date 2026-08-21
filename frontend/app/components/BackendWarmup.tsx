"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";

export default function BackendWarmup() {
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const mountedRef = useRef(true);

  const wake = useCallback(async () => {
    const revealTimer = window.setTimeout(() => {
      if (mountedRef.current) setVisible(true);
    }, 3000);

    try {
      await api.system.health();
      if (mountedRef.current) setVisible(false);
    } catch {
      if (mountedRef.current) {
        setVisible(true);
        setFailed(true);
      }
    } finally {
      window.clearTimeout(revealTimer);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const revealTimer = window.setTimeout(() => {
      if (mountedRef.current) setVisible(true);
    }, 3000);
    api.system.health()
      .then(() => {
        if (mountedRef.current) setVisible(false);
      })
      .catch(() => {
        if (mountedRef.current) {
          setVisible(true);
          setFailed(true);
        }
      })
      .finally(() => window.clearTimeout(revealTimer));
    return () => {
      mountedRef.current = false;
      window.clearTimeout(revealTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        zIndex: 1000,
        right: 18,
        bottom: 18,
        maxWidth: 330,
        padding: "11px 14px",
        borderRadius: 12,
        border: "1px solid rgba(139, 92, 246, 0.35)",
        background: "rgba(12, 8, 24, 0.94)",
        boxShadow: "0 14px 34px rgba(0, 0, 0, 0.35)",
        color: "var(--text-secondary)",
        fontSize: 12,
      }}
    >
      {failed ? "The free analysis service could not start." : "Starting the free analysis service…"}
      {failed && (
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            void wake();
          }}
          style={{
            marginLeft: 10,
            border: 0,
            background: "transparent",
            color: "#c4b5fd",
            font: "inherit",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Retry
        </button>
      )}
    </div>
  );
}
