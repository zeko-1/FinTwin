"use server";

import { z } from "zod";
import {
  acceptedCompanySession,
  scopedCompanySession,
} from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { recordAiNoticeAcceptance } from "@/modules/auth/profile";
import { scenarioSchema } from "@/modules/schemas";
import { isSavedScenario, storageForSession } from "@/modules/storage";
import {
  readRunPayload,
  runPayloadCompanyId,
} from "@/modules/storage/run-payload";
import { saveLabDecision } from "./decision-save";

const uuid = z.guid().transform((value) => value.toLowerCase());

async function companyStorage(
  rawLocale: AuthLocale,
  id: string,
  write = false,
) {
  const locale = parseAuthLocale(rawLocale);
  const companyId = uuid.safeParse(id).data;
  if (!locale || !companyId) throw new Error("company_lab_unavailable");
  const scope = await scopedCompanySession(locale, companyId, write);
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
    const store = await acceptedCompanySession(locale, true);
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
  const storage = await companyStorage(locale, companyId, true);
  await storage.saveScenario(scenario);
}

export async function saveLabPreviewRun(
  locale: AuthLocale,
  companyId: string,
  input: unknown,
) {
  if (runPayloadCompanyId(input) !== companyId)
    throw new Error("invalid_lab_preview");
  const storage = await companyStorage(locale, companyId, true);
  const run = readRunPayload(input);
  if (!run || run.companyId !== companyId)
    throw new Error("invalid_lab_preview");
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
  const id = uuid.safeParse(runId).data;
  if (!id) return null;
  const storage = await companyStorage(locale, companyId);
  const run = await storage.getRun(id);
  if (!run) return null;
  const scenario = await storage.getScenario(run.scenarioId);
  return scenario?.kind === "preview" && scenario.snapshotId === run.snapshotId
    ? run
    : null;
}

export async function saveCompanyLabDecision(
  locale: AuthLocale,
  companyId: string,
  rawRunId: unknown,
) {
  const id = uuid.safeParse(rawRunId).data;
  if (!id) throw new Error("invalid_lab_preview");
  const storage = await companyStorage(locale, companyId, true);
  const { scenario, run } = await saveLabDecision(storage, id, companyId);
  return { scenarioId: scenario.id, runId: run.id };
}

export async function readLabRerunScenario(
  locale: AuthLocale,
  companyId: string,
  rawId: unknown,
) {
  const id = uuid.safeParse(rawId).data;
  if (!id) return null;
  const storage = await companyStorage(locale, companyId);
  const scenario = await storage.getScenario(id);
  return scenario && isSavedScenario(scenario) ? scenario : null;
}

export async function readLabRerunSnapshot(
  locale: AuthLocale,
  companyId: string,
  rawId: unknown,
) {
  const id = uuid.safeParse(rawId).data;
  if (!id) return null;
  const storage = await companyStorage(locale, companyId);
  return storage.getSnapshot(id);
}

export async function appendLabRerun(
  locale: AuthLocale,
  companyId: string,
  input: unknown,
) {
  if (runPayloadCompanyId(input) !== companyId)
    throw new Error("invalid_lab_rerun");
  const storage = await companyStorage(locale, companyId, true);
  const run = readRunPayload(input);
  if (!run || run.companyId !== companyId) throw new Error("invalid_lab_rerun");
  const [scenario, [latest]] = await Promise.all([
    storage.getScenario(run.scenarioId),
    storage.listSnapshots(companyId),
  ]);
  if (!scenario || !isSavedScenario(scenario) || latest?.id !== run.snapshotId)
    throw new Error("invalid_lab_rerun");
  await storage.saveRun(run);
}

export async function readLabRerunResult(
  locale: AuthLocale,
  companyId: string,
  rawRunId: unknown,
) {
  const id = uuid.safeParse(rawRunId).data;
  if (!id) return null;
  const storage = await companyStorage(locale, companyId);
  const run = await storage.getRun(id);
  if (!run) return null;
  const scenario = await storage.getScenario(run.scenarioId);
  return scenario && isSavedScenario(scenario) ? run : null;
}
