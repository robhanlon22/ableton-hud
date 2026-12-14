import { createDefaultHudState } from "@shared/ipc";
import { expect, it, vi } from "vitest";

import type { HudApi } from "../index";

/** The IPC listener receives untrusted state from main. */
type HudStateListener = (_event: unknown, state: unknown) => void;

const exposeInMainWorld = vi.fn<(key: string, api: HudApi) => void>();
const invoke = vi
  .fn<(channel: string, ...arguments_: unknown[]) => Promise<unknown>>()
  .mockResolvedValue(undefined);
const on = vi.fn<(channel: string, listener: HudStateListener) => void>();
const removeListener =
  vi.fn<(channel: string, listener: HudStateListener) => void>();

vi.mock("electron", () => ({
  contextBridge: { exposeInMainWorld },
  ipcRenderer: { invoke, on, removeListener },
}));

it("exposes hudApi once and routes renderer requests to main", async () => {
  // arrange
  const state = {
    ...createDefaultHudState(),
    connected: true,
    counterText: "2:1:3",
  };
  const request = { enabled: true, height: 10, width: 20 };
  invoke.mockResolvedValueOnce(state);

  // act
  await import("@preload/index");
  const [[key, api]] = exposeInMainWorld.mock.calls;
  const initial = await api.getInitialState();
  await api.setMode("remaining");
  await api.setCompactView(request);
  await api.toggleTopmost();
  await api.toggleTrackLock();

  // assert
  expect(exposeInMainWorld).toHaveBeenCalledTimes(1);
  expect(key).toBe("hudApi");
  expect(initial).toEqual(state);
  expect(invoke.mock.calls).toEqual([
    ["hud:get-initial-state"],
    ["hud:set-mode", "remaining"],
    ["hud:set-compact-view", request],
    ["hud:toggle-topmost"],
    ["hud:toggle-track-lock"],
  ]);
});

it("forwards only valid snapshots and removes the subscribed listener", async () => {
  // arrange
  const callback = vi.fn();
  const state = createDefaultHudState();
  await import("@preload/index");
  const [[, api]] = exposeInMainWorld.mock.calls;

  // act
  const unsubscribe = api.onHudState(callback);
  const [[channel, listener]] = on.mock.calls;
  listener({}, { connected: true });
  listener({}, state);
  unsubscribe();

  // assert
  expect(channel).toBe("hud:state");
  expect(on).toHaveBeenCalledTimes(1);
  expect(callback.mock.calls).toEqual([[state]]);
  expect(removeListener.mock.calls).toEqual([["hud:state", listener]]);
});
