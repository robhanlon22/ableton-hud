import { setImmediate } from "node:timers/promises";

import type { IndexMainRuntime } from "./runtime";

const originalProcessPlatformDescriptor = Object.getOwnPropertyDescriptor(
  process,
  "platform",
);

/**
 * Run the real entrypoint. The Electron and preference mocks resolve within
 * this turn, so startup finishes before the next event loop iteration.
 */
export async function bootIndexMainModule(): Promise<void> {
  await import("@main/index");
  await setImmediate();
}

/**
 * Look up the handler that Electron would invoke for this request.
 * @param runtime - This test's Electron mocks.
 * @param channel - The HUD channel name.
 * @returns The registered IPC handler.
 */
export function resolveIpcHandler(
  runtime: IndexMainRuntime,
  channel: string,
): (...arguments_: unknown[]) => unknown {
  const handler = runtime.ipcHandlers.get(channel);
  if (handler === undefined) {
    throw new Error(`Expected an IPC handler for channel: ${channel}`);
  }
  return handler;
}

/** Restore the original platform after testing platform-specific behavior. */
export function restoreProcessPlatform(): void {
  if (originalProcessPlatformDescriptor !== undefined) {
    Object.defineProperty(
      process,
      "platform",
      originalProcessPlatformDescriptor,
    );
  }
}

/**
 * Override the OS exposed to Electron main.
 * @param platform - The platform to simulate.
 */
export function setProcessPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", {
    configurable: true,
    value: platform,
  });
}
