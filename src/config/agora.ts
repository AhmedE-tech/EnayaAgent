/**
 * Agora RTC Configuration
 *
 * AGORA_APP_ID:
 *   Obtain from https://console.agora.io → Project Management → App ID.
 *   For production, use a token server and never ship the App Certificate in the client.
 *
 * Token:
 *   - Development: use a temporary token from the Agora Console (valid 24h).
 *   - Production: your backend should generate tokens via the Agora Token Builder
 *     and return them alongside the channel name from start_session_stream.
 *
 * Channel naming convention:
 *   We use `session_<sessionId>` as the channel name so admin/client viewers
 *   can join the same channel to watch the live wash.
 */

// Replace with your real Agora App ID
export const AGORA_APP_ID = 'c017b1fa4fe2480e880b9d2399842215';

/**
 * Build the channel name for a given session.
 */
export const getChannelName = (sessionId: string): string => {
  return `session_${sessionId}`;
};
