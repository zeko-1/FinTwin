import { describe, expect, it } from "vitest";
import { activeMembership } from "./active-company";
import type { CompanyMembership } from "./company";

const viewerId = "2f8c5bcc-b774-47fe-8b20-0ebb9477a0dd";
const companies: CompanyMembership[] = [
  "4f8c5bcc-b774-47fe-8b20-0ebb9477a0dd",
  "6f8c5bcc-b774-47fe-8b20-0ebb9477a0dd",
].map((id) => ({
  company: {
    id,
    name: "Fictional",
    createdBy: null,
    createdAt: "2026-12-03T00:00:00.000Z",
  },
  membership: { companyId: id, userId: viewerId, role: "viewer" },
}));

describe("company preference", () => {
  it("activates a live membership selected or just joined", () => {
    expect(
      activeMembership(companies, companies[1].company.id.toUpperCase()),
    ).toEqual(companies[1]);
  });

  it("never grants scope from forged, stale, or malformed cookie values", () => {
    expect(activeMembership(companies, viewerId)).toEqual(companies[0]);
    expect(activeMembership(companies, "unknown")).toEqual(companies[0]);
    expect(activeMembership([], companies[1].company.id)).toBeUndefined();
  });
});
