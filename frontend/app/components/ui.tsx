import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from "react";
import { forwardRef } from "react";
import Icon, { type IconName } from "@/app/components/Icon";

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  intent?: "primary" | "neutral" | "danger";
  emphasis?: "solid" | "outline" | "quiet";
  size?: "sm" | "md" | "lg";
  busy?: boolean;
  icon?: IconName;
};

export function Button({
  intent = "neutral",
  emphasis = "outline",
  size = "md",
  busy = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cx("button", `button--${intent}`, `button--${emphasis}`, `button--${size}`, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? <span className="button__spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={18} /> : null}
      <span className="button__label">{children}</span>
    </button>
  );
}

export function ButtonLink({
  href,
  intent = "neutral",
  emphasis = "outline",
  size = "md",
  icon,
  className,
  children,
}: {
  href: string;
  intent?: "primary" | "neutral";
  emphasis?: "solid" | "outline" | "quiet";
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link className={cx("button", `button--${intent}`, `button--${emphasis}`, `button--${size}`, className)} href={href}>
      {icon ? <Icon name={icon} size={18} /> : null}
      <span className="button__label">{children}</span>
    </Link>
  );
}

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: IconName }>(function IconButton({ label, icon, className, onClick, ...props }, ref) {
  return (
    <button ref={ref} className={cx("icon-button", className)} aria-label={label} title={label} onClick={onClick} {...props}>
      <Icon name={icon} />
    </button>
  );
});

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, id, className, ...props }, ref) {
  const hintId = hint && id ? `${id}-hint` : undefined;
  const errorId = error && id ? `${id}-error` : undefined;
  return (
    <div className={cx("field", error && "field--error")}>
      <label className="field__label" htmlFor={id}>{label}</label>
      {hint ? <p className="field__hint" id={hintId}>{hint}</p> : null}
      <input
        ref={ref}
        className={cx("control", className)}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {error ? <p className="field__error" id={errorId} role="alert"><Icon name="alert" size={15} />{error}</p> : null}
    </div>
  );
});

export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; error?: string }>(function TextareaField({
  label,
  hint,
  error,
  id,
  className,
  ...props
}, ref) {
  const hintId = hint && id ? `${id}-hint` : undefined;
  const errorId = error && id ? `${id}-error` : undefined;
  return (
    <div className={cx("field", error && "field--error")}>
      <label className="field__label" htmlFor={id}>{label}</label>
      {hint ? <p className="field__hint" id={hintId}>{hint}</p> : null}
      <textarea
        ref={ref}
        className={cx("control", "control--textarea", "resize-none", className)}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {error ? <p className="field__error" id={errorId} role="alert"><Icon name="alert" size={15} />{error}</p> : null}
    </div>
  );
});

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "brass" | "verdigris" | "rust"; className?: string }) {
  return <span className={cx("badge", `badge--${tone}`, className)}>{children}</span>;
}

export function Progress({ label, value, max, detail }: { label: string; value: number; max: number; detail?: string }) {
  const percentage = max > 0 ? Math.min(Math.max((value / max) * 100, 0), 100) : 0;
  return (
    <div className="progress">
      <div className="progress__header">
        <span>{label}</span>
        <span className="mono">{detail ?? `${value}/${max}`}</span>
      </div>
      <div className="progress__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
        <span className="progress__fill" style={{ "--progress": `${percentage}%` } as React.CSSProperties} />
      </div>
    </div>
  );
}

export function Notice({ children, tone = "info", title, action }: { children: ReactNode; tone?: "info" | "danger" | "success"; title?: string; action?: ReactNode }) {
  const icon = tone === "danger" ? "alert" : tone === "success" ? "check" : "network";
  return (
    <div className={cx("notice", `notice--${tone}`)} role={tone === "danger" ? "alert" : "status"}>
      <Icon name={icon} />
      <div className="notice__content">
        {title ? <strong>{title}</strong> : null}
        <div>{children}</div>
        {action ? <div className="notice__action">{action}</div> : null}
      </div>
    </div>
  );
}

export function Loader({ label = "Loading", compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div className={cx("loader", compact && "loader--compact")} role="status">
      <span className="loader__mark" aria-hidden="true"><span /></span>
      <span>{label}</span>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p className="page-header__description">{description}</p> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  );
}

export function Section({ title, meta, children, className }: { title: string; meta?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("section", className)}>
      <header className="section__header">
        <h2>{title}</h2>
        {meta ? <div className="section__meta">{meta}</div> : null}
      </header>
      <div className="section__body">{children}</div>
    </section>
  );
}

export function EmptyState({ icon = "network", title, children, action }: { icon?: IconName; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state__mark"><Icon name={icon} size={28} /></div>
      <h2>{title}</h2>
      <div>{children}</div>
      {action ? <div className="empty-state__action">{action}</div> : null}
    </div>
  );
}

export { cx };
