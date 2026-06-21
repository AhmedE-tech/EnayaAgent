import { supabase } from './supabaseClient';

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  data: any;
  is_read: boolean;
  sent_via: string;
  sent_at: string;
  expires_at: string | null;
  created_at: string;
}

export const notificationService = {
  getUserNotifications: async (userId: string): Promise<AppNotification[]> => {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching notifications:', error);
      throw new Error(`Failed to load notifications: ${error.message}`);
    }

    return data as AppNotification[];
  }
};
