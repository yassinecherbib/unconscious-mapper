"use client";

import { useState, useEffect } from "react";
import { api, type UnlockProgress } from "@/lib/api";

export default function ChatPage() {
  const [progress, setProgress] = useState<UnlockProgress | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.unlock.progress()
      .then(data => { if (active) setProgress(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const isUnlocked = progress?.unlocked ?? false;
  const entryCount = progress?.entry_count ?? 0;
  const daysElapsed = progress?.days_elapsed ?? 0;
  const entryProgress = Math.min((entryCount / 7) * 100, 100);
  const dayProgress = Math.min((daysElapsed / 7) * 100, 100);

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <header style={{ marginBottom: 40 }}>
        <h1 style={{
          fontSize: 28, fontWeight: 700, margin: 0,
          background: "linear-gradient(135deg, #e2e8f0 0%, #c084fc 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
        }}>
          Inner Voice
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: 14, marginTop: 6 }}>
          {isUnlocked
            ? "Your unconscious speaks back — grounded in your own symbolic history."
            : "Journal consistently to unlock the Inner Voice."}
        </p>
      </header>

      {loading ? (
        <div className="glass-card" style={{ padding: "48px 40px", textAlign: "center" }}>
          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading...</p>
        </div>
      ) : isUnlocked ? (
        <div className="glass-card" style={{ padding: "40px", textAlign: "center" }}>
          <div className="animate-float" style={{ fontSize: 48, marginBottom: 20 }}>◎</div>
          <p style={{ fontSize: 16, fontWeight: 600, color: "var(--text-secondary)" }}>
            Chat Interface
          </p>
          <p style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 420, margin: "8px auto 0", lineHeight: 1.6 }}>
            The topology retrieval engine is active. Your symbols are the retrieval index —
            the AI speaks from within your own symbolic world.
          </p>
        </div>
      ) : (
        <div className="glass-card" style={{ padding: "48px 40px", textAlign: "center", border: "1px dashed var(--border-subtle)" }}>
          <div style={{ fontSize: 48, marginBottom: 20, opacity: 0.4 }}>◎</div>
          <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-secondary)", margin: "0 0 8px" }}>
            Inner Voice is locked
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 auto 32px", maxWidth: 400, lineHeight: 1.6 }}>
            Submit 7 entries across 7 days to unlock the topology-aware chat.
            Your symbols become the retrieval index — the AI speaks from within your own symbolic world.
          </p>

          {/* Entry progress */}
          <div style={{ marginBottom: 20, textAlign: "left", maxWidth: 360, margin: "0 auto 20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Entries</span>
              <span style={{ fontSize: 12, color: "#a78bfa" }}>{entryCount}/7</span>
            </div>
            <div className="progress-bar">
              <div className="progress-bar-fill" style={{ width: `${entryProgress}%` }} />
            </div>
          </div>

          <div style={{ textAlign: "left", maxWidth: 360, margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Days</span>
              <span style={{ fontSize: 12, color: "#a78bfa" }}>{daysElapsed}/7</span>
            </div>
            <div className="progress-bar">
              <div className="progress-bar-fill" style={{ width: `${dayProgress}%` }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
