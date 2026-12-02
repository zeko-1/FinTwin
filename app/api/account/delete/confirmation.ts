import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";

const maxBytes = 1024;
const readDeadlineMs = 4000;

export async function readDeleteConfirmation(
  request: Request,
): Promise<{ locale: AuthLocale; confirmed: boolean }> {
  const invalid = { locale: "ar", confirmed: false } as const;
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/x-www-form-urlencoded"
  )
    return invalid;
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/u.test(length) || Number(length) > maxBytes))
    return invalid;
  if (!request.body) return invalid;

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let expired = false;
  const cancel = () => void reader.cancel().catch(() => {});
  const deadline = setTimeout(() => {
    expired = true;
    cancel();
  }, readDeadlineMs);
  try {
    let text = "";
    let count = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (expired) return invalid;
      if (done) break;
      count += value.byteLength;
      if (count > maxBytes) {
        cancel();
        return invalid;
      }
      text += decoder.decode(value, { stream: true });
    }
    const fields = new URLSearchParams(text + decoder.decode());
    const locale = parseAuthLocale(fields.get("locale"));
    return {
      locale: locale ?? invalid.locale,
      confirmed:
        !!locale && fields.size === 2 && fields.get("confirmed") === "yes",
    };
  } catch {
    cancel();
    return invalid;
  } finally {
    clearTimeout(deadline);
    reader.releaseLock();
  }
}
