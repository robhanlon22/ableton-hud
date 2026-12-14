import { installHudApiMock } from "@renderer/app/hud/__tests__/application-browser-support";
import { expect, it, vi } from "vitest";

import { getHudApi } from "../api";

it("returns the preload bridge from the global runtime", () => {
  // arrange
  const { api } = installHudApiMock();

  // act
  const resolvedHudApi = getHudApi();

  // assert
  expect(resolvedHudApi).toBe(api);
});

it.each([
  ["missing", undefined],
  ["not an object", "invalid-hud-api"],
  ["incomplete", { getInitialState: vi.fn() }],
])("rejects a preload bridge that is %s", (_, bridge) => {
  // arrange
  const message = "hudApi is unavailable in the renderer context.";

  // act
  if (bridge !== undefined) {
    vi.stubGlobal("hudApi", bridge);
  }

  // assert
  expect(getHudApi).toThrow(message);
});
