import { supabase } from './supabaseClient';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Decode a base64 string to a Uint8Array.
 * Used for Supabase Storage uploads from local file URIs.
 */
function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export const sessionService = {
  getTodaySessionsForAgent: async (agentId: string) => {
    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('agent_today_sessions')
      .select('id, session_code, group_id, route_date, agent_id, is_approved, customer_name, vehicle_make, vehicle_model, license_plate, address, latitude, longitude, scheduled_date, scheduled_time, status, wash_type, is_postponed, failure_reason_code, failure_note')
      .eq('agent_id', agentId)
      .eq('route_date', today)
      .eq('is_approved', true)
      .order('scheduled_time', { ascending: true });

    if (error) throw error;
    return data;
  },

  getSessionById: async (sessionId: string) => {
    const { data, error } = await supabase
      .from('agent_today_sessions')
      .select('id, session_code, group_id, route_date, agent_id, is_approved, customer_name, vehicle_make, vehicle_model, license_plate, address, latitude, longitude, scheduled_date, scheduled_time, status, wash_type, is_postponed, failure_reason_code, failure_note')
      .eq('id', sessionId)
      .single();
    if (error) throw error;
    return data;
  },

  getHistoryStats: async (agentId: string) => {
    // Derive stats from agent_today_sessions instead of agent_stats
    const today = new Date().toISOString().split('T')[0];
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    const monthStr = startOfMonth.toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('agent_today_sessions')
      .select('route_date, status')
      .eq('agent_id', agentId)
      .gte('route_date', monthStr);

    if (error) throw error;

    let todayWashes = 0;
    let totalWashes = 0;

    data.forEach(session => {
      if (session.status === 'completed') {
        totalWashes++;
        if (session.route_date === today) {
          todayWashes++;
        }
      }
    });

    return { totalWashes, todayWashes, rating: 4.8 };
  },

  markSessionEnRoute: async (sessionId: string) => {
    const { error } = await supabase.rpc('mark_session_en_route', {
      p_session_id: sessionId
    });
    if (error) throw error;
  },

  startWashSession: async (sessionId: string) => {
    const { error } = await supabase.rpc('start_session', {
      p_session_id: sessionId
    });
    if (error) throw error;
  },

  completeSession: async (sessionId: string) => {
    const { error } = await supabase.rpc('complete_session', {
      p_session_id: sessionId
    });
    if (error) throw error;
  },

  failSession: async (sessionId: string, reasonDetails: string, optionalNote: string) => {
    const { error } = await supabase.rpc('agent_fail_session', {
      p_session_id: sessionId,
      p_failure_reason_code: reasonDetails,
      p_failure_note: optionalNote
    });
    if (error) throw error;
  },

  verifyServiceUnitQR: async (
    sessionId: string, 
    enteredCode: string, 
    lat: number | null, 
    lng: number | null
  ): Promise<any> => {
    const { data, error } = await supabase.rpc('verify_service_unit_qr_for_session', {
      p_session_id: sessionId,
      p_public_qr_id: null,
      p_secret_token: null,
      p_entered_code: enteredCode,
      p_agent_latitude: lat,
      p_agent_longitude: lng
    });
    if (error) throw error;
    return data; // Return full JSON response
  },

  verifySessionGPS: async (sessionId: string, lat: number, lng: number): Promise<any> => {
    const { data, error } = await supabase.rpc('verify_session_gps', {
      p_session_id: sessionId,
      p_agent_latitude: lat,
      p_agent_longitude: lng,
      p_allowed_radius_meters: 100
    });
    if (error) throw error;
    return data; // Return JSON response (success, distance_meters, etc.)
  },

  registerSessionMedia: async (sessionId: string, step: 'before_photo' | 'after_photo' | 'recording', fileUris: string[]) => {
    const uploadedPaths: string[] = [];

    for (let i = 0; i < fileUris.length; i++) {
      const fileUri = fileUris[i];
      const fileExt = fileUri.substring(fileUri.lastIndexOf('.') + 1) || 'jpg';
      const mimeType = `image/${fileExt === 'jpg' ? 'jpeg' : fileExt}`;
      const fileName = `${sessionId}_${step}_${Date.now()}_${i}.${fileExt}`;
      const objectPath = `${sessionId}/${fileName}`;

      // Read local file as base64 using expo-file-system (safe for all RN platforms)
      const base64Data = await FileSystem.readAsStringAsync(fileUri, {
        encoding: 'base64',
      });

      // Decode base64 to binary Uint8Array for Supabase upload
      const fileBytes = base64ToUint8Array(base64Data);

      const { error: uploadError } = await supabase.storage
        .from('session-media')
        .upload(objectPath, fileBytes, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Register media via RPC
      const { error: rpcError } = await supabase.rpc('register_session_media', {
        p_session_id: sessionId,
        p_media_type: step,
        p_bucket_name: 'session-media',
        p_object_path: objectPath,
        p_mime_type: mimeType,
        p_file_size: fileBytes.byteLength,
        p_metadata: { index: i }
      });

      if (rpcError) throw rpcError;
      uploadedPaths.push(objectPath);
    }

    return uploadedPaths;
  },

  startSessionStream: async (sessionId: string) => {
    const { error } = await supabase.rpc('start_session_stream', {
      p_session_id: sessionId
    });
    if (error) throw error;
  },

  endSessionStream: async (sessionId: string) => {
    const { error } = await supabase.rpc('end_session_stream', {
      p_session_id: sessionId,
      p_recording_bucket: null,
      p_recording_object_path: null,
      p_playback_url: null
    });
    if (error) throw error;
  },

  getAgoraToken: async (sessionId: string, role: 'broadcaster' | 'audience'): Promise<string> => {
    const { data, error } = await supabase.functions.invoke('agora-token', {
      body: { sessionId, role }
    });
    if (error || !data?.token) {
      console.error('Failed to get Agora token:', error?.message);
      throw new Error('Failed to generate secure streaming token. Please try again.');
    }
    return data.token;
  },

  /**
   * Check if QR verification was completed for this session.
   * Queries public.service_unit_qr_scan_logs for the latest successful scan.
   */
  getLatestSuccessfulQRVerification: async (sessionId: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('service_unit_qr_scan_logs')
      .select('session_id, result, scanned_at')
      .eq('session_id', sessionId)
      .eq('result', 'success')
      .order('scanned_at', { ascending: false })
      .limit(1);

    if (error) {
      console.warn('Could not check QR verification:', error.message);
      return false;
    }
    return (data && data.length > 0);
  },

  /**
   * Check if GPS verification was completed for this session.
   * Queries public.session_gps_checks for the latest successful check.
   */
  getLatestSuccessfulGPSVerification: async (sessionId: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('session_gps_checks')
      .select('session_id, within_allowed_range, checked_at')
      .eq('session_id', sessionId)
      .eq('within_allowed_range', true)
      .order('checked_at', { ascending: false })
      .limit(1);

    if (error) {
      console.warn('Could not check GPS verification:', error.message);
      return false;
    }
    return (data && data.length > 0);
  },

  /**
   * Count already-uploaded media files for a session by listing the storage bucket.
   * Returns { beforePhotos, afterPhotos } counts.
   */
  /**
   * Check if there is an active (not-yet-ended) stream for this session.
   *
   * When the agent's app is force-killed or the phone shuts down mid-stream,
   * endSessionStream() is never called, so ended_at remains NULL.
   * This method detects that state so the UI can offer a "Resume Live Stream"
   * path instead of skipping to after-photos.
   *
   * Returns the stream record if active, null if properly ended or not found.
   */
  getActiveStream: async (sessionId: string): Promise<{ id: string } | null> => {
    try {
      const { data, error } = await supabase
        .from('session_streams')
        .select('id')
        .eq('session_id', sessionId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1);

      if (error) {
        console.warn('[sessionService] getActiveStream error:', error.message);
        return null;
      }
      return (data && data.length > 0) ? data[0] : null;
    } catch (e) {
      console.warn('[sessionService] getActiveStream unexpected error:', e);
      return null;
    }
  },

  getSessionMediaCounts: async (sessionId: string): Promise<{ beforePhotos: number; afterPhotos: number }> => {
    const { data, error } = await supabase.storage
      .from('session-media')
      .list(sessionId, { limit: 100 });

    if (error) {
      console.warn('Could not fetch media counts:', error.message);
      return { beforePhotos: 0, afterPhotos: 0 };
    }

    let beforePhotos = 0;
    let afterPhotos = 0;
    (data || []).forEach((file) => {
      if (file.name.includes('before_photo')) beforePhotos++;
      else if (file.name.includes('after_photo')) afterPhotos++;
    });

    return { beforePhotos, afterPhotos };
  },
};
