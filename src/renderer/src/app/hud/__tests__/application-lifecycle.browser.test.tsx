import type { HudState } from "@shared/types";

import {
  installHudApiMock,
  makeHudState,
} from "@renderer/app/hud/__tests__/application-browser-support";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { HudApp } from "..";

it("unsubscribes on unmount and ignores a late HUD update", async () => {
  // arrange
  const { api, emit, unsubscribe } = installHudApiMock();
  const view = await render(<HudApp />);
  const counter = page.getByTestId("counter-text");
  await expect.element(counter).toHaveTextContent("1:1:1");
  expect(unsubscribe).not.toHaveBeenCalled();

  // act
  await view.unmount();
  emit(makeHudState({ counterText: "9:9:9" }));

  // assert
  expect(api.onHudState).toHaveBeenCalledTimes(1);
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  await expect.element(counter).not.toBeInTheDocument();
});

it("ignores the initial snapshot if it resolves after unmount", async () => {
  // arrange
  const { api, unsubscribe } = installHudApiMock();
  let resolveInitial!: (state: HudState) => void;
  const pending = new Promise<HudState>((resolve) => {
    resolveInitial = resolve;
  });
  api.getInitialState.mockReturnValueOnce(pending);

  // act
  const view = await render(<HudApp />);
  expect(api.getInitialState).toHaveBeenCalledTimes(1);
  await view.unmount();
  resolveInitial(makeHudState({ counterText: "8:8:8" }));
  await pending;

  // assert
  await expect.element(page.getByTestId("hud-root")).not.toBeInTheDocument();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});

it("ignores the initial state fallback if loading fails after unmount", async () => {
  // arrange
  const { api, unsubscribe } = installHudApiMock();
  let rejectInitial!: (error: Error) => void;
  const pending = new Promise<HudState>((_, reject) => {
    rejectInitial = reject;
  });
  api.getInitialState.mockReturnValueOnce(pending);

  // act
  const view = await render(<HudApp />);
  expect(api.getInitialState).toHaveBeenCalledTimes(1);
  await view.unmount();
  rejectInitial(new Error("boom"));
  await Promise.resolve();

  // assert
  await expect.element(page.getByTestId("hud-root")).not.toBeInTheDocument();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});
