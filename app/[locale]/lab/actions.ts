"use server";

import { z } from "zod";
import {
  companySession,
  scopedCompanySession,
} from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { recordAiNoticeAcceptance } from "@/modules/auth/profile";
import { runResultSchema, scenarioSchema } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";

const uuid = z.guid();

async function previewStorage(
  rawLocale: AuthLocale,
  id: string,
  write = false,
) {
  const locale = parseAuthLocale(rawLocale);
  if (!locale || !uuid.safeParse(id).success)
    throw new Error("company_lab_unavailable");
  const scope = await scopedCompanySession(locale, id, write);
  if (!scope) throw new Error("company_lab_unavailable");
  return storageForSession({ mode: "signed-in", ...scope });
}

export async function acceptLabAiNotice(
  rawLocale: AuthLocale,
  accepted: unknown,
): Promise<boolean> {
  const locale = parseAuthLocale(rawLocale);
  if (!locale || accepted !== true) return false;
  try {
    const store = await companySession(locale, true);
    if (!store) return false;
    const profile = await recordAiNoticeAcceptance(
      store.client,
      store.profile.userId,
    );
    return profile.aiNoticeAcceptedAt !== undefined;
  } catch {
    return false;
  }
}

export async function saveLabPreviewScenario(
  locale: AuthLocale,
  companyId: string,
  input: unknown,
) {
  const scenario = scenarioSchema.safeParse(input).data;
  if (
    !scenario ||
    scenario.companyId !== companyId ||
    scenario.kind !== "preview" ||
    scenario.name !== "lab-preview" ||
    scenario.savedAt !== undefined
  )
    throw new Error("invalid_lab_preview");
  const storage = await previewStorage(locale, companyId, true);
  await storage.saveScenario(scenario);
}

export async function saveLabPreviewRun(
  locale: AuthLocale,
  companyId: string,
  input: unknown,
) {
  const run = runResultSchema.safeParse(input).data;
  if (!run || run.companyId !== companyId)
    throw new Error("invalid_lab_preview");
  const storage = await previewStorage(locale, companyId, true);
  const scenario = await storage.getScenario(run.scenarioId);
  if (
    scenario?.kind !== "preview" ||
    scenario.snapshotId !== run.snapshotId ||
    scenario.savedAt !== undefined
  )
    throw new Error("invalid_lab_preview");
  await storage.saveRun(run);
}

export async function readLabPreviewRun(
  locale: AuthLocale,
  companyId: string,
  runId: string,
) {
  const storage = await previewStorage(locale, companyId);
  const run = await storage.getRun(runId);
  if (!run) return null;
  const scenario = await storage.getScenario(run.scenarioId);
  return scenario?.kind === "preview" && scenario.snapshotId === run.snapshotId
    ? run
    : null;
}
