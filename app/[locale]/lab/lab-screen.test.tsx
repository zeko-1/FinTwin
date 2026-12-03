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
import { runScenario } from "@/modules/cash-engine";
import type { Snapshot } from "@/modules/schemas";
import { LabScreen } from "./lab-screen";
import { LabResultSummary } from "./result-summary";
import { SaveDecision } from "./save-decision";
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
  useStore: (store: { getState: () => unknown }) => store.getState(),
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

function comparisonForCurrentRun() {
  const runBlock = findContainer(
    LabScreen({ locale: "ar", receiptId: null }),
    "lab-run",
  );
  if (!runBlock) throw new Error("Expected the stored Lab comparison");
  const siblings = elementChildren(runBlock.props.children);
  expect(siblings.filter(({ type }) => type === LabResultSummary)).toHaveLength(
    1,
  );
  expect(siblings.filter(({ type }) => type === SaveDecision)).toHaveLength(1);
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

afterEach(() => vi.restoreAllMocks());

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
    expect(option.props["aria-pressed"]).toBe(false);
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
});
