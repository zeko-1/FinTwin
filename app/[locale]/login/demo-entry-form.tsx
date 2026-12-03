"use client";

import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { coverDemoEntry, DEMO_COVER_MS } from "../demo-transition";

export function DemoEntryForm({
  action,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  children: ReactNode;
}) {
  const timer = useRef<number | undefined>(undefined);
  const allowNext = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function submit(event: FormEvent<HTMLFormElement>) {
    if (allowNext.current) {
      allowNext.current = false;
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    event.preventDefault();
    if (
      timer.current !== undefined ||
      document.documentElement.dataset.ftDemoTransition === "covering"
    )
      return;

    const form = event.currentTarget;
    coverDemoEntry();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (!form.isConnected) return;
      allowNext.current = true;
      form.requestSubmit();
    }, DEMO_COVER_MS);
  }

  return (
    <form className="ft-auth-demo-action" action={action} onSubmit={submit}>
      {children}
    </form>
  );
}
