import React, { useState, useEffect, useCallback } from 'react';
import {
  View, StyleSheet, ScrollView, ActivityIndicator, Alert,
  Modal, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, BackHandler
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { RootStackParamList } from '../../navigation/types';
import { sessionService } from '../../services/sessionService';
import { locationService } from '../../services/locationService';
import { agoraService } from '../../services/agoraService';
import { agentService, AgentProfile } from '../../services/agentService';
import { SessionData } from '../../components/SessionItem';
import { mapHelper } from '../../utils/mapHelper';
import { MaterialIcons } from '@expo/vector-icons';
import { sendNotification } from '../../utils/sendNotification';
import { supabase } from '../../services/supabaseClient';

type SessionNavProp = NativeStackNavigationProp<RootStackParamList>;

const FAILURE_REASONS = [
  { code: 'customer_not_available', label: 'العميل غير متاح' },
  { code: 'address_incorrect', label: 'العنوان غير صحيح' },
  { code: 'car_not_present', label: 'السيارة غير موجودة' },
  { code: 'weather_issue', label: 'مشكلة في الطقس' },
  { code: 'other', label: 'أخرى' },
];

export const SessionDetailScreen = () => {
  const route = useRoute();
  const nav = useNavigation<SessionNavProp>();
  const insets = useSafeAreaInsets();
  // @ts-ignore
  const { sessionId } = route.params;

  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Local workflow progress (separate from backend session.status)
  const [qrVerified, setQrVerified] = useState(false);
  const [gpsVerified, setGpsVerified] = useState(false);
  const [beforePhotoCount, setBeforePhotoCount] = useState(0);
  const [afterPhotoCount, setAfterPhotoCount] = useState(0);
  const [liveStarted, setLiveStarted] = useState(false);
  // True when the backend shows an un-ended stream (app was killed mid-stream).
  // Used to show the "Resume Live Stream" UI instead of after-photos.
  const [hasActiveStream, setHasActiveStream] = useState(false);

  // Cleanup Agora on unmount (safety net)
  useEffect(() => {
    return () => {
      if (agoraService.isInChannel()) {
        agoraService.leaveChannel().then(() => agoraService.destroy());
      } else if (agoraService.isInitialized()) {
        agoraService.destroy();
      }
    };
  }, []);

  // Fail modal state
  const [failModalVisible, setFailModalVisible] = useState(false);
  const [selectedFailReason, setSelectedFailReason] = useState<string | null>(null);
  const [failNote, setFailNote] = useState('');

  // Agent profile for notifications
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) agentService.getAgentProfile(user.id).then(setAgentProfile).catch(() => null);
    });
  }, []);

  const translateWashType = (type: string) => {
    if (type === 'inside_outside') return 'داخلي و خارجي';
    if (type === 'outside_only') return 'خارجي فقط';
    return type;
  };

  const fetchSession = async () => {
    try {
      const data = await sessionService.getSessionById(sessionId);
      if (data) {
        setSession(data as unknown as SessionData);
        const status = data.status;

        // Rebuild workflow state from real backend truth tables
        if (status === 'en_route' || status === 'started') {
          // Query all three truth sources in parallel
          const [qrOk, gpsOk, mediaCounts] = await Promise.all([
            sessionService.getLatestSuccessfulQRVerification(sessionId),
            sessionService.getLatestSuccessfulGPSVerification(sessionId),
            sessionService.getSessionMediaCounts(sessionId),
          ]);

          setQrVerified(qrOk);
          setGpsVerified(gpsOk);
          setBeforePhotoCount(mediaCounts.beforePhotos);
          setAfterPhotoCount(mediaCounts.afterPhotos);
        }

        // If session is started, check whether the stream was properly ended.
        // If ended_at is NULL on the backend, the app was killed mid-stream.
        if (status === 'started') {
          setLiveStarted(true);
          const activeStream = await sessionService.getActiveStream(sessionId);
          setHasActiveStream(!!activeStream);
        } else {
          setHasActiveStream(false);
        }
      }
    } catch (error) {
      console.error('Error fetching session', error);
      Alert.alert('خطأ', 'تعذر تحميل تفاصيل الجلسة.');
    } finally {
      setLoading(false);
    }
  };

  // --- Consume and clear route params on focus ---
  const consumeRouteParams = useCallback(() => {
    const params = (route.params || {}) as Record<string, any>;
    let consumed = false;

    if (params.qrVerified) {
      setQrVerified(true);
      consumed = true;
    }
    if (params.photosAdded && params.completedStep === 'before_photo') {
      setBeforePhotoCount(params.photosAdded);
      consumed = true;
    } else if (params.photosAdded && params.completedStep === 'after_photo') {
      setAfterPhotoCount(params.photosAdded);
      consumed = true;
    }

    // Clear consumed params so they don't re-trigger
    if (consumed) {
      nav.setParams({
        qrVerified: undefined,
        photosAdded: undefined,
        completedStep: undefined,
      } as any);
    }
  }, [route.params, nav]);

  useEffect(() => {
    const unsub = nav.addListener('focus', async () => {
      await fetchSession();
      consumeRouteParams();

      // STREAM GUARD: If Agora is still active in a channel, the live session
      // is still running. Redirect the agent back to LiveSessionScreen immediately.
      // This handles the case where the agent accidentally navigated away
      // (home button, app switcher, etc.) while the stream was active.
      if (agoraService.isInChannel()) {
        // session state is updated by fetchSession() above.
        // We use a functional ref approach via setSession to read the latest value.
        setSession((latestSession) => {
          if (latestSession) {
            nav.navigate('LiveSession', {
              sessionId,
              sessionCode: (latestSession as any).session_code,
              washType: (latestSession as any).wash_type,
            } as any);
          }
          return latestSession; // no-op state update, just reading latest value
        });
      }
    });
    return unsub;
  }, [nav, sessionId, consumeRouteParams]);

  // --- Strict Session Exit Navigation (Forced Return to Today) ---
  useEffect(() => {
    const exitToToday = () => {
      nav.reset({ index: 0, routes: [{ name: 'Main' }] });
      return true; // Prevent default
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', exitToToday);

    const unsubscribe = nav.addListener('beforeRemove', (e) => {
      // If the user tries to go back (via header button or iOS swipe) we intercept it.
      if (e.data.action.type === 'GO_BACK') {
        e.preventDefault();
        exitToToday();
      }
    });

    return () => {
      backHandler.remove();
      unsubscribe();
    };
  }, [nav]);

  const runAction = async (action: () => Promise<void>) => {
    setActionLoading(true);
    try {
      await action();
    } catch (error: any) {
      Alert.alert('خطأ', error.message || 'فشل الإجراء.');
    } finally {
      setActionLoading(false);
    }
  };

  // --- Actions ---

  const markOnMyWay = () => runAction(async () => {
    await sessionService.markSessionEnRoute(sessionId);
    await sendNotification({
      type: 'system_notice',
      title: '🚗 الوكيل في الطريق',
      message: `الوكيل ${agentProfile?.fullName || 'الوكيل'} (${agentProfile?.agentCode || ''}) في طريقه إلى العميل للجلسة ${(session as any)?.session_code || sessionId}.`,
      targets: ['admin_dashboard', 'supervisor_app'],
      referenceTable: 'sessions',
      referenceId: sessionId,
      actionUrl: '/today-operations',
    });
    await fetchSession();
  });

  const handleQRDone = () => {
    nav.navigate('QRVerification', { sessionId, sessionCode: (session as any)?.session_code });
  };

  const verifyGPS = () => runAction(async () => {
    const coords = await locationService.getCurrentCoords();
    if (!coords) throw new Error('تعذر جلب إحداثيات GPS.');
    const res = await sessionService.verifySessionGPS(sessionId, coords.latitude, coords.longitude);
    if (!res.within_allowed_range) {
      throw new Error(`تم رفض GPS. المسافة: ${Math.round(res.distance_meters)}متر (المسموح به: ${res.allowed_radius_meters}متر)`);
    }
    setGpsVerified(true);
  });

  const navigateToCamera = (photoStep: 'before_photo' | 'after_photo') =>
    nav.navigate('CameraCapture', { sessionId, sessionCode: (session as any)?.session_code, step: photoStep });

  /**
   * Rejoin an existing Agora channel after app was killed mid-stream.
   * Does NOT call startWashSession/startSessionStream (already done).
   * Just re-initializes the engine locally and rejoins the same channel.
   */
  const resumeLiveSession = () => runAction(async () => {
    // Fetch a fresh token (original may have expired)
    const token = await sessionService.getAgoraToken(sessionId, 'broadcaster');
    // Small delay to ensure any camera locks are released
    await new Promise(resolve => setTimeout(resolve, 500));
    // Re-initialize Agora engine (it is null after app kill)
    if (!agoraService.isInitialized()) await agoraService.initialize();
    // Rejoin the same channel — channel name is deterministic from sessionId
    if (!agoraService.isInChannel()) await agoraService.joinChannel(sessionId, token);
    setLiveStarted(true);
    nav.navigate('LiveSession', {
      sessionId,
      sessionCode: (session as any)?.session_code,
      washType: (session as any)?.wash_type,
    } as any);
  });

  const startWash = () => runAction(async () => {
    // 1. Backend: mark session as started + register stream
    await sessionService.startWashSession(sessionId);
    await sessionService.startSessionStream(sessionId);

    // 2. Agora: Fetch token, wait 1500ms for QR hardware lock to release, initialize engine, and join channel
    const token = await sessionService.getAgoraToken(sessionId, 'broadcaster');
    await new Promise(resolve => setTimeout(resolve, 1500));
    await agoraService.initialize();
    await agoraService.joinChannel(sessionId, token);

    setLiveStarted(true);
    await fetchSession();
    nav.navigate('LiveSession', { sessionId, sessionCode: (session as any)?.session_code, washType: (session as any)?.wash_type } as any);
  });

  const completeSession = () => runAction(async () => {
    // 1. Agora: leave and destroy
    await agoraService.leaveChannel();
    await agoraService.destroy();

    // 2. Backend: end stream + complete session
    await sessionService.endSessionStream(sessionId);
    await sessionService.completeSession(sessionId);

    // 3. Notify admin/supervisor
    await sendNotification({
      type: 'system_notice',
      title: '✅ تمت الجلسة بنجاح',
      message: `الوكيل ${agentProfile?.fullName || 'الوكيل'} (${agentProfile?.agentCode || ''}) أتم الجلسة ${(session as any)?.session_code || sessionId} بنجاح.`,
      targets: ['admin_dashboard', 'supervisor_app'],
      referenceTable: 'sessions',
      referenceId: sessionId,
      actionUrl: '/today-operations',
    });
    
    // Completely reset the stack to jump back to Today tab without a back-history loop
    nav.reset({
      index: 0,
      routes: [{ name: 'Main' }],
    });
  });

  // --- Fail modal handlers ---
  const openFailModal = () => {
    setSelectedFailReason(null);
    setFailNote('');
    setFailModalVisible(true);
  };

  const submitFail = () => runAction(async () => {
    if (!selectedFailReason) {
      Alert.alert('خطأ', 'الرجاء تحديد سبب الإلغاء.');
      return;
    }
    // Agora cleanup if live was started
    if (liveStarted) {
      await agoraService.leaveChannel();
      await agoraService.destroy();
      await sessionService.endSessionStream(sessionId);
    }
    await sessionService.failSession(sessionId, selectedFailReason, failNote);

    // Notify admin/supervisor
    await sendNotification({
      type: 'agent_request',
      title: '❌ جلسة فاشلة',
      message: `الوكيل ${agentProfile?.fullName || 'الوكيل'} (${agentProfile?.agentCode || ''}) أبلغ عن فشل الجلسة ${(session as any)?.session_code || sessionId}. السبب: ${selectedFailReason}.`,
      targets: ['admin_dashboard', 'supervisor_app'],
      referenceTable: 'sessions',
      referenceId: sessionId,
      actionUrl: '/today-operations',
    });

    setFailModalVisible(false);
    
    // Completely reset the stack to jump back to Today tab securely
    nav.reset({
      index: 0,
      routes: [{ name: 'Main' }],
    });
  });

  // --- Render ---

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>;
  if (!session) return <View style={styles.center}><Typography>الجلسة غير موجودة</Typography></View>;

  const status = session.status;

  const getWorkflowLabel = (): string => {
    if (status === 'confirmed') return 'مؤكدة';
    if (status === 'en_route' && !qrVerified) return 'في الطريق - تحقق من QR';
    if (status === 'en_route' && qrVerified && !gpsVerified) return 'في الطريق - تحقق من GPS';
    if (status === 'en_route' && gpsVerified && beforePhotoCount < 4) return 'في الطريق - صور ما قبل الغسيل';
    if (status === 'en_route' && beforePhotoCount >= 4) return 'جاهز للبدء';
    if (status === 'started' && afterPhotoCount < 4) return 'قيد التقدم - صور ما بعد الغسيل';
    if (status === 'started' && afterPhotoCount >= 4) return 'جاهز للإكمال';
    if (status === 'completed') return 'مكتملة';
    if (status === 'failed') return 'فشلت';
    return status.replace('_', ' ').toUpperCase();
  };

  const renderActions = () => {
    if (status === 'confirmed') {
      return <Button title="أنا في طريقي" onPress={markOnMyWay} loading={actionLoading} />;
    }

    if (status === 'en_route') {
      if (!qrVerified) {
        return <Button title="الخطوة ١: التحقق من رمز QR" onPress={handleQRDone} />;
      }
      if (!gpsVerified) {
        return <Button title="الخطوة ٢: التحقق من موقع GPS" onPress={verifyGPS} loading={actionLoading} />;
      }
      if (beforePhotoCount < 4) {
        return (
          <View>
            <Typography variant="bodySmall" color="textLight" align="center" style={{ marginBottom: spacing.s }}>
              صور ما قبل الغسيل: {beforePhotoCount}/4
            </Typography>
            <Button title="الخطوة ٣: التقاط صور ما قبل الغسيل" onPress={() => navigateToCamera('before_photo')} />
          </View>
        );
      }
      return <Button title="الخطوة ٤: بدء الغسيل والبث المباشر" variant="primary" onPress={startWash} loading={actionLoading} />;
    }

    if (status === 'started') {
      // ── App-Kill Recovery ─────────────────────────────────────────────────
      // If the backend shows an un-ended stream AND Agora is not in channel
      // locally, the agent's app was killed mid-stream. Show a prominent
      // warning and a button to rejoin the stream instead of after-photos.
      if (hasActiveStream && !agoraService.isInChannel()) {
        return (
          <View>
            <View style={styles.activeStreamWarning}>
              <Typography variant="body" style={styles.activeStreamWarningTitle}>
                ⚠️ البث المباشر لا يزال نشطاً
              </Typography>
              <Typography variant="bodySmall" color="textLight" style={styles.activeStreamWarningBody}>
                تم الكشف عن جلسة بث نشطة لم تُنهَ بشكل صحيح. يجب العودة إلى البث
                قبل الانتقال إلى صور ما بعد الغسيل.
              </Typography>
            </View>
            <Button
              title="▶ العودة إلى البث المباشر"
              variant="primary"
              onPress={resumeLiveSession}
              loading={actionLoading}
              style={{ marginBottom: spacing.m }}
            />
            <Button
              title="إلغاء الجلسة"
              variant="danger"
              onPress={openFailModal}
              loading={actionLoading}
            />
          </View>
        );
      }
      // ── Normal after-stream flow ──────────────────────────────────────────
      if (afterPhotoCount < 4) {
        return (
          <View>
            <Typography variant="bodySmall" color="textLight" align="center" style={{ marginBottom: spacing.s }}>
              صور ما بعد الغسيل: {afterPhotoCount}/4
            </Typography>
            <Button title="التقاط صور ما بعد الغسيل" onPress={() => navigateToCamera('after_photo')} />
            <View style={{ marginTop: spacing.m }}>
              <Button title="إلغاء الجلسة" variant="danger" onPress={openFailModal} loading={actionLoading} />
            </View>
          </View>
        );
      }
      return (
        <View style={styles.buttonRow}>
          <Button title="إكمال الجلسة" style={styles.actionBtn} onPress={completeSession} loading={actionLoading} />
          <Button title="إلغاء الجلسة" variant="danger" style={styles.actionBtn} onPress={openFailModal} loading={actionLoading} />
        </View>
      );
    }

    if (status === 'completed') {
      return <Typography variant="h3" color="success" align="center">اكتملت الجلسة</Typography>;
    }
    if (status === 'failed') {
      return <Typography variant="h3" color="error" align="center">فشلت الجلسة</Typography>;
    }

    return <Typography align="center">الحالة: {status}</Typography>;
  };

  const renderFailModal = () => (
    <Modal
      visible={failModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setFailModalVisible(false)}
    >
      <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalContent}>
          <Typography variant="h3" style={styles.modalTitle}>إلغاء الجلسة</Typography>
          <Typography variant="bodySmall" color="textLight" style={styles.modalSubtitle}>
            حدد سبباً وأضف ملاحظة اختيارية.
          </Typography>

          <View style={styles.reasonList}>
            {FAILURE_REASONS.map((r) => {
              const isSelected = selectedFailReason === r.code;
              return (
                <TouchableOpacity
                  key={r.code}
                  style={[styles.reasonChip, isSelected && styles.reasonChipSelected]}
                  onPress={() => setSelectedFailReason(r.code)}
                  activeOpacity={0.7}
                >
                  <Typography
                    variant="bodySmall"
                    color={isSelected ? 'white' : 'text'}
                    style={isSelected ? styles.reasonTextSelected : undefined}
                  >
                    {r.label}
                  </Typography>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            style={styles.noteInput}
            placeholder="ملاحظة إضافية (اختياري)"
            placeholderTextColor={colors.textLight}
            value={failNote}
            onChangeText={setFailNote}
            multiline
            numberOfLines={3}
          />

          <View style={styles.modalButtons}>
            <Button
              title="تأكيد الإلغاء"
              variant="danger"
              style={styles.modalBtn}
              onPress={submitFail}
              loading={actionLoading}
              disabled={!selectedFailReason}
            />
            <Button
              title="إلغاء"
              variant="outline"
              style={styles.modalBtn}
              onPress={() => setFailModalVisible(false)}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={[
          styles.content, 
          { paddingBottom: Math.max(insets.bottom + 20, 48) }
        ]}
      >
        <Card style={styles.summaryCard}>
          <Typography variant="h2" style={{ textAlign: 'right' }}>الجلسة {(session as any).session_code}</Typography>
          <Typography variant="body" color="textLight" style={{ textAlign: 'right' }}>العميل: {session.customer_name}</Typography>
          <Typography variant="body" color="textLight" style={{ textAlign: 'right' }}>
            السياره: {session.vehicle_make} {session.vehicle_model} (<Typography style={{ writingDirection: 'ltr' }}>{session.license_plate}</Typography>)
          </Typography>
          <Typography variant="body" color="textLight" style={{ textAlign: 'right' }}>نوع الغسيل: {translateWashType(session.wash_type)}</Typography>
          
          <View style={styles.addressRow}>
            <TouchableOpacity 
              activeOpacity={0.7}
              onPress={() => mapHelper.openMaps(session.latitude, session.longitude, session.customer_name + ' Vehicle')}
              style={styles.navigateBtn}
            >
              <MaterialIcons name="navigation" size={14} color={colors.primary} />
              <Typography variant="caption" style={styles.navigateBtnText}>
                فتح في الخرائط
              </Typography>
            </TouchableOpacity>
            <Typography
              variant="bodySmall"
              color="textLight"
              style={styles.addressText}
              numberOfLines={0}
            >
              {session.address}
            </Typography>
          </View>
          
          <View style={styles.divider} />
          <Typography variant="h3" color="primary" style={{ textAlign: 'right' }}>{getWorkflowLabel()}</Typography>
        </Card>

        <View style={styles.actionContainer}>
          {renderActions()}
        </View>
      </ScrollView>

      {renderFailModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: spacing.l, paddingBottom: spacing.xxxl },
  summaryCard: { marginBottom: spacing.xl },
  addressRow: { 
    flexDirection: 'row', 
    alignItems: 'flex-start', 
    justifyContent: 'space-between', 
    marginTop: spacing.s,
    flexWrap: 'wrap',
    gap: spacing.s,
  },
  addressText: { 
    flex: 1,
    flexShrink: 1,
    marginLeft: spacing.s,
    textAlign: 'right',
    flexWrap: 'wrap',
  },
  navigateBtn: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    borderRadius: borderRadii.m,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navigateBtnText: {
    color: colors.primary,
    fontWeight: '700',
    marginRight: 4,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.m },
  actionContainer: { marginTop: spacing.m },
  buttonRow: { flexDirection: 'row-reverse', justifyContent: 'space-between' },
  actionBtn: { flex: 0.48 },
  activeStreamWarning: {
    backgroundColor: '#FEF3C7',
    borderWidth: 2,
    borderColor: '#F59E0B',
    borderRadius: borderRadii.m,
    padding: spacing.m,
    marginBottom: spacing.m,
  },
  activeStreamWarningTitle: {
    color: '#92400E',
    fontWeight: '700',
    textAlign: 'right',
    marginBottom: spacing.xs,
  },
  activeStreamWarningBody: {
    textAlign: 'right',
    color: '#78350F',
    lineHeight: 20,
  },

  // Fail modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadii.xl,
    borderTopRightRadius: borderRadii.xl,
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  modalTitle: {
    marginBottom: spacing.xs,
    textAlign: 'right',
  },
  modalSubtitle: {
    marginBottom: spacing.l,
    textAlign: 'right',
  },
  reasonList: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: spacing.s,
    marginBottom: spacing.l,
  },
  reasonChip: {
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    borderRadius: borderRadii.m,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  reasonChipSelected: {
    backgroundColor: colors.error,
    borderColor: colors.error,
  },
  reasonTextSelected: {
    fontWeight: '600',
  },
  noteInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadii.m,
    padding: spacing.m,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.background,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: spacing.l,
    textAlign: 'right',
  },
  modalButtons: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
  },
  modalBtn: {
    flex: 0.48,
  },
});
