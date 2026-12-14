import type { HudApi } from "@preload/hud-api";
import type { HudState } from "@shared/types";

import { createDefaultHudState } from "@shared/ipc";
import { vi } from "vitest";

/**
 * Builds a connected, playing HUD state with named metadata.
 * @param overrides - Fields relevant to the scenario.
 * @returns The HUD state for the test.
 */
export const makeHudState = (overrides: Partial<HudState> = {}): HudState => ({
  ...createDefaultHudState(),
  clipColor: 0x11_22_33,
  clipIndex: 1,
  clipName: "Clip A",
  connected: true,
  counterText: "1:1:1",
  isDownbeat: false,
  isPlaying: true,
  sceneName: "Scene A",
  trackIndex: 0,
  trackName: "Track A",
  ...overrides,
});

/**
 * Installs a preload stub for one mounted HUD.
 * @param initialState - Snapshot returned when the renderer starts.
 * @returns The API spies, the registered callback driver and its cleanup spy.
 */
export function installHudApiMock(initialState = makeHudState()) {
  const unsubscribe = vi.fn<() => void>();
  const api = {
    getInitialState: vi
      .fn<HudApi["getInitialState"]>()
      .mockResolvedValue(initialState),
    onHudState: vi.fn<HudApi["onHudState"]>().mockReturnValue(unsubscribe),
    setCompactView: vi
      .fn<HudApi["setCompactView"]>()
      .mockResolvedValue(undefined),
    setMode: vi.fn<HudApi["setMode"]>().mockResolvedValue(undefined),
    toggleTopmost: vi
      .fn<HudApi["toggleTopmost"]>()
      .mockResolvedValue(undefined),
    toggleTrackLock: vi
      .fn<HudApi["toggleTrackLock"]>()
      .mockResolvedValue(undefined),
  } satisfies HudApi;
  vi.stubGlobal("hudApi", api);

  /**
   * Invokes the captured callback, including for a late update after unmount.
   * @param state - Snapshot delivered to the renderer.
   */
  function emit(state: HudState): void {
    const [[listener]] = api.onHudState.mock.calls;
    listener(state);
  }

  return { api, emit, unsubscribe };
}
