export function securityHeaders(isProduction: boolean) {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "X-Frame-Options", value: "DENY" },
    ...(isProduction
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
      : []),
  ];
}

const dnsLabel = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const dnsName = new RegExp(`^${dnsLabel}(?:\\.${dnsLabel})*$`);

function supabaseConnectOrigin(
  value: string | undefined,
  isDevelopment: boolean,
) {
  if (!value) return null;
  try {
    const url = new URL(value);
    // A configured API URL must be a bare, canonical origin. In particular,
    // the URL parser must not have silently removed or normalized any input.
    if (value !== url.origin && value !== `${url.origin}/`) return null;
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol === "http:")
      return isDevelopment && loopback ? url.origin : null;
    if (
      url.protocol === "https:" &&
      (loopback || (url.hostname.length <= 253 && dnsName.test(url.hostname)))
    )
      return url.origin;
  } catch {
    // An invalid setting leaves the original app-only policy in place.
  }
  return null;
}

export function contentSecurityPolicy(
  nonce: string,
  isDevelopment: boolean,
  supabaseUrl?: string,
) {
  const supabaseOrigin = supabaseConnectOrigin(supabaseUrl, isDevelopment);
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin}` : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
