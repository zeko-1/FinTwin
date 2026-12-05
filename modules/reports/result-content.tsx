import type { ReactNode } from "react";
import type { PlanResult, RunResult } from "@/modules/schemas";

export type TranslateReport = (
  key: string,
  values?: Record<string, string | number>,
) => string;
export type FormatMoney = (halalas: number) => string;

export function reportResults(run: RunResult) {
  const plan = ({
    minBalance,
    firstBreachMonth,
    endingCash,
    months,
  }: PlanResult) => ({ minBalance, firstBreachMonth, endingCash, months });
  const reserve = run.explanationFacts.reserveHalalas;
  return {
    reserve: typeof reserve === "number" ? reserve : null,
    tested: plan(run.tested),
    recommended: run.recommended && {
      month: run.recommended.movableMonth,
      plan: plan(run.recommended.plan),
    },
    action: run.nextStep.action,
  };
}

export function localizeParams(
  params: Readonly<Record<string, number | string>>,
  money: FormatMoney,
) {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      typeof value === "number" && key.endsWith("Halalas")
        ? money(value)
        : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value)
        ? `\u2066${value.replaceAll("-", "/")}\u2069`
          : value,
    ]),
  );
}

export function nextStepContent(
  run: RunResult,
  money: FormatMoney,
  t: TranslateReport,
) {
  const { nextStep, assumptions } = run;
  const params = localizeParams(nextStep.params, money);
  return {
    title: t("lab.next.title"),
    action: nextStep.action,
    headline: t(nextStep.headlineKey, params),
    reason: t(nextStep.reasonKey, params),
    gap:
      nextStep.remainingGap === undefined
        ? null
        : { label: t("lab.next.gap"), money: money(nextStep.remainingGap) },
    rows: [
      {
        heading: t("lab.next.tradeOff"),
        text: t(nextStep.tradeOffKey, params),
      },
      {
        heading: t("lab.next.action"),
        text: t(nextStep.nextActionKey, params),
      },
      {
        heading: t("lab.next.verify"),
        text: t(nextStep.assumptionToVerifyKey, params),
      },
    ],
    rerun: {
      heading: t("lab.next.rerun"),
      text: t(nextStep.rerunConditionKey, params),
    },
    assumptions: {
      heading: t("lab.next.assumptions"),
      rows: assumptions.map((item) => ({
        text: t(item.key, localizeParams(item.params, money)),
        status: t(
          item.confirmedByUser ? "lab.next.reviewed" : "lab.next.unreviewed",
        ),
      })),
    },
  };
}

export type NextStepCopy = ReturnType<typeof nextStepContent>;

// The same card supplies localized content to the HTML and PDF surfaces.
export function RunNextStep({
  run,
  money,
  translate,
  children,
}: {
  run: RunResult;
  money: FormatMoney;
  translate: TranslateReport;
  children: (content: NextStepCopy) => ReactNode;
}) {
  return children(nextStepContent(run, money, translate));
}
