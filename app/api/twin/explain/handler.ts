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
  twinQuotaResponse,
  withTwinDeadline,
  type TwinAuthorize,
} from "../request-policy";

type Model = (
  request: {
    locale: ExplainInput["locale"];
    choices: readonly string[];
  },
  signal: AbortSignal,
) => Promise<unknown>;

export function createExplainHandler(
  getModel: () => Model | null,
  onVercel = false,
  authorize?: TwinAuthorize,
) {
  const read = createTwinRequestPolicy(onVercel, authorize);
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
      const quotaDenied = await twinQuotaResponse(received.access);
      if (quotaDenied) return quotaDenied;
      // Approved assumption details are reflected only in the generic choices.
      // Gemini never sees their keys, raw balances, dates, or labels.
      const result = await withTwinDeadline(request.signal, (signal) =>
        model({ locale: input.locale, choices }, signal),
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
