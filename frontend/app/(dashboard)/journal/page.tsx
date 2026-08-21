"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import EntryForm from "@/app/components/EntryForm";
import EntryCard from "@/app/components/EntryCard";
import AiConsentGate from "@/app/components/AiConsentGate";
import { api, type Entry } from "@/lib/api";

export default function JournalPage() {
  const router = useRouter();
  const [entries, setEntries]   = useState<Entry[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await api.entries.list();
        if (active) {
          setEntries(data);
        }
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load entries");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>

      {/* Page header */}
      <header style={{ marginBottom: 40 }}>
        <h1 style={{
          fontSize: 28, fontWeight: 700, margin: 0,
          background: "linear-gradient(135deg, #e2e8f0 0%, #a78bfa 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
        }}>
          Dream Journal
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: 14, marginTop: 6 }}>
          Record your inner experiences. Each entry deepens the map.
        </p>
      </header>

      {/* Entry form */}
      <section className="glass-card" style={{ padding: "28px 32px", marginBottom: 36 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-secondary)", margin: "0 0 20px", letterSpacing: "0.05em", textTransform: "uppercase" }}>
          New entry
        </h2>
        <AiConsentGate>
          <EntryForm onComplete={(entry) => {
            setEntries((prev) => [entry, ...prev]);
            router.push(`/journal/${entry.id}`);
          }} />
        </AiConsentGate>
      </section>

      {/* Entry list */}
      <section>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-secondary)", margin: 0, letterSpacing: "0.05em", textTransform: "uppercase" }}>
            Past entries
          </h2>
          {entries.length > 0 && (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {entries.length} recorded
            </span>
          )}
        </div>

        {loading && (
          <div style={{ textAlign: "center", padding: "48px 0" }}>
            <div className="animate-neural" style={{
              width: 32, height: 32, borderRadius: "50%", margin: "0 auto",
              border: "2px solid var(--neon-violet)", borderTopColor: "transparent",
              animation: "spin 1s linear infinite",
            }} />
            <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 12 }}>
              Reaching into the archive…
            </p>
          </div>
        )}

        {error && (
          <p style={{ color: "#f87171", fontSize: 14, padding: "16px", background: "rgba(248,113,113,0.1)", borderRadius: 10 }}>
            {error}
          </p>
        )}

        {!loading && !error && entries.length === 0 && (
          <div style={{
            textAlign: "center", padding: "64px 32px",
            border: "1px dashed var(--border-subtle)", borderRadius: 16,
          }}>
            <div className="animate-float" style={{ fontSize: 40, marginBottom: 16 }}>◎</div>
            <p style={{ color: "var(--text-secondary)", fontSize: 15, fontWeight: 500 }}>
              Your map is empty
            </p>
            <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 6 }}>
              Write your first entry above to begin the mapping
            </p>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {entries.map((entry, i) => (
            <div
              key={entry.id}
              className="animate-fade-up"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <EntryCard entry={entry} />
            </div>
          ))}
        </div>
      </section>

      {/* Spin animation for loader */}
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
