"use client";

import { useEffect, useState } from "react";
import Icon from "@/app/components/Icon";
import { Button, Loader, Notice, PageHeader, Progress } from "@/app/components/ui";
import { api, type UnlockProgress } from "@/lib/api";

export default function ChatPage() {
  const [progress, setProgress] = useState<UnlockProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api.unlock.progress()
      .then((data) => { if (active) setProgress(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unlock progress could not be loaded"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestVersion]);

  const isUnlocked = progress?.unlocked ?? false;
  const entryCount = progress?.entry_count ?? 0;
  const daysElapsed = progress?.days_elapsed ?? 0;

  function retryLoad() {
    setLoading(true);
    setError(null);
    setRequestVersion((value) => value + 1);
  }

  return (
    <div className="chat-page">
      <PageHeader
        eyebrow="Longitudinal threshold"
        title="Inner Voice"
        description={isUnlocked ? "Your unconscious speaks back — grounded in your own symbolic history." : "Journal consistently to unlock the Inner Voice."}
      />

      <section className="chat-gate" aria-live="polite">
        {loading ? <Loader label="Reading unlock progress…" /> : null}

        {!loading && error ? (
          <Notice tone="danger" title="Progress unavailable" action={<Button type="button" size="sm" onClick={retryLoad}>Try again</Button>}>
            <p>{error}</p>
          </Notice>
        ) : null}

        {!loading && !error && isUnlocked ? (
          <div className="chat-gate__unlocked">
            <div className="chat-gate__mark"><Icon name="message" size={28} /></div>
            <p className="eyebrow">Threshold reached</p>
            <h2>Chat interface</h2>
            <p>The topology retrieval engine is active. Your symbols are the retrieval index — the AI speaks from within your own symbolic world.</p>
            <BadgeLine />
          </div>
        ) : null}

        {!loading && !error && !isUnlocked ? (
          <div className="chat-gate__locked">
            <div className="chat-gate__intro">
              <span className="chat-gate__mark"><Icon name="lock" size={26} /></span>
              <div><p className="eyebrow">Archive still forming</p><h2>Inner Voice is locked</h2></div>
            </div>
            <p className="chat-gate__copy">Submit 7 entries across 7 days to unlock the topology-aware chat. Your symbols become the retrieval index — the AI speaks from within your own symbolic world.</p>
            <div className="chat-gate__measures">
              <Progress label="Entries" value={entryCount} max={7} />
              <Progress label="Days" value={daysElapsed} max={7} />
            </div>
            <p className="chat-gate__footnote mono">Both requirements must be complete. Status is provided by the archive service.</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function BadgeLine() {
  return <div className="chat-gate__placeholder mono"><span />Interface placeholder — existing chat surface not yet implemented</div>;
}
