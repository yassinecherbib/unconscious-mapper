"use client";

import { useEffect, useRef, useState } from "react";
import Icon, { type IconName } from "@/app/components/Icon";
import { Button, Notice, TextareaField } from "@/app/components/ui";
import {
  api,
  isAnalysisFailure,
  type AnalysisFailure,
  type AmplificationQuestion,
  type Entry,
} from "@/lib/api";

interface Props { onComplete: (entry: Entry) => void }

const TYPES: Array<{ value: Entry["entry_type"]; label: string; icon: IconName; description: string }> = [
  { value: "dream", label: "Dream", icon: "moon", description: "Sleep visions and nocturnal imagery" },
  { value: "psychedelic", label: "Psychedelic", icon: "spiral", description: "Expanded states and visionary experience" },
  { value: "meditation", label: "Meditation", icon: "meditation", description: "Inner observation and stillness" },
];

const MAX_CHARS = 5000;

export default function EntryForm({ onComplete }: Props) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [step, setStep] = useState<"input" | "amplify">("input");
  const [entryType, setEntryType] = useState<Entry["entry_type"]>("dream");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [analysisFailure, setAnalysisFailure] = useState<AnalysisFailure | null>(null);
  const [success, setSuccess] = useState(false);
  const [entryId, setEntryId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<AmplificationQuestion[]>([]);
  const [associations, setAssociations] = useState<Record<string, string>>({});

  useEffect(() => () => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
  }, []);

  function resetForm() {
    setText("");
    setEntryId(null);
    setQuestions([]);
    setAssociations({});
    setAnalysisFailure(null);
    setStep("input");
    setSuccess(true);
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(() => setSuccess(false), 3000);
  }

  function handleCompletedAnalysis(finalEntry: Entry) {
    if (isAnalysisFailure(finalEntry.analysis)) {
      setAnalysisFailure(finalEntry.analysis);
      setError(finalEntry.analysis.message);
      return;
    }
    onComplete(finalEntry);
    resetForm();
  }

  async function handleInitialSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) {
      setTextError("Describe the experience before recording the entry.");
      textRef.current?.focus();
      return;
    }

    setLoading(true);
    setError(null);
    setTextError(null);
    setAnalysisFailure(null);
    try {
      const result = await api.entries.create({ raw_text: text.trim(), entry_type: entryType });
      setEntryId(result.entry_id);
      if (result.amplification_questions?.length) {
        setQuestions(result.amplification_questions);
        setAssociations(Object.fromEntries(result.amplification_questions.map((question) => [question.symbol, ""])));
        setStep("amplify");
      } else {
        const finalEntry = await api.entries.amplify({ entry_id: result.entry_id, personal_associations: {} });
        handleCompletedAnalysis(finalEntry);
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleAmplifySubmit(skip: boolean) {
    if (!entryId) return;
    setLoading(true);
    setError(null);
    try {
      const finalEntry = await api.entries.amplify({
        entry_id: entryId,
        personal_associations: skip ? {} : associations,
      });
      handleCompletedAnalysis(finalEntry);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  if (step === "amplify") {
    return (
      <form className="entry-form entry-form--amplify" onSubmit={(event) => { event.preventDefault(); void handleAmplifySubmit(false); }} noValidate>
        <div className="entry-form__intro">
          <p className="eyebrow">Step two</p>
          <h3>Personal amplification</h3>
          <p>To map your psyche accurately, we query your personal associations. Archetypal default definitions are only applied when your own associations are absent.</p>
        </div>

        <div className="association-list">
          {questions.map((question, index) => {
            const id = `association-${index}`;
            return (
              <div className="association-field" key={`${question.symbol}-${index}`}>
                <label htmlFor={id}><span className="mono">Symbol {String(index + 1).padStart(2, "0")}</span><strong>{question.symbol}</strong></label>
                <p>{question.question}</p>
                <input
                  id={id}
                  className="control"
                  type="text"
                  placeholder="Your immediate association, history, or memory"
                  value={associations[question.symbol] ?? ""}
                  onChange={(event) => setAssociations((current) => ({ ...current, [question.symbol]: event.target.value }))}
                  disabled={loading}
                />
              </div>
            );
          })}
        </div>

        {error ? <Notice tone="danger" title="Analysis did not complete"><p>{error}</p></Notice> : null}

        <div className="entry-form__actions">
          <Button type="submit" intent="primary" emphasis="solid" busy={loading}>
            {loading ? "Interpreting…" : analysisFailure ? "Retry analysis" : "Submit and interpret"}
          </Button>
          <Button type="button" emphasis="quiet" onClick={() => void handleAmplifySubmit(true)} disabled={loading}>Skip to defaults</Button>
        </div>
      </form>
    );
  }

  const nearLimit = text.length / MAX_CHARS > 0.8;
  return (
    <form className="entry-form" onSubmit={handleInitialSubmit} noValidate>
      <fieldset className="segmented-field">
        <legend>Entry type</legend>
        <div className="segmented-control">
          {TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              className={entryType === type.value ? "segmented-control__item segmented-control__item--active" : "segmented-control__item"}
              aria-pressed={entryType === type.value}
              onClick={() => setEntryType(type.value)}
            >
              <Icon name={type.icon} />
              <span><strong>{type.label}</strong><small>{type.description}</small></span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="entry-text-field">
        <TextareaField
          ref={textRef}
          id="entry-text"
          label="Describe your experience"
          hint="Write in fragments if needed. Personal associations are requested after recording."
          rows={10}
          placeholder="Let the images surface. Write whatever comes — no editing, no censoring."
          value={text}
          maxLength={MAX_CHARS}
          error={textError ?? undefined}
          onChange={(event) => { setText(event.target.value); if (textError) setTextError(null); }}
        />
        <span className={nearLimit ? "character-count character-count--limit mono" : "character-count mono"}>
          {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
        </span>
      </div>

      {error ? (
        <Notice
          tone="danger"
          title="Entry could not be interpreted"
          action={analysisFailure?.retryable && entryId ? <Button type="button" size="sm" onClick={() => void handleAmplifySubmit(false)} busy={loading}>Retry analysis</Button> : undefined}
        >
          <p>{error}</p>
        </Notice>
      ) : null}

      {success ? <Notice tone="success" title="Entry recorded"><p>The archive and symbol map have been updated.</p></Notice> : null}

      <div className="entry-form__actions">
        <Button type="submit" intent="primary" emphasis="solid" busy={loading}>
          {loading ? "Recording…" : "Record entry"}
        </Button>
      </div>
    </form>
  );
}
