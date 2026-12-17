import { test as base } from "@playwright/test";

import { FakeAbletonLiveServer } from "../fake-ableton-live/server";
import {
  DEFAULT_SNAPSHOT,
  type FakeLiveSnapshot,
} from "../fake-ableton-live/support";
import { closeHudApp, launchHudApp, type RunningHudApp } from "./harness";

/** Tests that control shutdown or relaunch can request just the server. */
interface HudFixtures {
  /** The server copies this state on startup and reconnect. */
  initialSnapshot: FakeLiveSnapshot;
  /** A new Live session on a free loopback port. */
  fakeServer: FakeAbletonLiveServer;
  /** Closed before its server so screenshots capture the final test state. */
  app: RunningHudApp;
}

export const test = base.extend<HudFixtures>({
  initialSnapshot: DEFAULT_SNAPSHOT,
  /**
   * @param fixtures - Test dependencies.
   * @param fixtures.initialSnapshot - Starting Live set.
   * @param run - Run the test and close any apps using this server.
   */
  fakeServer: async ({ initialSnapshot }, run) => {
    const server = await FakeAbletonLiveServer.start(initialSnapshot);
    try {
      await run(server);
    } finally {
      await server.stop();
    }
  },
  /**
   * @param fixtures - Test dependencies.
   * @param fixtures.fakeServer - A running Live server.
   * @param run - Run the test with a fresh Electron profile.
   */
  app: async ({ fakeServer }, run) => {
    const app = await launchHudApp({ livePort: fakeServer.port });
    try {
      await run(app);
    } finally {
      await closeHudApp(app);
    }
  },
});
