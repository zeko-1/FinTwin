import { beforeEach, expect, it, vi } from "vitest";
import {
  acceptedCompanySession,
  companyPage,
  scopedCompanySession,
  workspacePage,
} from "./company-session";
import { signedInDemoCookieName } from "./flow-policy";

const fake = vi.hoisted(() => ({
  authStore: vi.fn(),
  isDemoWorkspace: vi.fn(),
  mayUseAuthOrigin: vi.fn(),
  getVerifiedUser: vi.fn(),
  readOrCreateProfile: vi.fn(),
  listCompanies: vi.fn(),
  getCookie: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (destination: string) => {
    throw Object.assign(new Error("Test redirect"), { destination });
  },
}));
vi.mock("./next-server", () => ({
  authStore: fake.authStore,
  isDemoWorkspace: fake.isDemoWorkspace,
  mayUseAuthOrigin: fake.mayUseAuthOrigin,
}));
vi.mock("./identity", () => ({ getVerifiedUser: fake.getVerifiedUser }));
vi.mock("./profile", () => ({ readOrCreateProfile: fake.readOrCreateProfile }));
vi.mock("./company", () => ({ listCompanies: fake.listCompanies }));

const userId = "12000000-0000-4000-8000-000000000001";
const otherUserId = "12000000-0000-4000-8000-000000000002";
const companyId = "22000000-0000-4000-8000-000000000001";
const acceptedAt = "2025-03-31T12:00:00.000Z";
const appOrigin = "https://app.example.invalid";
const client = {};
const company = {
  id: companyId,
  name: "Fictional QA company",
  createdBy: userId,
  createdAt: acceptedAt,
};
const profile = { userId, locale: "ar", testTermsAcceptedAt: acceptedAt };

function demoMarker(value: string) {
  fake.getCookie.mockImplementation((name: string) =>
    name === signedInDemoCookieName ? { value } : undefined,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  fake.authStore.mockResolvedValue({
    config: { appOrigin },
    client,
    jar: { get: fake.getCookie },
  });
  fake.isDemoWorkspace.mockResolvedValue(false);
  fake.mayUseAuthOrigin.mockResolvedValue(true);
  fake.getVerifiedUser.mockResolvedValue({ id: userId });
  fake.readOrCreateProfile.mockResolvedValue(profile);
  fake.listCompanies.mockResolvedValue([
    { company, membership: { companyId, userId, role: "owner" } },
  ]);
});

it("keeps the local public demo independent of account Auth", async () => {
  fake.isDemoWorkspace.mockResolvedValue(true);
  await expect(workspacePage("ar")).resolves.toEqual({ mode: "demo" });
  expect(fake.authStore).not.toHaveBeenCalled();
  expect(fake.listCompanies).not.toHaveBeenCalled();
});

it("isolates opted-in account demo from company reads and writes but retains the accepted profile", async () => {
  demoMarker(userId);
  await expect(workspacePage("ar")).resolves.toEqual({
    mode: "demo",
    aiNoticeAccepted: false,
  });
  fake.readOrCreateProfile.mockResolvedValue({
    ...profile,
    aiNoticeAcceptedAt: acceptedAt,
  });
  await expect(workspacePage("ar")).resolves.toEqual({
    mode: "demo",
    aiNoticeAccepted: true,
  });
  await expect(companyPage("en")).rejects.toMatchObject({
    destination: "/en/login",
  });
  await expect(scopedCompanySession("ar", companyId, true)).resolves.toBeNull();
  await expect(acceptedCompanySession("ar", true)).resolves.toMatchObject({
    profile,
  });
  expect(fake.mayUseAuthOrigin).toHaveBeenCalledWith(appOrigin);
  expect(fake.listCompanies).not.toHaveBeenCalled();
});

it("ignores an account demo cookie left by a different identity", async () => {
  demoMarker(otherUserId);
  await expect(workspacePage("ar")).resolves.toEqual({
    mode: "signed-in",
    company,
    role: "owner",
    aiNoticeAccepted: false,
  });
  await expect(scopedCompanySession("en", companyId, true)).resolves.toEqual({
    client,
    companyId,
  });
});

it("does not treat a demo cookie as Auth or test terms acceptance", async () => {
  demoMarker(userId);
  fake.getVerifiedUser.mockResolvedValueOnce(null);
  fake.readOrCreateProfile.mockResolvedValueOnce({ userId, locale: "en" });
  for (const locale of ["ar", "en"] as const)
    await expect(workspacePage(locale)).rejects.toMatchObject({
      destination: `/${locale}/login`,
    });
  expect(fake.listCompanies).not.toHaveBeenCalled();
});

it("rejects a profile-only action from an unapproved origin", async () => {
  demoMarker(userId);
  fake.mayUseAuthOrigin.mockResolvedValue(false);
  await expect(acceptedCompanySession("ar", true)).resolves.toBeNull();
  expect(fake.getVerifiedUser).not.toHaveBeenCalled();
});
