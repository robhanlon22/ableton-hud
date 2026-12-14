import type { HudApi } from "@preload/hud-api";

/**
 * Returns the preload-provided HUD bridge from the global runtime.
 * @returns The typed renderer bridge API.
 */
export function getHudApi(): HudApi {
  const { hudApi } = globalThis.window;

  if (!isHudApi(hudApi)) {
    throw new Error("hudApi is unavailable in the renderer context.");
  }

  return hudApi;
}

/**
 * Checks whether an unknown runtime value matches the HUD bridge contract.
 * @param candidate - Runtime value read from the global object.
 * @returns Whether the candidate exposes the preload HUD API shape.
 */
function isHudApi(candidate: unknown): candidate is HudApi {
  return (
    candidate !== null &&
    typeof candidate === "object" &&
    "getInitialState" in candidate &&
    "onHudState" in candidate &&
    "setCompactView" in candidate &&
    "setMode" in candidate &&
    "toggleTopmost" in candidate &&
    "toggleTrackLock" in candidate
  );
}
