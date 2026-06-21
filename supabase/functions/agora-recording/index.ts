import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Agora REST API Base URL
const AGORA_API_BASE = 'https://api.agora.io/v1/apps';

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { action, sessionId, uid = '0' } = await req.json();

    if (!sessionId || !action) {
      throw new Error('Missing required fields: sessionId, action');
    }

    // Required Environment Variables
    const AGORA_APP_ID = Deno.env.get('AGORA_APP_ID');
    const AGORA_CUSTOMER_ID = Deno.env.get('AGORA_CUSTOMER_ID');
    const AGORA_CUSTOMER_SECRET = Deno.env.get('AGORA_CUSTOMER_SECRET');
    const GCS_BUCKET = Deno.env.get('GCS_BUCKET');
    const GCS_ACCESS_KEY = Deno.env.get('GCS_ACCESS_KEY');
    const GCS_SECRET_KEY = Deno.env.get('GCS_SECRET_KEY');

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!AGORA_APP_ID || !AGORA_CUSTOMER_ID || !AGORA_CUSTOMER_SECRET || !GCS_BUCKET || !GCS_ACCESS_KEY || !GCS_SECRET_KEY) {
      throw new Error('Server misconfiguration: Missing Agora or GCS secrets.');
    }

    const supabaseAdmin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
    const channelName = `session_${sessionId}`;

    /**
     * Helper to create Agora Basic Auth header
     */
    const getAgoraAuthHeader = () => {
      const credentials = `${AGORA_CUSTOMER_ID}:${AGORA_CUSTOMER_SECRET}`;
      return `Basic ${btoa(credentials)}`;
    };

    if (action === 'start') {
      // 1. Acquire Resource ID from Agora
      const acquireRes = await fetch(`${AGORA_API_BASE}/${AGORA_APP_ID}/cloud_recording/acquire`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': getAgoraAuthHeader(),
        },
        body: JSON.stringify({
          cname: channelName,
          uid,
          clientRequest: {
            resourceExpiredHour: 24,
          },
        }),
      });

      if (!acquireRes.ok) {
        throw new Error(`Agora acquire failed: ${await acquireRes.text()}`);
      }

      const { resourceId } = await acquireRes.json();

      // 2. Start Recording directly to Google Cloud Storage
      const startRes = await fetch(`${AGORA_API_BASE}/${AGORA_APP_ID}/cloud_recording/resourceid/${resourceId}/mode/mix/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': getAgoraAuthHeader(),
        },
        body: JSON.stringify({
          cname: channelName,
          uid,
          clientRequest: {
            recordingConfig: {
              maxIdleTime: 120,
              streamTypes: 2,
              channelType: 1, // 0: Communication, 1: Live Broadcast
              videoStreamType: 0,
              transcodingConfig: {
                height: 480,
                width: 640,
                bitrate: 500,
                fps: 15,
                mixedVideoLayout: 1,
              },
            },
            storageConfig: {
              vendor: 6, // 6 = Google Cloud Storage
              region: 0, // Auto or specify index based on Google Cloud region
              bucket: GCS_BUCKET,
              accessKey: GCS_ACCESS_KEY,
              secretKey: GCS_SECRET_KEY,
              fileNamePrefix: ['session-recordings', sessionId],
            },
          },
        }),
      });

      if (!startRes.ok) {
        throw new Error(`Agora start failed: ${await startRes.text()}`);
      }

      const { sid } = await startRes.json();
      const objectPath = `session-recordings/${sessionId}/`;

      // 3. Save recording metadata strictly to Supabase using Admin client
      const { error: dbError } = await supabaseAdmin
        .from('session_streams')
        .upsert({
          session_id: sessionId,
          agora_resource_id: resourceId,
          agora_sid: sid,
          recording_bucket: GCS_BUCKET,
          recording_object_path: objectPath,
          status: 'recording',
          started_at: new Date().toISOString(),
        }, { onConflict: 'session_id' });

      if (dbError) throw dbError;

      return new Response(JSON.stringify({ success: true, resourceId, sid }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });

    } else if (action === 'stop') {
      // 1. Fetch current recording metadata from DB to get resourceId and sid
      const { data: streamRecord, error: fetchError } = await supabaseAdmin
        .from('session_streams')
        .select('agora_resource_id, agora_sid')
        .eq('session_id', sessionId)
        .single();

      if (fetchError || !streamRecord) {
        throw new Error('No active recording found for this session.');
      }

      const { agora_resource_id, agora_sid } = streamRecord;

      // 2. Stop Recording via Agora
      const stopRes = await fetch(`${AGORA_API_BASE}/${AGORA_APP_ID}/cloud_recording/resourceid/${agora_resource_id}/sid/${agora_sid}/mode/mix/stop`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': getAgoraAuthHeader(),
        },
        body: JSON.stringify({
          cname: channelName,
          uid,
          clientRequest: {},
        }),
      });

      if (!stopRes.ok) {
        console.warn(`Agora stop failed (might have already ended): ${await stopRes.text()}`);
        // We continue to update DB anyway to prevent getting stuck
      }

      // 3. Finalize metadata in Supabase
      const { error: updateError } = await supabaseAdmin
        .from('session_streams')
        .update({
          status: 'completed',
          ended_at: new Date().toISOString(),
          // Admin can calculate playback URL later using GCS signed URLs 
          // derived from recording_bucket and recording_object_path
        })
        .eq('session_id', sessionId);

      if (updateError) throw updateError;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    throw new Error('Invalid action');

  } catch (error: any) {
    console.error('Edge Function Error:', error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }
});
