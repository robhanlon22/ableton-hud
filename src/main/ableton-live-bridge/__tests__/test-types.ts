import type {
  AbletonLiveBridge,
  LiveSong,
  LiveSongView,
} from "@main/ableton-live-bridge";
import type { BridgeSession } from "@main/ableton-live-bridge/session";
import type { LiveFactoryOptions } from "@main/ableton-live-bridge/types";
import type { HudState } from "@shared/types";

import { vi } from "vitest";

/**
 * Describes environment overrides applied while constructing bridge tests.
 */
export interface BridgeOverrides {
  /** Optional host override for the Live client. */
  host?: string;
  /** Optional port override for the Live client. */
  port?: string;
  /** Whether to clear the runtime `WebSocket` shim before construction. */
  websocketUndefined?: boolean;
}

/**
 * Describes the fully wired bridge-session test context.
 */
export interface BridgeSessionTestContext {
  /** Active mocked Live harness. */
  harness: LiveHarness;
  /** HUD state observer spy. */
  onState: HudStateSpy;
  /** Internal bridge session runtime under test. */
  session: BridgeSession;
}

/**
 * Describes the fully wired public bridge-shell test context.
 */
export interface BridgeTestContext {
  /** Public bridge shell under test. */
  bridge: AbletonLiveBridge;
  /** Active mocked Live harness. */
  harness: LiveHarness;
  /** HUD state observer spy. */
  onState: HudStateSpy;
}

/**
 * Describes a cleanup callback returned from an observer registration.
 */
export type Cleanup = () => Promise<void> | void;

/**
 * Describes the HUD state spy captured by bridge tests.
 */
export type HudStateSpy = ReturnType<typeof vi.fn<(state: HudState) => void>>;

/**
 * Describes the mocked Live harness tracked by bridge tests.
 */
export interface LiveHarness {
  /** Registered event handlers keyed by Live event name. */
  eventHandlers: Map<string, () => void>;
  /** Mocked Live client instance. */
  instance: LiveHarnessInstance;
  /** Captured construction options, when the client was created. */
  options: LiveFactoryOptions | undefined;
}

/**
 * Describes the mocked Live client instance used by the harness.
 */
export interface LiveHarnessInstance {
  /** Starts the mocked Live client connection. */
  connect: ReturnType<typeof vi.fn<() => Promise<void>>>;
  /** Stops the mocked Live client connection. */
  disconnect: ReturnType<typeof vi.fn<() => void>>;
  /** Registers mocked Live client event handlers. */
  on: ReturnType<typeof vi.fn<(event: string, callback: () => void) => void>>;
  /** Mocked Live song surface. */
  song: LiveSong;
  /** Mocked Live song-view surface. */
  songView: LiveSongView;
}

/**
 * Describes an observer callback used by guarded access helpers.
 */
export type Observer = (value: unknown) => void;
