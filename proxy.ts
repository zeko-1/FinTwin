import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "./app/security";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(
    nonce,
    process.env.NODE_ENV === "development",
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  const requestHeaders = new Headers(request.headers);

  // Next reads the request CSP to nonce framework-generated inline scripts.
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|fonts/|favicon.ico).*)"],
};
