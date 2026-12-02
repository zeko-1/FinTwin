import type { NextRequest } from "next/server";
import { applyAuthProxy } from "./modules/auth/proxy-session";
import { deploymentSupabaseUrl } from "./modules/auth/config";
import { contentSecurityPolicy } from "./app/security";

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(
    nonce,
    process.env.NODE_ENV === "development",
    deploymentSupabaseUrl() ?? undefined,
  );
  const requestHeaders = new Headers(request.headers);

  // Next reads the request CSP to nonce framework-generated inline scripts.
  requestHeaders.set("Content-Security-Policy", policy);
  const response = await applyAuthProxy(request, requestHeaders);
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|fonts/|favicon.ico).*)"],
};
