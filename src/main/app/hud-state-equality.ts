import type { HudState } from "@shared/types";

// Compare by key to avoid building a list of value pairs for every playback update.
const SCALAR_FIELDS = [
  "alwaysOnTop",
  "beatFlashToken",
  "beatInBar",
  "clipColor",
  "clipIndex",
  "clipName",
  "compactView",
  "connected",
  "counterText",
  "isDownbeat",
  "isLastBar",
  "isPlaying",
  "lastBarSource",
  "mode",
  "sceneColor",
  "sceneName",
  "trackColor",
  "trackIndex",
  "trackLocked",
  "trackName",
] as const;

/**
 * @param left - Most recent accepted state.
 * @param right - Incoming validated state.
 * @returns Whether the two snapshots match.
 */
export function areHudStatesEqual(left: HudState, right: HudState): boolean {
  return (
    left.counterParts.bar === right.counterParts.bar &&
    left.counterParts.beat === right.counterParts.beat &&
    left.counterParts.sixteenth === right.counterParts.sixteenth &&
    SCALAR_FIELDS.every((field) => left[field] === right[field])
  );
}
