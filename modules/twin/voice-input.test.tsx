import {
  Children,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { afterEach, expect, it, vi } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import type { SpeechRecognizer } from "./speech";
import { VoiceInput } from "./voice-input";
import { VoiceMascot } from "./voice-mascot";

// Exercise the real handlers and recognizer wrapper without a DOM dependency.
// This is a small hook harness, not a ReactDOM/browser mount.
const hook = vi.hoisted(() => ({
  index: 0,
  slots: [] as unknown[],
  pendingEffects: [] as Array<() => void | (() => void)>,
  cleanups: [] as Array<() => void>,
  copy: {} as Record<string, string>,
  controllerKey: undefined as string | undefined,
}));

vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useState(initial: unknown) {
    const index = hook.index++;
    const value = (hook.slots[index] ??= {
      current: typeof initial === "function" ? initial() : initial,
    }) as { current: unknown };
    return [
      value.current,
      (next: unknown) => {
        value.current = typeof next === "function" ? next(value.current) : next;
      },
    ];
  },
  useRef(initial: unknown) {
    return (hook.slots[hook.index++] ??= { current: initial });
  },
  useLayoutEffect(effect: () => void | (() => void)) {
    const index = hook.index++;
    if (hook.slots[index]) return;
    hook.slots[index] = true;
    hook.pendingEffects.push(effect);
  },
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) =>
    getSnapshot(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => hook.copy[key],
}));

class FakeSpeech implements SpeechRecognizer {
  static instances: FakeSpeech[] = [];
  lang = "";
  continuous = true;
  interimResults = true;
  maxAlternatives = 0;
  onaudiostart: SpeechRecognizer["onaudiostart"] = null;
  onaudioend: SpeechRecognizer["onaudioend"] = null;
  onresult: SpeechRecognizer["onresult"] = null;
  onnomatch: SpeechRecognizer["onnomatch"] = null;
  onerror: SpeechRecognizer["onerror"] = null;
  onend: SpeechRecognizer["onend"] = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();

  constructor() {
    FakeSpeech.instances.push(this);
  }

  transcript(...phrases: string[]) {
    this.onresult?.({
      results: phrases.map((transcript) =>
        Object.assign([{ transcript }], { isFinal: true }),
      ),
    });
  }
}

type ElementProps = {
  className?: string;
  role?: string;
  children?: ReactNode;
  type?: string;
  disabled?: boolean;
  listening?: boolean;
  [key: `aria-${string}` | `data-${string}`]: string | undefined;
  onClick?: () => void;
};

function elementsMatching(
  node: ReactNode,
  matches: (element: ReactElement<ElementProps>) => boolean,
) {
  const found: ReactElement<ElementProps>[] = [];
  Children.forEach(node, (item) => {
    if (!isValidElement<ElementProps>(item)) return;
    if (matches(item)) found.push(item);
    found.push(...elementsMatching(item.props.children, matches));
  });
  return found;
}

function propsMatching(
  node: ReactNode,
  matches: (props: ElementProps) => boolean,
) {
  return elementsMatching(node, ({ props }) => matches(props)).map(
    ({ props }) => props,
  );
}

function inspectVoice(
  overrides: Partial<ComponentProps<typeof VoiceInput>> = {},
) {
  const locale = overrides.locale ?? "ar";
  const copy = (locale === "ar" ? ar : en).lab.twin.voice;
  hook.copy = copy;
  const wrapper = VoiceInput({
    captureScope: "fixture-snapshot",
    locale,
    field: "lab-twin-text",
    onStart: () => () => true,
    children: <textarea id="lab-twin-text" />,
    ...overrides,
  });
  const [controller] = elementsMatching(
    wrapper,
    ({ type, key }) => typeof type === "function" && key !== null,
  );
  const [fieldSlot] = elementsMatching(
    wrapper,
    ({ props }) => props.className === "lab-voice-fields",
  );
  if (
    !controller ||
    !fieldSlot ||
    typeof controller.type !== "function" ||
    controller.key === null
  )
    throw new Error("expected a keyed mic and an independent field slot");
  return { wrapper, controller, fieldSlot, copy };
}

function renderVoice(
  overrides: Partial<ComponentProps<typeof VoiceInput>> = {},
) {
  const { controller, copy } = inspectVoice(overrides);
  // Model how React replaces the control when only its key changes. The field
  // is a sibling and is not part of this simulated hook lifecycle.
  if (hook.controllerKey !== undefined && hook.controllerKey !== controller.key)
    resetHooks();
  hook.controllerKey = controller.key ?? undefined;
  hook.index = 0;
  const renderController = controller.type as (
    props: ElementProps,
  ) => ReactNode;
  const tree = renderController(controller.props);
  for (const effect of hook.pendingEffects.splice(0)) {
    const cleanup = effect();
    if (cleanup) hook.cleanups.push(cleanup);
  }
  const [button] = propsMatching(
    tree,
    ({ className }) => className === "lab-voice-button",
  );
  const [label] = propsMatching(
    tree,
    ({ className }) => className === "lab-voice-label",
  );
  const [art] = elementsMatching(tree, ({ type }) => type === VoiceMascot);
  const statuses = propsMatching(tree, ({ role }) => role === "status");
  expect(statuses).toHaveLength(1);
  return {
    button,
    label: label.children,
    status: statuses[0].children,
    copy,
    artListening: art?.props.listening,
  };
}

function resetHooks() {
  for (const cleanup of hook.cleanups.splice(0)) cleanup();
  hook.slots.length = 0;
  hook.controllerKey = undefined;
}

afterEach(() => {
  resetHooks();
  FakeSpeech.instances.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps one Arabic voice session across pauses, then stages all phrases after the second mascot click", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", {
    isSecureContext: true,
    webkitSpeechRecognition: FakeSpeech,
  });
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  const accept = vi.fn(() => true);
  const onStart = vi.fn(() => accept);
  const idle = renderVoice({ onStart });
  expect(idle.button.type).toBe("button");
  expect(idle.button.disabled).toBe(false);
  expect(idle.button["aria-controls"]).toBe("lab-twin-text");
  expect(idle.label).toBe(idle.copy.start);
  expect(idle.artListening).toBe(false);
  expect(FakeSpeech.instances).toHaveLength(0);
  expect(onStart).not.toHaveBeenCalled();

  idle.button.onClick?.();
  expect(onStart).toHaveBeenCalledOnce();
  expect(FakeSpeech.instances).toHaveLength(1);
  const speech = FakeSpeech.instances[0];
  expect(speech.lang).toBe("ar-SA");
  expect(speech.continuous).toBe(true);
  expect(speech.start).toHaveBeenCalledOnce();
  expect(renderVoice({ onStart }).status).toBe(idle.copy.starting);
  speech.onaudiostart?.();
  const recording = renderVoice({ onStart });
  expect(recording.button["data-voice-state"]).toBe("listening");
  expect(recording.status).toBe(idle.copy.listening);
  expect(recording.label).toBe(idle.copy.stop);
  expect(recording.artListening).toBe(true);
  speech.transcript(" أجّل المعدات. ");
  speech.onaudioend?.();
  expect(renderVoice({ onStart }).artListening).toBe(true);
  speech.onend?.();
  expect(renderVoice({ onStart }).label).toBe(idle.copy.stop);
  await vi.advanceTimersByTimeAsync(250);
  expect(FakeSpeech.instances).toHaveLength(2);
  expect(onStart).toHaveBeenCalledOnce();
  const next = FakeSpeech.instances[1];
  expect(next.lang).toBe("ar-SA");
  next.onaudiostart?.();
  next.transcript(" لا تغيّر التوظيف. ");
  expect(accept).not.toHaveBeenCalled();

  renderVoice({ onStart }).button.onClick?.();
  const finishing = renderVoice({ onStart });
  expect(next.stop).toHaveBeenCalledOnce();
  expect(finishing.button["data-voice-state"]).toBe("finishing");
  expect(finishing.artListening).toBe(false);
  expect(accept).not.toHaveBeenCalled();

  next.transcript(" لا تغيّر التوظيف. ", " شكراً. ");
  expect(accept).not.toHaveBeenCalled();
  next.onend?.();
  expect(accept).toHaveBeenCalledExactlyOnceWith(
    "أجّل المعدات. لا تغيّر التوظيف. شكراً.",
  );
  expect(FakeSpeech.instances).toHaveLength(2);
  expect(request).not.toHaveBeenCalled();
  const ready = renderVoice({ onStart });
  expect(ready.status).toBe(idle.copy.ready);
  expect(ready.artListening).toBe(false);
});

it("guards disabled and unsupported controls without requesting the microphone", () => {
  const onStart = vi.fn(() => vi.fn(() => true));
  vi.stubGlobal("window", {
    isSecureContext: true,
    SpeechRecognition: FakeSpeech,
  });
  const blocked = renderVoice({ locale: "en", blocked: true, onStart });
  expect(blocked.button.disabled).toBe(true);
  expect(blocked.label).toBe(blocked.copy.paused);
  blocked.button.onClick?.();
  vi.stubGlobal("window", { isSecureContext: true });
  const unsupported = renderVoice({ locale: "en", onStart });
  expect(unsupported.button.disabled).toBe(true);
  expect(unsupported.status).toBe(unsupported.copy.unsupported);
  unsupported.button.onClick?.();
  expect(FakeSpeech.instances).toHaveLength(0);
  expect(onStart).not.toHaveBeenCalled();
});

it("announces a denial and aborts the next capture when the voice control unmounts", () => {
  vi.stubGlobal("window", {
    isSecureContext: true,
    SpeechRecognition: FakeSpeech,
  });
  const accept = vi.fn(() => true);
  const props = {
    locale: "en" as const,
    field: "lab-twin-answer" as const,
    onStart: () => accept,
  };
  const idle = renderVoice(props);
  expect(idle.button["aria-controls"]).toBe("lab-twin-answer");
  idle.button.onClick?.();
  const deniedSpeech = FakeSpeech.instances[0];
  deniedSpeech.onerror?.({ error: "not-allowed" });
  const denied = renderVoice(props);
  expect(denied.button["data-voice-state"]).toBe("denied");
  expect(denied.status).toBe(denied.copy.denied);
  denied.button.onClick?.();
  const live = FakeSpeech.instances[1];
  const lateResult = live.onresult;
  expect(live.lang).toBe("en-US");
  resetHooks();
  expect(live.abort).toHaveBeenCalledOnce();
  lateResult?.({
    results: [
      Object.assign([{ transcript: "stale answer" }], { isFinal: true }),
    ],
  });
  expect(accept).not.toHaveBeenCalled();
});

it("changes only the mic key when blocking or retargeting, leaving the same command field in place", () => {
  vi.stubGlobal("window", {
    isSecureContext: true,
    SpeechRecognition: FakeSpeech,
  });
  const command = (
    <textarea id="lab-twin-text" defaultValue="Work in progress" />
  );
  const accept = vi.fn(() => true);
  const props = { children: command, onStart: () => accept };
  const original = inspectVoice(props);
  const ordinaryEdit = inspectVoice({ ...props, blocked: false });
  const paused = inspectVoice({ ...props, blocked: true });
  const clarification = inspectVoice({ ...props, field: "lab-twin-answer" });
  expect(ordinaryEdit.controller.key).toBe(original.controller.key);
  expect(
    new Set([
      original.controller.key,
      paused.controller.key,
      clarification.controller.key,
    ]).size,
  ).toBe(3);
  for (const state of [original, ordinaryEdit, paused, clarification]) {
    expect(state.wrapper.type).toBe(original.wrapper.type);
    expect(state.wrapper.key).toBeNull();
    expect(state.fieldSlot.type).toBe(original.fieldSlot.type);
    expect(state.fieldSlot.key).toBeNull();
    expect(state.fieldSlot.props.children).toBe(command);
  }

  renderVoice(props).button.onClick?.();
  const speech = FakeSpeech.instances[0];
  const stale = speech.onresult;
  const retargeted = renderVoice({ ...props, field: "lab-twin-answer" });
  expect(speech.abort).toHaveBeenCalledOnce();
  expect(retargeted.button["aria-controls"]).toBe("lab-twin-answer");
  expect(retargeted.button["data-voice-state"]).toBe("idle");
  stale?.({
    results: [
      Object.assign([{ transcript: "late command" }], { isFinal: true }),
    ],
  });
  expect(accept).not.toHaveBeenCalled();
});
