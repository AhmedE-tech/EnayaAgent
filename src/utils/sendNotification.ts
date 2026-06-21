import { supabase } from '../services/supabaseClient';

type NotificationType = 'agent_request' | 'complaint_opened' | 'system_notice';
type TargetApp = 'admin_dashboard' | 'supervisor_app';

interface SendNotificationParams {
  type: NotificationType;
  title: string;
  message: string;
  targets: TargetApp[];
  referenceTable?: string;
  referenceId?: string;
  actionUrl?: string;
}

export async function sendNotification({
  type, title, message, targets,
  referenceTable, referenceId, actionUrl,
}: SendNotificationParams): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    console.error('[Notification] Agent not authenticated');
    return;
  }
  const { error } = await supabase.from('notifications').insert({
    user_id: userData.user.id,
    type,
    title,
    message,
    target_app: targets,
    sender_app: 'agent_app',
    is_read: false,
    data: {
      ...(referenceTable && { reference_table: referenceTable }),
      ...(referenceId && { reference_id: referenceId }),
      ...(actionUrl && { action_url: actionUrl }),
    },
  });
  if (error) {
    console.error('[Notification] Failed to send:', error.message);
  }
}
