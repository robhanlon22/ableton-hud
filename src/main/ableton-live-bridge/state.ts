import type {
  ClipTimingMeta,
  HudMode,
  HudState,
  TimingGrid,
} from "@shared/types";

import {
  computeBeatInBar,
  computeIsLastBar,
  createTimingGrid,
  EPSILON,
  formatCounterParts,
  hasValidLoopSpan,
  toElapsedCounterParts,
  toRemainingCounterParts,
} from "@main/counter";

import type { BridgeClipReference } from "./types";

/**
 * Immutable bridge fields needed to derive the current HUD state.
 */
export interface BridgeStateSnapshot {
  /**
   * Currently active clip reference, when one is selected and playing.
   */
  activeClip: BridgeClipReference | undefined;
  /**
   * Zero-based whole beat in the song.
   */
  beatCounter: number;
  /**
   * Monotonic token used to trigger beat-flash animations.
   */
  beatFlashToken: number;
  /**
   * Active clip color currently shown in the HUD.
   */
  clipColor: number | undefined;
  /**
   * Loop and length metadata for the active clip.
   */
  clipMeta: ClipTimingMeta;
  /**
   * Active clip name currently shown in the HUD.
   */
  clipName: string | undefined;
  /**
   * Whether the bridge is connected to Ableton Live.
   */
  connected: boolean;
  /**
   * Current playback position reported by Live in beats.
   */
  currentPosition: number | undefined;
  /**
   * Whether Live is currently playing.
   */
  isPlaying: boolean;
  /**
   * Playback position at clip launch time, when known.
   */
  launchPosition: number | undefined;
  /**
   * Number of detected loop wraps since the clip started.
   */
  loopWrapCount: number;
  /**
   * Counter mode currently selected for the HUD.
   */
  mode: HudMode;
  /**
   * Active scene color currently shown in the HUD.
   */
  sceneColor: number | undefined;
  /**
   * Active scene name currently shown in the HUD.
   */
  sceneName: string | undefined;
  /**
   * Currently selected track index, when one is available.
   */
  selectedTrack: number | undefined;
  /**
   * Live time-signature denominator.
   */
  signatureDenominator: number;
  /**
   * Live time-signature numerator.
   */
  signatureNumerator: number;
  /**
   * Selected-track color currently shown in the HUD.
   */
  trackColor: number | undefined;
  /**
   * Whether track selection is pinned instead of following Live.
   */
  trackLocked: boolean;
  /**
   * Selected-track name currently shown in the HUD.
   */
  trackName: string | undefined;
}

/**
 * Counter rendering state derived from the bridge snapshot.
 */
type CounterState = Pick<
  HudState,
  "counterParts" | "isLastBar" | "lastBarSource"
>;

/**
 * Builds the current HUD state snapshot from bridge runtime state.
 * @param snapshot - The current bridge runtime snapshot.
 * @returns The rendered HUD state.
 */
export function buildHudState(snapshot: BridgeStateSnapshot): HudState {
  const sceneColor =
    snapshot.sceneColor === 0 ? undefined : snapshot.sceneColor;
  const timingGrid = createTimingGrid(
    snapshot.signatureNumerator,
    snapshot.signatureDenominator,
  );
  const beatInBar = computeBeatInBar(
    snapshot.beatCounter,
    timingGrid.beatsPerBar,
  );
  const isDownbeat = beatInBar === 1;
  const counterState = resolveCounterState(snapshot, timingGrid);

  return {
    alwaysOnTop: false,
    beatFlashToken: snapshot.beatFlashToken,
    beatInBar,
    clipColor: snapshot.clipColor,
    clipIndex: snapshot.activeClip?.clip,
    clipName: snapshot.clipName,
    compactView: false,
    connected: snapshot.connected,
    counterParts: counterState.counterParts,
    counterText: formatCounterParts(counterState.counterParts),
    isDownbeat,
    isLastBar: counterState.isLastBar,
    isPlaying: snapshot.isPlaying,
    lastBarSource: counterState.lastBarSource,
    mode: snapshot.mode,
    sceneColor,
    sceneName: snapshot.sceneName,
    trackColor: snapshot.trackColor,
    trackIndex: snapshot.activeClip?.track ?? snapshot.selectedTrack,
    trackLocked: snapshot.trackLocked,
    trackName: snapshot.trackName,
  };
}

/**
 * Computes counter display state for the currently active clip.
 * @param snapshot - The current bridge runtime snapshot.
 * @param timingGrid - The effective timing grid for the current signature.
 * @returns The derived counter state.
 */
function resolveCounterState(
  snapshot: BridgeStateSnapshot,
  timingGrid: TimingGrid,
): CounterState {
  if (
    snapshot.activeClip === undefined ||
    snapshot.currentPosition === undefined
  ) {
    return {
      counterParts: { bar: 0, beat: 0, sixteenth: 0 },
      isLastBar: false,
      lastBarSource: undefined,
    };
  }

  const { clipMeta, currentPosition } = snapshot;
  const launchPosition = snapshot.launchPosition ?? currentPosition;
  const looping = hasValidLoopSpan(clipMeta);
  const startPosition = looping
    ? resolveLoopStart(snapshot, currentPosition, launchPosition)
    : launchPosition;
  const endPosition = looping ? clipMeta.loopEnd : clipMeta.length;
  const remaining = Math.max(endPosition - currentPosition, 0);

  return {
    counterParts:
      snapshot.mode === "elapsed"
        ? toElapsedCounterParts(
            Math.max(currentPosition - startPosition, 0),
            timingGrid,
          )
        : toRemainingCounterParts(remaining, timingGrid),
    isLastBar: computeIsLastBar(remaining, timingGrid.beatsPerBar),
    lastBarSource: looping ? "loop_end" : "clip_end",
  };
}

/**
 * Counts from launch during the intro and from loop start after entering the loop.
 * @param snapshot - The current bridge runtime snapshot.
 * @param currentPosition - The current playback position in beats.
 * @param launchPosition - The clip launch position.
 * @returns The position where elapsed counting starts.
 */
function resolveLoopStart(
  snapshot: BridgeStateSnapshot,
  currentPosition: number,
  launchPosition: number,
): number {
  const { loopStart } = snapshot.clipMeta;
  const hasLoopIntro = launchPosition < loopStart - EPSILON;
  const inLoopSection =
    snapshot.loopWrapCount > 0 || currentPosition >= loopStart - EPSILON;
  return hasLoopIntro && !inLoopSection ? launchPosition : loopStart;
}
