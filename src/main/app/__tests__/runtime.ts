import type { HudPreferences } from "@main/preferences";
import type { Rectangle } from "electron";

import { vi } from "vitest";

import { setProcessPlatform } from "./utilities";

const DEFAULT_WINDOW_X = 10;
const DEFAULT_WINDOW_Y = 20;

/** Mocks and instances scoped to one run of the main entrypoint. */
export type IndexMainRuntime = ReturnType<typeof createIndexMainRuntime>;

/** Handlers registered by the app to handle untrusted IPC input. */
type IpcHandler = (...arguments_: unknown[]) => unknown;

/** The constructor options that affect the test window's geometry. */
interface WindowOptions {
  /** Initial height of the content area. */
  height: number;
  /** Whether the window allows manual resizing. */
  resizable: boolean;
  /** Initial width of the content area. */
  width: number;
  /** Optional saved horizontal position. */
  x?: number;
  /** Optional saved vertical position. */
  y?: number;
}

/** The app only subscribes to lifecycle events with no payload. */
class ElectronEvents extends EventTarget {
  /**
   * Deliver a lifecycle notification to all subscribers.
   * @param name - Electron event name.
   */
  emit(name: string): void {
    this.dispatchEvent(new Event(name));
  }

  /**
   * Subscribe using Electron's event API.
   * @param name - Electron event name.
   * @param listener - The app's event handler.
   */
  on(name: string, listener: () => void): void {
    this.addEventListener(name, listener);
  }
}

/** Feed snapshots through the app's bridge callback. */
class TestBridge {
  readonly setMode = vi.fn();
  readonly start = vi.fn();
  readonly stop = vi.fn();
  readonly toggleTrackLock = vi.fn<() => boolean>().mockReturnValue(true);

  /**
   * Capture the initial selection and the callback for updates from Live.
   * @param mode - Initial timing mode.
   * @param emitState - Callback for incoming bridge snapshots.
   * @param trackLocked - Initial track lock.
   */
  constructor(
    readonly mode: string,
    readonly emitState: (state: unknown) => void,
    readonly trackLocked: boolean,
  ) {}
}

/** Window state and the Electron calls observed by the app tests. */
class TestWindow extends ElectronEvents {
  alwaysOnTop = false;
  readonly bounds: Rectangle;
  closed = false;
  readonly loadFile = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  readonly loadURL = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  readonly setAlwaysOnTop = vi.fn((enabled: boolean) => {
    this.alwaysOnTop = enabled;
  });
  readonly setContentSize = vi.fn((width: number, height: number) => {
    this.bounds.width = width;
    this.bounds.height = height;
    this.emit("resize");
    this.emit("move");
  });
  readonly setPosition = vi.fn((x: number, y: number) => {
    this.bounds.x = x;
    this.bounds.y = y;
  });
  readonly setResizable = vi.fn();
  visibleOnAllWorkspaces = false;
  readonly setVisibleOnAllWorkspaces = vi.fn((enabled: boolean) => {
    this.visibleOnAllWorkspaces = enabled;
  });
  readonly webContents = Object.assign(new ElectronEvents(), { send: vi.fn() });

  /**
   * Use a fixed position when the user has no saved window bounds.
   * @param options - BrowserWindow options from the app.
   */
  constructor(readonly options: WindowOptions) {
    super();
    const {
      height,
      width,
      x = DEFAULT_WINDOW_X,
      y = DEFAULT_WINDOW_Y,
    } = options;
    this.bounds = { height, width, x, y };
    this.on("closed", () => {
      this.closed = true;
    });
  }

  /** @returns The current screen position and dimensions. */
  getBounds(): Rectangle {
    return { ...this.bounds };
  }

  /** @returns The width and height available to the renderer. */
  getContentSize(): [number, number] {
    return [this.bounds.width, this.bounds.height];
  }

  /** @returns Whether the window floats above other windows. */
  isAlwaysOnTop(): boolean {
    return this.alwaysOnTop;
  }

  /** @returns Whether the window has closed. */
  isDestroyed(): boolean {
    return this.closed;
  }

  /** @returns Whether the window appears on every macOS workspace. */
  isVisibleOnAllWorkspaces(): boolean {
    return this.visibleOnAllWorkspaces;
  }
}

/**
 * Isolate the main entrypoint from Electron, Live and disk for one test.
 * @returns The mocked boundaries and the instances the app creates.
 */
export function createIndexMainRuntime() {
  vi.resetModules();
  setProcessPlatform("linux");
  vi.stubEnv("ABLETON_HUD_E2E_THEME", undefined);
  vi.stubEnv("ABLETON_HUD_E2E_USER_DATA", undefined);
  vi.stubEnv("ABLETON_HUD_RENDERER_DEBUG_PORT", undefined);
  vi.stubEnv("ELECTRON_RENDERER_URL", undefined);
  vi.stubEnv("VITE_DEV_SERVER_URL", undefined);

  const windows: TestWindow[] = [];
  const AbletonLiveBridge = vi.fn(TestBridge);
  const ipcHandlers = new Map<string, IpcHandler>();
  const nativeTheme = { themeSource: "system" };
  const existsSyncMock = vi.fn<() => boolean>().mockReturnValue(true);
  const app = Object.assign(new ElectronEvents(), {
    commandLine: { appendSwitch: vi.fn() },
    quit: vi.fn(),
    setPath: vi.fn(),
    whenReady: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  });
  const prefLoadMock = vi
    .fn<() => Promise<HudPreferences>>()
    .mockResolvedValue({
      alwaysOnTop: true,
      compactMode: false,
      mode: "elapsed",
      trackLocked: false,
    });
  const prefSaveMock = vi
    .fn<(prefs: HudPreferences) => Promise<void>>()
    .mockResolvedValue(undefined);

  /** Track open windows for the macOS activation handler. */
  class BrowserWindow extends TestWindow {
    /**
     * Record each window in creation order.
     * @param options - The initial window geometry.
     */
    constructor(options: WindowOptions) {
      super(options);
      windows.push(this);
    }

    /** @returns The windows that remain open. */
    static getAllWindows(): TestWindow[] {
      return windows.filter((win) => !win.closed);
    }
  }

  /** Keep writes in memory and support simulated read failures. */
  class PrefStore {
    readonly load = prefLoadMock;
    readonly save = prefSaveMock;
  }

  vi.doMock("node:fs", () => ({ existsSync: existsSyncMock }));
  vi.doMock("@main/ableton-live-bridge", () => ({ AbletonLiveBridge }));
  vi.doMock("@main/preferences", () => ({ PrefStore }));
  vi.doMock("electron", () => ({
    app,
    BrowserWindow,
    ipcMain: {
      handle: ipcHandlers.set.bind(ipcHandlers),
      removeHandler: ipcHandlers.delete.bind(ipcHandlers),
    },
    nativeTheme,
  }));

  return {
    app,
    bridgeInstances: AbletonLiveBridge.mock.instances,
    existsSyncMock,
    ipcHandlers,
    nativeTheme,
    prefLoadMock,
    prefSaveMock,
    windows,
  };
}
