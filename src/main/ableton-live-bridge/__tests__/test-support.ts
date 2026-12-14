import type {
  LiveClip,
  LiveClipSlot,
  LiveScene,
  LiveSong,
  LiveSongView,
  LiveTrack,
} from "@main/ableton-live-bridge";
import type {
  BridgeOverrides,
  BridgeSessionTestContext,
  BridgeTestContext,
  Cleanup,
  LiveHarness,
} from "@main/ableton-live-bridge/__tests__/test-types";
import type { LiveFactoryOptions } from "@main/ableton-live-bridge/types";
import type { HudState } from "@shared/types";

import {
  AbletonLiveBridge,
  defaultPayloadNormalizers,
} from "@main/ableton-live-bridge";
import { LiveBridgeAccess } from "@main/ableton-live-bridge/live-access";
import { BridgeSession } from "@main/ableton-live-bridge/session";
import { vi } from "vitest";

let activeHarness: LiveHarness | undefined;

/**
 * Returns an explicit `undefined` value for noop test doubles.
 * @returns An undefined payload.
 */
const noop = (): undefined => undefined;

/**
 * Describes a runtime that may expose a mutable `WebSocket` shim.
 */
interface WebSocketRuntime {
  /** Optional runtime WebSocket constructor shim. */
  WebSocket?: typeof WebSocket;
}

vi.mock("ableton-live", () => ({ AbletonLive: createAbletonLiveMock }));

/**
 * Creates a public bridge instance with optional environment overrides.
 * @param overrides - Optional host, port, and websocket overrides.
 * @returns A public bridge shell, its active harness, and HUD state spy.
 */
export function createBridge(overrides?: BridgeOverrides): BridgeTestContext {
  vi.stubEnv("ABLETON_HUD_LIVE_HOST", overrides?.host);
  vi.stubEnv("ABLETON_HUD_LIVE_PORT", overrides?.port);
  if (overrides?.websocketUndefined) {
    vi.stubGlobal("WebSocket", undefined);
    const runtime: WebSocketRuntime = globalThis;
    delete runtime.WebSocket;
  }

  const harness = createHarness();
  activeHarness = harness;
  const onState = vi.fn<(state: HudState) => void>();
  return {
    bridge: new AbletonLiveBridge("elapsed", onState, false),
    harness,
    onState,
  };
}

/**
 * Creates a cleanup spy that returns `undefined`.
 * @returns A cleanup spy suitable for observer registration.
 */
export function createCleanupMock(): ReturnType<typeof vi.fn<Cleanup>> {
  return vi.fn(noop);
}

/**
 * Creates a default `LiveClip` test double.
 * @param overrides - Optional method overrides.
 * @returns A clip surface with fallback no-op methods.
 */
export function createLiveClip(overrides: Partial<LiveClip> = {}): LiveClip {
  return {
    get: vi.fn(resolvedUndefined),
    observe: vi.fn(resolvedUndefined),
    ...overrides,
  };
}

/**
 * Creates a default `LiveClipSlot` test double.
 * @param overrides - Optional method overrides.
 * @returns A clip-slot surface with fallback no-op methods.
 */
export function createLiveClipSlot(
  overrides: Partial<LiveClipSlot> = {},
): LiveClipSlot {
  return {
    clip: vi.fn(resolvedUndefined),
    get: vi.fn(resolvedUndefined),
    ...overrides,
  };
}

/**
 * Creates a default `LiveScene` test double.
 * @param overrides - Optional method overrides.
 * @returns A scene surface with fallback no-op methods.
 */
export function createLiveScene(overrides: Partial<LiveScene> = {}): LiveScene {
  return {
    get: overrides.get ?? vi.fn(resolvedUndefined),
    observe: overrides.observe ?? vi.fn(resolvedUndefined),
  };
}

/**
 * Creates a default `LiveTrack` test double.
 * @param overrides - Optional method or metadata overrides.
 * @returns A track surface with fallback no-op methods.
 */
export function createLiveTrack(overrides: Partial<LiveTrack> = {}): LiveTrack {
  return {
    child: vi.fn(resolvedUndefined),
    get: vi.fn(resolvedUndefined),
    observe: vi.fn(resolvedUndefined),
    ...overrides,
  };
}

/**
 * Builds an isolated session against the test client.
 * @returns The session, its client and a spy for emitted HUD states.
 */
export function createSession(): BridgeSessionTestContext {
  const harness = createHarness();
  const live = harness.instance;
  const normalizers = defaultPayloadNormalizers;
  const onState = vi.fn<(state: HudState) => void>();
  const access = new LiveBridgeAccess(live.song, live.songView, normalizers);

  return {
    harness,
    onState,
    session: new BridgeSession({
      access,
      live,
      mode: "elapsed",
      normalizers,
      onState,
      trackLocked: false,
    }),
  };
}

/**
 * Waits for queued microtasks to settle.
 * @returns A promise that resolves after two microtask ticks.
 */
export async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

/**
 * Creates a rejected promise with the provided error.
 * @param error - The error to reject with.
 * @returns A rejected promise.
 */
export function rejected(error: Error): Promise<never> {
  return Promise.reject(error);
}

/**
 * Resolves a value into a settled promise without changing its type.
 * @returns A resolved promise containing `undefined`.
 */
export function resolved(): Promise<undefined>;
/**
 * Resolves a value into a settled promise without changing its type.
 * @param value - The value to resolve.
 * @returns A resolved promise containing the provided value.
 */
export function resolved<T>(value: T): Promise<T>;
export function resolved<T>(value?: T): Promise<T | undefined> {
  return Promise.resolve(value);
}

/**
 * Resolves a registered Live client event handler.
 * @param harness - The active test harness.
 * @param event - The event name to resolve.
 * @returns The registered callback.
 */
export function resolveHarnessEventHandler(
  harness: LiveHarness,
  event: string,
): () => void {
  const eventHandler = harness.eventHandlers.get(event);
  if (eventHandler === undefined) {
    throw new Error(`Expected a registered Live event handler for "${event}".`);
  }

  return eventHandler;
}

/**
 * Capture the endpoint passed by the default factory to the Live constructor.
 * @param options - Host and port for this connection.
 * @returns The current test's client.
 */
function createAbletonLiveMock(
  this: unknown,
  options: LiveFactoryOptions,
): LiveHarness["instance"] {
  if (!activeHarness) {
    throw new Error("Expected an active Live harness.");
  }
  activeHarness.options = options;
  return activeHarness.instance;
}

/**
 * Creates a default mocked Live harness.
 * @returns A harness with tracked event handlers and mocked endpoints.
 */
function createHarness(): LiveHarness {
  const eventHandlers = new Map<string, () => void>();
  const song: LiveSong = {
    child: vi.fn(resolvedUndefined),
    children: vi.fn(() => resolved([])),
    get: vi.fn(resolvedUndefined),
    observe: vi.fn(resolvedUndefined),
  };
  const songView: LiveSongView = {
    children: vi.fn(resolvedUndefined),
    observe: vi.fn(resolvedUndefined),
  };

  return {
    eventHandlers,
    instance: {
      connect: vi.fn(() => resolved()),
      disconnect: vi.fn(noop),
      on: vi.fn((event: string, callback: () => void) => {
        eventHandlers.set(event, callback);
      }),
      song,
      songView,
    },
    options: undefined,
  };
}

/**
 * Returns a resolved promise that carries no value.
 * @returns A resolved promise with an undefined payload.
 */
function resolvedUndefined(): Promise<undefined> {
  return resolved();
}

export {
  DEFAULT_BRIDGE_PORT,
  DEFAULT_LIVE_HOST,
  RECONNECT_BASE_DELAY_MS as RECONNECT_DELAY_MS,
  RECONNECT_MAX_DELAY_MS as STOP_RECONNECT_DELAY_MS,
} from "@main/ableton-live-bridge/types";
