type ApiRoute =
  | "/api/health"
  | "/api/twin/parse"
  | "/api/twin/explain"
  | "/api/account/delete";
type Handler = (request: Request) => Response | Promise<Response>;

export function logApiRoute(route: ApiRoute, handler: Handler) {
  return async (request: Request) => {
    const started = performance.now();
    let status = 500;
    try {
      const response = await handler(request);
      status = response.status;
      return response;
    } catch {
      if (process.env.SENTRY_DSN?.trim()) {
        try {
          const { reportServerError } = await import("../monitoring");
          await reportServerError(route);
        } catch {
          // Monitoring is optional. Do not pass raw errors to Next or the SDK.
        }
      }
      return Response.json(
        { error: "unavailable" },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    } finally {
      // Never include the URL, method, headers, request body, user or errors.
      console.info(
        JSON.stringify({
          route,
          status,
          durationMs: Math.max(0, Math.round(performance.now() - started)),
        }),
      );
    }
  };
}
