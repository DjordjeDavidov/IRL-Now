"use client";

import Image from "next/image";
import { useFormStatus } from "react-dom";
import styles from "./auth.module.css";

export function AuthSocialButtons({ google, apple }: { google: boolean; apple: boolean }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button type="submit" name="provider" value="google" className={styles.google} disabled={!google || pending}>
        <Image src="/brand/providers/google.png" alt="" width={20} height={20} /> Continue with Google
      </button>
      <button type="submit" name="provider" value="apple" className={styles.apple} disabled={!apple || pending} aria-label="Continue with Apple">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcSet="/brand/providers/apple-dark.png" />
          <Image src="/brand/providers/apple-light.png" alt="" width={720} height={88} unoptimized />
        </picture>
      </button>
      {pending && <p className={styles.help} role="status">Opening sign-in…</p>}
    </>
  );
}
