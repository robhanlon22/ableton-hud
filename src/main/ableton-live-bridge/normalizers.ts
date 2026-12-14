import { AbletonLive } from "ableton-live";

import type {
  LiveClient,
  LiveFactory,
  LiveFactoryOptions,
  NormalizedSelectedTrackPayload,
  NormalizedTrackReference,
  ObserverCleanup,
  PayloadNormalizers,
} from "./types";

import {
  DEFAULT_BRIDGE_PORT,
  MAX_PORT_NUMBER,
  MAX_RGB_COLOR,
  MIN_PORT_NUMBER,
} from "./types";

const TRACK_ID_PATTERN = /^\d+$/u;
const TRACK_PATH_PATTERN = /tracks\s+(\d+)/u;

/**
 * Parses a zero-based track index from a Live track path string.
 * @param path - Track path value such as `live_set tracks 2`.
 * @returns The track index, or `-1` when unavailable.
 */
export function parseTrackIndexFromPath(path: string | undefined): number {
  if (typeof path !== "string" || path.length === 0) {
    return -1;
  }

  const capturedIndex = TRACK_PATH_PATTERN.exec(path)?.[1];
  return capturedIndex === undefined ? -1 : Number.parseInt(capturedIndex, 10);
}

/**
 * Resolves the bridge TCP port from environment input.
 * @param value - Optional environment override.
 * @returns A valid TCP port, defaulting to `9001`.
 */
export function resolveLivePort(value: string | undefined): number {
  if (value === undefined) {
    return DEFAULT_BRIDGE_PORT;
  }

  const parsed = Number.parseInt(value, 10);
  return !Number.isInteger(parsed) ||
    parsed < MIN_PORT_NUMBER ||
    parsed > MAX_PORT_NUMBER
    ? DEFAULT_BRIDGE_PORT
    : parsed;
}

/**
 * Converts unknown input into a boolean flag.
 * @param value - The value to normalize.
 * @returns The normalized boolean representation.
 */
export function toBoolean(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value !== 0;
  }

  if (typeof value === "string") {
    const lowered = value.toLowerCase();
    return lowered === "true" || lowered === "1";
  }

  return false;
}

/**
 * Converts a color value into a normalized 24-bit RGB integer.
 * @param value - The color value to parse.
 * @returns The normalized RGB integer, or `undefined` when parsing fails.
 */
export function toColorValue(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? (Math.round(parsed) >>> 0) & MAX_RGB_COLOR
    : undefined;
}

/**
 * Converts unknown input into a finite number.
 * @param value - The value to parse.
 * @param fallback - The fallback when parsing fails.
 * @returns The parsed number or fallback.
 */
export function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Converts scene color values, treating `0` as "no color".
 * @param value - Raw scene color value from Live.
 * @returns The normalized RGB color, or `undefined` when the scene has no color.
 */
export function toSceneColorValue(value: unknown): number | undefined {
  const color = toColorValue(value);
  return color === undefined || color === 0 ? undefined : color;
}

/**
 * Converts unknown input to a string when supported.
 * @param value - The value to normalize.
 * @returns The string representation, or an empty string for unsupported values.
 */
export function toStringValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  return typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint" ||
    typeof value === "symbol"
    ? String(value)
    : "";
}

/**
 * Creates the default Live client from factory options.
 * @param options - Host and port configuration for the Live bridge.
 * @returns The constructed Live client.
 */
function createDefaultLiveClient(options: LiveFactoryOptions): LiveClient {
  return createLiveClient(options.host, options.port);
}

/**
 * Creates a typed Ableton Live client wrapper.
 * @param host - Connection host for the Live websocket bridge.
 * @param port - Connection port for the Live websocket bridge.
 * @returns The constructed Live client.
 */
function createLiveClient(host: string, port: number): LiveClient {
  const liveClient = new AbletonLive({ host, port });
  if (hasSongSurfaces(liveClient)) {
    return liveClient;
  }

  throw new TypeError("Ableton Live client did not expose song surfaces.");
}

/**
 * Verifies the runtime bridge exposes both surfaces before subscribing.
 * @param client - Client returned by the installed Live library.
 * @returns Whether the song and song view are present.
 */
function hasSongSurfaces(client: Partial<LiveClient>): boolean {
  return client.song !== undefined && client.songView !== undefined;
}

/**
 * Checks whether an unknown cleanup value matches the observer-cleanup contract.
 * @param cleanup - The candidate cleanup value.
 * @returns Whether the value is a callable observer cleanup.
 */
function isObserverCleanup(cleanup: unknown): cleanup is ObserverCleanup {
  return typeof cleanup === "function";
}

/**
 * Normalizes observer cleanup callbacks.
 * @param cleanup - The raw cleanup payload.
 * @returns The callable cleanup when present.
 */
function normalizeCleanup(cleanup: unknown): ObserverCleanup | undefined {
  return isObserverCleanup(cleanup) ? cleanup : undefined;
}

/**
 * Normalizes the selected-track payload emitted by Live.
 * @param payload - The raw selected-track payload.
 * @returns The normalized payload representation.
 */
function normalizeSelectedTrackPayload(
  payload: unknown,
): NormalizedSelectedTrackPayload {
  const directId = readTrackId(payload);
  if (directId !== undefined) {
    return {
      directId,
      path: undefined,
      rawPath: undefined,
    };
  }

  const record = toRecord(payload);
  const rawRecord = toRecord(record.raw);
  return {
    directId: undefined,
    path: readString(record.path),
    rawPath: readString(rawRecord.path),
  };
}

/**
 * Normalizes a Live track reference payload.
 * @param track - The raw track payload.
 * @returns The normalized track reference.
 */
function normalizeTrackReference(track: unknown): NormalizedTrackReference {
  const record = toRecord(track);
  const rawRecord = toRecord(record.raw);

  return {
    id: readTrackId(record.id),
    path: readString(record.path),
    rawId: readTrackId(rawRecord.id),
    rawPath: readString(rawRecord.path),
  };
}

/**
 * Reads a string value when present.
 * @param value - The value to inspect.
 * @returns The string, or `undefined` when unavailable.
 */
function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * Reads numeric Live IDs and the decimal strings used by ableton-live 12.4.
 * @param value - The ID supplied by the bridge.
 * @returns An exact integer ID, or `undefined` for invalid or imprecise input.
 */
function readTrackId(value: unknown): number | undefined {
  const parsed =
    typeof value === "string" && TRACK_ID_PATTERN.test(value)
      ? Number(value)
      : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed)
    ? parsed
    : undefined;
}

/**
 * Converts an unknown value into a record when possible.
 * @param value - The value to inspect.
 * @returns The normalized record.
 */
function toRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object") {
    return {};
  }

  const record: Record<string, unknown> = Object.fromEntries(
    Object.entries(value),
  );
  return record;
}

/**
 * Default Live client factory used by the bridge runtime.
 */
export const defaultLiveFactory: LiveFactory = {
  create: createDefaultLiveClient,
};

/**
 * Default payload-normalization helpers used by the bridge runtime.
 */
export const defaultPayloadNormalizers: PayloadNormalizers = {
  normalizeCleanup,
  normalizeSelectedTrackPayload,
  normalizeTrackRef: normalizeTrackReference,
  parseTrackIndexFromPath,
  toBoolean,
  toColorValue,
  toNumber,
  toSceneColorValue,
  toStringValue,
};
