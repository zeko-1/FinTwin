import { createRequire } from "node:module";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { DefaultZIndexes } from "recharts";
import { expect, it, vi } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import type { PlanResult } from "@/modules/schemas";
import { Forecast } from "./forecast";

const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as { renderToStaticMarkup: (node: ReactNode) => string };

type HitRect = ReactElement<ComponentProps<"rect">, "rect">;
const { layer, snapMonth } = vi.hoisted(() => ({
  layer: vi.fn<(zIndex: number, rect: HitRect) => void>(),
  snapMonth: vi.fn<(x: number) => number>(),
}));

vi.mock("recharts", async (importOriginal) => {
  const recharts = await importOriginal<typeof import("recharts")>();
  const Empty = () => null;
  return {
    ...recharts,
    Area: Empty,
    AreaChart: ({ children }: { children: ReactNode }) => <svg>{children}</svg>,
    CartesianGrid: Empty,
    ReferenceDot: Empty,
    ReferenceLine: Empty,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => children,
    Tooltip: Empty,
    XAxis: Empty,
    YAxis: Empty,
    usePlotArea: () => ({ x: 20, y: 12, width: 240, height: 170 }),
    useXAxisInverseDataSnapScale: () => snapMonth,
    ZIndexLayer: ({
      zIndex,
      children,
    }: {
      zIndex: number;
      children: HitRect;
    }) => {
      layer(zIndex, children);
      return children;
    },
  };
});

it.each([
  ["en", 3],
  ["ar", 4],
] as const)(
  "keeps the tap target above the rendered forecast and selects through the axis (%s)",
  (locale, expected) => {
    layer.mockClear();
    snapMonth.mockReset().mockReturnValue(expected);
    const chooseMonth = vi.fn();
    const months: PlanResult["months"] = Array.from({ length: 6 }, (_, i) => ({
      month: i + 1,
      opening: 10_000,
      closing: 10_000,
      receipts: 0,
      payments: 0,
    }));
    renderToStaticMarkup(
      <NextIntlClientProvider
        locale={locale}
        messages={locale === "ar" ? ar : en}
        timeZone="UTC"
      >
        <Forecast
          locale={locale}
          asOf="2025-03-31"
          months={months}
          reserve={5_000}
          selected={months[0]}
          chooseMonth={chooseMonth}
        />
      </NextIntlClientProvider>,
    );
    const [zIndex, hitArea] = layer.mock.lastCall ?? [];
    expect(zIndex).toBeGreaterThan(DefaultZIndexes.activeDot);
    expect(hitArea?.props).toMatchObject({
      x: 20,
      y: 12,
      width: 240,
      height: 170,
      fill: "transparent",
    });
    hitArea?.props.onClick?.({
      clientX: 200,
      clientY: 80,
      currentTarget: {
        getBBox: () => ({ width: 240, height: 170 }),
        getBoundingClientRect: () => ({
          left: 150,
          top: 40,
          width: 120,
          height: 85,
        }),
      },
    } as Parameters<NonNullable<HitRect["props"]["onClick"]>>[0]);
    expect(snapMonth).toHaveBeenCalledExactlyOnceWith(120);
    expect(chooseMonth).toHaveBeenCalledExactlyOnceWith(expected);
  },
);
