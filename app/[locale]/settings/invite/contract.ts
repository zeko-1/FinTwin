import { z } from "zod";
import type { AuthLocale } from "@/modules/auth/config";

export const invitationTokenSchema = z
  .string()
  .length(64)
  .regex(/^[a-f0-9]{64}$/u);

export function inviteHref(
  appOrigin: string,
  locale: AuthLocale,
  token: string,
): string {
  const language = z.enum(["ar", "en"]).parse(locale);
  const url = new URL(`/${language}/settings/invite`, appOrigin);
  url.hash = invitationTokenSchema.parse(token);
  return url.href;
}

export function invitationTokenFromFragment(fragment: string): string | null {
  if (!fragment.startsWith("#")) return null;
  return invitationTokenSchema.safeParse(fragment.slice(1)).data ?? null;
}
