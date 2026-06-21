import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../theme/colors';
import { pushService } from '../services/pushService';
import * as Notifications from 'expo-notifications';

// Navigators
import { BottomTabNavigator } from './BottomTabNavigator';

// Screens
import { LoginScreen } from '../screens/Auth/LoginScreen';
import { SessionDetailScreen } from '../screens/Session/SessionDetailScreen';
import { LiveSessionScreen } from '../screens/Session/LiveSessionScreen';
import { QRVerificationScreen } from '../screens/Session/QRVerificationScreen';
import { CameraCaptureScreen } from '../screens/Session/CameraCaptureScreen';
import { NotificationsScreen } from '../screens/Notifications/NotificationsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator = () => {
  const { session, loading } = useAuth();
  const navigationRef = React.useRef<any>(null);

  // Handle push notification registration and responses
  React.useEffect(() => {
    /* TEMPORARY DEBUG: disabled push registration
    if (session?.user?.id) {
      pushService.registerForPushNotificationsAsync().then(token => {
        if (token) {
          pushService.saveTokenToBackend(session.user.id, token);
        }
      });
    }

    // Listener for when a user taps the notification
    const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      // Extract custom data if needed: response.notification.request.content.data
      // Navigate to the Notifications screen
      navigationRef.current?.navigate('Notifications');
    });

    return () => {
      responseListener.remove();
    };
    */
  }, [session]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!session ? (
          <Stack.Screen name="Auth" component={LoginScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={BottomTabNavigator} />
            <Stack.Screen 
              name="SessionDetail" 
              component={SessionDetailScreen} 
              options={{ headerShown: true, title: 'تفاصيل الجلسة' }} 
            />
            <Stack.Screen 
              name="LiveSession" 
              component={LiveSessionScreen} 
              options={{ 
                headerShown: true, 
                title: 'الغسيل المباشر نشط',
                headerLeft: () => null,
                gestureEnabled: false
              }} 
            />
            <Stack.Screen 
              name="QRVerification" 
              component={QRVerificationScreen} 
              options={{ headerShown: true, title: 'التحقق من رمز QR' }} 
            />
            <Stack.Screen 
              name="CameraCapture" 
              component={CameraCaptureScreen} 
              options={{ headerShown: true, title: 'التقاط الصور' }} 
            />
            <Stack.Screen 
              name="Notifications" 
              component={NotificationsScreen} 
              options={{ headerShown: true, title: 'الإشعارات' }} 
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
