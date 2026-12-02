import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { routing } from "./app/locales";
import { securityHeaders } from "./app/security";

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders(process.env.NODE_ENV === "production"),
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/",
        destination: `/${routing.defaultLocale}`,
        permanent: false,
      },
      {
        source: "/login",
        destination: `/${routing.defaultLocale}/login`,
        permanent: false,
      },
      {
        source: "/onboarding",
        destination: `/${routing.defaultLocale}/onboarding`,
        permanent: false,
      },
    ];
  },
};

export default createNextIntlPlugin("./app/i18n-request.ts")(config);
