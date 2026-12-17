import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { type WebSocket, WebSocketServer } from "ws";

import {
  clipProperties,
  sceneProperties,
  songProperties,
  trackProperties,
  resolveChildren,
  resolveGet,
} from "./resolver";
import {
  buildClipPath,
  ClipState,
  FakeLiveSnapshot,
  ObserverReference,
  parseWireMessage,
  SceneState,
  SongState,
  toOptionalNumber,
  toUtf8String,
  toWireString,
  TrackState,
} from "./support";

const STABILIZE_DELAY_MS = 200;
const PLAYBACK_TICK_INTERVAL_MS = 120;
const PLAYBACK_TICK_BEATS = 0.25;
const TRACK_INDEX = 0;
const SLOT_INDEX = 0;

/**
 * Serves a deterministic fake Ableton Live websocket surface for E2E tests.
 */
export class FakeAbletonLiveServer {
  /**
   * Returns the bound websocket port for the fake server.
   * @returns Listening port for the active websocket server.
   */
  get port(): number {
    const webSocketServer = this.wss;
    if (!webSocketServer) {
      throw new Error("Fake server has not started.");
    }
    const address = webSocketServer.address();
    if (!address || typeof address === "string") {
      throw new Error("Unable to resolve fake server address.");
    }
    return address.port;
  }

  private readonly observers = new Map<WebSocket, ObserverReference[]>();
  private snapshot: FakeLiveSnapshot;
  private tickTimer?: NodeJS.Timeout;
  private wss?: WebSocketServer;

  /** @param initialSnapshot - Preserve the starting set across restarts. */
  private constructor(private readonly initialSnapshot: FakeLiveSnapshot) {
    this.snapshot = structuredClone(initialSnapshot);
  }

  /**
   * @param initialSnapshot - Starting Live set.
   * @returns A fresh Live session listening on a free loopback port.
   */
  static async start(
    initialSnapshot: FakeLiveSnapshot,
  ): Promise<FakeAbletonLiveServer> {
    const server = new FakeAbletonLiveServer(initialSnapshot);
    await server.listen(0);
    return server;
  }

  /** Simulate Live restarting at the endpoint the HUD already knows. */
  async restart(): Promise<void> {
    const { port } = this;
    await this.stop();
    this.snapshot = structuredClone(this.initialSnapshot);
    await this.listen(port);
  }

  /**
   * Abruptly drops every connected websocket client.
   */
  crashConnections(): void {
    for (const client of this.observers.keys()) {
      client.terminate();
    }
    this.observers.clear();
  }

  /**
   * Applies clip overrides and broadcasts the resulting clip updates.
   * @param next - Partial clip state to merge into the active clip.
   */
  setClip(next: Partial<ClipState>): void {
    const clip = this.snapshot.tracks[TRACK_INDEX].clipSlots[SLOT_INDEX].clip;
    Object.assign(clip, next);
    this.emitProperties(
      buildClipPath(TRACK_INDEX, SLOT_INDEX),
      clipProperties(clip),
    );
  }

  /**
   * Applies scene overrides and broadcasts the resulting scene updates.
   * @param next - Partial scene state to merge into the active scene.
   */
  setScene(next: Partial<SceneState>): void {
    const scene = this.snapshot.scenes[0];
    Object.assign(scene, next);
    this.emitProperties("live_set scenes 0", sceneProperties(scene));
  }

  /**
   * Applies song overrides and broadcasts the resulting song updates.
   * @param next - Partial song state to merge into the fake song.
   */
  setSong(next: Partial<SongState>): void {
    Object.assign(this.snapshot.song, next);
    this.emitProperties("live_set", songProperties(this.snapshot.song));
  }

  /**
   * Applies track overrides and broadcasts the resulting track updates.
   * @param next - Partial track state to merge into the active track.
   */
  setTrack(next: Partial<TrackState>): void {
    const track = this.snapshot.tracks[TRACK_INDEX];
    Object.assign(track, next);
    this.emitProperties("live_set tracks 0", trackProperties(track));
  }

  /**
   * Waits for async websocket traffic to settle after a state change.
   */
  async stabilize(): Promise<void> {
    await wait(STABILIZE_DELAY_MS);
  }

  /**
   * Stops playback ticks, closes clients, and shuts down the websocket server.
   */
  async stop(): Promise<void> {
    clearInterval(this.tickTimer);
    this.tickTimer = undefined;
    // A stalled client cannot complete the WebSocket close handshake.
    this.crashConnections();

    const webSocketServer = this.wss;
    if (!webSocketServer) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      webSocketServer.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
    this.wss = undefined;
  }

  /**
   * Advances the fake transport clock and emits playback observers.
   */
  private advancePlayback(): void {
    if (!this.snapshot.song.isPlaying) {
      return;
    }

    this.snapshot.song.currentSongTime += PLAYBACK_TICK_BEATS;
    const track = this.snapshot.tracks[TRACK_INDEX];
    const clip = track.clipSlots.at(track.playingSlotIndex)?.clip;
    if (clip) {
      clip.playingPosition = Math.min(
        clip.playingPosition + PLAYBACK_TICK_BEATS,
        Math.max(clip.length, clip.loopEnd),
      );
    }

    this.emitProperty(
      "live_set",
      "current_song_time",
      this.snapshot.song.currentSongTime,
    );
    this.emitProperty(
      buildClipPath(TRACK_INDEX, SLOT_INDEX),
      "playing_position",
      this.snapshot.tracks[TRACK_INDEX].clipSlots[SLOT_INDEX].clip
        .playingPosition,
    );
  }

  /**
   * Emits a property-change callback to matching observers.
   * @param path - Observed Live object path.
   * @param property - Observed property name.
   * @param data - Serialized callback payload data.
   */
  private emitProperty(path: string, property: string, data: unknown): void {
    for (const [socket, references] of this.observers.entries()) {
      const listeners = references
        .filter((reference) => {
          return reference.path === path && reference.property === property;
        })
        .map((reference) => reference.eventId);
      if (listeners.length === 0) {
        continue;
      }
      socket.send(
        JSON.stringify({
          event: "callback",
          result: {
            data,
            listeners,
          },
        }),
      );
    }
  }

  /**
   * Notify observers in the same order as the simulated Live event.
   * @param path - Live object path.
   * @param properties - Values shared with get requests.
   */
  private emitProperties(
    path: string,
    properties: Record<string, unknown>,
  ): void {
    for (const [property, value] of Object.entries(properties)) {
      this.emitProperty(path, property, value);
    }
  }

  /**
   * Handles a `children` websocket request.
   * @param socket - Client socket that sent the request.
   * @param path - Requested Live object path.
   * @param arguments_ - Raw request arguments.
   * @param uuid - Request correlation id.
   */
  private handleChildren(
    socket: WebSocket,
    path: string,
    arguments_: Record<string, unknown>,
    uuid: string,
  ): void {
    const child = toWireString(arguments_.child);
    const index = toOptionalNumber(arguments_.index);
    this.sendSuccess(
      socket,
      uuid,
      resolveChildren(this.snapshot, path, child, index),
    );
  }

  /**
   * Handles a `get` websocket request.
   * @param socket - Client socket that sent the request.
   * @param path - Requested Live object path.
   * @param arguments_ - Raw request arguments.
   * @param uuid - Request correlation id.
   */
  private handleGet(
    socket: WebSocket,
    path: string,
    arguments_: Record<string, unknown>,
    uuid: string,
  ): void {
    const property = toWireString(arguments_.prop);
    this.sendSuccess(socket, uuid, resolveGet(this.snapshot, path, property));
  }

  /**
   * Parses and routes a raw websocket message from a client.
   * @param socket - Client socket that sent the request.
   * @param raw - Raw websocket payload string.
   */
  private handleMessage(socket: WebSocket, raw: string): void {
    const { action, args: arguments_, path, uuid } = parseWireMessage(raw);
    switch (action) {
      case "call":
      case "callMultiple":
      case "set": {
        this.sendSuccess(socket, uuid);
        break;
      }
      case "children": {
        this.handleChildren(socket, path, arguments_, uuid);
        break;
      }
      case "get": {
        this.handleGet(socket, path, arguments_, uuid);
        break;
      }
      case "observe": {
        this.handleObserve(socket, path, arguments_, uuid);
        break;
      }
      case "removeObserver": {
        this.handleRemoveObserver(socket, arguments_, uuid);
        break;
      }
      default: {
        this.sendError(socket, uuid, action);
      }
    }
  }

  /**
   * Handles an `observe` websocket request.
   * @param socket - Client socket that sent the request.
   * @param path - Requested Live object path.
   * @param arguments_ - Raw request arguments.
   * @param uuid - Request correlation id.
   */
  private handleObserve(
    socket: WebSocket,
    path: string,
    arguments_: Record<string, unknown>,
    uuid: string,
  ): void {
    const eventId = toWireString(arguments_.eventId);
    const property = toWireString(arguments_.property);
    const references = this.observers.get(socket) ?? [];
    references.push({ eventId, path, property });
    this.observers.set(socket, references);
    this.sendSuccess(socket, uuid, eventId);
    this.emitProperty(
      path,
      property,
      resolveGet(this.snapshot, path, property),
    );
  }

  /**
   * Handles a `removeObserver` websocket request.
   * @param socket - Client socket that sent the request.
   * @param arguments_ - Raw request arguments.
   * @param uuid - Request correlation id.
   */
  private handleRemoveObserver(
    socket: WebSocket,
    arguments_: Record<string, unknown>,
    uuid: string,
  ): void {
    const eventId = toWireString(arguments_.eventId);
    const references = this.observers.get(socket) ?? [];
    this.observers.set(
      socket,
      references.filter((reference) => reference.eventId !== eventId),
    );
    this.sendSuccess(socket, uuid);
  }

  /**
   * Sends an unsupported-action error response to the client.
   * @param socket - Client socket to reply to.
   * @param uuid - Request correlation id.
   * @param action - Unsupported action name.
   */
  private sendError(
    socket: WebSocket,
    uuid: string,
    action: string | undefined,
  ): void {
    socket.send(
      JSON.stringify({
        event: "error",
        result: `Unsupported action: ${String(action)}`,
        uuid,
      }),
    );
  }

  /**
   * Sends a success response to the client.
   * @param socket - Client socket to reply to.
   * @param uuid - Request correlation id.
   * @param result - Optional serialized response payload.
   */
  private sendSuccess(socket: WebSocket, uuid: string, result?: unknown): void {
    socket.send(
      JSON.stringify({
        event: "success",
        result,
        uuid,
      }),
    );
  }

  /**
   * Start playback once clients can connect.
   * @param port - Use zero to let the OS assign a port.
   */
  private async listen(port: number): Promise<void> {
    this.wss = new WebSocketServer({
      host: "127.0.0.1",
      path: "/ableton-live",
      port,
    });

    this.wss.on("connection", (socket) => {
      this.observers.set(socket, []);

      socket.on("close", () => {
        this.observers.delete(socket);
      });

      socket.on("message", (payload) => {
        this.handleMessage(socket, toUtf8String(payload));
      });
    });

    await once(this.wss, "listening");
    this.tickTimer = setInterval(() => {
      this.advancePlayback();
    }, PLAYBACK_TICK_INTERVAL_MS);
  }
}
