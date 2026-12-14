import {
  createIndexMainRuntime,
  type IndexMainRuntime,
} from "@main/app/__tests__/runtime";
import {
  bootIndexMainModule,
  resolveIpcHandler,
} from "@main/app/__tests__/utilities";
import { HUD_CHANNELS } from "@shared/ipc";
import { beforeEach, expect, it, vi } from "vitest";

let runtime: IndexMainRuntime;

beforeEach(() => {
  runtime = createIndexMainRuntime();
});

it("quits startup when the preload bundle is missing", async () => {
  // arrange
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  runtime.existsSyncMock.mockReturnValue(false);

  // act
  await bootIndexMainModule();

  // assert
  expect(runtime.app.quit).toHaveBeenCalledTimes(1);
  expect(runtime.windows).toHaveLength(0);
  expect(stderr).toHaveBeenCalledWith(
    expect.stringContaining("Unable to find preload bundle"),
  );
});

it("rejects compact mode requests that omit dimensions", async () => {
  // arrange
  await bootIndexMainModule();
  const compactHandler = resolveIpcHandler(
    runtime,
    HUD_CHANNELS.setCompactView,
  );

  // act
  const compactRequestPromise = compactHandler({}, { enabled: true });

  // assert
  await expect(compactRequestPromise).rejects.toThrow(/expected number/u);
});

it("ignores track-lock IPC after the bridge has been torn down", async () => {
  // arrange
  await bootIndexMainModule();
  const toggleTrackLockHandler = resolveIpcHandler(
    runtime,
    HUD_CHANNELS.toggleTrackLock,
  );
  const bridgeInstance = runtime.bridgeInstances[0];
  runtime.app.emit("before-quit");
  runtime.prefSaveMock.mockClear();

  // act
  await toggleTrackLockHandler({});

  // assert
  expect(bridgeInstance.toggleTrackLock).not.toHaveBeenCalled();
  expect(runtime.prefSaveMock).not.toHaveBeenCalled();
});

it("quits startup when preference loading rejects with a non-Error failure", async () => {
  // arrange
  const stderrWriteSpy = vi
    .spyOn(process.stderr, "write")
    .mockReturnValue(true);
  runtime.prefLoadMock.mockRejectedValue("startup failed");

  // act
  await bootIndexMainModule();

  // assert
  expect(stderrWriteSpy).toHaveBeenCalledWith(
    expect.stringContaining("startup failed"),
  );
  expect(runtime.app.quit).toHaveBeenCalledTimes(1);
});

it("logs the message when startup errors do not expose a stack", async () => {
  // arrange
  const startupError = new Error("missing stack");
  startupError.stack = undefined;
  const stderrWriteSpy = vi
    .spyOn(process.stderr, "write")
    .mockReturnValue(true);
  runtime.prefLoadMock.mockRejectedValue(startupError);

  // act
  await bootIndexMainModule();

  // assert
  expect(stderrWriteSpy).toHaveBeenCalledWith(
    expect.stringContaining("missing stack"),
  );
  expect(runtime.app.quit).toHaveBeenCalledTimes(1);
});
