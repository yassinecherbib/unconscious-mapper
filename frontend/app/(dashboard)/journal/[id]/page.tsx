"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Icon, { type IconName } from "@/app/components/Icon";
import { Badge, Button, Loader, Notice, Progress, Section } from "@/app/components/ui";
import { api, isAnalysisFailure, type AnalysisResult, type Entry, type Flag } from "@/lib/api";

const TYPE_ICONS: Record<Entry["entry_type"], IconName> = {
  dream: "moon",
  psychedelic: "spiral",
  meditation: "meditation",
};

const EGO_STAGES = [
  { title: "Absent (Pure Observation)", description: "Pure observation with no active dream-ego presence or choices." },
  { title: "Passive / Overwhelmed", description: "Ego is paralyzed, fleeing, or completely overwhelmed by unconscious content." },
  { title: "Failing to Act", description: "Ego attempts to take action but fails, remains unprepared, or lacks agency." },
  { title: "Holding Ground", description: "Ego maintains presence, boundary, and containment under high psychological pressure." },
  { title: "Engaging Confrontation", description: "Ego actively confronts, questions, dialogues, or makes conscious choices during the experience." },
  { title: "Integrating Resolving", description: "Ego successfully resolves structural conflicts, receives symbols, or collaborates with the unconscious." },
];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Confidence({ value, label = "Confidence" }: { value: number; label?: string }) {
  const percentage = Math.round(value * 100);
  return <Progress label={label} value={percentage} max={100} detail={`${percentage}%`} />;
}

function Valence({ value }: { value: number }) {
  const percentage = Math.round(((value + 1) / 2) * 100);
  const descriptor = value < -0.2 ? "negative" : value > 0.2 ? "positive" : "neutral";
  return (
    <div className="valence">
      <div className="valence__labels mono"><span>negative</span><span>{descriptor} · {value.toFixed(2)}</span><span>positive</span></div>
      <div className="valence__track" role="meter" aria-label={`Valence ${descriptor}`} aria-valuemin={-1} aria-valuemax={1} aria-valuenow={value}>
        <span className="valence__center" />
        <span className="valence__marker" style={{ "--valence": `${percentage}%` } as React.CSSProperties} />
      </div>
    </div>
  );
}

function RiskFlag({ label, flag }: { label: string; flag: Flag }) {
  if (!flag.present) return null;
  return (
    <div className="risk-flag">
      <div className="risk-flag__heading">
        <Icon name="alert" size={16} />
        <strong>{label}</strong>
        {flag.severity ? <Badge tone="rust">{flag.severity}</Badge> : null}
        {flag.form ? <Badge tone="neutral">form: {flag.form}</Badge> : null}
      </div>
      {flag.evidence ? <p><strong>Evidence:</strong> {flag.evidence}</p> : null}
    </div>
  );
}

export default function EntryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [entryState, setEntryState] = useState<{ id: string; value: Entry } | null>(null);
  const [errorState, setErrorState] = useState<{ id: string; message: string } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.entries.get(id)
      .then((value) => { if (active) setEntryState({ id, value }); })
      .catch((reason: unknown) => { if (active) setErrorState({ id, message: reason instanceof Error ? reason.message : "Entry not found" }); });
    return () => { active = false; };
  }, [id]);

  const entry = entryState?.id === id ? entryState.value : null;
  const error = errorState?.id === id ? errorState.message : null;
  const loading = !entry && !error;

  async function retryAnalysis() {
    if (!entry) return;
    setRetrying(true);
    setRetryError(null);
    try {
      const updated = await api.entries.amplify({ entry_id: entry.id, personal_associations: {} });
      setEntryState({ id, value: updated });
      if (isAnalysisFailure(updated.analysis)) setRetryError(updated.analysis.message);
    } catch (reason: unknown) {
      setRetryError(reason instanceof Error ? reason.message : "Retry failed");
    } finally {
      setRetrying(false);
    }
  }

  if (loading) return <div className="dossier-state"><Loader label="Retrieving entry from the archive…" /></div>;

  if (error || !entry) {
    return (
      <div className="dossier-state">
        <Notice tone="danger" title="Entry unavailable" action={<Link className="button button--neutral button--outline button--sm" href="/journal">Return to journal</Link>}>
          <p>{error ?? "Entry not found"}</p>
        </Notice>
      </div>
    );
  }

  const failure = isAnalysisFailure(entry.analysis) ? entry.analysis : null;
  const analysis: AnalysisResult | null = entry.analysis && !isAnalysisFailure(entry.analysis) ? entry.analysis : null;
  const risk = analysis?.integration_risk;
  const stage = analysis?.ego_strength_signal ? EGO_STAGES[analysis.ego_strength_signal - 1] : null;

  return (
    <article className="dossier">
      <Link className="back-link" href="/journal"><Icon name="arrow-left" size={17} />Journal archive</Link>

      <header className="dossier-header">
        <div className="dossier-header__type"><Icon name={TYPE_ICONS[entry.entry_type]} /><span className="mono">{entry.entry_type} / source entry</span></div>
        <h1>Entry dossier</h1>
        <time className="mono" dateTime={entry.created_at}>{formatDate(entry.created_at)}</time>
      </header>

      <Section title="Source material" meta={<span className="mono">verbatim record</span>} className="dossier-source">
        <p>{entry.raw_text}</p>
      </Section>

      {failure ? (
        <Notice
          tone="danger"
          title="Analysis unavailable"
          action={failure.retryable ? <Button type="button" intent="danger" emphasis="solid" size="sm" busy={retrying} onClick={() => void retryAnalysis()}>{retrying ? "Retrying analysis…" : "Retry analysis"}</Button> : undefined}
        >
          <p>{retryError ?? failure.message} The raw text and your personal associations are preserved.</p>
        </Notice>
      ) : null}

      {!entry.analysis ? (
        <Notice tone="info" title="Analysis in progress"><p>This usually takes a few seconds. The source entry is already preserved.</p></Notice>
      ) : null}

      {analysis ? (
        <div className="dossier-analysis">
          {analysis.jungian_summary ? (
            <section className="reading" aria-labelledby="reading-title">
              <p className="eyebrow">Interpretive lead</p>
              <h2 id="reading-title">Jungian reading</h2>
              <blockquote>{analysis.jungian_summary}</blockquote>
            </section>
          ) : null}

          {risk && risk.overall_risk_level !== "none" ? (
            <section className={`risk-advisory risk-advisory--${risk.overall_risk_level}`} aria-labelledby="risk-title">
              <header className="risk-advisory__header">
                <span className="risk-advisory__icon"><Icon name="alert" /></span>
                <div><p className="eyebrow">Risk advisory</p><h2 id="risk-title">Clinical Integration Advisory — {risk.overall_risk_level} Risk</h2></div>
              </header>
              <div className="risk-advisory__flags">
                <RiskFlag label="Spiritual Inflation" flag={risk.spiritual_inflation} />
                <RiskFlag label="Ego Dissolution" flag={risk.ego_dissolution_without_regrounding} />
                <RiskFlag label="Shadow Bypassing" flag={risk.shadow_bypassing} />
                <RiskFlag label="Premature Closure" flag={risk.premature_closure} />
              </div>
              <div className="risk-advisory__guidance">
                <h3>Regrounding &amp; Integration Guidance</h3>
                <p>{risk.integration_guidance}</p>
              </div>
            </section>
          ) : null}

          {analysis.ego_strength_signal !== undefined && stage ? (
            <Section title="Ego strength signal" meta={<span className="mono">{analysis.ego_strength_signal} / 6</span>}>
              <div className="ego-signal">
                <div className="ego-signal__scale" role="meter" aria-label="Ego strength signal" aria-valuemin={1} aria-valuemax={6} aria-valuenow={analysis.ego_strength_signal}>
                  {[1, 2, 3, 4, 5, 6].map((level) => <span key={level} className={level <= analysis.ego_strength_signal! ? "ego-signal__segment ego-signal__segment--active" : "ego-signal__segment"}>{level}</span>)}
                </div>
                <div className="ego-signal__copy"><h3>Stage {analysis.ego_strength_signal}: {stage.title}</h3><p>{stage.description}</p><span className="mono">Ego–unconscious boundary</span></div>
              </div>
            </Section>
          ) : null}

          {(entry.entry_type === "dream" && analysis.lysis_assessment) || analysis.compensation_axis ? (
            <div className="dossier-pair">
              {entry.entry_type === "dream" && analysis.lysis_assessment ? (
                <Section title="Dream structural resolution (lysis)" meta={<Badge tone={analysis.lysis_assessment === "resolved" ? "verdigris" : analysis.lysis_assessment === "unresolved" ? "rust" : "brass"}>{analysis.lysis_assessment}</Badge>}>
                  <p className="dossier-copy">
                    {analysis.lysis_assessment === "resolved" ? "The dream reaches a structural resolution, indicating the conscious ego successfully metabolizes or integrates this unconscious message." : null}
                    {analysis.lysis_assessment === "unresolved" ? "The dream ends in suspended action, threat, or interruption, suggesting an active psychic conflict or complex requiring deeper conscious containment." : null}
                    {analysis.lysis_assessment === "ambiguous" ? "The structural resolution is transitional or open-ended. The symbol system is in flux, representing an unfolding integration process." : null}
                  </p>
                </Section>
              ) : null}
              {analysis.compensation_axis ? (
                <Section title="Psychic compensation axis">
                  <blockquote className="compensation-axis">“{analysis.compensation_axis}”</blockquote>
                  <p className="mono section-note">Psyche&apos;s correction to conscious one-sidedness</p>
                </Section>
              ) : null}
            </div>
          ) : null}

          {analysis.symbols.length ? (
            <Section title="Symbols" meta={<span className="mono">{analysis.symbols.length} extracted</span>}>
              <div className="symbol-register">
                {analysis.symbols.map((symbol, index) => (
                  <article key={`${symbol.name}-${index}`} className="symbol-record">
                    <span className="mono">{String(index + 1).padStart(2, "0")}</span>
                    <div><div className="symbol-record__title"><h3>{symbol.name}</h3><Badge tone="verdigris">{symbol.category}</Badge></div><p>{symbol.significance}</p></div>
                  </article>
                ))}
              </div>
            </Section>
          ) : null}

          {analysis.archetypes.length ? (
            <Section title="Archetypes" meta={<span className="mono">{analysis.archetypes.length} active</span>}>
              <div className="archetype-register">
                {analysis.archetypes.map((archetype, index) => (
                  <article key={`${archetype.name}-${index}`} className="archetype-record">
                    <header><h3>{archetype.name}</h3>{archetype.projection_status ? <Badge tone="brass">{archetype.projection_status}</Badge> : null}</header>
                    <Confidence value={archetype.confidence} />
                    <p>{archetype.evidence}</p>
                  </article>
                ))}
              </div>
            </Section>
          ) : null}

          {analysis.symbol_archetype_attributions?.length ? (
            <Section title="Symbol–archetype attribution" meta={<span className="mono">{analysis.symbol_archetype_attributions.length} relationships</span>}>
              <div className="attribution-register">
                {analysis.symbol_archetype_attributions.map((attribution, index) => (
                  <article key={`${attribution.symbol}-${attribution.archetype}-${index}`}>
                    <div className="attribution-register__path"><strong>{attribution.symbol}</strong><Icon name="arrow-right" size={15} /><strong>{attribution.archetype}</strong></div>
                    <Confidence value={attribution.confidence} />
                    <p>{attribution.evidence}</p>
                  </article>
                ))}
              </div>
            </Section>
          ) : null}

          {analysis.emotions.length ? (
            <Section title="Emotional landscape" meta={<span className="mono">valence / intensity</span>}>
              <div className="emotion-register">
                {analysis.emotions.map((emotion, index) => (
                  <article key={`${emotion.name}-${index}`}>
                    <header><h3>{emotion.name}</h3><span className="mono">intensity {Math.round(emotion.intensity * 100)}%</span></header>
                    <Valence value={emotion.valence} />
                  </article>
                ))}
              </div>
            </Section>
          ) : null}

          {analysis.themes.length ? (
            <Section title="Themes">
              <div className="theme-register">{analysis.themes.map((theme) => <Badge key={theme} tone="neutral">{theme}</Badge>)}</div>
            </Section>
          ) : null}

          {analysis.connections_to_previous.length ? (
            <Section title="Connected entries" meta={<span className="mono">{analysis.connections_to_previous.length} references</span>}>
              <div className="connection-register">
                {analysis.connections_to_previous.map((uuid) => <Link key={uuid} href={`/journal/${uuid}`}><span className="mono">{uuid}</span><Icon name="arrow-right" size={17} /></Link>)}
              </div>
            </Section>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
