import Link from "next/link";
import Icon, { type IconName } from "@/app/components/Icon";
import { Badge } from "@/app/components/ui";
import { isAnalysisFailure, type Entry } from "@/lib/api";

const TYPE_ICONS: Record<Entry["entry_type"], IconName> = {
  dream: "moon",
  psychedelic: "spiral",
  meditation: "meditation",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function excerpt(text: string, max = 180) {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

export default function EntryCard({ entry }: { entry: Entry }) {
  const failure = isAnalysisFailure(entry.analysis) ? entry.analysis : null;
  const analysis = entry.analysis && !isAnalysisFailure(entry.analysis) ? entry.analysis : null;
  const summary = analysis?.jungian_summary ?? "";
  const symbols = analysis?.symbols ?? [];
  const archetypes = analysis?.archetypes ?? [];

  return (
    <article className="entry-card">
      <header className="entry-card__header">
        <Badge tone="neutral"><Icon name={TYPE_ICONS[entry.entry_type]} size={14} />{entry.entry_type}</Badge>
        <time className="mono" dateTime={entry.created_at}>{formatDate(entry.created_at)}</time>
      </header>
      <p className="entry-card__excerpt">{excerpt(entry.raw_text)}</p>
      {summary ? <blockquote>{summary}</blockquote> : null}
      <footer className="entry-card__footer">
        <div className="entry-card__metadata">
          {symbols.slice(0, 3).map((symbol) => <Badge key={symbol.name} tone="verdigris">{symbol.name}</Badge>)}
          {symbols.length > 3 ? <span className="mono">+{symbols.length - 3}</span> : null}
          {archetypes[0] ? <Badge tone="brass">{archetypes[0].name}</Badge> : null}
        </div>
        {!analysis && !failure ? <span className="status-line"><span className="status-dot" />Analysing</span> : null}
        {failure ? <span className="status-line status-line--danger"><Icon name="alert" size={15} />Analysis can be retried</span> : null}
      </footer>
      <Link className="stretched-link" href={`/journal/${entry.id}`} aria-label={`Open ${entry.entry_type} entry from ${formatDate(entry.created_at)}`}>
        <span>Open entry</span><Icon name="arrow-right" size={17} />
      </Link>
    </article>
  );
}
