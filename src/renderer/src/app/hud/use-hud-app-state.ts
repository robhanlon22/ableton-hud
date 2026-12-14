import type { HudApi } from "@preload/hud-api";
import type { HudSurfaceProperties } from "@renderer/app/hud/surface";
import type { HudMode, HudState } from "@shared/types";
import type { Dispatch, RefObject, SetStateAction } from "react";

import { createDefaultHudState } from "@shared/ipc";
import { useEffect, useRef, useState } from "react";

import { getHudApi } from "./api";
import { flashDuration } from "./timing";

const COMPACT_FALLBACK_HEIGHT = 1;
const COMPACT_HEIGHT_PADDING = 4;
const COMPACT_MAX_WIDTH = 370;
const COMPACT_MIN_WIDTH = 320;
const COUNTER_CHARACTER_WIDTH = 52;

/** React clears the panel ref when it unmounts. */
// eslint-disable-next-line unicorn/no-null -- React assigns null to detached DOM refs.
type CompactPanelReference = RefObject<HTMLDivElement | null>;

/**
 * Stores the last compact window size sent to the main process.
 */
interface CompactSize {
  /** Compact content height in pixels. */
  height: number;
  /** Compact content width in pixels. */
  width: number;
}

/**
 * Builds the renderer-side HUD state model and toggle handlers.
 * @returns The current HUD state and UI callbacks.
 */
export const useHudAppState = (): HudSurfaceProperties => {
  // eslint-disable-next-line unicorn/name-replacements -- React ref identifiers should end in `Ref`.
  const compactPanelElementRef = useRef<HTMLDivElement>(null);
  const [hudState, setHudState] = useState<HudState>(() =>
    createDefaultHudState(),
  );
  const [requestedCompactView, setRequestedCompactView] = useState<boolean>();
  const isCompactView = requestedCompactView ?? hudState.compactView;
  const isFlashActive = useBeatFlash(hudState);

  useCompactResize(
    compactPanelElementRef,
    hudState.counterText,
    isCompactView,
    setRequestedCompactView,
  );
  useHudStateSubscription(setHudState, setRequestedCompactView);

  /**
   * Toggles compact mode and requests the matching window resize.
   */
  const onToggleCompactView = (): void => {
    if (isCompactView) {
      setRequestedCompactView(false);
      void getHudApi().setCompactView({ enabled: false });
      return;
    }

    setRequestedCompactView(true);
  };

  /**
   * Switches the counter between elapsed and remaining time modes.
   */
  const onToggleMode = (): void => {
    const nextMode: HudMode =
      hudState.mode === "elapsed" ? "remaining" : "elapsed";
    void getHudApi().setMode(nextMode);
  };

  return {
    compactPanelRef: compactPanelElementRef,
    isCompactView,
    isFlashActive,
    onToggleCompactView,
    onToggleMode,
    onToggleTopmost: toggleTopmost,
    onToggleTrackLock: toggleTrackLock,
    state: hudState,
  };
};

/**
 * Loads the initial HUD state from the preload API with a local fallback.
 * @param hudApi - The validated preload API surface.
 * @returns The initial HUD state snapshot for the renderer.
 */
const loadInitialHudState = async (hudApi: HudApi): Promise<HudState> => {
  try {
    return await hudApi.getInitialState();
  } catch {
    return createDefaultHudState();
  }
};

/**
 * Resolves the compact panel height from the measured element bounds.
 * @param panelElement - The compact panel element, if currently mounted.
 * @returns The compact panel height to send to the main process.
 */
const resolveCompactHeight = (
  panelElement: CompactPanelReference["current"],
): number => {
  const panelRect = panelElement?.getBoundingClientRect();
  return Math.max(
    COMPACT_FALLBACK_HEIGHT,
    Math.ceil(
      (panelRect?.height ?? COMPACT_FALLBACK_HEIGHT) + COMPACT_HEIGHT_PADDING,
    ),
  );
};

/**
 * Resolves the compact panel width from the counter text length.
 * @param counterText - The visible counter text.
 * @returns The compact panel width to send to the main process.
 */
const resolveCompactWidth = (counterText: string): number => {
  return Math.min(
    COMPACT_MAX_WIDTH,
    Math.max(
      COMPACT_MIN_WIDTH,
      (counterText.length + 1) * COUNTER_CHARACTER_WIDTH,
    ),
  );
};

/**
 * Forwards the topmost toggle request to the preload API.
 */
const toggleTopmost = (): void => {
  void getHudApi().toggleTopmost();
};

/**
 * Forwards the track-lock toggle request to the preload API.
 */
const toggleTrackLock = (): void => {
  void getHudApi().toggleTrackLock();
};

/**
 * Flashes once per beat, even when Live sends several updates within a beat.
 * @param state - Snapshot containing the beat token and musical position.
 * @returns Whether the counter should show a beat flash.
 */
function useBeatFlash(state: HudState): boolean {
  const { beatFlashToken, isDownbeat, isLastBar } = state;
  const [isFlashActive, setIsFlashActive] = useState(false);
  // eslint-disable-next-line unicorn/name-replacements -- React ref identifiers must end in `Ref`.
  const lastFlashTokenRef = useRef(-1);

  useEffect(() => {
    if (beatFlashToken === lastFlashTokenRef.current) {
      return;
    }

    lastFlashTokenRef.current = beatFlashToken;
    setIsFlashActive(true);
    const timer = globalThis.setTimeout(() => {
      setIsFlashActive(false);
    }, flashDuration({ isDownbeat, isLastBar }));

    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [beatFlashToken, isDownbeat, isLastBar]);

  return isFlashActive;
}

/**
 * Measures the compact counter after layout and sends changed sizes to main.
 * @param panel - The counter panel to measure.
 * @param counterText - Displayed text that determines the window width.
 * @param isCompactView - Whether to resize the window.
 * @param setRequestedCompactView - Restores full view if the resize fails.
 */
function useCompactResize(
  panel: CompactPanelReference,
  counterText: string,
  isCompactView: boolean,
  setRequestedCompactView: (enabled: boolean) => void,
): void {
  // eslint-disable-next-line unicorn/name-replacements -- React ref identifiers must end in `Ref`.
  const lastSizeRef = useRef<CompactSize | undefined>(undefined);

  useEffect(() => {
    if (!isCompactView) {
      lastSizeRef.current = undefined;
      return;
    }

    const frameId = globalThis.requestAnimationFrame(() => {
      const height = resolveCompactHeight(panel.current);
      const width = resolveCompactWidth(counterText);
      const previous = lastSizeRef.current;
      if (height === previous?.height && width === previous.width) {
        return;
      }

      lastSizeRef.current = { height, width };
      void getHudApi()
        .setCompactView({ enabled: true, height, width })
        .catch(() => {
          lastSizeRef.current = undefined;
          setRequestedCompactView(false);
        });
    });

    return () => {
      globalThis.cancelAnimationFrame(frameId);
    };
  }, [panel, counterText, isCompactView, setRequestedCompactView]);
}

/**
 * Subscribes the renderer to HUD state pushes from the preload API.
 * @param setHudState - React state setter for the HUD snapshot.
 * @param setRequestedCompactView - Records the requested layout until the main process confirms it.
 */
const useHudStateSubscription = (
  setHudState: (nextState: HudState) => void,
  setRequestedCompactView: Dispatch<SetStateAction<boolean | undefined>>,
): void => {
  useEffect(() => {
    const hudApi = getHudApi();
    let isMounted = true;

    /**
     * Applies pushed HUD state only while the subscription is mounted.
     * @param nextState - The next HUD state snapshot from preload.
     */
    const updateState = (nextState: HudState): void => {
      if (!isMounted) {
        return;
      }

      // Playback can push the previous layout while the renderer measures the
      // panel. Keep the local request until main reports the matching mode.
      setRequestedCompactView((requested) =>
        requested === nextState.compactView ? undefined : requested,
      );
      setHudState(nextState);
    };

    void loadInitialHudState(hudApi).then(updateState);
    const unsubscribe = hudApi.onHudState(updateState);

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [setHudState, setRequestedCompactView]);
};
