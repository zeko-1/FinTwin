import {
  twinRequestSchema,
  validateTwinCall,
  type TwinRequest,
} from "@/modules/twin/parse-contract";
import {
  createTwinRequestPolicy,
  twinJson,
  TwinTimeout,
  withTwinDeadline,
} from "../request-policy";

type Model = (
  input: TwinRequest,
  signal: AbortSignal,
) => Promise<readonly { name?: string; args?: unknown }[] | undefined>;

export function createTwinHandler(
  getModel: () => Model | null,
  onVercel = false,
) {
  const read = createTwinRequestPolicy(onVercel);
  return async (request: Request) => {
    const received = await read(request);
    if ("response" in received) return received.response;
    const input = twinRequestSchema.safeParse(received.body);
    if (!input.success) return twinJson({ error: "bad_request" }, 400);

    try {
      const model = getModel();
      if (!model) return twinJson({ error: "unavailable" }, 503);
      const calls = await withTwinDeadline(request.signal, (signal) =>
        model(input.data, signal),
      );
      const result = validateTwinCall(calls, input.data.items);
      if (!result) return twinJson({ error: "invalid_response" }, 502);
      if (input.data.clarification && result.kind === "clarification")
        return twinJson({ error: "needs_manual" }, 422);
      return twinJson(result);
    } catch (error) {
      return error instanceof TwinTimeout
        ? twinJson({ error: "timeout" }, 504)
        : twinJson({ error: "unavailable" }, 503);
    }
  };
}
