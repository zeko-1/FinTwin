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

/** A one-time receipt cannot move into or out of the recorded opening cash. */
export function canRescheduleReceiptDate(
  asOfDate: string,
  date: string,
  recurrence: Transaction["recurrence"],
) {
  return recurrence === "monthly" || date > asOfDate;
}

/** Move an ISO date forward one calendar month, clamping to its last day. */
export function nextCalendarMonth(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const day = Math.min(Number(date.slice(8, 10)), lastDay);
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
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
