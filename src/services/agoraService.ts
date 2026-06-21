import createAgoraRtcEngine, {
  IRtcEngine,
  ChannelProfileType,
  ClientRoleType,
  VideoEncoderConfiguration,
  VideoDimensions,
  FrameRate,
  OrientationMode,
} from 'react-native-agora';
import { AGORA_APP_ID, getChannelName } from '../config/agora';

/**
 * AgoraService — manages a single Agora RTC engine instance for live
 * session streaming.  The agent publishes audio+video; admin/client
 * viewers join the same channel on their own apps.
 *
 * Lifecycle (called from SessionDetailScreen):
 *   1. initialize()        — create engine, configure video
 *   2. joinChannel(id)     — join the session channel and start publishing
 *   3. leaveChannel()      — stop publishing, leave channel
 *   4. destroy()           — release all resources
 *
 * Error handling: methods throw on failure so callers can surface errors
 * via Alert.
 */

let engine: IRtcEngine | null = null;
let isJoined = false;
let isFrontCamera = false;

const VIDEO_CONFIG: VideoEncoderConfiguration = {
  dimensions: { width: 640, height: 360 } as VideoDimensions,
  frameRate: FrameRate.FrameRateFps15,
  orientationMode: OrientationMode.OrientationModeAdaptive,
  bitrate: 0, // SDK default
};

export const agoraService = {
  /**
   * Create the RTC engine and configure it for live broadcasting.
   * Call once before joinChannel.
   */
  initialize: async (): Promise<void> => {
    if (engine) {
      console.warn('[Agora] Engine already initialized, skipping.');
      return;
    }

    isFrontCamera = false;

    engine = createAgoraRtcEngine();
    engine.initialize({ appId: AGORA_APP_ID });

    // Live broadcasting profile — agent is the broadcaster
    engine.setChannelProfile(ChannelProfileType.ChannelProfileLiveBroadcasting);
    engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);

    // Enable video capture only. Audio explicitly omitted to save costs.
    engine.enableVideo();
    engine.setVideoEncoderConfiguration(VIDEO_CONFIG);

    // Start local preview on the default camera (usually front).
    // The agent can toggle to the rear camera manually via the UI button.
    engine.startPreview();

    console.log('[Agora] Engine initialized and preview started.');
  },

  /**
   * Join the channel for a session and begin publishing.
   *
   * @param sessionId  Session UUID — used to derive the channel name.
   * @param token      Optional Agora token. Pass null/empty for dev (if App
   *                   Certificate is not enabled). In production your backend
   *                   should return a token from start_session_stream.
   * @param uid        Local user id. 0 = auto-assign.
   */
  joinChannel: async (
    sessionId: string,
    token: string | null = null,
    uid: number = 0,
  ): Promise<void> => {
    if (!engine) {
      throw new Error('[Agora] Engine not initialized. Call initialize() first.');
    }
    if (isJoined) {
      console.warn('[Agora] Already in a channel, leaving first.');
      await agoraService.leaveChannel();
    }

    const channelName = getChannelName(sessionId);
    engine.joinChannel(token ?? '', channelName, uid, {
      autoSubscribeAudio: false, // Explicitly false for video-only Enaya flow
      autoSubscribeVideo: true,
      publishMicrophoneTrack: false, // Do not publish microphone
      publishCameraTrack: true,
    });

    isJoined = true;
    console.log(`[Agora] Joined channel: ${channelName}`);
  },

  /**
   * Leave the current channel and stop publishing.
   * Safe to call even if not currently joined.
   */
  leaveChannel: async (): Promise<void> => {
    if (!engine || !isJoined) {
      console.log('[Agora] Not in a channel, nothing to leave.');
      return;
    }
    try {
      engine.leaveChannel();
    } catch (e) {
      console.warn('[Agora] leaveChannel error (non-critical):', e);
    }
    isJoined = false;
    console.log('[Agora] Left channel.');
  },

  /**
   * Release all engine resources. Call after leaveChannel when done.
   * Safe to call multiple times.
   */
  destroy: async (): Promise<void> => {
    if (!engine) return;
    try {
      if (isJoined) {
        engine.leaveChannel();
        isJoined = false;
      }
      engine.stopPreview();
      engine.release();
    } catch (e) {
      console.warn('[Agora] destroy error (non-critical):', e);
    }
    engine = null;
    console.log('[Agora] Engine destroyed.');
  },

  /** Whether the engine is currently joined to a channel. */
  isInChannel: (): boolean => isJoined,

  /** Whether the engine instance exists. */
  isInitialized: (): boolean => engine !== null,

  /**
   * Pause the local video stream without leaving the channel.
   * Used when the app goes to the background or the screen locks.
   * The Agora channel connection is maintained; supervisors see a
   * frozen frame rather than a full disconnect.
   */
  pauseStream: async (): Promise<void> => {
    if (!engine) {
      console.warn('[Agora] pauseStream: engine not initialized.');
      return;
    }
    try {
      engine.muteLocalVideoStream(true);
      console.log('[Agora] Local video stream paused (muted).');
    } catch (e) {
      console.warn('[Agora] pauseStream error (non-critical):', e);
    }
  },

  /**
   * Resume the local video stream after a pause.
   * Call when the app returns to the foreground.
   */
  resumeStream: async (): Promise<void> => {
    if (!engine) {
      console.warn('[Agora] resumeStream: engine not initialized.');
      return;
    }
    try {
      engine.muteLocalVideoStream(false);
      console.log('[Agora] Local video stream resumed (unmuted).');
    } catch (e) {
      console.warn('[Agora] resumeStream error (non-critical):', e);
    }
  },

  switchCamera: async (): Promise<void> => {
    if (!engine) {
      console.warn('Engine not initialized');
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
    engine.switchCamera();
    isFrontCamera = !isFrontCamera;
  },
};
