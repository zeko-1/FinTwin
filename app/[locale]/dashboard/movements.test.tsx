import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactElement } from "react";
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

function renderMovements(props: ComponentProps<typeof Movements>) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={props.locale}
      messages={props.locale === "ar" ? ar : en}
      timeZone="UTC"
    >
      <Movements {...props} />
    </NextIntlClientProvider>,
  );
}

async function loadFixtureDashboard() {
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
  return data;
}

it.each(["ar", "en"] as const)(
  "labels the recurring source dates without changing the selected projection (%s)",
  async (locale) => {
    const data = await loadFixtureDashboard();
    const selected = data.run.baseline.months[5];
    const messages = locale === "ar" ? ar : en;
    const html = renderMovements({
      rows: data.movements[5],
      flags: data.run.baseline.windowFlags,
      snapshot,
      selected,
      locale,
    });

    expect(selected.payments).toBe(8_500_000);
    expect(html).toContain(formatSar(selected.payments, locale));
    expect(html).toContain(monthLabel(snapshot.asOfDate, 6, locale));
    expect(html).toContain('class="dash-movements"');
    expect(html).toContain(
      `class="dash-status dash-status-confirmed">${messages.data.values.confirmed}`,
    );
    expect(html).toContain(
      `class="dash-status dash-status-assumed">${messages.data.values.assumed}`,
    );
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

it("keeps a one-time receipt on the opening cutoff out of the Cash Lab action", async () => {
  const data = await loadFixtureDashboard();
  const future = snapshot.transactions.find(
    (row) => row.direction === "receipt" && row.flexibility === "flexible",
  );
  if (!future) throw new Error("The flexible receipt fixture did not load");
  const cutoff = {
    ...future,
    id: "opening-cutoff-receipt",
    expectedDate: snapshot.asOfDate,
  };

  const html = renderMovements({
    rows: [future, cutoff],
    flags: [],
    snapshot,
    selected: data.run.baseline.months[0],
    locale: "en",
  });

  expect(html).toContain(`href="/en/lab?receipt=${future.id}"`);
  expect(html).not.toContain(`href="/en/lab?receipt=${cutoff.id}"`);
});
