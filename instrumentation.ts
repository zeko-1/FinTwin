import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.SENTRY_DSN?.trim())
    return;
  try {
    const { startServerMonitoring } = await import("./app/monitoring");
    startServerMonitoring();
  } catch {
    // Optional monitoring must not prevent Next from serving the app.
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  _error,
  _request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.SENTRY_DSN?.trim())
    return;
  try {
    const { reportServerError } = await import("./app/monitoring");
    await reportServerError(context.routePath);
  } catch {
    // Keep the original error handling and never log SDK or request details.
  }
};
