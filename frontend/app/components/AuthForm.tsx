"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/app/components/Icon";
import MandalaMark from "@/app/components/MandalaMark";
import { Button, Field, Notice } from "@/app/components/ui";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "register";
type Errors = { email?: string; password?: string; form?: string };
const AUTH_TIMEOUT_MS = 15000;

export default function AuthForm({ mode }: { mode: Mode }) {
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const isRegister = mode === "register";

  function validate() {
    const next: Errors = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    else if (isRegister && password.length < 8) next.password = "Use at least 8 characters.";
    setErrors(next);
    if (next.email) emailRef.current?.focus();
    else if (next.password) passwordRef.current?.focus();
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;
    setErrors({});
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
    const supabase = createClient(controller.signal);
    try {
      const { data, error } = isRegister
        ? await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: `${window.location.origin}/journal` },
          })
        : await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        setErrors({ form: error.message });
        return;
      }

      if (!data.session) {
        if (isRegister) {
          setConfirmationSent(true);
          return;
        }
        setErrors({ form: "Your session could not be established. Please try again." });
        return;
      }

      window.location.replace("/journal");
    } catch (authError) {
      const message = authError instanceof Error && authError.name === "AbortError"
        ? "The sign-in service took too long to respond. Check your connection and try again."
        : authError instanceof Error
          ? authError.message
          : "The sign-in service is unavailable. Try again.";
      setErrors({ form: message });
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-aside" aria-labelledby="auth-context-title">
        <Link href="/" className="wordmark wordmark--light" aria-label="Unconscious Mapper home">
          <MandalaMark compact />
          <span><strong>Unconscious</strong><small>Mapper</small></span>
        </Link>
        <div className="auth-aside__content">
          <p className="eyebrow">Nocturnal archive</p>
          <h1 id="auth-context-title">Return to what the psyche has been recording.</h1>
          <p>Your journal and its symbolic relationships remain private to your account.</p>
        </div>
        <div className="auth-aside__diagram" aria-hidden="true">
          <MandalaMark />
          <span className="auth-aside__rule" />
        </div>
      </section>

      <section className="auth-main" aria-labelledby="auth-title">
        <div className="auth-card">
          <div className="auth-card__mark"><MandalaMark compact /></div>
          <p className="eyebrow">{isRegister ? "Open an archive" : "Private access"}</p>
          <h2 id="auth-title">{isRegister ? "Begin the mapping" : "Welcome back"}</h2>
          <p className="auth-card__intro">
            {isRegister ? "Create the private space where your symbolic history can gather." : "Sign in to continue your journal and living psyche map."}
          </p>

          {confirmationSent ? (
            <Notice tone="success" title="Check your inbox">
              <p>We sent a confirmation link to {email}. Open it to finish creating your archive.</p>
              <p><Link href="/login">Already confirmed? Sign in.</Link></p>
            </Notice>
          ) : <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <Field
              ref={emailRef}
              id={`${mode}-email`}
              label="Email address"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              error={errors.email}
              onChange={(event) => { setEmail(event.target.value); if (errors.email) setErrors((current) => ({ ...current, email: undefined })); }}
            />

            <div className={isRegister ? "password-field password-field--hint" : "password-field"}>
              <Field
                ref={passwordRef}
                id={`${mode}-password`}
                label="Password"
                hint={isRegister ? "Use at least 8 characters." : undefined}
                type={showPassword ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                placeholder={isRegister ? "At least 8 characters" : "Your password"}
                value={password}
                error={errors.password}
                onChange={(event) => { setPassword(event.target.value); if (errors.password) setErrors((current) => ({ ...current, password: undefined })); }}
              />
              <button
                className="password-field__toggle"
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((current) => !current)}
              >
                <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
                <span>{showPassword ? "Hide" : "Show"}</span>
              </button>
            </div>

            {errors.form ? <p className="form-error" role="alert"><Icon name="alert" size={17} />{errors.form}</p> : null}

            <Button className="auth-form__submit" type="submit" intent="primary" emphasis="solid" size="lg" busy={loading}>
              {loading ? (isRegister ? "Opening archive…" : "Signing in…") : (isRegister ? "Create account" : "Sign in")}
            </Button>
          </form>}

          <p className="auth-card__switch">
            {isRegister ? "Already have an archive?" : "New to the archive?"}{" "}
            <Link href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Begin mapping"}</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
