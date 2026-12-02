import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ar", "en"],
  defaultLocale: "ar",
});

export type AppLocale = (typeof routing.locales)[number];

export function directionFor(locale: AppLocale) {
  return locale === "ar" ? "rtl" : "ltr";
}

export const formats = {
  number: {
    latin: { numberingSystem: "latn", useGrouping: false },
  },
};
