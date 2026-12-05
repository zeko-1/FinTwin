"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { PrintReport } from "@/modules/reports/print-report";
import {
  reportFilename,
  type ReportSource,
} from "@/modules/reports/report-model";
import { storageForSession } from "@/modules/storage";
import { loadReportSource } from "../../_lib/report-source";
import { decisionHref } from "../history";

export function PrintScreen({
  locale,
  runId,
  from,
  loadSourceAction,
}: {
  locale: AppLocale;
  runId: string | null;
  from: "lab" | "decisions";
  loadSourceAction?: (runId: string) => Promise<ReportSource>;
}) {
  const t = useTranslations();
  const unnamed = t("report.unnamed");
  const [source, setSource] = useState<ReportSource | "missing" | null>(() =>
    runId ? null : "missing",
  );
  useEffect(() => {
    if (!runId) return;
    let active = true;
    const pending = loadSourceAction
      ? loadSourceAction(runId)
      : loadReportSource(storageForSession({ mode: "demo" }), runId, unnamed);
    pending.then(
      (data) => {
        if (active) setSource(data);
      },
      () => {
        if (active) setSource("missing");
      },
    );
    return () => {
      active = false;
    };
  }, [loadSourceAction, runId, unnamed]);

  const ready = source && source !== "missing" ? source : null;
  const back =
    from === "lab"
      ? `/${locale}/lab`
      : ready
        ? decisionHref(locale, ready.run.scenarioId, ready.run.id)
        : `/${locale}/decisions`;
  useEffect(() => {
    if (!ready) return;
    const previous = document.title;
    document.title = reportFilename(locale, ready.run).slice(0, -4);
    return () => {
      document.title = previous;
    };
  }, [locale, ready]);

  return (
    <main className="report-page">
      <div className="print-toolbar">
        <Link href={back}>
          {t(from === "lab" ? "report.backLab" : "decisions.back")}
        </Link>
        {ready && (
          <div>
            <button
              type="button"
              onClick={async () => {
                await document.fonts.ready;
                window.print();
              }}
            >
              {t("report.print")}
            </button>
            <p>{t("report.printHint")}</p>
          </div>
        )}
      </div>
      {!source && (
        <p role="status">
          {t(loadSourceAction ? "report.preparing" : "data.loading")}
        </p>
      )}
      {source === "missing" && <p role="alert">{t("report.unavailable")}</p>}
      {ready && (
        <PrintReport
          source={ready}
          locale={locale}
          money={(value) => formatSar(value, locale)}
          translate={t}
        />
      )}
    </main>
  );
}
