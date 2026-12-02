import type { reportMetrics } from "./report-model";

export const plotWidth = 496;
export const plotHeight = 102;
export const plotColor = {
  tested: "#8B3B4A",
  recommended: "#426893",
  reserve: "#A87825",
};
export const plotGuides = [12, 38, 64, 90];

export function reportPlot(
  result: ReturnType<typeof reportMetrics>["result"],
  rtl: boolean,
) {
  const tested = result.tested.months.map(({ closing }) => closing);
  const recommended =
    result.recommended?.plan.months.map(({ closing }) => closing) ?? [];
  const bounds = [
    ...tested,
    ...recommended,
    ...(result.reserve === null ? [] : [result.reserve]),
  ];
  const low = Math.min(...bounds);
  const high = Math.max(...bounds);
  const x = (index: number) =>
    14 +
    ((plotWidth - 28) * (rtl ? tested.length - 1 - index : index)) /
      (tested.length - 1);
  // Only converts stored cash values to drawing coordinates; never calculates financial results.
  const y = (value: number) =>
    high === low
      ? plotHeight / 2
      : 12 + (plotHeight - 24) * ((high - value) / (high - low));
  const points = (values: number[]) =>
    values.map((number, index) => ({ x: x(index), y: y(number) }));
  return {
    tested: points(tested),
    recommended: points(recommended),
    reserve: result.reserve === null ? null : y(result.reserve),
  };
}
