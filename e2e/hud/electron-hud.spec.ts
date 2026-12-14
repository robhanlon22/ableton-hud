import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";

import { FakeAbletonLiveServer } from "../fake-ableton-live/index";
import {
  closeHudApp,
  launchHudApp,
  readPersistedPrefs,
  readWindowOverlayState,
  setWindowContentSize,
  waitForHudBootstrap,
  waitForStableWindowContentSize,
} from "./harness";

const FULL_DETAILS_WINDOW_SIZE = {
  height: 260,
  width: 540,
};
const RELAUNCH_WINDOW_SIZE_STABILITY_ATTEMPTS = 50;
const CLIP_A_PLAYING_POSITION_BEATS = 2.5;
const CLIP_B_PLAYING_POSITION_BEATS = 9.75;

let fakeServer: FakeAbletonLiveServer;

test.beforeEach(async () => {
  fakeServer = await FakeAbletonLiveServer.start();
});

test.afterEach(async () => {
  await fakeServer.stop();
});

test("launches a window and renders default counter", async () => {
  // arrange
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });

  // assert
  try {
    await expect(app.page.getByTestId("hud-root")).toBeVisible();
    await expect(app.page.getByTestId("counter-text")).toBeVisible();
    await expect(
      app.page.locator(
        "[aria-label='Disconnected'], [aria-label='Playing'], [aria-label='Stopped']",
      ),
    ).toBeVisible();
  } finally {
    await closeHudApp(app);
  }
});

test("toggles counter mode from elapsed to remaining", async () => {
  // arrange
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });

  // assert
  try {
    await waitForHudBootstrap(app);
    const modeToggle = app.page.getByTestId("mode-toggle");
    await expect(modeToggle).toHaveText("Elapsed");

    await modeToggle.click();
    await expect(modeToggle).toHaveText("Remaining");
  } finally {
    await closeHudApp(app);
  }
});

test("turns off the default always-on-top setting", async () => {
  // arrange
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });

  // assert
  try {
    await waitForHudBootstrap(app);
    const toggleButton = app.page.getByTestId("topmost-toggle");
    await expect(toggleButton).toHaveAttribute(
      "aria-label",
      "Allow normal stacking",
    );
    await toggleButton.click();
    await expect(toggleButton).toHaveAttribute("aria-label", "Keep on top");
  } finally {
    await closeHudApp(app);
  }
});

test("locks the HUD to the selected track", async () => {
  // arrange
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });

  // assert
  try {
    await waitForHudBootstrap(app);
    const lockButton = app.page.getByTestId("track-lock-toggle");
    await expect(lockButton).toHaveAttribute(
      "aria-label",
      "Lock to current track",
    );
    await lockButton.click();
    await expect(lockButton).toHaveAttribute(
      "aria-label",
      "Follow selected track",
    );
  } finally {
    await closeHudApp(app);
  }
});

test("toggles compact mode and resizes window to counter panel", async () => {
  // arrange
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });

  // assert
  try {
    await waitForHudBootstrap(app);
    const initialSize = await waitForStableWindowContentSize(app);
    const compactToggle = app.page.getByTestId("compact-toggle");
    await expect(compactToggle).toHaveAttribute(
      "aria-label",
      "Switch to compact view",
    );
    await compactToggle.click();
    await expect(compactToggle).toHaveAttribute("aria-label", "Show full HUD");
    await expect(app.page.getByTestId("mode-toggle")).toHaveCount(0);
    const compactSize = await waitForStableWindowContentSize(app);
    expect(compactSize).not.toEqual(initialSize);
    expect(compactSize.width).toBeLessThanOrEqual(initialSize.width);
    expect(compactSize.height).toBeLessThanOrEqual(initialSize.height);

    await compactToggle.click();
    await expect(compactToggle).toHaveAttribute(
      "aria-label",
      "Switch to compact view",
    );
    await expect(app.page.getByTestId("mode-toggle")).toHaveText("Elapsed");
    expect(await waitForStableWindowContentSize(app, initialSize)).toEqual(
      initialSize,
    );
  } finally {
    await closeHudApp(app);
  }
});

test("restores full size after compact relaunch cycle", async () => {
  // arrange
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });
  const stableHome = app.tempHome;

  // assert
  try {
    await waitForHudBootstrap(app);
    await setWindowContentSize(app, FULL_DETAILS_WINDOW_SIZE);

    const fullSize = await waitForStableWindowContentSize(app);
    expect(fullSize).toEqual(FULL_DETAILS_WINDOW_SIZE);
    const compactToggle = app.page.getByTestId("compact-toggle");
    await expect(compactToggle).toHaveAttribute(
      "aria-label",
      "Switch to compact view",
    );
    await compactToggle.click();
    await expect(compactToggle).toHaveAttribute("aria-label", "Show full HUD");
    await expect(app.page.getByTestId("mode-toggle")).toHaveCount(0);
    await expect
      .poll(async () => readPersistedPrefs(stableHome))
      .toMatchObject({
        compactMode: true,
        windowBounds: expect.objectContaining(FULL_DETAILS_WINDOW_SIZE),
      });
  } finally {
    await closeHudApp(app, {
      removeProfile: false,
      screenshotLabel: "restores-full-size-compact-relaunch-compact-state",
    });
  }

  await expect
    .poll(async () => readPersistedPrefs(stableHome))
    .toMatchObject({
      compactMode: true,
      windowBounds: expect.objectContaining(FULL_DETAILS_WINDOW_SIZE),
    });

  const relaunchedApp = await launchHudApp({
    existingTempHome: stableHome,
    livePort: fakeServer.port,
  });
  try {
    await waitForHudBootstrap(relaunchedApp);
    const compactToggle = relaunchedApp.page.getByTestId("compact-toggle");
    await expect(compactToggle).toHaveAttribute("aria-label", "Show full HUD");
    await compactToggle.click();
    await expect(compactToggle).toHaveAttribute(
      "aria-label",
      "Switch to compact view",
    );
    await expect(relaunchedApp.page.getByTestId("mode-toggle")).toBeVisible();
    expect(
      await waitForStableWindowContentSize(
        relaunchedApp,
        FULL_DETAILS_WINDOW_SIZE,
        RELAUNCH_WINDOW_SIZE_STABILITY_ATTEMPTS,
      ),
    ).toEqual(FULL_DETAILS_WINDOW_SIZE);
  } finally {
    await closeHudApp(relaunchedApp, {
      screenshotLabel: "restores-full-size-compact-relaunch-restored-state",
    });
  }
});

test("automatically reconnects after an unexpected live socket drop", async () => {
  // arrange
  const initialPort = fakeServer.port;
  // act
  const app = await launchHudApp({ livePort: fakeServer.port });

  // assert
  try {
    await waitForHudBootstrap(app);
    await app.page.locator("[aria-label='Playing']").waitFor();

    fakeServer.setTrack({ name: "Track A" });
    fakeServer.setScene({ name: "Scene A" });
    fakeServer.setClip({
      name: "Clip A",
      playingPosition: CLIP_A_PLAYING_POSITION_BEATS,
    });
    fakeServer.setSong({
      currentSongTime: CLIP_A_PLAYING_POSITION_BEATS,
      isPlaying: true,
    });
    await fakeServer.stabilize();
    await expect(app.page.getByTestId("track-pill")).toHaveText("Track A");
    await expect(app.page.getByTestId("scene-pill")).toHaveText("Scene A");
    await expect(app.page.getByTestId("clip-pill")).toHaveText("Clip A");

    fakeServer.crashConnections();
    await app.page.locator("[aria-label='Disconnected']").waitFor();
    await expect(app.page.getByTestId("status-badge")).toContainText(
      "Disconnected",
    );
    await expect(app.page.getByTestId("track-pill")).toContainText("-");
    await expect(app.page.getByTestId("scene-pill")).toContainText("-");
    await expect(app.page.getByTestId("clip-pill")).toContainText("-");
    await expect(app.page.getByTestId("counter-text")).toHaveText("0:0:0");

    await fakeServer.stop();
    fakeServer = await FakeAbletonLiveServer.start({ port: initialPort });
    await fakeServer.stabilize();

    fakeServer.setTrack({ name: "Track B" });
    fakeServer.setScene({ name: "Scene B" });
    fakeServer.setClip({
      name: "Clip B",
      playingPosition: CLIP_B_PLAYING_POSITION_BEATS,
    });
    fakeServer.setSong({
      currentSongTime: CLIP_B_PLAYING_POSITION_BEATS,
      isPlaying: true,
    });
    await fakeServer.stabilize();
    await expect(app.page.locator("[aria-label='Playing']")).toBeVisible();
    await expect(app.page.getByTestId("track-pill")).toContainText("Track B");
    await expect(app.page.getByTestId("scene-pill")).toContainText("Scene B");
    await expect(app.page.getByTestId("clip-pill")).toContainText("Clip B");
    await expect(app.page.getByTestId("counter-text")).not.toHaveText("0:0:0");
  } finally {
    await closeHudApp(app);
  }
});

test("cleans up a macOS test app that cancels quit", async () => {
  // arrange
  // Playwright launches a shell on Windows. The watchdog runs only on macOS.
  test.skip(process.platform !== "darwin", "macOS shutdown watchdog");
  const app = await launchHudApp({ livePort: fakeServer.port });
  const child = app.electronApp.process();

  // act
  try {
    await app.electronApp.evaluate(({ app }) => {
      // Reproduce a helper keeping Playwright's pipes open after the main process exits.
      process
        .getBuiltinModule("node:child_process")
        .spawn("/bin/sleep", ["35"], { stdio: "inherit" })
        .unref();
      app.once("before-quit", (event) => {
        event.preventDefault();
      });
    });
  } finally {
    await closeHudApp(app);
  }

  // assert
  expect(child.signalCode).toBe("SIGKILL");
  expect(existsSync(app.tempHome)).toBe(false);
});

test.describe("Fullscreen overlay policy", () => {
  // Only macOS uses the all-workspaces flag for fullscreen windows.
  test.skip(
    process.platform !== "darwin",
    "Fullscreen workspace policy is macOS-specific.",
  );

  test("applies fullscreen overlay policy on first launch", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });

    // assert
    try {
      await waitForHudBootstrap(app);
      await expect
        .poll(async () => readWindowOverlayState(app))
        .toEqual({
          alwaysOnTop: true,
          visibleOnAllWorkspaces: true,
        });
    } finally {
      await closeHudApp(app);
    }
  });

  test("applies and clears fullscreen overlay policy via hud:toggle-topmost IPC", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });

    // assert
    try {
      await waitForHudBootstrap(app);
      const toggleButton = app.page.getByTestId("topmost-toggle");
      await expect(toggleButton).toHaveAttribute(
        "aria-label",
        "Allow normal stacking",
      );
      await toggleButton.click();
      await expect(toggleButton).toHaveAttribute("aria-label", "Keep on top");
      await expect
        .poll(async () => readWindowOverlayState(app))
        .toEqual({
          alwaysOnTop: false,
          visibleOnAllWorkspaces: false,
        });
      await expect
        .poll(async () => readPersistedPrefs(app.tempHome))
        .toMatchObject({
          alwaysOnTop: false,
        });

      await toggleButton.click();
      await expect(toggleButton).toHaveAttribute(
        "aria-label",
        "Allow normal stacking",
      );
      await expect
        .poll(async () => readWindowOverlayState(app))
        .toEqual({
          alwaysOnTop: true,
          visibleOnAllWorkspaces: true,
        });
      await expect
        .poll(async () => readPersistedPrefs(app.tempHome))
        .toMatchObject({
          alwaysOnTop: true,
        });
    } finally {
      await closeHudApp(app);
    }
  });
});
