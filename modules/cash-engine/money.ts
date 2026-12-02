import { MAX_INPUT_HALALAS } from "@/modules/schemas";

const HALALAS_PER_SAR = 100;
const SAR_DECIMAL = /^(-?)([0-9]{1,10})(?:\.([0-9]{1,2}))?$/;

/** Input boundary: use decimal text for forms, or a number from a numeric cell. */
export function sarToHalalas(sar: string | number): number {
  let halalas: number;

  if (typeof sar === "string") {
    const match = SAR_DECIMAL.exec(sar);
    if (!match)
      throw new RangeError("SAR input must have at most two decimal places");

    const [, sign, whole, fraction = ""] = match;
    const magnitude =
      Number(whole) * HALALAS_PER_SAR + Number(fraction.padEnd(2, "0"));
    halalas = sign === "-" ? -magnitude : magnitude;
  } else {
    halalas = Math.round(sar * HALALAS_PER_SAR);
    // Tolerate the representation error of a JS number, not real sub-halala precision.
    if (
      Math.abs(sar - halalas / HALALAS_PER_SAR) >
      Number.EPSILON * Math.abs(sar)
    ) {
      throw new RangeError("SAR input must have at most two decimal places");
    }
  }

  if (!Number.isSafeInteger(halalas) || Math.abs(halalas) > MAX_INPUT_HALALAS) {
    throw new RangeError("SAR input is outside the supported range");
  }
  return halalas === 0 ? 0 : halalas;
}

function assertIntegerHalalas(halalas: number) {
  if (!Number.isSafeInteger(halalas))
    throw new RangeError("Expected integer halalas");
}

/** Display boundary: never use the returned SAR number in cash calculations. */
export function halalasToSar(halalas: number): number {
  assertIntegerHalalas(halalas);
  return halalas / HALALAS_PER_SAR;
}

/** Display boundary: preserve the exact halalas even when a SAR number would lose precision. */
export function formatSar(halalas: number, locale: "ar" | "en"): string {
  assertIntegerHalalas(halalas);
  const digits = String(Math.abs(halalas)).padStart(3, "0");
  const exactSar =
    `${halalas < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}` as `${number}`;

  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en", {
    style: "currency",
    currency: "SAR",
    currencyDisplay: "code",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    numberingSystem: "latn",
  }).format(exactSar);
}
