import {
  installHudApiMock,
  makeHudState,
} from "@renderer/app/hud/__tests__/application-browser-support";
import { createDefaultHudState } from "@shared/ipc";
import { afterEach, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { HudApp } from "..";

const REGULAR_BEAT_MS = 150;

afterEach(() => {
  vi.useRealTimers();
});

it("applies incoming state updates immediately", async () => {
  // arrange
  const { emit } = installHudApiMock();

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("1:1:1");
  emit(
    makeHudState({
      clipColor: 0xaa_bb_cc,
      clipIndex: 4,
      clipName: "Lead",
      counterText: "5:5:5",
      trackIndex: 1,
    }),
  );

  // assert
  await vi.waitFor(() => {
    expect(page.getByTestId("counter-text").element().textContent).toBe(
      "5:5:5",
    );
    expect(page.getByTestId("clip-pill").element().textContent).toBe("Lead");
  });
});

it("clears clip color immediately when incoming clip color is absent", async () => {
  // arrange
  const { emit } = installHudApiMock(
    makeHudState({ clipColor: 0x11_22_33, counterText: "2:2:2" }),
  );

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("2:2:2");
  await vi.waitFor(() => {
    expect(page.getByTestId("clip-pill").element().style.backgroundColor).toBe(
      "rgb(17, 34, 51)",
    );
  });
  emit({ ...createDefaultHudState(), connected: true, counterText: "2:2:3" });

  // assert
  await vi.waitFor(() => {
    expect(page.getByTestId("counter-text").element().textContent).toBe(
      "2:2:3",
    );
    expect(page.getByTestId("clip-pill").element().style.backgroundColor).toBe(
      "",
    );
  });
});

it("keeps the flash timeout active across same-token HUD updates", async () => {
  // arrange
  vi.useFakeTimers();
  const { emit } = installHudApiMock(
    makeHudState({
      beatFlashToken: 5,
      counterText: "4:1:1",
    }),
  );

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("4:1:1");
  const panel = page.getByTestId("counter-panel");
  await expect.element(panel).toHaveClass("border-[#4a5a45]");
  emit(
    makeHudState({
      beatFlashToken: 5,
      counterText: "4:1:2",
    }),
  );
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("4:1:2");
  await vi.advanceTimersByTimeAsync(REGULAR_BEAT_MS);

  // assert
  await expect.element(panel).not.toHaveClass("border-[#4a5a45]");
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("4:1:2");
});

it("retriggers flash when beatFlashToken changes", async () => {
  // arrange
  vi.useFakeTimers();
  const { emit } = installHudApiMock(
    makeHudState({
      beatFlashToken: 5,
      counterText: "4:1:1",
    }),
  );

  // act
  await render(<HudApp />);
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("4:1:1");
  await vi.advanceTimersByTimeAsync(REGULAR_BEAT_MS);
  const panel = page.getByTestId("counter-panel");
  await expect.element(panel).not.toHaveClass("border-[#4a5a45]");
  emit(
    makeHudState({
      beatFlashToken: 6,
      counterText: "4:1:2",
    }),
  );

  // assert
  await expect.element(panel).toHaveClass("border-[#4a5a45]");
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveTextContent("4:1:2");
});

it("transitions status and metadata through disconnect and reconnect updates", async () => {
  // arrange
  const { emit } = installHudApiMock(makeHudState({ counterText: "3:2:1" }));

  // act
  await render(<HudApp />);
  await vi.waitFor(() => {
    expect(page.getByLabelText("Playing").element()).toBeInstanceOf(
      HTMLElement,
    );
    expect(page.getByTestId("track-pill").element().textContent).toContain(
      "Track A",
    );
  });
  emit(createDefaultHudState());
  await vi.waitFor(() => {
    expect(page.getByLabelText("Disconnected").element()).toBeInstanceOf(
      HTMLElement,
    );
    expect(page.getByTestId("status-badge").element().textContent).toContain(
      "Disconnected",
    );
    expect(page.getByTestId("clip-pill").element().textContent).toBe("-");
    expect(page.getByTestId("track-pill").element().textContent).toBe("-");
    expect(page.getByTestId("scene-pill").element().textContent).toBe("-");
    expect(page.getByTestId("counter-text").element().textContent).toBe(
      "0:0:0",
    );
    expect(
      page.getByTestId("counter-text").element().getAttribute("class"),
    ).toContain("text-zinc-500");
  });
  emit(
    makeHudState({
      clipName: "Clip B",
      counterText: "9:1:2",
      sceneName: "Scene B",
      trackName: "Track B",
    }),
  );

  // assert
  await vi.waitFor(() => {
    expect(page.getByLabelText("Playing").element()).toBeInstanceOf(
      HTMLElement,
    );
    expect(page.getByTestId("track-pill").element().textContent).toContain(
      "Track B",
    );
    expect(page.getByTestId("scene-pill").element().textContent).toContain(
      "Scene B",
    );
    expect(page.getByTestId("clip-pill").element().textContent).toContain(
      "Clip B",
    );
    expect(page.getByTestId("counter-text").element().textContent).toBe(
      "9:1:2",
    );
  });
});
