"use server";

import { z } from "zod";
import { scopedCompanySession } from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { storageForSession } from "@/modules/storage";
import {
  listDecisionHistory,
  listSavedDecisions,
  readSavedDecisionSource,
} from "./history";

const uuid = z.guid().transform((value) => value.toLowerCase());

async function decisionStorage(rawLocale: AuthLocale, rawCompanyId: string) {
  const locale = parseAuthLocale(rawLocale);
  const companyId = uuid.safeParse(rawCompanyId).data;
  if (!locale || !companyId) throw new Error("decision_unavailable");
  const scope = await scopedCompanySession(locale, companyId);
  if (!scope || scope.companyId !== companyId)
    throw new Error("decision_unavailable");
  return {
    companyId,
    storage: storageForSession({ mode: "signed-in", ...scope }),
  };
}

export async function listCompanyDecisions(
  locale: AuthLocale,
  companyId: string,
) {
  const scope = await decisionStorage(locale, companyId);
  return listSavedDecisions(scope.storage, scope.companyId);
}

export async function listCompanyDecisionRuns(
  locale: AuthLocale,
  companyId: string,
  rawScenarioId: string,
) {
  const scenarioId = uuid.safeParse(rawScenarioId).data;
  if (!scenarioId) throw new Error("decision_unavailable");
  const scope = await decisionStorage(locale, companyId);
  return listDecisionHistory(scope.storage, scenarioId, scope.companyId);
}

export async function readCompanyDecisionSource(
  locale: AuthLocale,
  companyId: string,
  rawRunId: string,
) {
  const runId = uuid.safeParse(rawRunId).data;
  if (!runId) throw new Error("decision_report_unavailable");
  const scope = await decisionStorage(locale, companyId);
  return readSavedDecisionSource(scope.storage, runId, scope.companyId);
}
