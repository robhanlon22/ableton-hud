import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mkdirMock = vi.fn(() => Promise.resolve());
const readFileMock = vi.fn(() => Promise.resolve(""));
const writeFileMock = vi.fn(() => Promise.resolve());
const TEST_E2E_HOME = "/Users/test/e2e-home";
const TEST_USER_DATA = "/Users/test/userdata";

const getPathMock = vi.fn(() => TEST_USER_DATA);

const WINDOW_HEIGHT = 200;
const WINDOW_WIDTH = 400;
const WINDOW_X = 10;
const WINDOW_Y = 20;
const SAVED_PREFERENCES = {
  alwaysOnTop: false,
  compactMode: true,
  mode: "remaining",
  trackLocked: true,
  windowBounds: {
    height: WINDOW_HEIGHT,
    width: WINDOW_WIDTH,
    x: WINDOW_X,
    y: WINDOW_Y,
  },
} as const;

vi.mock("electron", () => ({
  app: {
    getPath: getPathMock,
  },
}));

vi.mock("node:fs/promises", () => ({
  mkdir: mkdirMock,
  readFile: readFileMock,
  writeFile: writeFileMock,
}));

describe("PrefStore load", () => {
  beforeEach(() => {
    vi.stubEnv("ABLETON_HUD_E2E_USER_DATA", undefined);
  });

  it("loads defaults when file read fails", async () => {
    // arrange
    readFileMock.mockRejectedValueOnce(new Error("missing"));
    const { PrefStore } = await import("../index");
    const store = new PrefStore();

    // act
    const prefs = await store.load();

    // assert
    expect(prefs).toEqual({
      alwaysOnTop: true,
      compactMode: false,
      mode: "elapsed",
      trackLocked: false,
    });
  });

  it("loads parsed preferences when file is valid", async () => {
    // arrange
    readFileMock.mockResolvedValueOnce(JSON.stringify(SAVED_PREFERENCES));
    const { PrefStore } = await import("../index");
    const store = new PrefStore();

    // act
    const prefs = await store.load();

    // assert
    expect(readFileMock).toHaveBeenCalledWith(
      path.join(TEST_USER_DATA, "hud-preferences.json"),
      "utf8",
    );
    expect(prefs).toEqual(SAVED_PREFERENCES);
  });

  it("returns defaults when schema parse fails", async () => {
    // arrange
    readFileMock.mockResolvedValueOnce(JSON.stringify({ mode: "bad" }));
    const { PrefStore } = await import("../index");
    const store = new PrefStore();

    // act
    const prefs = await store.load();

    // assert
    expect(prefs.mode).toBe("elapsed");
    expect(prefs.alwaysOnTop).toBe(true);
  });
});

describe("PrefStore save", () => {
  it("uses e2e override path and writes file", async () => {
    // arrange
    vi.stubEnv("ABLETON_HUD_E2E_USER_DATA", TEST_E2E_HOME);
    const { PrefStore } = await import("../index");
    const store = new PrefStore();

    // act
    await store.save(SAVED_PREFERENCES);

    // assert
    expect(getPathMock).not.toHaveBeenCalled();
    expect(mkdirMock).toHaveBeenCalledWith(path.normalize(TEST_E2E_HOME), {
      recursive: true,
    });
    expect(writeFileMock).toHaveBeenCalledWith(
      path.join(TEST_E2E_HOME, "hud-preferences.json"),
      expect.stringContaining('"mode": "remaining"'),
      "utf8",
    );
  });
});
