import {
  makeHudSurfaceProperties,
  makeNamedHudState,
} from "@renderer/app/hud/__tests__/surface-browser-support";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";

import { HudSurface } from "../surface";

it("applies flash panel classes for downbeat and last-bar combinations", async () => {
  // arrange
  const initial = makeNamedHudState({ isDownbeat: true, isLastBar: true });
  const properties = makeHudSurfaceProperties(initial, { isFlashActive: true });

  // act
  const view = await render(<HudSurface {...properties} />);
  const panel = page.getByTestId("counter-panel");

  // assert
  await expect.element(panel).toHaveClass("border-[#83545a]");
  for (const { isDownbeat, isLastBar, border } of [
    { isDownbeat: false, isLastBar: true, border: "border-[#7a4f54]" },
    { isDownbeat: true, isLastBar: false, border: "border-[#546a4b]" },
    { isDownbeat: false, isLastBar: false, border: "border-[#4a5a45]" },
  ]) {
    const state = { ...initial, isDownbeat, isLastBar };
    await view.rerender(<HudSurface {...properties} state={state} />);
    await expect.element(panel).toHaveClass(border);
  }
});

it("uses compact flash styling without border classes", async () => {
  // arrange
  const properties = makeHudSurfaceProperties(
    makeNamedHudState({ isLastBar: true }),
    {
      isCompactView: true,
      isFlashActive: true,
    },
  );

  // act
  await render(<HudSurface {...properties} />);

  // assert
  await expect
    .element(page.getByTestId("counter-panel"))
    .toHaveClass("bg-[#32252a]");
  await expect
    .element(page.getByTestId("counter-panel"))
    .not.toHaveClass("border-[#7a4f54]");
});
