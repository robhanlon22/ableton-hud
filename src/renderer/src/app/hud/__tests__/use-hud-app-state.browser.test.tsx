import {
  installHudApiMock,
  makeHudState,
} from "@renderer/app/hud/__tests__/application-browser-support";
import { expect, it, vi } from "vitest";
import { renderHook } from "vitest-browser-react";

import { useHudAppState } from "../use-hud-app-state";

it("uses the fallback compact height when no panel element is attached", async () => {
  // arrange
  const { api } = installHudApiMock(makeHudState({ compactView: true }));

  // act
  await renderHook(useHudAppState);

  // assert
  await vi.waitFor(() => {
    expect(api.setCompactView).toHaveBeenCalledWith({
      enabled: true,
      height: 5,
      width: 320,
    });
  });
});
