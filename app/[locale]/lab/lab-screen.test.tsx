import {
  Children,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  DEMO_DISTRIBUTOR_SNAPSHOT as snapshot,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { LabComparison } from "@/modules/cash-lab/comparison";
import { comparisonView } from "@/modules/cash-lab/comparison-view";
import { runScenario } from "@/modules/cash-engine";
import type { RunResult, Snapshot } from "@/modules/schemas";
import { readRunPayload } from "@/modules/storage/run-payload";
import { blankDraft } from "./draft";
import { LabScreen, type SignedLabAccess } from "./lab-screen";
import { ManualForm } from "./manual-form";
import { LabResultSummary } from "./result-summary";
import { SaveDecision } from "./save-decision";
import { startTwinContext } from "./twin-flow";
import { TwinPanel } from "./twin-panel";
import * as workspace from "./workspace";

const fixture = vi.hoisted(() => ({
  snapshot: undefined as Snapshot | undefined,
}));

// Inspect the real element tree and handlers without a DOM dependency.
vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useEffect: vi.fn(),
  useRef: (current: unknown) => ({ current }),
  useState(initial: unknown) {
    const value = typeof initial === "function" ? initial() : initial;
    return [
      value &&
      typeof value === "object" &&
      "kind" in value &&
      value.kind === "loading"
        ? { kind: "ready", snapshot: fixture.snapshot }
        : value,
      vi.fn(),
    ];
  },
}));
vi.mock("next-intl", async (load) => ({
  ...(await load<typeof import("next-intl")>()),
  useTranslations: () => (key: string) => key,
}));
vi.mock("zustand", () => ({
  useStore: (
    store: { getState: () => unknown },
    select?: (value: unknown) => unknown,
  ) => (select ? select(store.getState()) : store.getState()),
}));

type ElementProps = { className?: string; children?: ReactNode };

function elementChildren(node: ReactNode) {
  const elements: ReactElement<ElementProps>[] = [];
  // Children.toArray would rewrite the keys. Keep the original sibling keys.
  Children.forEach(node, (child) => {
    if (isValidElement<ElementProps>(child)) elements.push(child);
  });
  return elements;
}

function findContainer(
  node: ReactNode,
  className: string,
): ReactElement<ElementProps> | undefined {
  for (const element of elementChildren(node)) {
    if (element.props.className === className) return element;
    const nested = findContainer(element.props.children, className);
    if (nested) return nested;
  }
}

function comparisonForCurrentRun(access?: SignedLabAccess) {
  const runBlock = findContainer(
    LabScreen({ locale: "ar", receiptId: null, access }),
    "lab-run",
  );
  if (!runBlock) throw new Error("Expected the stored Lab comparison");
  const siblings = elementChildren(runBlock.props.children);
  expect(siblings.filter(({ type }) => type === LabResultSummary)).toHaveLength(
    1,
  );
  expect(siblings.filter(({ type }) => type === SaveDecision)).toHaveLength(1);
  const resultOrder = siblings
    .map(({ type }) => type)
    .filter(
      (type) =>
        type === LabComparison ||
        type === LabResultSummary ||
        type === SaveDecision,
    );
  expect(resultOrder).toEqual([LabComparison, LabResultSummary, SaveDecision]);
  const keys = siblings.flatMap(({ key }) => (key === null ? [] : [key]));
  expect(new Set(keys).size).toBe(keys.length);
  const comparison = siblings.find(({ type }) => type === LabComparison);
  if (
    !comparison ||
    !isValidElement<ComponentProps<typeof LabComparison>>(comparison)
  )
    throw new Error("Expected purchase previews for the stored run");
  return comparison.props;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("requires account AI consent in the signed-in demo but keeps its sample and results local", async () => {
  fixture.snapshot = snapshot;
  const store = workspace.createLabWorkspace();
  const run = runScenario(
    snapshot,
    {
      id: "local-demo-notice-scenario",
      companyId: snapshot.companyId,
      snapshotId: snapshot.id,
      name: "Cash Lab fixture",
      overrides: DEMO_GROWTH_OVERRIDES,
      createdAt: snapshot.createdAt,
    },
    {
      id: "local-demo-notice-run",
      ranAt: snapshot.createdAt,
      confirmedByUser: true,
    },
  );
  store.setState({ ...workspace.newWorkspace(snapshot.id), run });
  const getDemoStore = vi
    .spyOn(workspace, "getLabWorkspace")
    .mockReturnValue(store);
  const acceptAiNotice = vi.fn(async () => true).mockResolvedValueOnce(false);

  function inspect(aiNoticeAccepted?: boolean) {
    const screen = LabScreen({
      locale: "ar",
      receiptId: null,
      demoAiNotice:
        aiNoticeAccepted === undefined
          ? undefined
          : { aiNoticeAccepted, acceptAiNotice },
    });
    const body = elementChildren(screen.props.children);
    const twin = body.find(({ type }) => type === TwinPanel);
    const manual = body.find(({ type }) => type === ManualForm);
    const results = elementChildren(
      findContainer(screen, "lab-run")?.props.children,
    );
    const summary = results.find(({ type }) => type === LabResultSummary);
    const save = results.find(({ type }) => type === SaveDecision);
    if (
      !isValidElement<ComponentProps<typeof TwinPanel>>(twin) ||
      !isValidElement<ComponentProps<typeof ManualForm>>(manual) ||
      !isValidElement<ComponentProps<typeof LabResultSummary>>(summary) ||
      !isValidElement<ComponentProps<typeof SaveDecision>>(save)
    )
      throw new Error("Missing demo laboratory controls");
    expect(getDemoStore).toHaveBeenCalled();
    expect(manual.props.showSample).toBe(true);
    expect(twin.props.showExamples).toBe(true);
    expect(summary.props.signedIn).toBe(false);
    expect(save.props.saveAction).toBeUndefined();
    return { twin: twin.props, summary: summary.props };
  }

  const pending = inspect(false);
  expect(pending.twin.notice?.accepted).toBe(false);
  expect(pending.summary.allowRemoteExplanation).toBe(false);
  expect(acceptAiNotice).not.toHaveBeenCalled();
  expect(await pending.twin.notice?.accept()).toBe(false);
  expect(await pending.twin.notice?.accept()).toBe(true);
  expect(acceptAiNotice).toHaveBeenCalledTimes(2);

  const accepted = inspect(true);
  expect(accepted.twin.notice?.accepted).toBe(true);
  expect(accepted.summary.allowRemoteExplanation).toBe(true);
  const examples = findContainer(
    TwinPanel(accepted.twin),
    "lab-twin-actions lab-twin-examples",
  );
  const first = elementChildren(examples?.props.children).find(
    ({ key }) => key === "earliest",
  );
  if (!isValidElement<ComponentProps<"button">>(first))
    throw new Error("Missing demo example button");
  expect(store.getState().twin.text).toBe("");
  first.props.onClick?.(
    {} as Parameters<NonNullable<typeof first.props.onClick>>[0],
  );
  expect(store.getState().twin).toMatchObject({
    text: "example",
    outcome: { kind: "idle" },
  });
  const localGuest = inspect();
  expect(localGuest.twin.notice).toBeUndefined();
  expect(localGuest.summary.allowRemoteExplanation).toBe(true);
});

it("keeps one result summary and one save action across repeated purchase month activations", () => {
  fixture.snapshot = snapshot;
  const run = runScenario(
    snapshot,
    {
      id: "purchase-options-scenario",
      companyId: snapshot.companyId,
      snapshotId: snapshot.id,
      name: "Cash Lab fixture",
      overrides: DEMO_GROWTH_OVERRIDES,
      createdAt: snapshot.createdAt,
    },
    {
      id: "purchase-options-run",
      ranAt: snapshot.createdAt,
      confirmedByUser: true,
    },
  );
  const store = workspace.createLabWorkspace();
  store.setState({
    snapshotId: snapshot.id,
    run,
    dirty: false,
    alternative: 3,
  });
  vi.spyOn(workspace, "getLabWorkspace").mockReturnValue(store);

  for (const month of [2, 4, 2]) {
    const comparison = comparisonForCurrentRun();
    const picker = findContainer(LabComparison(comparison), "lab-options");
    const option = elementChildren(picker?.props.children).find(
      ({ type, key }) => type === "button" && key === String(month),
    );
    if (!option || !isValidElement<ComponentProps<"button">>(option))
      throw new Error(
        `Fixture is missing its purchase option for month ${month}`,
      );
    expect(option.props.type).toBe("button");
    expect(option.props["aria-checked"]).toBe(false);
    // Native button clicks and Enter activation use the same onClick handler.
    expect(option.props.onClick).toBeTypeOf("function");
    (option.props.onClick as () => void)();
    expect(store.getState()).toMatchObject({
      run,
      dirty: false,
      alternative: month,
    });
    expect(comparisonForCurrentRun().optionMonth).toBe(month);
  }

  const press = (key: string) => {
    const picker = findContainer(
      LabComparison(comparisonForCurrentRun()),
      "lab-options",
    );
    const selected = elementChildren(picker?.props.children).find(
      (child) =>
        isValidElement<ComponentProps<"button">>(child) &&
        child.props["aria-checked"] === true,
    );
    if (!selected || !isValidElement<ComponentProps<"button">>(selected))
      throw new Error("Fixture is missing the checked purchase option");
    if (!selected.props.onKeyDown)
      throw new Error("Option key handler missing");
    const preventDefault = vi.fn();
    const event = {
      key,
      preventDefault: () => {
        preventDefault();
      },
    } as Parameters<NonNullable<ComponentProps<"button">["onKeyDown"]>>[0];
    selected.props.onKeyDown(event);
    expect(preventDefault).toHaveBeenCalledOnce();
  };
  press("Home"); // Home is handled even when already at the start of the list.
  expect(comparisonForCurrentRun().optionMonth).toBe(2);
  press("ArrowLeft"); // RTL left moves toward the next month.
  expect(comparisonForCurrentRun().optionMonth).toBe(3);
  press("End");
  expect(comparisonForCurrentRun().optionMonth).toBe(
    run.options.at(-1)?.movableMonth,
  );
  press("ArrowLeft");
  expect(comparisonForCurrentRun().optionMonth).toBe(2);
});

it.each(["amount", "result"] as const)(
  "opens a signed-in purchase comparison from %s without running until the reviewed draft is confirmed",
  async (origin) => {
    const company = {
      ...snapshot,
      id: "22222222-3333-4444-8555-666666666666",
      companyId: "11111111-2222-4333-8444-555555555555",
    };
    fixture.snapshot = company;
    const saved = new Map<string, RunResult>();
    const access: SignedLabAccess = {
      companyId: company.companyId,
      aiNoticeAccepted: true,
      acceptAiNotice: vi.fn(async () => true),
      saveDecision: vi.fn(async () => ({
        scenarioId: "unused",
        runId: "unused",
      })),
      storage: {
        listSnapshots: vi.fn(async () => [company]),
        saveScenario: vi.fn(async () => {}),
        saveRun: vi.fn(async (payload) => {
          const run = readRunPayload(payload);
          if (!run) throw new Error("Invalid result payload");
          saved.set(run.id, run);
        }),
        getRun: vi.fn(async (id) => saved.get(id) ?? null),
      },
    };
    const store = workspace.createLabWorkspace();
    vi.spyOn(workspace, "createLabWorkspace").mockReturnValue(store);
    const purchase = {
      id: "equipment",
      label: "Equipment",
      amount: "50000",
      month: 1,
    };
    const hire = { id: "hire-1", label: "Hire", amount: "8000", month: 1 };
    const draft = {
      ...blankDraft(),
      hires: [hire],
      lockedIds: ["collection-delayed"],
      purchase: origin === "result" ? purchase : null,
    };
    const fixed =
      origin === "result"
        ? runScenario(
            company,
            {
              id: "fixed-purchase",
              companyId: company.companyId,
              snapshotId: company.id,
              name: "Fixed purchase",
              createdAt: company.createdAt,
              overrides: {
                oneTimeCosts: [
                  {
                    id: purchase.id,
                    label: purchase.label,
                    amount: 5_000_000,
                    month: 1,
                  },
                ],
                lockedTransactionIds: [purchase.id],
              },
            },
            {
              id: "fixed-result",
              ranAt: company.createdAt,
              confirmedByUser: true,
            },
          )
        : null;
    const opening = workspace.newWorkspace(company.id);
    store.setState({
      ...opening,
      draft,
      confirmed: true,
      run: fixed,
      twin:
        origin === "amount"
          ? {
              ...opening.twin,
              outcome: {
                kind: "clarification",
                reason: "amount",
                context: startTwinContext(company, draft),
              },
            }
          : opening.twin,
    });
    const input = { focus: vi.fn(), scrollIntoView: vi.fn() };
    const panel = { open: false, querySelector: () => input };
    const manual = { open: false, querySelector: () => panel };
    vi.stubGlobal("document", {
      querySelector: () => manual,
      getElementById: (id: string) => (id === "lab-from" ? input : null),
    });
    const frames: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) =>
      frames.push(callback),
    );
    const screen = () => LabScreen({ locale: "ar", receiptId: null, access });

    if (origin === "amount") {
      const twin = elementChildren(screen().props.children).find(
        (element) => element.type === TwinPanel,
      );
      if (!isValidElement<ComponentProps<typeof TwinPanel>>(twin))
        throw new Error("Missing Twin panel");
      twin.props.onComparePurchase();
    } else {
      if (!fixed) throw new Error("Missing fixed result");
      expect(comparisonView(fixed, 1, null, "minimum")?.compared).toBeNull();
      const rerun = comparisonForCurrentRun(access).comparePurchaseDates;
      expect(rerun).toBeTypeOf("function");
      rerun?.();
    }
    frames.shift()?.();
    expect(manual.open && panel.open).toBe(true);
    expect(input.focus).toHaveBeenCalledOnce();
    expect(store.getState()).toMatchObject({
      run: fixed,
      confirmed: false,
      dirty: origin === "result",
      draft: {
        movable: true,
        hires: [hire],
        lockedIds: ["collection-delayed"],
      },
    });
    const draftedPurchase = store.getState().draft.purchase;
    expect(draftedPurchase).toMatchObject(
      origin === "amount" ? { amount: "", label: "" } : purchase,
    );
    if (!draftedPurchase) throw new Error("Missing purchase draft");
    expect(access.storage.saveScenario).not.toHaveBeenCalled();

    const form = elementChildren(screen().props.children).find(
      (element) => element.type === ManualForm,
    );
    if (!isValidElement<ComponentProps<typeof ManualForm>>(form))
      throw new Error("Missing manual form");
    const submit = () =>
      form.props.onRun({ preventDefault: () => {} } as unknown as Parameters<
        typeof form.props.onRun
      >[0]);
    form.props.onEdit({
      ...store.getState().draft,
      purchase: {
        ...draftedPurchase,
        label: purchase.label,
        amount: purchase.amount,
      },
    });
    submit();
    expect(access.storage.saveRun).not.toHaveBeenCalled();
    form.props.onConfirm(true);
    submit();
    await vi.waitFor(() =>
      expect(store.getState().run?.options).toHaveLength(5),
    );
    const run = store.getState().run;
    if (!run) throw new Error("Missing stored comparison");
    expect(run.options.map(({ movableMonth }) => movableMonth)).toEqual([
      2, 3, 4, 5, 6,
    ]);
    expect(comparisonView(run, 1, null, "minimum")?.compared).not.toBeNull();
    expect(access.storage.saveScenario).toHaveBeenCalledOnce();
    expect(access.storage.saveRun).toHaveBeenCalledOnce();
    expect(access.saveDecision).not.toHaveBeenCalled();
  },
);
