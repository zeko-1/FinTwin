import { createStore, type StoreApi } from "zustand/vanilla";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import type { Snapshot } from "@/modules/schemas";
import { createIndexedDbAdapter } from "@/modules/storage";
import {
  blankRow,
  buildSnapshot,
  emptyDraft,
  fromSnapshot,
  type Draft,
  type DraftErrors,
  type DraftField,
  type DraftRow,
  type RowField,
} from "./draft";

type Notice =
  | "demoLoaded"
  | "saved"
  | "canceled"
  | "cleared"
  | "invalid"
  | "saveFailed"
  | "clearFailed";
type Workspace = {
  phase: "idle" | "loading" | "ready" | "failed";
  source: "demo" | "manual" | null;
  busy: boolean;
  confirmClear: boolean;
  latest: Snapshot | null;
  draft: Draft | null;
  openRow: string | null;
  errors: DraftErrors | null;
  notice: Notice | null;
};
export type WorkspaceStore = StoreApi<Workspace>;

const storage = createIndexedDbAdapter();
const demo = DEMO_DISTRIBUTOR_SNAPSHOT;
let browserStore: WorkspaceStore | undefined;

function newStore(): WorkspaceStore {
  return createStore<Workspace>(() => ({
    phase: "idle",
    source: null,
    busy: false,
    confirmClear: false,
    latest: null,
    draft: null,
    openRow: null,
    errors: null,
    notice: null,
  }));
}

export function getWorkspaceStore(): WorkspaceStore {
  // Only the browser shares an unsaved draft across locale routes.
  if (typeof window === "undefined") return newStore();
  return (browserStore ??= newStore());
}

export async function loadLatest(store: WorkspaceStore) {
  if (store.getState().phase === "loading") return;
  store.setState({ phase: "loading" });
  try {
    const [latest] = await storage.listSnapshots(demo.companyId);
    store.setState({
      latest: latest ?? null,
      draft: latest ? fromSnapshot(latest) : null,
      phase: "ready",
    });
  } catch {
    store.setState({ phase: "failed" });
  }
}

export function selectSource(store: WorkspaceStore, source: "demo" | "manual") {
  const { draft } = store.getState();
  store.setState({
    source,
    draft: source === "demo" ? fromSnapshot(demo) : (draft ?? emptyDraft()),
    ...(source === "demo"
      ? { openRow: null, errors: null, notice: "demoLoaded" as const }
      : { notice: null }),
  });
}

export function updateField(
  store: WorkspaceStore,
  field: DraftField,
  value: string,
) {
  const { draft, errors } = store.getState();
  if (!draft) return;
  if (errors) {
    const fields = { ...errors.fields };
    delete fields[field];
    store.setState({ errors: { ...errors, fields } });
  }
  store.setState({ draft: { ...draft, [field]: value }, notice: null });
}

export function addRow(store: WorkspaceStore) {
  const { draft } = store.getState();
  if (!draft) return;
  const row = blankRow(crypto.randomUUID(), new Date().toISOString());
  store.setState({
    draft: { ...draft, rows: [...draft.rows, row] },
    openRow: row.id,
    notice: null,
  });
}

export function updateRow<Field extends RowField>(
  store: WorkspaceStore,
  id: string,
  field: Field,
  value: DraftRow[Field],
) {
  const { draft, errors } = store.getState();
  if (!draft) return;
  const rows = draft.rows.map((row) =>
    row.id === id ? { ...row, [field]: value, edited: true } : row,
  );
  if (errors?.rows[id]) {
    const rowErrors = { ...errors.rows[id] };
    delete rowErrors[field];
    store.setState({
      errors: { ...errors, rows: { ...errors.rows, [id]: rowErrors } },
    });
  }
  store.setState({ draft: { ...draft, rows }, notice: null });
}

export function removeRow(store: WorkspaceStore, id: string) {
  const { draft, openRow, errors } = store.getState();
  if (!draft) return;
  if (errors?.rows[id]) {
    const rows = { ...errors.rows };
    delete rows[id];
    store.setState({ errors: { ...errors, rows } });
  }
  store.setState({
    draft: { ...draft, rows: draft.rows.filter((row) => row.id !== id) },
    openRow: openRow === id ? null : openRow,
    notice: null,
  });
}

export function cancelDraft(store: WorkspaceStore) {
  const { latest } = store.getState();
  store.setState({
    draft: latest ? fromSnapshot(latest) : null,
    source: null,
    openRow: null,
    errors: null,
    notice: "canceled",
  });
}

export async function saveDraft(store: WorkspaceStore) {
  const { draft, latest, busy } = store.getState();
  if (!draft || busy) return;
  const result = buildSnapshot(draft, {
    id: crypto.randomUUID(),
    companyId: demo.companyId,
    createdAt: new Date().toISOString(),
    ...(latest ? { parentSnapshotId: latest.id } : {}),
  });
  if (!result.success) {
    store.setState({
      errors: result.errors,
      openRow: Object.keys(result.errors.rows)[0] ?? null,
      notice: "invalid",
    });
    return;
  }
  store.setState({ busy: true, notice: null, errors: null });
  try {
    await storage.saveSnapshot(result.snapshot);
    store.setState({
      latest: result.snapshot,
      draft: fromSnapshot(result.snapshot),
      source: null,
      openRow: null,
      notice: "saved",
    });
  } catch {
    store.setState({ notice: "saveFailed" });
  } finally {
    store.setState({ busy: false });
  }
}

export async function clearDemo(store: WorkspaceStore) {
  if (store.getState().busy) return;
  store.setState({ busy: true, notice: null });
  try {
    await storage.clearAll();
    store.setState({
      latest: null,
      draft: null,
      source: null,
      confirmClear: false,
      openRow: null,
      errors: null,
      notice: "cleared",
    });
  } catch {
    store.setState({ confirmClear: false, notice: "clearFailed" });
  } finally {
    store.setState({ busy: false });
  }
}
