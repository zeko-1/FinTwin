import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import {
  explainInputSchema,
  explainModelSchema,
  type ExplainInput,
  type ExplainResponse,
} from "@/modules/twin/explain-contract";
import {
  explanationOptions,
  isGroundedExplanation,
} from "@/modules/twin/explanation";
import {
  createTwinRequestPolicy,
  twinJson,
  withTwinDeadline,
} from "../request-policy";

type Model = (
  request: {
    locale: ExplainInput["locale"];
    approvedAssumptions: ExplainInput["approvedAssumptions"];
    choices: readonly string[];
  },
  signal: AbortSignal,
) => Promise<unknown>;

export function createExplainHandler(
  getModel: () => Model | null,
  onVercel = false,
) {
  const read = createTwinRequestPolicy(onVercel);
  return async (request: Request) => {
    const received = await read(request);
    if ("response" in received) return received.response;
    const parsed = explainInputSchema.safeParse(received.body);
    if (!parsed.success) return twinJson({ error: "bad_request" }, 400);
    const input = parsed.data;
    const copy = (input.locale === "ar" ? ar : en).lab.explain;
    const { fallback, choices } = explanationOptions(input, (key) => copy[key]);
    const reply = (text: string, source: ExplainResponse["source"]) =>
      twinJson({ text, source });

    try {
      const model = getModel();
      if (!model) return reply(fallback, "template");
      // Gemini sees candidate prose and approved assumption kinds, never raw balances or labels.
      const result = await withTwinDeadline(request.signal, (signal) =>
        model(
          {
            locale: input.locale,
            approvedAssumptions: input.approvedAssumptions,
            choices,
          },
          signal,
        ),
      );
      const generated = explainModelSchema.safeParse(result);
      if (
        generated.success &&
        isGroundedExplanation(generated.data.text, input, choices)
      )
        return reply(generated.data.text, "gemini");
    } catch {
      // Provider errors and timeouts both use the same localized template.
    }
    return reply(fallback, "template");
  };
}
