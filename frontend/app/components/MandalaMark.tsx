export default function MandalaMark({ compact = false }: { compact?: boolean }) {
  return (
    <svg className={compact ? "mandala-mark mandala-mark--compact" : "mandala-mark"} viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="36" cy="36" r="31" />
      <circle cx="36" cy="36" r="17" />
      <path d="M36 5v62M5 36h62M14 14l44 44M58 14 14 58" />
      <circle className="mandala-mark__core" cx="36" cy="36" r="4" />
    </svg>
  );
}

