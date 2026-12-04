import { createStore, type StoreApi } from "zustand/vanilla";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import type { ExcelColumn, ExcelRow } from "@/modules/inputs/excel-contract";
import { snapshotSchema, type Snapshot } from "@/modules/schemas";
import { storageForSession, type StorageAdapter } from "@/modules/storage";
import {
  balanceFields,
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
import { reviewExcelRows } from "./excel-review";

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
  source: "demo" | "manual" | "excel" | null;
  busy: boolean;
  confirmClear: boolean;
  latest: Snapshot | null;
  draft: Draft | null;
  excel: {
    fileName: string;
    rows: ExcelRow[];
    editedFields: DraftField[];
    rebased: boolean;
  } | null;
  openRow: string | null;
  errors: DraftErrors | null;
  notice: Notice | null;
};
export type WorkspaceStore = StoreApi<Workspace>;

const storage = storageForSession({ mode: "demo" });
const demo = DEMO_DISTRIBUTOR_SNAPSHOT;
export type DataStorage = Pick<StorageAdapter, "listSnapshots"> &
  Partial<Pick<StorageAdapter, "saveSnapshot">>;
export type DataAccess = { companyId: string; storage: DataStorage };
const demoAccess: DataAccess = { companyId: demo.companyId, storage };
let browserStore: WorkspaceStore | undefined;

export function newWorkspaceStore(): WorkspaceStore {
  return createStore<Workspace>(() => ({
    phase: "idle",
    source: null,
    busy: false,
    confirmClear: false,
    latest: null,
    draft: null,
    excel: null,
    openRow: null,
    errors: null,
    notice: null,
  }));
}

export function getWorkspaceStore(): WorkspaceStore {
  // Only the browser shares an unsaved draft across locale routes.
  if (typeof window === "undefined") return newWorkspaceStore();
  return (browserStore ??= newWorkspaceStore());
}

export async function loadLatest(store: WorkspaceStore, access = demoAccess) {
  if (store.getState().phase === "loading") return;
  store.setState({ phase: "loading" });
  try {
    const [latest] = await access.storage.listSnapshots(access.companyId);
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
  const { draft, latest, excel } = store.getState();
  const manualDraft = excel
    ? latest
      ? fromSnapshot(latest)
      : emptyDraft()
    : (draft ?? emptyDraft());
  store.setState({
    source,
    excel: null,
    draft: source === "demo" ? fromSnapshot(demo) : manualDraft,
    ...(excel ? { errors: null, openRow: null } : {}),
    ...(source === "demo"
      ? { openRow: null, errors: null, notice: "demoLoaded" as const }
      : { notice: null }),
  });
}

export function previewExcel(
  store: WorkspaceStore,
  fileName: string,
  rows: ExcelRow[],
) {
  const { latest, draft, excel, busy } = store.getState();
  if (busy) return;
  store.setState({
    source: "excel",
    excel: {
      fileName,
      rows,
      editedFields: excel?.editedFields ?? [],
      rebased: excel?.rebased ?? false,
    },
    draft:
      excel && draft ? draft : latest ? fromSnapshot(latest) : emptyDraft(),
    errors: null,
    openRow: null,
    notice: null,
  });
}

export function editExcelRow(
  store: WorkspaceStore,
  rowNumber: number,
  column: ExcelColumn,
  value: string,
) {
  const { excel } = store.getState();
  if (!excel) return;
  const rows = excel.rows.map((row) =>
    row.number === rowNumber
      ? {
          ...row,
          values: { ...row.values, [column]: value },
          invalidCells: row.invalidCells.filter((field) => field !== column),
        }
      : row,
  );
  store.setState({ excel: { ...excel, rows }, notice: null });
}

export function removeExcelRow(store: WorkspaceStore, rowNumber: number) {
  const { excel } = store.getState();
  if (!excel) return;
  store.setState({
    excel: {
      ...excel,
      rows: excel.rows.filter(({ number }) => number !== rowNumber),
    },
    notice: null,
  });
}

export function updateField(
  store: WorkspaceStore,
  field: DraftField,
  value: string,
) {
  const { draft, errors, excel, latest } = store.getState();
  if (!draft) return;
  const fields = { ...errors?.fields };
  delete fields[field];
  let updatedExcel = excel;
  if (excel) {
    const inherited = latest ? balanceFields(latest)[field] : "";
    const editedFields = excel.editedFields.filter((name) => name !== field);
    if (value !== inherited) editedFields.push(field);
    updatedExcel = { ...excel, editedFields };
  }
  store.setState({
    draft: { ...draft, [field]: value },
    ...(errors ? { errors: { ...errors, fields } } : {}),
    excel: updatedExcel,
    notice: null,
  });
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
    excel: null,
    openRow: null,
    errors: null,
    notice: "canceled",
  });
}

export async function saveDraft(store: WorkspaceStore, access = demoAccess) {
  if (!access.storage.saveSnapshot) return;
  const { draft, latest, busy, excel } = store.getState();
  if (!draft || busy || excel) return;
  const result = buildSnapshot(draft, {
    id: crypto.randomUUID(),
    companyId: access.companyId,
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
    await access.storage.saveSnapshot(result.snapshot);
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

export async function saveExcel(store: WorkspaceStore, access = demoAccess) {
  if (!access.storage.saveSnapshot) return;
  const { draft, excel, latest, busy } = store.getState();
  if (!draft || !excel || busy) return;
  store.setState({ busy: true, notice: null, errors: null });
  try {
    const [current] = await access.storage.listSnapshots(access.companyId);
    if (current?.id !== latest?.id) {
      const refreshed = current ? fromSnapshot(current) : emptyDraft();
      for (const field of excel.editedFields) refreshed[field] = draft[field];
      // Keep workbook edits, but make the user review the new base before appending.
      store.setState({
        latest: current ?? null,
        draft: refreshed,
        excel: { ...excel, rebased: true },
      });
      return;
    }
    const reviewed = reviewExcelRows(excel.rows, draft.asOfDate, latest);
    const createdAt = new Date().toISOString();
    const base = buildSnapshot(
      { ...draft, rows: [] },
      {
        id: crypto.randomUUID(),
        companyId: access.companyId,
        createdAt,
        ...(latest ? { parentSnapshotId: latest.id } : {}),
      },
    );
    if (
      !base.success ||
      reviewed.length === 0 ||
      reviewed.some(({ transaction }) => !transaction)
    ) {
      store.setState({
        errors: base.success ? null : base.errors,
        notice: "invalid",
      });
      return;
    }
    const transactions = reviewed.flatMap(({ transaction }) =>
      transaction
        ? [{ ...transaction, id: crypto.randomUUID(), updatedAt: createdAt }]
        : [],
    );
    const snapshot = snapshotSchema.parse({
      ...base.snapshot,
      transactions: [...(current?.transactions ?? []), ...transactions],
    });
    await access.storage.saveSnapshot(snapshot);
    store.setState({
      latest: snapshot,
      draft: fromSnapshot(snapshot),
      source: null,
      excel: null,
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
      excel: null,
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
