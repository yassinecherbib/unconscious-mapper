"use client";

import { useEffect, useState } from "react";

import { api, type AiConsent } from "@/lib/api";

export default function AiConsentGate({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<AiConsent | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.entries.getConsent()
      .then((value) => {
        if (active) setConsent(value);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load the disclosure");
      });
    return () => {
      active = false;
    };
  }, []);

  async function accept() {
    if (!consent || !confirmed) return;
    setSaving(true);
    setError(null);
    try {
      setConsent(await api.entries.acceptConsent(consent.version));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not save your choice");
    } finally {
      setSaving(false);
    }
  }

  if (consent?.consented) return children;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h3 style={{ color: "#c4b5fd", fontSize: 15, margin: "0 0 8px" }}>
          Before your first AI analysis
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.65, margin: 0 }}>
          This public beta uses Google&apos;s free Gemini tier. Entries submitted for analysis may be
          used by Google to improve its products. Please avoid submitting anything you do not
          consent to share for this processing. Your choice is recorded with this disclosure version.
        </p>
        <a
          href="https://ai.google.dev/gemini-api/docs/pricing"
          target="_blank"
          rel="noreferrer"
          style={{ display: "inline-block", marginTop: 8, color: "#a78bfa", fontSize: 12 }}
        >
          Read Google&apos;s free-tier data policy
        </a>
      </div>

      {consent ? (
        <>
          <label style={{ display: "flex", alignItems: "flex-start", gap: 10, color: "var(--text-secondary)", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              style={{ marginTop: 2 }}
            />
            <span>I understand and consent to this AI processing for the public beta.</span>
          </label>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void accept()}
            disabled={!confirmed || saving}
            style={{ alignSelf: "flex-start" }}
          >
            {saving ? "Saving…" : "Accept and continue"}
          </button>
        </>
      ) : !error ? (
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>Loading disclosure…</p>
      ) : null}

      {error && <p role="alert" style={{ color: "#f87171", fontSize: 13, margin: 0 }}>{error}</p>}
    </div>
  );
}
