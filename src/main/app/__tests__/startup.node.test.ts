import {
  createIndexMainRuntime,
  type IndexMainRuntime,
} from "@main/app/__tests__/runtime";
import {
  bootIndexMainModule,
  resolveIpcHandler,
} from "@main/app/__tests__/utilities";
import { createDefaultHudState, HUD_CHANNELS } from "@shared/ipc";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { beforeEach, expect, it } from "vitest";

const COMPACT_HEIGHT = 130;
const COMPACT_WIDTH = 300;
const DEBUG_PORT = "9222";
const COMPACT_AND_TOPMOST_SAVES = 3;
const RENDERER_URL = "http://127.0.0.1:5173";
const SESSION_DATA_DIRECTORY_NAME = "session-data";
const SECOND_WINDOW_COUNT = 2;
const WINDOW_HEIGHT = 250;
const WINDOW_WIDTH = 420;
const WINDOW_X = 41;
const WINDOW_Y = 42;
const WINDOW_BOUNDS = {
  height: WINDOW_HEIGHT,
  width: WINDOW_WIDTH,
  x: WINDOW_X,
  y: WINDOW_Y,
};
const SAVED_PREFS = {
  alwaysOnTop: false,
  compactMode: false,
  mode: "remaining",
  trackLocked: true,
  windowBounds: WINDOW_BOUNDS,
} as const;

let runtime: IndexMainRuntime;

beforeEach(() => {
  runtime = createIndexMainRuntime();
});

it("starts the bridge and window from the same preferences and registers IPC handlers", async () => {
  // arrange
  process.env.ABLETON_HUD_RENDERER_DEBUG_PORT = DEBUG_PORT;
  process.env.ELECTRON_RENDERER_URL = RENDERER_URL;
  runtime.prefLoadMock.mockResolvedValueOnce(SAVED_PREFS);

  // act
  await bootIndexMainModule();

  // assert
  const windowInstance = runtime.windows[0];
  windowInstance.webContents.emit("did-finish-load");
  expect(runtime.app.commandLine.appendSwitch).toHaveBeenCalledWith(
    "remote-debugging-port",
    DEBUG_PORT,
  );
  expect(runtime.app.whenReady).toHaveBeenCalledTimes(1);
  expect(runtime.bridgeInstances[0].start).toHaveBeenCalledTimes(1);
  expect(runtime.bridgeInstances[0]).toMatchObject({
    mode: "remaining",
    trackLocked: true,
  });
  expect(windowInstance.options).toMatchObject(WINDOW_BOUNDS);
  expect(windowInstance.loadURL).toHaveBeenCalledWith(RENDERER_URL);
  expect(runtime.ipcHandlers.has(HUD_CHANNELS.getInitialState)).toBe(true);
  expect(runtime.ipcHandlers.has(HUD_CHANNELS.setMode)).toBe(true);
  expect(runtime.ipcHandlers.has(HUD_CHANNELS.setCompactView)).toBe(true);
  expect(runtime.ipcHandlers.has(HUD_CHANNELS.toggleTopmost)).toBe(true);
  expect(runtime.ipcHandlers.has(HUD_CHANNELS.toggleTrackLock)).toBe(true);
  expect(windowInstance.webContents.send).toHaveBeenCalledWith(
    HUD_CHANNELS.state,
    createDefaultHudState("remaining", false, false, true),
  );
});

it("redirects Electron profile storage for e2e launches", async () => {
  // arrange
  const endToEndUserDataPath = path.resolve("test-results", "e2e-user-data");
  process.env.ABLETON_HUD_E2E_USER_DATA = endToEndUserDataPath;

  // act
  await bootIndexMainModule();

  // assert
  expect(runtime.app.setPath).toHaveBeenCalledWith(
    "userData",
    endToEndUserDataPath,
  );
  expect(runtime.app.setPath).toHaveBeenCalledWith(
    "sessionData",
    path.join(endToEndUserDataPath, SESSION_DATA_DIRECTORY_NAME),
  );
});

it("applies an explicit e2e theme override", async () => {
  // arrange
  process.env.ABLETON_HUD_E2E_THEME = "dark";

  // act
  await bootIndexMainModule();

  // assert
  expect(runtime.nativeTheme.themeSource).toBe("dark");
});

it("persists compact toggles and topmost changes", async () => {
  // arrange
  runtime.prefLoadMock.mockResolvedValueOnce(SAVED_PREFS);
  await bootIndexMainModule();
  const windowInstance = runtime.windows[0];
  const compactHandler = resolveIpcHandler(
    runtime,
    HUD_CHANNELS.setCompactView,
  );
  const toggleTopmostHandler = resolveIpcHandler(
    runtime,
    HUD_CHANNELS.toggleTopmost,
  );

  // act
  await compactHandler(
    {},
    { enabled: true, height: COMPACT_HEIGHT, width: COMPACT_WIDTH },
  );
  await compactHandler({}, { enabled: false });
  await toggleTopmostHandler({});

  // assert
  expect(windowInstance.setResizable).toHaveBeenCalledWith(false);
  expect(windowInstance.setContentSize).toHaveBeenCalledWith(
    COMPACT_WIDTH,
    COMPACT_HEIGHT,
  );
  expect(runtime.prefSaveMock).toHaveBeenCalledTimes(COMPACT_AND_TOPMOST_SAVES);
  expect(runtime.prefSaveMock).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({
      compactMode: true,
      windowBounds: WINDOW_BOUNDS,
    }),
  );
  expect(windowInstance.setResizable).toHaveBeenLastCalledWith(true);
  expect(windowInstance.setPosition).toHaveBeenCalledWith(WINDOW_X, WINDOW_Y);
  expect(windowInstance.setContentSize).toHaveBeenCalledWith(
    WINDOW_WIDTH,
    WINDOW_HEIGHT,
  );
  expect(windowInstance.setAlwaysOnTop).toHaveBeenCalledWith(true);
  expect(runtime.prefSaveMock).toHaveBeenLastCalledWith({
    alwaysOnTop: true,
    compactMode: false,
    mode: "remaining",
    trackLocked: true,
    windowBounds: WINDOW_BOUNDS,
  });
});

it("stops the bridge on quit and recreates the window on activate", async () => {
  // arrange
  await bootIndexMainModule();
  const bridgeInstance = runtime.bridgeInstances[0];
  const windowInstance = runtime.windows[0];

  // act
  runtime.app.emit("before-quit");
  windowInstance.emit("closed");
  runtime.prefLoadMock.mockResolvedValueOnce(SAVED_PREFS);
  runtime.app.emit("activate");
  await setImmediate();

  // assert
  expect(bridgeInstance.stop).toHaveBeenCalledTimes(1);
  expect(runtime.windows).toHaveLength(SECOND_WINDOW_COUNT);
  expect(runtime.windows[1].options).toMatchObject(WINDOW_BOUNDS);
});

it("persists unsuppressed move events from the main window", async () => {
  // arrange
  await bootIndexMainModule();
  const windowInstance = runtime.windows[0];
  runtime.prefSaveMock.mockClear();

  // act
  windowInstance.emit("move");
  await Promise.resolve();

  // assert
  expect(runtime.prefSaveMock).toHaveBeenCalledTimes(1);
});

it("quits the app when all windows close on non-darwin platforms", async () => {
  // arrange
  await bootIndexMainModule();

  // act
  runtime.app.emit("window-all-closed");

  // assert
  expect(runtime.app.quit).toHaveBeenCalledTimes(1);
});

it("forwards mode and track-lock IPC requests to the bridge", async () => {
  // arrange
  await bootIndexMainModule();
  const bridgeInstance = runtime.bridgeInstances[0];
  const setModeHandler = resolveIpcHandler(runtime, HUD_CHANNELS.setMode);
  const toggleTrackLockHandler = resolveIpcHandler(
    runtime,
    HUD_CHANNELS.toggleTrackLock,
  );

  // act
  await setModeHandler({}, "elapsed");
  await toggleTrackLockHandler({});

  // assert
  expect(bridgeInstance.setMode).toHaveBeenCalledWith("elapsed");
  expect(bridgeInstance.toggleTrackLock).toHaveBeenCalledTimes(1);
});
