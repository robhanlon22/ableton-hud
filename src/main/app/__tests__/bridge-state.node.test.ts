import type { HudState } from "@shared/types";

import { createIndexMainRuntime } from "@main/app/__tests__/runtime";
import {
  bootIndexMainModule,
  resolveIpcHandler,
} from "@main/app/__tests__/utilities";
import { createDefaultHudState, HUD_CHANNELS } from "@shared/ipc";
import { expect, it } from "vitest";

/**
 * Finish renderer hydration before observing bridge updates.
 * @returns The bridge, its renderer and the handler for reading the latest state.
 */
async function bootWithRenderer() {
  const runtime = createIndexMainRuntime();
  await bootIndexMainModule();
  const windowInstance = runtime.windows[0];
  windowInstance.webContents.emit("did-finish-load");
  windowInstance.webContents.send.mockClear();
  return {
    bridgeInstance: runtime.bridgeInstances[0],
    getInitialStateHandler: resolveIpcHandler(
      runtime,
      HUD_CHANNELS.getInitialState,
    ),
    windowInstance,
  };
}

it("forwards disconnected and reconnected bridge snapshots to the renderer", async () => {
  // arrange
  const { bridgeInstance, getInitialStateHandler, windowInstance } =
    await bootWithRenderer();
  const disconnectedState: HudState = {
    ...createDefaultHudState(),
    connected: false,
    counterText: "0:0:0",
    isPlaying: false,
  };
  const reconnectedState: HudState = {
    ...createDefaultHudState(),
    connected: true,
    counterText: "4:1:1",
    isPlaying: true,
    trackName: "Recovered Track",
  };

  // act
  bridgeInstance.emitState(disconnectedState);
  bridgeInstance.emitState({ ...disconnectedState });
  bridgeInstance.emitState(reconnectedState);
  bridgeInstance.emitState({ ...reconnectedState });

  // assert
  expect(windowInstance.webContents.send.mock.calls).toEqual([
    [HUD_CHANNELS.state, disconnectedState],
    [HUD_CHANNELS.state, reconnectedState],
  ]);
  expect(getInitialStateHandler({})).toEqual(reconnectedState);
});

it("sends the first valid bridge snapshot and skips later identical snapshots", async () => {
  // arrange
  const { bridgeInstance, getInitialStateHandler, windowInstance } =
    await bootWithRenderer();
  const snapshot: HudState = {
    ...createDefaultHudState(),
    connected: true,
    counterParts: {
      bar: 1,
      beat: 2,
      sixteenth: 3,
    },
    counterText: "1:2:3",
    isPlaying: true,
    trackName: "Track A",
  };
  const changedCounterPartsSnapshot: HudState = {
    ...snapshot,
    counterParts: {
      bar: 1,
      beat: 2,
      sixteenth: 4,
    },
  };

  // act
  bridgeInstance.emitState(snapshot);
  bridgeInstance.emitState({ ...snapshot });
  bridgeInstance.emitState(changedCounterPartsSnapshot);

  // assert
  expect(windowInstance.webContents.send.mock.calls).toEqual([
    [HUD_CHANNELS.state, snapshot],
    [HUD_CHANNELS.state, changedCounterPartsSnapshot],
  ]);
  expect(getInitialStateHandler({})).toEqual(changedCounterPartsSnapshot);
});

it("stores changed bridge snapshots after the main window closes", async () => {
  // arrange
  const { bridgeInstance, getInitialStateHandler, windowInstance } =
    await bootWithRenderer();
  const updatedState: HudState = {
    ...createDefaultHudState(),
    connected: true,
    counterText: "8:8:8",
    isPlaying: true,
    trackName: "Background Update",
  };
  windowInstance.emit("closed");

  // act
  bridgeInstance.emitState(updatedState);

  // assert
  expect(windowInstance.webContents.send).not.toHaveBeenCalled();
  expect(getInitialStateHandler({})).toEqual({
    ...updatedState,
    alwaysOnTop: false,
  });
});
