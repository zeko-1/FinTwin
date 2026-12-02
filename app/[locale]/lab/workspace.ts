import { createStore } from "zustand/vanilla";
import type { RunResult } from "@/modules/schemas";
import type { ComparisonMode } from "@/modules/cash-lab/comparison-view";
import { blankDraft, type DraftErrors, type LabDraft } from "./draft";
import type { TwinState } from "./twin-flow";

type Workspace = {
  snapshotId: string | null;
  receiptRequest: string | null;
  draft: LabDraft;
  errors: DraftErrors;
  confirmed: boolean;
  busy: boolean;
  failed: boolean;
  run: RunResult | null;
  dirty: boolean;
  month: number;
  comparisonMode: ComparisonMode;
  alternative: number | null;
  twin: TwinState;
};

export function newWorkspace(snapshotId: string | null = null): Workspace {
  return {
    snapshotId,
    receiptRequest: null,
    draft: blankDraft(),
    errors: {},
    confirmed: false,
    busy: false,
    failed: false,
    run: null,
    dirty: false,
    month: 1,
    comparisonMode: "minimum",
    alternative: null,
    twin: { text: "", answer: "", outcome: { kind: "idle" } },
  };
}

export const createLabWorkspace = () =>
  createStore<Workspace>(() => newWorkspace());
let browserStore: ReturnType<typeof createLabWorkspace> | undefined;
export function getLabWorkspace() {
  return typeof window === "undefined"
    ? createLabWorkspace()
    : (browserStore ??= createLabWorkspace());
}

export function editDraft(
  store: ReturnType<typeof createLabWorkspace>,
  draft: LabDraft,
) {
  store.setState(({ run, twin }) => ({
    draft,
    errors: {},
    confirmed: false,
    failed: false,
    dirty: run !== null,
    twin: { ...twin, answer: "", outcome: { kind: "idle" } },
  }));
}
