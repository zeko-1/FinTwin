import { getTwinAccess } from "@/modules/auth/twin-access";

// Both routes share the same per-user UTC counter in consume_ai_quota.
const signedInDailyLimit = 20;

export function authorizeTwinRoute(request: Request) {
  return getTwinAccess(request, signedInDailyLimit);
}
