import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabaseClient';

// Configure foreground notification behavior natively
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export const pushService = {
  /**
   * Requests permission and gets the Expo Push Token.
   * Resolves to the token string if successful, or null if denied/failed.
   */
  registerForPushNotificationsAsync: async (): Promise<string | null> => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    if (!Device.isDevice) {
      console.log('Must use physical device for Push Notifications');
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Failed to get push token for push notification!');
      return null;
    }

    try {
      // For EAS builds, projectId is required.
      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ??
        Constants?.easConfig?.projectId;

      const pushTokenString = (
        await Notifications.getExpoPushTokenAsync({
          projectId: projectId,
        })
      ).data;

      return pushTokenString;
    } catch (e) {
      console.error('Push Token Error:', e);
      return null;
    }
  },

  /**
   * Saves the push token to the backend connected to the current user.
   */
  saveTokenToBackend: async (userId: string, token: string): Promise<void> => {
    const { error } = await supabase
      .from('user_push_tokens')
      .upsert(
        { 
          user_id: userId, 
          expo_push_token: token,
          device_platform: Platform.OS,
          is_active: true,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'expo_push_token' }
      );

    if (error) {
      console.error('Failed to save push token to Supabase:', error);
    }
  }
};
