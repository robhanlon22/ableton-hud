import { expect } from "@playwright/test";

import type { FakeAbletonLiveServer } from "../fake-ableton-live/server";

import { test } from "./fixtures";
import {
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

/**
 * Changes all three labels from their initial values in the Live snapshot.
 * @param app - Running Electron app handles.
 * @param fakeServer - Source of transport updates.
 * @param state - Transport state to show in the screenshot.
 */
async function renderTransport(
  app: RunningHudApp,
  fakeServer: FakeAbletonLiveServer,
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

test.describe("HUD screenshot smoke states", () => {
  for (const state of ["Playing", "Stopped"] as const) {
    test(`renders ${state.toLowerCase()} state`, async ({
      app,
      fakeServer,
    }) => {
      // arrange
      await waitForHudBootstrap(app);
      // act
      await renderTransport(app, fakeServer, state);
      // assert
      await expect(app.page.getByTestId("counter-text")).not.toHaveText(
        "0:0:0",
      );
    });
  }

  test("renders disconnected state", async ({ app, fakeServer }) => {
    // arrange
    await waitForHudBootstrap(app);
    await renderTransport(app, fakeServer, "Playing");
    // act
    fakeServer.crashConnections();
    // assert
    const disconnected = app.page.getByLabel("Disconnected", { exact: true });
    const badge = app.page.getByTestId("status-badge");
    await expect(disconnected).toBeVisible();
    await expect(badge).toContainText("Disconnected");
    await expect(app.page.getByTestId("track-pill")).toContainText("-");
    await expect(app.page.getByTestId("scene-pill")).toContainText("-");
    await expect(app.page.getByTestId("clip-pill")).toContainText("-");
    await fakeServer.stop();
    await app.page.waitForTimeout(DISCONNECTED_SNAPSHOT_HOLD_MS);
    await expect(disconnected).toBeVisible();
    await expect(badge).toContainText("Disconnected");
    await expect(app.page.getByTestId("counter-text")).toHaveText("0:0:0");
  });

  test("renders remaining mode state", async ({ app, fakeServer }) => {
    // arrange
    await waitForHudBootstrap(app);
    await renderTransport(app, fakeServer, "Playing");
    const modeToggle = app.page.getByTestId("mode-toggle");
    // act
    await modeToggle.click();
    // assert
    await expect(modeToggle).toHaveText("Remaining");
  });

  test("renders compact state", async ({ app, fakeServer }) => {
    // arrange
    await waitForHudBootstrap(app);
    await renderTransport(app, fakeServer, "Playing");
    const initialSize = await waitForStableWindowContentSize(app);
    const compactToggle = app.page.getByTestId("compact-toggle");
    // act
    await compactToggle.click();
    // assert
    expect(await waitForStableWindowContentSize(app)).not.toEqual(initialSize);
    await compactToggle.hover();
    await expect(app.page.getByText("Show full HUD")).toBeVisible();
    await expect(app.page.getByTestId("mode-toggle")).toHaveCount(0);
  });
});
