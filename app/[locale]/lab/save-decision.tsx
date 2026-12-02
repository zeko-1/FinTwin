import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { AppLocale } from "@/app/locales";
import { storageForSession } from "@/modules/storage";
import { decisionHref } from "../decisions/history";
import { saveLabDecision } from "./decision-save";

export function SaveDecision({
  locale,
  runId,
  saveAction,
}: {
  locale: AppLocale;
  runId: string;
  saveAction?: (runId: string) => Promise<{ scenarioId: string; runId: string }>;
}) {
  const t = useTranslations("decisions");
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  return (
    <section className="lab-card lab-state">
      <p>{t("saveHint")}</p>
      {state === "error" && (
        <p className="lab-error" role="alert">
          {t("saveError")}
        </p>
      )}
      <button
        className="lab-button lab-primary"
        type="button"
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          try {
            if (saveAction) {
              const result = await saveAction(runId);
              router.push(decisionHref(locale, result.scenarioId, result.runId));
            } else {
              const { scenario, run } = await saveLabDecision(
                storageForSession({ mode: "demo" }),
                runId,
              );
              router.push(decisionHref(locale, scenario.id, run.id));
            }
          } catch {
            setState("error");
          }
        }}
      >
        {t(state === "busy" ? "saving" : "save")}
      </button>
    </section>
  );
}
