import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";
import { expect, it } from "vitest";
import { DEMO_DISTRIBUTOR_SNAPSHOT as snapshot } from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { formatSar } from "@/modules/cash-engine/money";
import type { RunResult } from "@/modules/schemas";
import { loadDashboard } from "./baseline";
import { monthLabel } from "./labels";
import { Movements } from "./movements";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup(element: ReactElement): string };

it.each(["ar", "en"] as const)(
  "labels the recurring source dates without changing the selected projection (%s)",
  async (locale) => {
    let storedRun: RunResult | null = null;
    const data = await loadDashboard({
      listSnapshots: async () => [snapshot],
      getRun: async () => storedRun,
      saveScenario: async () => {},
      saveRun: async (run) => {
        storedRun = run;
      },
    });
    if (!data) throw new Error("The baseline fixture did not load");
    const selected = data.run.baseline.months[5];
    const messages = locale === "ar" ? ar : en;
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale={locale}
        messages={messages}
        timeZone="UTC"
      >
        <Movements
          rows={data.movements[5]}
          flags={data.run.baseline.windowFlags}
          {...{ snapshot, selected, locale }}
        />
      </NextIntlClientProvider>,
    );

    expect(selected.payments).toBe(8_500_000);
    expect(html).toContain(formatSar(selected.payments, locale));
    expect(html).toContain(monthLabel(snapshot.asOfDate, 6, locale));
    expect(html).toContain(
      `<dt>${messages.dashboard.firstDueDate}</dt><dd><time dateTime="2025-04-25">`,
    );
    expect(html).toContain(
      `<dt>${messages.dashboard.firstExpectedDate}</dt><dd><time dateTime="2025-04-25">`,
    );
    expect(html).toContain(
      `<dt>${messages.data.columns.date}</dt><dd><time dateTime="2025-09-25">`,
    );
  },
);
