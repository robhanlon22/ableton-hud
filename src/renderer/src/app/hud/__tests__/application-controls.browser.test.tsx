import {
  installHudApiMock,
  makeHudState,
} from "@renderer/app/hud/__tests__/application-browser-support";
import { expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { HudApp } from "..";

const compactPanel = DOMRect.fromRect({ height: 20, width: 200 });

it("hydrates from hudApi and forwards toggle commands", async () => {
  // arrange
  const { api } = installHudApiMock(
    makeHudState({
      alwaysOnTop: false,
      counterText: "3:2:1",
      mode: "remaining",
    }),
  );

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("3:2:1");
  await page.getByTestId("mode-toggle").click();
  await page.getByTestId("topmost-toggle").click();
  await page.getByTestId("track-lock-toggle").click();

  // assert
  await expect
    .element(page.getByTestId("mode-toggle"))
    .toHaveTextContent("Remaining");
  expect(api.setMode).toHaveBeenCalledExactlyOnceWith("elapsed");
  expect(api.toggleTrackLock).toHaveBeenCalledTimes(1);
  expect(api.toggleTopmost).toHaveBeenCalledTimes(1);
});

it("toggles mode from elapsed to remaining", async () => {
  // arrange
  const { api } = installHudApiMock(makeHudState({ mode: "elapsed" }));

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("mode-toggle"))
    .toHaveTextContent("Elapsed");
  await page.getByTestId("mode-toggle").click();

  // assert
  expect(api.setMode).toHaveBeenCalledExactlyOnceWith("remaining");
});

it("toggles compact view and forwards window resize requests", async () => {
  // arrange
  const { api } = installHudApiMock(makeHudState({ counterText: "6:6:6" }));

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("6:6:6");
  await page.getByTestId("compact-toggle").click();
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
      }),
    );
  });
  await expect.element(page.getByTestId("mode-toggle")).not.toBeInTheDocument();
  await page.getByTestId("compact-toggle").click();

  // assert
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith({ enabled: false });
  });
  await expect
    .element(page.getByTestId("mode-toggle"))
    .toHaveTextContent("Elapsed");
});

it("keeps the requested layout when a playback update carries the previous window mode", async () => {
  // arrange
  const { api, emit } = installHudApiMock();
  await render(<HudApp />);
  const toggle = page.getByTestId("compact-toggle");
  const counter = page.getByTestId("counter-text");
  await expect.element(counter).toHaveTextContent("1:1:1");

  // act
  await toggle.click();
  emit(makeHudState({ compactView: false, counterText: "1:1:2" }));

  // assert
  await expect.element(counter).toHaveTextContent("1:1:2");
  await expect.element(toggle).toHaveAttribute("aria-label", "Show full HUD");
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true }),
    );
  });
});

it("follows window state again after main confirms the requested layout", async () => {
  // arrange
  const { emit } = installHudApiMock(makeHudState({ compactView: true }));
  await render(<HudApp />);
  const toggle = page.getByTestId("compact-toggle");
  const counter = page.getByTestId("counter-text");
  await expect.element(toggle).toHaveAttribute("aria-label", "Show full HUD");

  // act
  await toggle.click();
  emit(makeHudState({ compactView: true, counterText: "2:1:1" }));
  await expect.element(counter).toHaveTextContent("2:1:1");
  await expect
    .element(toggle)
    .toHaveAttribute("aria-label", "Switch to compact view");
  emit(makeHudState({ compactView: false, counterText: "2:1:2" }));
  await expect.element(counter).toHaveTextContent("2:1:2");
  emit(makeHudState({ compactView: true, counterText: "2:1:3" }));

  // assert
  await expect.element(counter).toHaveTextContent("2:1:3");
  await expect.element(toggle).toHaveAttribute("aria-label", "Show full HUD");
});

it("restores full view when compact resize request fails", async () => {
  // arrange
  const { api } = installHudApiMock(makeHudState({ counterText: "6:6:6" }));
  api.setCompactView.mockRejectedValueOnce(new Error("failed"));

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("6:6:6");
  await page.getByTestId("compact-toggle").click();

  // assert
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true }),
    );
  });
  await expect
    .element(page.getByTestId("mode-toggle"))
    .toHaveTextContent("Elapsed");
});

it("uses minimal compact dimensions when panel ref reports zero size", async () => {
  // arrange
  const { api } = installHudApiMock(makeHudState({ counterText: "6:6:6" }));
  vi.spyOn(HTMLDivElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(),
  );

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("6:6:6");
  await page.getByTestId("compact-toggle").click();

  // assert
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith({
      enabled: true,
      height: 4,
      width: 320,
    });
  });
});

it("does not resend compact resize for same-width compact counter updates", async () => {
  // arrange
  const { api, emit } = installHudApiMock(
    makeHudState({ counterText: "6:6:6" }),
  );
  const measure = vi
    .spyOn(HTMLDivElement.prototype, "getBoundingClientRect")
    .mockReturnValue(compactPanel);

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("6:6:6");
  await page.getByTestId("compact-toggle").click();
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith({
      enabled: true,
      height: 24,
      width: 320,
    });
  });
  const panel = page.getByTestId("counter-panel").element();
  measure.mockClear();
  api.setCompactView.mockClear();
  emit(makeHudState({ compactView: true, counterText: "7:7:7" }));
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("7:7:7");
  await vi.waitFor(() => {
    expect(measure.mock.contexts).toContain(panel);
  });

  // assert
  expect(api.setCompactView).not.toHaveBeenCalled();
});

it("resends compact resize when compact counter text changes the computed width", async () => {
  // arrange
  const { api, emit } = installHudApiMock(
    makeHudState({ counterText: "6:6:6" }),
  );
  vi.spyOn(HTMLDivElement.prototype, "getBoundingClientRect").mockReturnValue(
    compactPanel,
  );

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("6:6:6");
  await page.getByTestId("compact-toggle").click();
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith({
      enabled: true,
      height: 24,
      width: 320,
    });
  });
  api.setCompactView.mockClear();
  emit(makeHudState({ compactView: true, counterText: "12:3:4" }));

  // assert
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledExactlyOnceWith({
      enabled: true,
      height: 24,
      width: 364,
    });
  });
});

it("falls back to default hud state when initial load fails", async () => {
  // arrange
  const { api } = installHudApiMock();
  api.getInitialState.mockRejectedValueOnce(new Error("boom"));

  // act
  await render(<HudApp />);

  // assert
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("0:0:0");
  await expect
    .element(page.getByTestId("mode-toggle"))
    .toHaveTextContent("Elapsed");
  await expect.element(page.getByTestId("topmost-toggle")).toBeInTheDocument();
});
