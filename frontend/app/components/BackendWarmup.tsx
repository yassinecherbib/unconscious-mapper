"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import { Button } from "@/app/components/ui";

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
      className="service-notice"
    >
      <span>{failed ? "The free analysis service could not start." : "Starting the free analysis service…"}</span>
      {failed && (
        <Button
          type="button"
          emphasis="quiet"
          size="sm"
          onClick={() => {
            setFailed(false);
            void wake();
          }}
        >
          Retry
        </Button>
      )}
    </div>
  );
}
