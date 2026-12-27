"use client";

import Link from "next/link";
import theme from "@/components/landing/landing.module.css";
import buttons from "@/components/plans/plans.module.css";

export default function ChatError({ reset }: { reset: () => void }) {
  return <main className={`${theme.surface} p-6`}>
    <h1 className="text-xl font-semibold">Could not load conversations</h1>
    <div className="mt-4 flex flex-wrap gap-2">
      <button className={buttons.primary} type="button" onClick={reset}>Try again</button>
      <Link className={buttons.secondary} href="/home">Home</Link>
    </div>
  </main>;
}
