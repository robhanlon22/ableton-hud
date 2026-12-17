import {
  makeHudSurfaceProperties,
  makeNamedHudState,
} from "@renderer/app/hud/__tests__/surface-browser-support";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { HudSurface } from "../surface";

it("renders status labels for disconnected and stopped states", async () => {
  // arrange
  const properties = makeHudSurfaceProperties(
    makeNamedHudState({ connected: false, isPlaying: false }),
  );

  // act
  const view = await render(<HudSurface {...properties} />);

  // assert
  await expect.element(page.getByLabelText("Disconnected")).toBeInTheDocument();
  await expect
    .element(page.getByTestId("status-badge"))
    .toHaveTextContent("Disconnected");
  await expect
    .element(page.getByTestId("counter-panel"))
    .toHaveClass("bg-[#171b22]");
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveClass("text-zinc-500");

  const stopped = makeNamedHudState({ isPlaying: false });
  await view.rerender(<HudSurface {...properties} state={stopped} />);
  await expect.element(page.getByLabelText("Stopped")).toBeInTheDocument();
});

it("uses muted counter styling for disconnected compact view", async () => {
  // arrange
  const properties = makeHudSurfaceProperties(
    makeNamedHudState({ connected: false, isPlaying: false }),
    { isCompactView: true },
  );

  // act
  await render(<HudSurface {...properties} />);

  // assert
  await expect
    .element(page.getByTestId("counter-panel"))
    .toHaveClass("bg-[#171b22]");
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveClass("text-zinc-500");
});

it("applies warning styling when in last bar", async () => {
  // arrange
  const properties = makeHudSurfaceProperties(
    makeNamedHudState({ isLastBar: true }),
    { isFlashActive: true },
  );

  // act
  await render(<HudSurface {...properties} />);

  // assert
  await expect
    .element(page.getByTestId("counter-text"))
    .toHaveClass("text-ableton-warning");
  await expect
    .element(page.getByLabelText("Playing"))
    .toHaveClass("text-ableton-warning");
});
