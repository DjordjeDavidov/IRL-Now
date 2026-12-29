"use client";

import { useActionState, useEffect, useState } from "react";
import { adminPasswordAction, adminTotpAction, manageAdminSecurityAction, staffManagementAction } from "@/actions/admin";
import controls from "@/components/plans/plans.module.css";
import type { FormState } from "@/lib/validation";
import { roles, staffRoleLabel, type StaffRole } from "@/server/admin/policy";
import styles from "./admin.module.css";

const blank: FormState = { message: "" };

function Feedback({ state }: { state: FormState }) {
  if (!state.message) return null;
  return <p role={state.success ? "status" : "alert"} className={`${styles.feedback} ${state.success ? "" : styles.error}`}>{state.message}</p>;
}

export function StaffLoginForm() {
  const [state, action, pending] = useActionState(adminPasswordAction, blank);
  return <form action={action} className={styles.fields}>
    <label>Work email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={1024} /></label>
    <div><button className={controls.primary} disabled={pending}>{pending ? "Signing in…" : "Continue"}</button></div>
    <Feedback state={state} />
  </form>;
}

export function AuthenticatorCode({ mode, choices, returnTo }: {
  mode: "initial" | "backup" | "login"; choices: { id: string; name: string }[]; returnTo: "home" | "staff" | "security";
}) {
  const [state, action, pending] = useActionState(adminTotpAction, blank);
  if (!choices.length) return null;
  return <form action={action} className={styles.fields}>
    <input name="mode" type="hidden" value={mode} />
    <input name="returnTo" type="hidden" value={returnTo} />
    {choices.length === 1 ? <input name="factor" type="hidden" value={choices[0].id} /> :
      <label>Authenticator<select name="factor">{choices.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></label>}
    <label>Six-digit verification code
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required />
    </label>
    <div><button className={controls.primary} disabled={pending}>{pending ? "Verifying…" : "Verify authenticator"}</button></div>
    <Feedback state={state} />
  </form>;
}

export function AuthenticatorEnrollment({ mode }: { mode: "initial" | "backup" }) {
  const [enrollment, setEnrollment] = useState<{ url: string; id: string }>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => () => { if (enrollment) URL.revokeObjectURL(enrollment.url); }, [enrollment]);
  async function start() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/admin/mfa/enrollment", { method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
      const id = response.headers.get("X-IRL-Enrollment");
      if (!response.ok || !id || !response.headers.get("Content-Type")?.startsWith("image/png")) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        setMessage(result?.error ?? "Could not start enrollment. Try again.");
        return;
      }
      setEnrollment({ id, url: URL.createObjectURL(await response.blob()) });
    } catch { setMessage("Enrollment is temporarily unavailable. Try again."); }
    finally { setPending(false); }
  }
  return <div className={styles.fields}>
    {!enrollment ? <div><button className={controls.primary} type="button" onClick={start} disabled={pending}>
      {pending ? "Preparing QR code…" : "Show enrollment QR code"}
    </button></div> : <>
      <figure className={styles.qr}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Sensitive, no-store PNG served via a temporary object URL. */}
        <img src={enrollment.url} alt="QR code for enrolling your staff authenticator" />
      </figure>
      <p className={styles.note}>Scan this with Apple Passwords, Google Authenticator or another TOTP app. Then enter the code it generates.</p>
      <AuthenticatorCode key={enrollment.id} mode={mode} choices={[{ id: enrollment.id, name: "New authenticator" }]}
        returnTo={mode === "backup" ? "security" : "home"} />
    </>}
    {message && <p role="alert" className={`${styles.feedback} ${styles.error}`}>{message}</p>}
  </div>;
}

function ChangeReason() {
  return <label>Reason<select name="reason" defaultValue="" required>
    <option value="" disabled>Select a reason</option><option value="TEAM_CHANGE">Team change</option>
    <option value="ACCESS_REVIEW">Access review</option><option value="SECURITY_RESPONSE">Security response</option>
  </select></label>;
}

function RoleSelect({ role }: { role: StaffRole }) {
  return <label>Staff role<select name="role" defaultValue={role}>
    {roles.map((value) => <option key={value} value={value}>{staffRoleLabel[value]}</option>)}
  </select></label>;
}

export function InviteStaffForm() {
  const [state, action, pending] = useActionState(staffManagementAction, blank);
  return <form className={styles.fields} action={action}>
    <label>Verified Supabase Auth user ID<input type="text" name="authUser" required minLength={36} maxLength={36} spellCheck={false} /></label>
    <div className={styles.two}><RoleSelect role="SUPPORT" /><ChangeReason /></div>
    <div><button className={controls.primary} name="operation" value="invite" disabled={pending}>{pending ? "Saving…" : "Create invitation"}</button></div>
    <Feedback state={state} />
  </form>;
}

export function EditStaffForm({ id, role, status }: { id: string; role: StaffRole; status: string }) {
  const [state, action, pending] = useActionState(staffManagementAction, blank);
  if (status === "REVOKED") return null;
  return <details><summary>Manage access</summary>
    <form className={styles.fields} action={action}>
      <input name="staffId" type="hidden" value={id} />
      <div className={styles.two}>{status === "ACTIVE" && <RoleSelect role={role} />}<ChangeReason /></div>
      <div className={styles.actions}>
        {status === "ACTIVE" && <>
          <button className={controls.primary} name="operation" value="role" disabled={pending}>Save role</button>
          <button className={controls.secondary} name="operation" value="suspend" disabled={pending}>Suspend</button>
        </>}
        {status === "SUSPENDED" && <button className={controls.secondary} name="operation" value="restore" disabled={pending}>Restore access</button>}
        {status === "PENDING" ? <button className={controls.secondary} name="operation" value="cancel" disabled={pending}>Cancel invitation</button> :
          <button className={controls.secondary} name="operation" value="revoke" disabled={pending}
            onClick={(event) => { if (!confirm("Revoke staff access and all staff sessions for this account?")) event.preventDefault(); }}>Revoke access</button>}
      </div>
      {pending && <p role="status" className={styles.feedback}>Saving staff access…</p>}
      <Feedback state={state} />
    </form>
  </details>;
}

export function SecurityAction({ factor }: { factor?: string }) {
  const [state, action, pending] = useActionState(manageAdminSecurityAction, blank);
  return <form className={styles.fields} action={action}>
    {factor && <input type="hidden" name="factor" value={factor} />}
    <div><button className={controls.secondary} disabled={pending} name="operation" value={factor ? "remove-factor" : "revoke-sessions"}>
      {pending ? "Updating…" : factor ? "Remove authenticator" : "Revoke other staff sessions"}
    </button></div>
    <Feedback state={state} />
  </form>;
}
