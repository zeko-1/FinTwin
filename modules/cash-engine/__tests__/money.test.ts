import { describe, expect, it } from "vitest";
import { MAX_INPUT_HALALAS } from "@/modules/schemas";
import {
  formatSar,
  halalasToSar,
  sarToHalalas,
} from "@/modules/cash-engine/money";

describe("SAR input conversion", () => {
  it("normalizes binary representation drift without changing the value in halalas", () => {
    expect(sarToHalalas(0.1 + 0.2)).toBe(30);
    expect(sarToHalalas(0.1) + sarToHalalas(0.2)).toBe(30);
    expect(sarToHalalas(-(0.1 + 0.2))).toBe(-30);
  });

  it("parses decimal text with exact cents and a supported sign", () => {
    expect(sarToHalalas("123456.07")).toBe(12_345_607);
    expect(sarToHalalas("1.2")).toBe(120);
    expect(sarToHalalas("-0.01")).toBe(-1);
    expect(sarToHalalas("-0.00")).toBe(0);
    expect(sarToHalalas("1000000000.00")).toBe(MAX_INPUT_HALALAS);
  });

  it.each([
    1.005,
    0.000001,
    NaN,
    Infinity,
    "1.005",
    "1e2",
    "1,000",
    "1000000000.01",
  ])("rejects malformed, sub-halala, or out-of-range input %s", (value) =>
    expect(() => sarToHalalas(value)).toThrow(RangeError),
  );
});

describe("SAR display conversion", () => {
  it("converts signed integer halalas and rejects non-integer values", () => {
    expect(halalasToSar(30)).toBe(0.3);
    expect(halalasToSar(-1)).toBe(-0.01);
    expect(() => halalasToSar(0.5)).toThrow(RangeError);
    expect(() => formatSar(Number.MAX_SAFE_INTEGER + 1, "en")).toThrow(
      RangeError,
    );
  });

  it.each(["ar", "en"] as const)(
    "uses Latin digits and shows the exact SAR amount in %s",
    (locale) => {
      const formatted = formatSar(10_800_037, locale);
      expect(formatted).toContain("SAR");
      expect(formatted).toMatch(/108,000\.37/u);
      expect(formatted).not.toMatch(/[٠-٩۰-۹]/u);
      expect(formatSar(-1, locale)).toMatch(/-.*0\.01/u);
    },
  );

  it("does not lose a halala when formatting large safe integers", () => {
    expect(formatSar(Number.MAX_SAFE_INTEGER, "en")).toContain(
      "90,071,992,547,409.91",
    );
  });
});
