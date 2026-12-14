import { HudModeSchema } from "@shared/ipc";
import { app } from "electron";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const BoundsSchema = z.object({
  height: z.number().int().positive(),
  width: z.number().int().positive(),
  x: z.number().int(),
  y: z.number().int(),
});

const PrefsSchema = z.object({
  alwaysOnTop: z.boolean().default(true),
  compactMode: z.boolean().default(false),
  mode: HudModeSchema.default("elapsed"),
  trackLocked: z.boolean().default(false),
  windowBounds: BoundsSchema.optional(),
});

/** The saved HUD settings, including the expanded window's content bounds. */
export type HudPreferences = z.infer<typeof PrefsSchema>;

const JSON_INDENT_SPACES = 2;

/**
 * Persists HUD window and mode preferences in the Electron user-data directory.
 */
export class PrefStore {
  private readonly path: string;

  /**
   * Creates a preference store scoped to the current app or E2E profile directory.
   */
  constructor() {
    const endToEndUserDataPath = process.env.ABLETON_HUD_E2E_USER_DATA;
    const basePath = endToEndUserDataPath ?? app.getPath("userData");
    this.path = path.join(basePath, "hud-preferences.json");
  }

  /**
   * Loads persisted HUD preferences or falls back to the default preference set.
   * @returns Persisted HUD preferences when available, otherwise the defaults.
   */
  async load(): Promise<HudPreferences> {
    try {
      const raw = await readFile(this.path, "utf8");
      return PrefsSchema.parse(JSON.parse(raw));
    } catch {
      return PrefsSchema.parse({});
    }
  }

  /**
   * Saves the next HUD preferences payload to disk.
   * @param nextPrefs - The preference state to persist.
   */
  async save(nextPrefs: HudPreferences): Promise<void> {
    await mkdir(path.dirname(this.path), { recursive: true });
    await writeFile(
      this.path,
      `${JSON.stringify(nextPrefs, undefined, JSON_INDENT_SPACES)}\n`,
      "utf8",
    );
  }
}
