import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MainTabParamList } from './types';
import { TodayScreen } from '../screens/Main/TodayScreen';
import { HistoryScreen } from '../screens/Main/HistoryScreen';
import { ProfileScreen } from '../screens/Main/ProfileScreen';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { MaterialIcons } from '@expo/vector-icons';

const Tab = createBottomTabNavigator<MainTabParamList>();

export const BottomTabNavigator = () => {
  const insets = useSafeAreaInsets();
  const bottomPadding = insets.bottom > 0 ? insets.bottom + 10 : 25;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ color, size }) => {
          let iconName: any = 'help';
          if (route.name === 'Today') iconName = 'dashboard';
          else if (route.name === 'History') iconName = 'history';
          else if (route.name === 'Profile') iconName = 'person';
          
          return <MaterialIcons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textLight,
        tabBarStyle: {
          backgroundColor: 'rgba(247, 243, 236, 0.95)', // surfaceLow with transparency
          borderTopColor: 'rgba(230, 226, 219, 0.5)',
          borderTopWidth: 1,
          height: 60 + bottomPadding,
          paddingBottom: bottomPadding,
          paddingTop: 12,
          position: 'absolute',
          elevation: 0, // Remove shadow on Android
        },
        tabBarLabelStyle: {
          fontFamily: typography.caption.fontFamily,
          fontSize: 10,
          fontWeight: '700',
          letterSpacing: 0.5,
          textTransform: 'uppercase',
          marginTop: 4,
        },
      })}
    >
      <Tab.Screen name="Today" component={TodayScreen} options={{ tabBarLabel: 'اليوم' }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ tabBarLabel: 'السجل' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'الحساب' }} />
    </Tab.Navigator>
  );
};
