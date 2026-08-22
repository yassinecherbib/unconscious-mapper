"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AiConsentGate from "@/app/components/AiConsentGate";
import EntryCard from "@/app/components/EntryCard";
import EntryForm from "@/app/components/EntryForm";
import { Button, EmptyState, Loader, Notice, PageHeader } from "@/app/components/ui";
import { api, type Entry } from "@/lib/api";

export default function JournalPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api.entries.list()
      .then((data) => { if (active) setEntries(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Failed to load entries"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestVersion]);

  function retryLoad() {
    setLoading(true);
    setError(null);
    setRequestVersion((value) => value + 1);
  }

  return (
    <div className="journal-page">
      <PageHeader eyebrow="Private record" title="Journal archive" description="Record an inner experience, amplify its personal associations, and return to its reading over time." />

      <div className="journal-layout">
        <section className="composer-panel" aria-labelledby="composer-title">
          <header className="panel-heading">
            <div><p className="eyebrow">New record</p><h2 id="composer-title">Entry composer</h2></div>
            <span className="mono">01 / 02</span>
          </header>
          <AiConsentGate>
            <EntryForm onComplete={(entry) => {
              setEntries((current) => [entry, ...current]);
              router.push(`/journal/${entry.id}`);
            }} />
          </AiConsentGate>
        </section>

        <section className="archive-panel" aria-labelledby="archive-title">
          <header className="panel-heading">
            <div><p className="eyebrow">Recorded material</p><h2 id="archive-title">Archive</h2></div>
            <span className="mono">{entries.length ? `${entries.length} entries` : "Awaiting first entry"}</span>
          </header>

          <div className="archive-panel__states" aria-live="polite">
            {loading ? <Loader label="Reaching into the archive…" /> : null}
            {!loading && error ? (
              <Notice tone="danger" title="Archive unavailable" action={<Button type="button" size="sm" onClick={retryLoad}>Try again</Button>}>
                <p>{error}</p>
              </Notice>
            ) : null}
            {!loading && !error && entries.length === 0 ? (
              <EmptyState icon="journal" title="The archive is empty">
                <p>Use the composer to record your first inner experience.</p>
              </EmptyState>
            ) : null}
          </div>

          {!loading && !error && entries.length > 0 ? (
            <div className="entry-list">
              {entries.map((entry) => <EntryCard key={entry.id} entry={entry} />)}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
