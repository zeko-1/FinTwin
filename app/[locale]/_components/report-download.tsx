"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import type { ReportSource } from "@/modules/reports/report-model";
import { storageForSession } from "@/modules/storage";
import { loadReportSource } from "../_lib/report-source";
import { DataIcon } from "../data/data-icon";

export function ReportDownload({
  locale,
  runId,
  from = "decisions",
  loadSourceAction,
}: {
  locale: AppLocale;
  runId: string;
  from?: "decisions" | "lab";
  loadSourceAction?: (runId: string) => Promise<ReportSource>;
}) {
  const t = useTranslations();
  const [state, setState] = useState<"idle" | "busy" | "started" | "error">(
    "idle",
  );
  const query = new URLSearchParams({ run: runId, from });

  async function download() {
    setState("busy");
    try {
      const [source, { downloadReport }] = await Promise.all([
        loadSourceAction
          ? loadSourceAction(runId)
          : loadReportSource(
              storageForSession({ mode: "demo" }),
              runId,
              t("report.unnamed"),
            ),
        import("@/modules/reports/report-document"),
      ]);
      await downloadReport({
        source,
        locale,
        money: (value) => formatSar(value, locale),
        translate: t,
      });
      setState("started");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="report-download">
      <button
        className="lab-button lab-primary"
        type="button"
        disabled={state === "busy"}
        onClick={download}
      >
        <DataIcon name="download" />
        {t(state === "busy" ? "report.preparing" : "report.download")}
      </button>
      <p role="status">{state === "started" && t("report.started")}</p>
      {state === "error" && (
        <div>
          <p role="alert">{t("report.downloadFailed")}</p>
          <Link
            className="lab-button lab-secondary"
            href={`/${locale}/decisions/print?${query}`}
          >
            {t("report.openPrint")}
          </Link>
        </div>
      )}
    </div>
  );
}
