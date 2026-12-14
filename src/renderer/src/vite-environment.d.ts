/// <reference types="vite/client" />

import type { HudApi } from "@preload/hud-api";

declare global {
  /** Electron adds the bridge before the renderer loads. */
  interface Window {
    /** Renderer access to validated HUD state and window controls. */
    hudApi: HudApi;
  }
}
