"use server";

import { z } from "zod";
import { listCompanies } from "@/modules/auth/company";
import { companySession } from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { scenarioSchema, snapshotSchema } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";
import {
  readRunPayload,
  runPayloadCompanyId,
} from "@/modules/storage/run-payload";

const databaseId = z.guid();

async function scopedStorage(rawLocale: AuthLocale, id: string, write = false) {
  const locale = parseAuthLocale(rawLocale);
  if (!locale || !databaseId.safeParse(id).success)
    throw new Error("company_workspace_unavailable");
  const store = await companySession(locale, true);
  if (!store) throw new Error("company_workspace_unavailable");
  const [scope] = await listCompanies(store.client, id);
  if (!scope || (write && scope.membership.role === "viewer"))
    throw new Error("company_workspace_unavailable");
  return storageForSession({
    mode: "signed-in",
    client: store.client,
    companyId: scope.company.id,
  });
}

export async function listCompanySnapshots(
  locale: AuthLocale,
  companyId: string,
  requestedCompany: string,
) {
  if (companyId !== requestedCompany)
    throw new Error("company_workspace_unavailable");
  return (await scopedStorage(locale, companyId)).listSnapshots(companyId);
}

export async function saveCompanySnapshot(
  locale: AuthLocale,
  companyId: string,
  untrusted: unknown,
) {
  const snapshot = snapshotSchema.safeParse(untrusted).data;
  if (!snapshot || snapshot.companyId !== companyId)
    throw new Error("company_workspace_invalid");
  await (await scopedStorage(locale, companyId, true)).saveSnapshot(snapshot);
}

export async function getCompanyBaseline(
  locale: AuthLocale,
  companyId: string,
  runId: string,
) {
  const storage = await scopedStorage(locale, companyId);
  const run = await storage.getRun(runId);
  if (!run) return null;
  const scenario = await storage.getScenario(run.scenarioId);
  return scenario?.kind === "baseline" && scenario.snapshotId === run.snapshotId
    ? run
    : null;
}

export async function saveCompanyBaselineScenario(
  locale: AuthLocale,
  companyId: string,
  untrusted: unknown,
) {
  const scenario = scenarioSchema.safeParse(untrusted).data;
  if (
    !scenario ||
    scenario.companyId !== companyId ||
    scenario.kind !== "baseline" ||
    scenario.name !== "baseline" ||
    Object.keys(scenario.overrides).length !== 1 ||
    scenario.overrides.lockedTransactionIds.length
  )
    throw new Error("company_workspace_invalid");
  const storage = await scopedStorage(locale, companyId, true);
  await storage.saveScenario(scenario);
}

export async function saveCompanyBaselineRun(
  locale: AuthLocale,
  companyId: string,
  untrusted: unknown,
) {
  if (runPayloadCompanyId(untrusted) !== companyId)
    throw new Error("company_workspace_invalid");
  const storage = await scopedStorage(locale, companyId, true);
  const run = readRunPayload(untrusted);
  if (!run || run.companyId !== companyId)
    throw new Error("company_workspace_invalid");
  const scenario = await storage.getScenario(run.scenarioId);
  if (scenario?.kind !== "baseline" || scenario.snapshotId !== run.snapshotId)
    throw new Error("company_workspace_invalid");
  await storage.saveRun(run);
}
