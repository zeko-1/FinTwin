import { describe, expect, it } from "vitest";
import { displayTransactionLabel } from "./demo-label";

describe("demo movement localization", () => {
  it("translates a known demo label to English without mutating it", () => {
    const row = { label: "دفعة المورد", source: "demo" } as const;
    expect(displayTransactionLabel(row, "en")).toBe("Supplier payment");
    expect(displayTransactionLabel(row, "ar")).toBe(row.label);
  });

  it("preserves manual, imported, and unrecognized labels", () => {
    expect(
      displayTransactionLabel({ label: "دفعة المورد", source: "manual" }, "en"),
    ).toBe("دفعة المورد");
    expect(
      displayTransactionLabel({ label: "فاتورة جديدة", source: "excel" }, "en"),
    ).toBe("فاتورة جديدة");
    expect(
      displayTransactionLabel({ label: "Other label", source: "demo" }, "en"),
    ).toBe("Other label");
  });
});
