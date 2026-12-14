import { expect, test } from "@playwright/test";

import { FakeAbletonLiveServer } from "../fake-ableton-live/index";
import {
  closeHudApp,
  launchHudApp,
  type RunningHudApp,
  waitForHudBootstrap,
  waitForStableWindowContentSize,
} from "./harness";

const CLIP_COLOR = 0xff_88_00;
const DISCONNECTED_SNAPSHOT_HOLD_MS = 600;
const PLAYING_POSITION_BEATS = 9.5;
const SCENE_COLOR = 0x00_aa_66;
const CLIP_LENGTH_BEATS = 32;
const TRACK_COLOR = 0x7f_00_ff;

let fakeServer: FakeAbletonLiveServer;

/**
 * Pushes the HUD into its disconnected fallback state after showing live data.
 * @param app - Running Electron app handles.
 */
async function renderDisconnectedHudState(app: RunningHudApp): Promise<void> {
  await renderTransport(app, "Playing");

  fakeServer.crashConnections();

  await expect(app.page.locator("[aria-label='Disconnected']")).toBeVisible();
  await expect(app.page.getByTestId("status-badge")).toContainText(
    "Disconnected",
  );
  await expect(app.page.getByTestId("track-pill")).toContainText("-");
  await expect(app.page.getByTestId("scene-pill")).toContainText("-");
  await expect(app.page.getByTestId("clip-pill")).toContainText("-");

  await fakeServer.stop();
  await app.page.waitForTimeout(DISCONNECTED_SNAPSHOT_HOLD_MS);
  await expect(app.page.locator("[aria-label='Disconnected']")).toBeVisible();
  await expect(app.page.getByTestId("status-badge")).toContainText(
    "Disconnected",
  );
}

/**
 * Changes all three labels from their initial values in the Live snapshot.
 * @param app - Running Electron app handles.
 * @param state - Transport state to show in the screenshot.
 */
async function renderTransport(
  app: RunningHudApp,
  state: "Playing" | "Stopped",
): Promise<void> {
  fakeServer.setTrack({
    color: TRACK_COLOR,
    name: "Track",
  });
  fakeServer.setScene({
    color: SCENE_COLOR,
    name: "Scene",
  });
  fakeServer.setClip({
    color: CLIP_COLOR,
    length: CLIP_LENGTH_BEATS,
    loopEnd: CLIP_LENGTH_BEATS,
    loopStart: 0,
    name: "Clip",
    playingPosition: PLAYING_POSITION_BEATS,
  });
  fakeServer.setSong({
    currentSongTime: PLAYING_POSITION_BEATS,
    isPlaying: state === "Playing",
  });
  await fakeServer.stabilize();

  await expect(app.page.getByLabel(state, { exact: true })).toBeVisible();
  await expect(app.page.getByTestId("track-pill")).toHaveText("Track");
  await expect(app.page.getByTestId("scene-pill")).toHaveText("Scene");
  await expect(app.page.getByTestId("clip-pill")).toHaveText("Clip");
}

test.beforeEach(async () => {
  fakeServer = await FakeAbletonLiveServer.start();
});

test.afterEach(async () => {
  await fakeServer.stop();
});

test.describe("HUD screenshot smoke states", () => {
  test("renders playing state", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });
    // assert
    try {
      await waitForHudBootstrap(app);
      await renderTransport(app, "Playing");
      await expect(app.page.getByTestId("counter-text")).not.toHaveText(
        "0:0:0",
      );
    } finally {
      await closeHudApp(app);
    }
  });

  test("renders stopped state", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });
    // assert
    try {
      await waitForHudBootstrap(app);
      await renderTransport(app, "Stopped");
      await expect(app.page.getByTestId("counter-text")).not.toHaveText(
        "0:0:0",
      );
    } finally {
      await closeHudApp(app);
    }
  });

  test("renders disconnected state", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });
    // assert
    try {
      await waitForHudBootstrap(app);
      await renderDisconnectedHudState(app);
      await expect(app.page.getByTestId("counter-text")).toHaveText("0:0:0");
    } finally {
      await closeHudApp(app);
    }
  });

  test("renders remaining mode state", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });
    // assert
    try {
      await waitForHudBootstrap(app);
      await renderTransport(app, "Playing");
      const modeToggle = app.page.getByTestId("mode-toggle");
      await modeToggle.click();
      await expect(modeToggle).toHaveText("Remaining");
    } finally {
      await closeHudApp(app);
    }
  });

  test("renders compact state", async () => {
    // arrange
    // act
    const app = await launchHudApp({ livePort: fakeServer.port });
    // assert
    try {
      await waitForHudBootstrap(app);
      await renderTransport(app, "Playing");
      const initialSize = await waitForStableWindowContentSize(app);
      const compactToggle = app.page.getByTestId("compact-toggle");
      await compactToggle.click();
      const compactSize = await waitForStableWindowContentSize(app);
      expect(compactSize).not.toEqual(initialSize);
      await compactToggle.hover();
      await expect(app.page.getByText("Show full HUD")).toBeVisible();
      await expect(app.page.getByTestId("mode-toggle")).toHaveCount(0);
    } finally {
      await closeHudApp(app);
    }
  });
});
