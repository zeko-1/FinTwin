import { ApiError } from "@google/genai";
import {
  twinRequestSchema,
  validateTwinCall,
  type TwinRequest,
} from "@/modules/twin/parse-contract";
import {
  createTwinRequestPolicy,
  twinJson,
  twinQuotaResponse,
  TwinTimeout,
  withTwinDeadline,
  type TwinAuthorize,
} from "../request-policy";

type Model = (
  input: TwinRequest,
  signal: AbortSignal,
) => Promise<readonly { name?: string; args?: unknown }[] | undefined>;

export function createTwinHandler(
  getModel: () => Model | null,
  onVercel = false,
  authorize?: TwinAuthorize,
) {
  const read = createTwinRequestPolicy(onVercel, authorize);
  return async (request: Request) => {
    const received = await read(request);
    if ("response" in received) return received.response;
    const input = twinRequestSchema.safeParse(received.body);
    if (!input.success) return twinJson({ error: "bad_request" }, 400);
    // Amounts come only from the reviewed local purchase, never from a reply.
    if (input.data.clarification?.reason === "amount")
      return twinJson({ error: "needs_manual" }, 422);

    try {
      const model = getModel();
      if (!model) return twinJson({ error: "unavailable" }, 503);
      const quotaDenied = await twinQuotaResponse(received.access);
      if (quotaDenied) return quotaDenied;
      const calls = await withTwinDeadline(request.signal, (signal) =>
        model(input.data, signal),
      );
      const result = validateTwinCall(calls, input.data.items);
      if (!result) return twinJson({ error: "invalid_response" }, 502);
      if (
        input.data.clarification &&
        result.kind === "clarification" &&
        result.reason !== "amount"
      )
        return twinJson({ error: "needs_manual" }, 422);
      return twinJson(result);
    } catch (error) {
      if (error instanceof TwinTimeout)
        return twinJson({ error: "timeout" }, 504);
      if (error instanceof ApiError) {
        // The SDK message may contain provider diagnostics. Only classify its status.
        switch (error.status) {
          case 429:
            // This quota is shared by the provider project, not the current user.
            return twinJson({ error: "provider_limited" }, 429);
          case 408:
          case 504:
            return twinJson({ error: "timeout" }, 504);
        }
        if (error.status >= 400 && error.status < 500)
          return twinJson({ error: "unavailable" }, 502);
      }
      return twinJson({ error: "unavailable" }, 503);
    }
  };
}
