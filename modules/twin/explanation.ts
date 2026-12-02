import type { RunResult } from "@/modules/schemas";
import {
  explainAssumptionSchema,
  explainInputSchema,
  explanationFactKeys,
  type ExplainInput,
} from "./explain-contract";

type CopyKey =
  | "defer"
  | "proceedScheduled"
  | "proceed"
  | "hold"
  | "adjust"
  | "reserve"
  | "breach"
  | "locked"
  | "collection";
type ExplainTranslate = (key: CopyKey) => string;
const reference = /\[([A-Za-z]+)\]/gu;

export function inputFromRun(
  run: RunResult,
  locale: ExplainInput["locale"],
): ExplainInput | null {
  const facts = Object.fromEntries(
    explanationFactKeys
      .filter((key) => Object.hasOwn(run.explanationFacts, key))
      .map((key) => [key, run.explanationFacts[key]]),
  );
  const approved = run.assumptions.flatMap(({ key, confirmedByUser }) => {
    const parsed = explainAssumptionSchema.safeParse(key);
    return parsed.success && confirmedByUser ? [parsed.data] : [];
  });
  const input = explainInputSchema.safeParse({
    locale,
    explanationFacts: facts,
    approvedAssumptions: [...new Set(approved)],
  });
  return input.success &&
    input.data.explanationFacts.action === run.nextStep.action
    ? input.data
    : null;
}

export function explanationOptions(input: ExplainInput, t: ExplainTranslate) {
  const { explanationFacts: facts, approvedAssumptions } = input;
  const key =
    facts.action === "proceed" && facts.purchaseMonth !== undefined
      ? "proceedScheduled"
      : facts.action;
  const summary = t(key);
  const details = [t("reserve")];
  if (facts.testedFirstBreachMonth !== undefined) details.push(t("breach"));
  if (approvedAssumptions.includes("decision.assumption.locked"))
    details.push(t("locked"));
  if (
    facts.receiptExpectedDate !== undefined &&
    approvedAssumptions.includes("decision.assumption.collection")
  )
    details.push(t("collection"));
  const choices = details.map((detail) => `${summary} ${detail}`);
  return { fallback: choices[0], choices };
}

export function isGroundedExplanation(
  text: string,
  input: ExplainInput,
  choices: readonly string[],
) {
  // Value placeholders are exact fact references. The approved sentences also
  // prevent spelled-out amounts, unsupported claims, or a different next step.
  if (/\p{N}/u.test(text) || !choices.includes(text)) return false;
  return [...text.matchAll(reference)].every(([, key]) => {
    const facts = input.explanationFacts;
    return (
      Object.hasOwn(facts, key) &&
      key !== "action" &&
      facts[key as keyof typeof facts] !== undefined
    );
  });
}

export function renderExplanation(
  text: string,
  facts: ExplainInput["explanationFacts"],
  money: (halalas: number) => string,
) {
  return text.replace(reference, (_, key: string) => {
    const value = Object.hasOwn(facts, key)
      ? facts[key as keyof typeof facts]
      : undefined;
    if (value === undefined || key === "action") return "";
    const label =
      typeof value === "number" && key.endsWith("Halalas")
        ? money(value)
        : String(value);
    return `\u2066${label}\u2069`;
  });
}
