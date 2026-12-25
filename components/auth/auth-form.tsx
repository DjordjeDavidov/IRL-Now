"use client";

import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import type { FormState } from "@/lib/validation";
import styles from "./auth.module.css";

export type AuthMode = "login" | "register" | "forgot" | "reset" | "link";
const initial: FormState = { message: "" };
const labels = { login: "Log in", register: "Create account", forgot: "Send reset link", reset: "Update password", link: "Link my account" };

export function AuthForm({ mode, submit }: { mode: AuthMode; submit: (state: FormState, form: FormData) => Promise<FormState> }) {
  const [state, action, pending] = useActionState(submit, initial);
  const [show, setShow] = useState(false);
  const id = useId();
  const isNew = mode === "register" || mode === "reset";
  const emailError = state.errors?.email?.[0];
  const passwordError = state.errors?.password?.[0];
  return (
    <form action={action} className={styles.form} aria-busy={pending}>
      {(mode === "login" || mode === "register" || mode === "forgot") && (
        <div className={styles.field}>
          <label htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} name="email" type="email" autoComplete={mode === "login" ? "username" : "email"}
            inputMode="email" placeholder="example@email.com" autoCapitalize="none" spellCheck={false} required maxLength={254}
            aria-invalid={emailError ? true : undefined} aria-describedby={emailError ? `${id}-email-error` : undefined} />
          {emailError && <p id={`${id}-email-error`} className={styles.fieldError}>{emailError}</p>}
        </div>
      )}
      {mode !== "forgot" && (
        <div className={styles.field}>
          <label htmlFor={`${id}-password`}>{mode === "reset" ? "New password" : mode === "link" ? "Existing password" : "Password"}</label>
          <div className={styles.password}>
            <input id={`${id}-password`} name="password" type={show ? "text" : "password"}
              autoComplete={isNew ? "new-password" : "current-password"} placeholder={mode === "reset" ? "New password" : "Password"}
              required minLength={isNew ? 8 : undefined} maxLength={1024} aria-invalid={passwordError ? true : undefined}
              aria-describedby={passwordError ? `${id}-password-error` : isNew ? `${id}-password-help` : undefined} />
            <button type="button" aria-label={show ? "Hide password" : "Show password"} aria-controls={`${id}-password`} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </button>
          </div>
          {passwordError && <p id={`${id}-password-error`} className={styles.fieldError}>{passwordError}</p>}
          {isNew && <p id={`${id}-password-help`} className={styles.help}>Use 8 or more characters with an uppercase letter, a number and a symbol (72 bytes maximum).</p>}
          {mode === "login" && <Link className={styles.forgot} href="/forgot-password">Forgot password?</Link>}
        </div>
      )}
      {state.message && !emailError && !passwordError && <p className={styles.notice} role="alert">{state.message}</p>}
      <button type="submit" className={styles.primary} disabled={pending}>{pending ? "Please wait…" : labels[mode]}</button>
    </form>
  );
}
