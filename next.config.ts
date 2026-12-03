import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { routing } from "./app/locales";
import { securityHeaders } from "./app/security";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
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
        destination: `/${routing.defaultLocale}/welcome`,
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
      {
        source: "/settings",
        destination: `/${routing.defaultLocale}/settings`,
        permanent: false,
      },
      {
        source: "/legal",
        destination: `/${routing.defaultLocale}/legal/privacy`,
        permanent: false,
      },
      {
        source: "/legal/:document(privacy|terms)",
        destination: `/${routing.defaultLocale}/legal/:document`,
        permanent: false,
      },
    ];
  },
};

export default createNextIntlPlugin("./app/i18n-request.ts")(config);
