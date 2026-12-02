import { z } from "zod";
import type { CompanyMembership } from "./company";
import { activeCompanyCookieName, privateCookie } from "./flow-policy";
import type { authStore } from "./next-server";

type Session = NonNullable<Awaited<ReturnType<typeof authStore>>>;
const uuid = z.guid().transform((value) => value.toLowerCase());

export function activeMembership(
  memberships: readonly CompanyMembership[],
  cookie: string | undefined,
): CompanyMembership | undefined {
  const preferred = uuid.safeParse(cookie).data;
  // The cookie is a preference, not evidence of authorization. Only a live
  // membership from the current verified session can make a workspace active.
  return (
    memberships.find(({ company }) => company.id === preferred) ??
    memberships[0]
  );
}

export function setActiveCompany(store: Session, companyId: string) {
  store.jar.set(
    activeCompanyCookieName,
    uuid.parse(companyId),
    privateCookie(new URL(store.config.appOrigin).protocol === "https:"),
  );
}
