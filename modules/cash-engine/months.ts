import {
  HORIZON_MONTHS,
  type PlanResult,
  type Transaction,
} from "@/modules/schemas";

type Placement = {
  firstProjectedMonth: number | null;
  reason?: PlanResult["windowFlags"][number]["reason"];
};

function calendarMonth(date: string): number {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
}

/** Classify validated ISO dates without using the clock or a time zone. */
export function placeInWindow(
  asOfDate: string,
  expectedDate: string,
  recurrence: Transaction["recurrence"],
): Placement {
  if (expectedDate <= asOfDate) {
    return {
      firstProjectedMonth: recurrence === "monthly" ? 1 : null,
      reason: "onOrBeforeAsOf",
    };
  }

  const offset = calendarMonth(expectedDate) - calendarMonth(asOfDate);
  if (offset === 0) {
    return { firstProjectedMonth: 1, reason: "rolledForward" };
  }
  if (offset > HORIZON_MONTHS) {
    return { firstProjectedMonth: null, reason: "outsideWindow" };
  }
  return { firstProjectedMonth: offset };
}
