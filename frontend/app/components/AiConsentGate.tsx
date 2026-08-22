"use client";

import { useEffect, useState } from "react";

import Icon from "@/app/components/Icon";
import { Button, Loader, Notice } from "@/app/components/ui";
import { api, type AiConsent } from "@/lib/api";

export default function AiConsentGate({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<AiConsent | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);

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
  }, [requestVersion]);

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
    <div className="consent-gate">
      <div className="consent-gate__heading">
        <span className="consent-gate__icon"><Icon name="network" /></span>
        <div>
          <h3>Before your first AI analysis</h3>
          <p>
          This public beta uses Google&apos;s free Gemini tier. Entries submitted for analysis may be
          used by Google to improve its products. Please avoid submitting anything you do not
          consent to share for this processing. Your choice is recorded with this disclosure version.
          </p>
          <a href="https://ai.google.dev/gemini-api/docs/pricing" target="_blank" rel="noreferrer">
            Read Google&apos;s free-tier data policy <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>

      {consent ? (
        <div className="consent-gate__action">
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>I understand and consent to this AI processing for the public beta.</span>
          </label>
          <Button
            type="button"
            intent="primary"
            emphasis="solid"
            onClick={() => void accept()}
            disabled={!confirmed || saving}
            busy={saving}
          >
            {saving ? "Saving…" : "Accept and continue"}
          </Button>
        </div>
      ) : !error ? (
        <Loader compact label="Loading disclosure…" />
      ) : null}

      {error ? (
        <Notice tone="danger" title="Disclosure unavailable" action={<Button type="button" size="sm" onClick={() => { setError(null); setRequestVersion((value) => value + 1); }}>Try again</Button>}>
          <p>{error}</p>
        </Notice>
      ) : null}
    </div>
  );
}
