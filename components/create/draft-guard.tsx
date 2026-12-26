"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import styles from "@/components/plans/plans.module.css";

export type DraftStatus = { dirty: boolean; pending: boolean };
export const cleanDraft: DraftStatus = { dirty: false, pending: false };

export function useDraftGuard({ dirty, pending }: DraftStatus, back: string) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<null | (() => void)>(null);
  const heading = useId();

  const request = useCallback((proceed: () => void) => {
    if (pending) return;
    if (dirty) {
      next.current = proceed;
      if (!dialog.current?.open) dialog.current?.showModal();
    } else {
      proceed();
    }
  }, [dirty, pending]);

  const leave = useCallback((href: string) => request(() => router.push(href)), [request, router]);

  useEffect(() => {
    if (!dirty && !pending) return;
    let resumedForm: HTMLFormElement | null = null;

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const target = new URL(link.href);
      if (target.origin !== location.origin || (target.pathname === location.pathname && target.search === location.search)) return;
      event.preventDefault();
      event.stopPropagation();
      leave(target.pathname + target.search + target.hash);
    }

    function onUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    function onSubmit(event: SubmitEvent) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.hasAttribute("data-draft-exit") || form === resumedForm) return;
      event.preventDefault();
      event.stopPropagation();
      request(() => {
        resumedForm = form;
        try {
          form.requestSubmit(event.submitter ?? undefined);
        } finally {
          resumedForm = null;
        }
      });
    }

    // Where available, guard cancellable same-document browser Back/Forward too.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    function onTraverse(event: Event) {
      const transition = event as Event & { navigationType?: string; destination?: { sameDocument: boolean; url: string } };
      if (transition.navigationType !== "traverse" || !transition.destination?.sameDocument || !event.cancelable) return;
      const target = new URL(transition.destination.url);
      if (target.pathname === location.pathname && target.search === location.search) return;
      event.preventDefault();
      leave(back);
    }

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("beforeunload", onUnload);
    navigation?.addEventListener("navigate", onTraverse);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("beforeunload", onUnload);
      navigation?.removeEventListener("navigate", onTraverse);
    };
  }, [back, dirty, leave, pending, request]);

  function clear() {
    next.current = null;
  }

  function discard() {
    const proceed = next.current;
    clear();
    dialog.current?.close();
    proceed?.();
  }

  const discardDialog = (
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={heading} onClose={clear}>
      <h2 id={heading}>Discard changes?</h2>
      <p>Your unsaved changes will be lost.</p>
      <div className={styles.dialogActions}>
        <button type="button" className={styles.secondary} onClick={() => dialog.current?.close()}>Keep editing</button>
        <button type="button" className={styles.danger} onClick={discard}>Discard changes</button>
      </div>
    </dialog>
  );
  return { leave, request, discardDialog };
}
