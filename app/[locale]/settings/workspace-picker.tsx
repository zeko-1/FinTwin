"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition, type FormEvent } from "react";
import type { MemberFailure } from "./members-panel";

export type WorkspaceSelection = {
  currentId: string;
  companies: readonly { id: string; name: string }[];
  selectAction: (id: string) => Promise<{ ok: true } | MemberFailure>;
};

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";
const control = `min-h-11 max-w-full rounded-lg border border-soil/75 ps-3 pe-3 py-2 disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;

export function WorkspacePicker({
  selection,
  disabled,
}: {
  selection: WorkspaceSelection;
  disabled: boolean;
}) {
  const t = useTranslations("settings.workspace");
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [selected, setSelected] = useState(selection.currentId);
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = disabled || switching || refreshing;

  async function selectWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      selected === selection.currentId ||
      !selection.companies.some(({ id }) => id === selected)
    )
      return;
    setFailed(false);
    setSwitching(true);
    try {
      const result = await selection.selectAction(selected);
      if (!result.ok) setFailed(true);
      else refresh(() => router.refresh());
    } catch {
      setFailed(true);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <section
      className="ft-glass space-y-2 rounded-2xl border p-4 text-[length:var(--ft-type-body)] leading-relaxed sm:p-5"
      aria-labelledby="settings-workspace"
    >
      <h2
        id="settings-workspace"
        className="text-[length:var(--ft-type-section)] font-semibold leading-snug"
      >
        {t("title")}
      </h2>
      <form
        method="post"
        onSubmit={selectWorkspace}
        className="flex flex-wrap items-end gap-2"
      >
        <div className="grid min-w-0 max-w-full gap-1">
          <label htmlFor="settings-workspace-choice" className="font-medium">
            {t("choose")}
          </label>
          <select
            id="settings-workspace-choice"
            name="workspace"
            dir="auto"
            className={`${control} min-w-0 bg-[#e1d2c3] text-base`}
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            disabled={busy}
          >
            {selection.companies.map(({ id, name }) => (
              <option key={id} value={id} dir="auto">
                {name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className={`${control} bg-accent font-medium hover:bg-[#b7c9dc]`}
          disabled={busy || selected === selection.currentId}
        >
          {t("open")}
        </button>
      </form>
      <p role="status" className="empty:hidden">
        {(switching || refreshing) && t("switching")}
      </p>
      {failed && (
        <p role="alert" className="font-semibold text-[#4d0e12]">
          {t("failed")}
        </p>
      )}
    </section>
  );
}
