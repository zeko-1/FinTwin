import type { PlanResult, RunResult } from "@/modules/schemas";

export type ComparisonMode = "minimum" | "month";

function observation(plan: PlanResult, month: number, mode: ComparisonMode) {
  if (mode === "minimum")
    return { value: plan.minBalance, month: plan.minBalanceMonth };
  const row = plan.months.find((row) => row.month === month) ?? plan.months[0];
  return { value: row.closing, month: row.month };
}

export function comparisonView(
  run: RunResult,
  month: number,
  optionMonth: number | null,
  mode: ComparisonMode,
) {
  const reserve = run.explanationFacts.reserveHalalas;
  if (typeof reserve !== "number") return null;
  const option =
    run.options.find((candidate) => candidate.movableMonth === optionMonth) ??
    run.options.find(
      (candidate) => candidate.movableMonth === run.recommended?.movableMonth,
    ) ??
    run.options[0];
  const alternative = option?.plan;
  const testedValue = observation(run.tested, month, mode);
  const alternativeValue = alternative
    ? observation(alternative, month, mode)
    : null;
  // Visual scale is fixed for this run across every month and option. The
  // geometry clamps negatives to empty, but the exact label does not.
  const scale = Math.max(
    1,
    reserve,
    ...run.tested.months.map(({ closing }) => closing),
    ...run.options.flatMap(({ plan }) =>
      plan.months.map(({ closing }) => closing),
    ),
  );
  const fill = (value: number) => Math.max(0, value) / scale;
  const show = (row: ReturnType<typeof observation>) => ({
    ...row,
    fill: fill(row.value),
    belowReserve: row.value < reserve,
  });
  return {
    reserve,
    reserveFill: fill(reserve),
    option,
    alternative,
    tested: show(testedValue),
    compared: alternativeValue ? show(alternativeValue) : null,
  };
}

export function nextReplayMonth(
  months: readonly number[],
  selected: number,
): number | null {
  return months[months.indexOf(selected) + 1] ?? null;
}

export function timelineKeyMonth(
  months: readonly number[],
  at: number,
  key: string,
  rtl: boolean,
): number | null {
  if (key === "Home") return months[0] ?? null;
  if (key === "End") return months.at(-1) ?? null;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return null;
  const step = key === (rtl ? "ArrowLeft" : "ArrowRight") ? 1 : -1;
  const index = Math.max(0, months.indexOf(at));
  return months[Math.max(0, Math.min(months.length - 1, index + step))] ?? null;
}
