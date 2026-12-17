import {
  defaultLiveFactory,
  defaultPayloadNormalizers as normalizers,
  parseTrackIndexFromPath,
  resolveLivePort,
  toBoolean,
  toColorValue,
  toNumber,
  toSceneColorValue,
  toStringValue,
} from "@main/ableton-live-bridge/normalizers";
import { expect, it, vi } from "vitest";

const liveConstructor = vi.hoisted(() => vi.fn());
vi.mock("ableton-live", () => ({ AbletonLive: liveConstructor }));

const CUSTOM_PORT = 4242;
const DEFAULT_PORT = 9001;
const INVALID_PORT = "99999";
const MASKED_COLOR = 0xff_ff_ff;
const RAW_TRACK_ID = 42;
const TRACK_INDEX = 7;
const TRACK_PATH = "live_set tracks 7";

it("normalizes track-path parsing, ports, and booleans", () => {
  // arrange
  // act
  const invalidTrackIndex = parseTrackIndexFromPath(undefined);
  const parsedTrackIndex = parseTrackIndexFromPath(TRACK_PATH);
  const defaultPort = resolveLivePort(undefined);
  const invalidPort = resolveLivePort(INVALID_PORT);
  const customPort = resolveLivePort(String(CUSTOM_PORT));
  const falseBoolean = toBoolean({});
  const trueBoolean = toBoolean("1");

  // assert
  expect(invalidTrackIndex).toBe(-1);
  expect(parsedTrackIndex).toBe(TRACK_INDEX);
  expect(defaultPort).toBe(DEFAULT_PORT);
  expect(invalidPort).toBe(DEFAULT_PORT);
  expect(customPort).toBe(CUSTOM_PORT);
  expect(falseBoolean).toBe(false);
  expect(trueBoolean).toBe(true);
});

it("normalizes colors, numbers, and strings", () => {
  // arrange
  // act
  const invalidColor = toColorValue(Number.NaN);
  const maskedColor = toColorValue(MASKED_COLOR);
  const fallbackNumber = toNumber("nope", CUSTOM_PORT);
  const sceneColor = toSceneColorValue(0);
  const stringValue = toStringValue(Symbol.for("bridge"));
  const emptyString = toStringValue({ bad: true });

  // assert
  expect(invalidColor).toBeUndefined();
  expect(maskedColor).toBe(MASKED_COLOR);
  expect(fallbackNumber).toBe(CUSTOM_PORT);
  expect(sceneColor).toBeUndefined();
  expect(stringValue).toBe("Symbol(bridge)");
  expect(emptyString).toBe("");
});

it("normalizes payload helper objects", () => {
  // arrange
  // act
  const normalizedCleanup = normalizers.normalizeCleanup("noop");
  const selectedTrackPayload = normalizers.normalizeSelectedTrackPayload({
    raw: { path: TRACK_PATH },
  });
  const normalizedTrack = normalizers.normalizeTrackRef({
    raw: {
      id: "42",
      path: TRACK_PATH,
    },
  });

  // assert
  expect(normalizedCleanup).toBeUndefined();
  expect(selectedTrackPayload).toEqual({
    directId: undefined,
    path: undefined,
    rawPath: TRACK_PATH,
  });
  expect(normalizedTrack).toEqual({
    id: undefined,
    path: undefined,
    rawId: RAW_TRACK_ID,
    rawPath: TRACK_PATH,
  });
});

it("matches decimal Live IDs with legacy numeric selections", () => {
  // arrange
  const stringId = String(RAW_TRACK_ID);

  // act
  const legacy = normalizers.normalizeSelectedTrackPayload(RAW_TRACK_ID);
  const selection = normalizers.normalizeSelectedTrackPayload(stringId);
  const track = normalizers.normalizeTrackRef({
    id: stringId,
    raw: { id: RAW_TRACK_ID },
  });

  // assert
  expect(selection.directId).toBe(RAW_TRACK_ID);
  expect(selection).toEqual(legacy);
  expect(track.id).toBe(selection.directId);
  expect(track.rawId).toBe(selection.directId);
});

it("rejects invalid Live IDs without coercing them to track numbers", () => {
  // arrange
  // act
  const selection = normalizers.normalizeSelectedTrackPayload("42oops");
  const track = normalizers.normalizeTrackRef({
    id: "9007199254740993",
    raw: { id: "" },
  });

  // assert
  expect(selection.directId).toBeUndefined();
  expect(track.id).toBeUndefined();
  expect(track.rawId).toBeUndefined();
});

it("creates a live client when the constructor exposes song surfaces", () => {
  // arrange
  const options = { host: "127.0.0.1", port: CUSTOM_PORT };
  liveConstructor.mockImplementationOnce(createCompleteLiveClient);

  // act
  const createdClient = defaultLiveFactory.create(options);

  // assert
  expect(liveConstructor).toHaveBeenCalledWith(options);
  expect(createdClient).toEqual(createCompleteLiveClient());
});

it("throws when the live client constructor omits song surfaces", () => {
  // arrange
  const options = { host: "127.0.0.1", port: CUSTOM_PORT };

  // act
  /**
   * Defers client creation so the test can assert on the thrown error.
   * @returns The created client when construction succeeds.
   */
  function createClient(): unknown {
    return defaultLiveFactory.create(options);
  }

  // assert
  expect(createClient).toThrow(
    "Ableton Live client did not expose song surfaces.",
  );
});

/**
 * Creates a Live client with the song surfaces required by the bridge.
 * @returns The mocked Live client.
 */
function createCompleteLiveClient() {
  return { song: {}, songView: {} };
}
