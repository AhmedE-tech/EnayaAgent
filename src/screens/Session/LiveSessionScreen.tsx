import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, StyleSheet, ScrollView, BackHandler, Alert, AppState, AppStateStatus } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RtcSurfaceView } from 'react-native-agora';
import { Camera } from 'expo-camera';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { RootStackParamList } from '../../navigation/types';
import { agoraService } from '../../services/agoraService';
import { sessionService } from '../../services/sessionService';
import { supabase } from '../../services/supabaseClient';
import { agentService, AgentProfile } from '../../services/agentService';
import { SOSButton } from '../../components/SOSButton';

type LiveSessionNavProp = NativeStackNavigationProp<RootStackParamList, 'LiveSession'>;

type LockState = 'idle' | 'unlock_requested' | 'locked';

export const LiveSessionScreen = () => {
  const route = useRoute();
  const nav = useNavigation<LiveSessionNavProp>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [lockState, setLockState] = useState<LockState>('idle');
  const [lockLoading, setLockLoading] = useState(false);
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);
  const [isStreamPaused, setIsStreamPaused] = useState(false);
  // @ts-ignore
  const { sessionId, sessionCode, washType } = route.params;

  // Keep the screen awake for the entire duration of the live session.
  // This prevents the OS from auto-locking the screen and killing the stream.
  useKeepAwake();

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) agentService.getAgentProfile(user.id).then(setAgentProfile).catch(() => null);
    });
  }, []);

  const isInsideOutside = washType === 'inside_outside';
  const canProceed = !isInsideOutside || lockState === 'locked';

  // Gate that allows the proceed button to bypass the beforeRemove lock
  const canLeave = useRef(false);

  // Block ALL navigation away from this screen while the session is live.
  // The only escape is the explicit proceed button which calls nav.goBack() after cleanup.
  useFocusEffect(
    useCallback(() => {
      // 1. Block Android hardware back button
      const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
        return true; // swallow the event, do nothing
      });

      // 2. Block header back arrow, iOS swipe, and any programmatic go-back
      const unsubscribe = nav.addListener('beforeRemove', (e) => {
        if (!canLeave.current) {
          e.preventDefault(); // block navigation unless proceed button was pressed
        }
      });

      return () => {
        backHandler.remove();
        unsubscribe();
      };
    }, [nav])
  );

  // Optional: A safety effect. If we render this screen and Agora isn't initialized, log a warning.
  useEffect(() => {
    if (!agoraService.isInitialized() || !agoraService.isInChannel()) {
      console.warn('LiveSessionScreen mounted but Agora is not fully active.');
    }
  }, []);

  // AppState listener: pause the video stream when the app goes to background
  // (screen lock, home button, task switcher) and resume when it comes back.
  // The Agora channel connection is MAINTAINED throughout — supervisors see a
  // frozen frame (paused) rather than a full disconnect.
  useEffect(() => {
    const handleAppStateChange = async (nextState: AppStateStatus) => {
      if (nextState === 'background' || nextState === 'inactive') {
        // App is going to background / screen is locking
        await agoraService.pauseStream();
        setIsStreamPaused(true);
        console.log('[LiveSession] App backgrounded — stream paused.');
      } else if (nextState === 'active') {
        // App has come back to the foreground
        await agoraService.resumeStream();
        setIsStreamPaused(false);
        console.log('[LiveSession] App foregrounded — stream resumed.');
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, []);

  // Camera permission check + delay to allow expo-camera (QR screen) to release
  // the hardware camera lock before Agora tries to bind to the rear camera.
  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'إذن الكاميرا مطلوب',
          'يجب منح إذن الكاميرا لبدء البث المباشر.',
        );
        return;
      }
      // Wait 1000ms for expo-camera (QR screen) to fully release the hardware lock
      await new Promise(resolve => setTimeout(resolve, 1000));
      if (cancelled) return;
      if (!agoraService.isInitialized()) {
        console.warn('LiveSessionScreen: Agora not initialized after delay.');
      }
    };
    prepare();
    return () => { cancelled = true; };
  }, []);

  const insertLockEvent = async (eventType: 'unlock_requested' | 'lock_requested') => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('session_car_lock_events').insert({
      session_id: sessionId,
      event_type: eventType,
      requested_at: new Date().toISOString(),
      requested_by_agent_id: user.id,
    });
    if (error) throw error;
  };

  const handleUnlockPress = async () => {
    setLockLoading(true);
    try {
      await insertLockEvent('unlock_requested');
      setLockState('unlock_requested');
    } catch (e: any) {
      Alert.alert('خطأ', e.message || 'فشل إرسال طلب فتح السيارة.');
    } finally {
      setLockLoading(false);
    }
  };

  const handleLockPress = async () => {
    setLockLoading(true);
    try {
      await insertLockEvent('lock_requested');
      setLockState('locked');
    } catch (e: any) {
      Alert.alert('خطأ', e.message || 'فشل إرسال طلب قفل السيارة.');
    } finally {
      setLockLoading(false);
    }
  };

  const handleSwitchCamera = async () => {
    if (isSwitching) return;
    setIsSwitching(true);
    await agoraService.switchCamera();
    await new Promise(resolve => setTimeout(resolve, 300));
    setIsSwitching(false);
  };

  const handleProceed = async () => {
    setLoading(true);
    try {
      await sessionService.endSessionStream(sessionId);
    } catch (e) {
      console.warn("Failed to end stream on backend natively", e);
    }
    
    try {
      if (agoraService.isInChannel()) await agoraService.leaveChannel();
      await agoraService.destroy();
    } catch (e) {
      console.warn("Failed to wipe local engine safely", e);
    }
    
    setLoading(false);
    // Unlock navigation gate, then navigate forward to after-photo capture
    canLeave.current = true;
    nav.navigate('CameraCapture' as any, { sessionId, sessionCode, step: 'after_photo' });
  };

  return (
    <>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={[
          styles.content, 
          { paddingBottom: Math.max(insets.bottom + 20, 48) }
        ]}
      >
        
        {/* LIVE Badge / Header */}
        <View style={styles.liveBadgeContainer}>
          <View style={styles.liveIndicator} />
          <Typography variant="h2" color="error" style={styles.liveText}>
            الغسيل المباشر نشط
          </Typography>
        </View>

        <Typography variant="body" color="textLight" align="center" style={styles.subtitle}>
          رقم الجلسة: <Typography style={{ writingDirection: 'ltr' }}>{sessionCode}</Typography>
        </Typography>

        {/* Main Stream Preview */}
        <View style={styles.streamPlaceholder}>
          {agoraService.isInitialized() ? (
            <RtcSurfaceView canvas={{ uid: 0 }} style={StyleSheet.absoluteFillObject} />
          ) : (
            <View style={styles.fallbackView}>
              <Typography variant="body" color="textLight" align="center">
                جاري تجهيز الكاميرا...
              </Typography>
            </View>
          )}
        </View>
        
        <Typography variant="body" color="textLight" align="center" style={styles.monitoringNote}>
          البث نشط حالياً داخل قناة Agora كفيديو فقط. مركز القيادة يراقب.
        </Typography>

        <View style={styles.statusRow}>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Typography variant="caption">الكاميرا</Typography>
          </View>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Typography variant="caption">متصل</Typography>
          </View>
        </View>

        <Typography variant="body" align="center" style={styles.instructions}>
          الرجاء إكمال الغسيل أثناء تنشيط البث. 
          بمجرد الانتهاء من الغسيل، تابع لالتقاط صور ما بعد الغسيل.
        </Typography>

        <View style={styles.actionContainer}>
          <Button 
            title={isSwitching ? 'جاري التبديل...' : 'تبديل الكاميرا (أمامية/خلفية)'}
            variant="outline" 
            onPress={handleSwitchCamera} 
            disabled={isSwitching}
            size="medium"
            style={[styles.actionBtn, { marginBottom: spacing.m }]}
          />

          {isInsideOutside && (
            lockState === 'locked' ? (
              <View style={styles.lockedBadge}>
                <Typography variant="body" style={styles.lockedBadgeText}>
                  ✓ تم قفل السيارة
                </Typography>
              </View>
            ) : (
              <Button
                title={lockState === 'unlock_requested' ? 'قفل السيارة' : 'فتح السيارة'}
                variant="primary"
                onPress={lockState === 'unlock_requested' ? handleLockPress : handleUnlockPress}
                size="medium"
                loading={lockLoading}
                style={[styles.actionBtn, styles.lockBtn]}
              />
            )
          )}

          <Button 
            title="المتابعة إلى صور ما بعد الغسيل" 
            variant="primary" 
            onPress={handleProceed} 
            size="large"
            loading={loading}
            disabled={!canProceed}
            style={[styles.actionBtn, !canProceed && styles.actionBtnDisabled]}
          />
          {!canProceed && (
            <Typography
              variant="bodySmall"
              color="textLight"
              align="center"
              style={styles.lockHint}
            >
              يجب قفل السيارة أولاً قبل إنهاء الجلسة
            </Typography>
          )}
        </View>
      </ScrollView>

      {/* Stream Paused Overlay — shown briefly when app returns from background */}
      {isStreamPaused && (
        <View style={styles.pausedOverlay}>
          <View style={styles.pausedBadge}>
            <View style={styles.pausedDot} />
            <Typography variant="h3" style={styles.pausedText}>
              البث متوقف مؤقتاً...
            </Typography>
          </View>
          <Typography variant="body" color="textLight" align="center" style={styles.pausedSubtext}>
            سيستأنف البث تلقائياً عند العودة للتطبيق
          </Typography>
        </View>
      )}

      <SOSButton
        sessionId={sessionId}
        sessionCode={sessionCode}
        agentName={agentProfile?.fullName || 'وكيل'}
        agentCode={agentProfile?.agentCode || ''}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    flexGrow: 1,
    alignItems: 'center',
  },
  liveBadgeContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#FFE5E5',
    paddingVertical: spacing.s,
    paddingHorizontal: spacing.l,
    borderRadius: borderRadii.l,
    marginTop: spacing.xl,
    marginBottom: spacing.s,
  },
  liveIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.error,
    marginLeft: spacing.s,
  },
  liveText: {
    fontWeight: 'bold',
  },
  subtitle: {
    marginBottom: spacing.xxl,
  },
  streamPlaceholder: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#000',
    borderRadius: borderRadii.m,
    overflow: 'hidden',
    marginBottom: spacing.l,
  },
  fallbackView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monitoringNote: {
    marginBottom: spacing.l,
  },
  statusRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.m,
    width: '100%',
    marginBottom: spacing.xxxl,
  },
  statusPill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
    marginLeft: spacing.s,
  },
  instructions: {
    marginBottom: spacing.xxl,
    paddingHorizontal: spacing.m,
  },
  actionContainer: {
    marginTop: 'auto',
    width: '100%',
  },
  actionBtn: {
    width: '100%',
  },
  lockBtn: {
    marginBottom: spacing.m,
    backgroundColor: '#B8860B',
  },
  actionBtnDisabled: {
    opacity: 0.5,
  },
  lockHint: {
    marginTop: spacing.s,
  },
  pausedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  pausedBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#1E1E2E',
    paddingVertical: spacing.m,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadii.l,
    borderWidth: 2,
    borderColor: '#F59E0B',
    marginBottom: spacing.m,
  },
  pausedDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F59E0B',
    marginLeft: spacing.s,
  },
  pausedText: {
    color: '#F59E0B',
    fontWeight: 'bold',
  },
  pausedSubtext: {
    paddingHorizontal: spacing.xl,
    textAlign: 'center',
    color: '#9CA3AF',
  },
  lockedBadge: {
    width: '100%',
    marginBottom: spacing.m,
    backgroundColor: '#DCFCE7',
    borderRadius: borderRadii.m,
    borderWidth: 1,
    borderColor: '#16A34A',
    paddingVertical: spacing.m,
    paddingHorizontal: spacing.l,
    alignItems: 'center',
  },
  lockedBadgeText: {
    color: '#15803D',
    fontWeight: '700',
    textAlign: 'center',
  },
});
