import { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Today: undefined;
  History: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  Main: NavigatorScreenParams<MainTabParamList>;
  SessionDetail: { sessionId: string };
  LiveSession: { sessionId: string };
  QRVerification: { sessionId: string; sessionCode?: string };
  CameraCapture: { sessionId: string; sessionCode?: string; step: 'before_photo' | 'after_photo' };
  Notifications: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
