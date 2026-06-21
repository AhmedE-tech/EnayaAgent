import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, Alert, BackHandler, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, TextInput } from 'react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { sessionService } from '../../services/sessionService';
import { locationService } from '../../services/locationService';
import { MaterialIcons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { agentService, AgentProfile } from '../../services/agentService';
import { SOSButton } from '../../components/SOSButton';
import { sendNotification } from '../../utils/sendNotification';

const FAILURE_REASONS = [
  { code: 'customer_not_available', label: 'العميل غير متوفر' },
  { code: 'address_incorrect', label: 'العنوان غير صحيح' },
  { code: 'car_not_present', label: 'السيارة غير موجودة' },
  { code: 'weather_issue', label: 'ظروف جوية سيئة' },
  { code: 'other', label: 'أخرى' },
];

export const QRVerificationScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  // @ts-ignore
  const { sessionId, sessionCode } = route.params || { sessionId: '', sessionCode: '' };
  
  const [enteredCode, setEnteredCode] = useState('EN-26-');
  const [loading, setLoading] = useState(false);
  const [useCamera, setUseCamera] = useState(true);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraActive, setCameraActive] = useState(true);

  const [failModalVisible, setFailModalVisible] = useState(false);
  const [selectedFailReason, setSelectedFailReason] = useState<string | null>(null);
  const [failNote, setFailNote] = useState('');
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) agentService.getAgentProfile(user.id).then(setAgentProfile).catch(() => null);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Re-activate camera when screen comes into focus
      setCameraActive(true);
      return () => {
        // Deactivate camera when navigating away to release hardware lock
        setCameraActive(false);
      };
    }, [])
  );

  useEffect(() => {
    const exitToToday = () => {
      navigation.reset({ index: 0, routes: [{ name: 'Main' }] } as any);
      return true;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', exitToToday);

    const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
      if (e.data.action.type === 'GO_BACK') {
        e.preventDefault();
        exitToToday();
      }
    });

    return () => {
      backHandler.remove();
      unsubscribe();
    };
  }, [navigation]);

  const executeVerification = async (code: string) => {
    if (!code) {
      Alert.alert('خطأ', 'رمز غير صالح أو فارغ.');
      return;
    }

    setLoading(true);
    try {
      let stickerId = code;
      const vIndex = code.indexOf('/v/');
      if (vIndex !== -1) {
        stickerId = code.substring(vIndex + 3);
      }

      const { data, error } = await supabase.rpc('verify_agent_qr_scan', {
        p_scan_value: stickerId,
        p_session_id: sessionId
      });

      if (error) throw error;

      if (data?.verified) {
        navigation.navigate('SessionDetail' as any, { sessionId, qrVerified: true });
      } else {
        let errorMessage = data?.error_message || 'رمز غير صالح أو تم رفض الوحدة لهذه الجلسة.';
        
        switch (data?.error_message) {
          case 'QR sticker not found or not active':
            errorMessage = 'هذا الرمز غير معروف. يرجى التحقق من الملصق والمحاولة مرة أخرى.';
            break;
          case 'QR does not match this vehicle':
            errorMessage = 'هذا الرمز يخص مركبة مختلفة. يرجى مسح ملصق السيارة الصحيحة.';
            break;
          case 'You are not assigned to this session':
            errorMessage = 'هذه الجلسة غير مخصصة لك. يرجى التواصل مع المشرف.';
            break;
          case 'Session not found':
            errorMessage = 'خطأ في الجلسة. يرجى الرجوع وإعادة فتح الجلسة.';
            break;
        }

        Alert.alert('فشل التحقق', errorMessage);
      }
    } catch (e: any) {
      Alert.alert('فشل التحقق', e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleManualSubmit = () => {
    executeVerification(enteredCode);
  };

  const openFailModal = () => {
    setSelectedFailReason(null);
    setFailNote('');
    setFailModalVisible(true);
  };

  const submitFail = async () => {
    if (!selectedFailReason) {
      Alert.alert('خطأ', 'الرجاء تحديد سبب الإلغاء.');
      return;
    }
    setLoading(true);
    try {
      await sessionService.failSession(sessionId, selectedFailReason, failNote);
      await sendNotification({
        type: 'agent_request',
        title: '❌ جلسة فاشلة',
        message: `الوكيل ${agentProfile?.fullName || 'وكيل'} (${agentProfile?.agentCode || ''}) أبلغ عن فشل الجلسة ${sessionCode || sessionId}. السبب: ${selectedFailReason}.`,
        targets: ['admin_dashboard', 'supervisor_app'],
        referenceTable: 'sessions',
        referenceId: sessionId,
        actionUrl: '/today-operations',
      });
      setFailModalVisible(false);
      navigation.reset({
        index: 0,
        routes: [{ name: 'Main' }],
      } as any);
    } catch (e: any) {
      Alert.alert('فشل', e.message || 'حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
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
              loading={loading}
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

  const handleCodeChange = (text: string) => {
    if (!text.startsWith('EN-26-')) {
      setEnteredCode('EN-26-');
      return;
    }
    setEnteredCode(text);
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (loading) return; 
    executeVerification(data);
  };

  // If no permission object exists yet
  if (!permission) {
    return <View style={styles.container} />;
  }

  // Active Camera UI
  if (useCamera) {
    if (!permission.granted) {
      return (
        <View style={styles.container}>
          <Typography variant="h2" align="center" style={styles.title}>يلزم الوصول إلى الكاميرا</Typography>
          <Typography variant="body" color="textLight" align="center" style={styles.subtitle}>
            نحتاج إلى الوصول إلى الكاميرا لمسح رمز QR الخاص بالمركبة.
          </Typography>
          <Button title="منح الإذن" onPress={requestPermission} style={styles.simButton} />
          <Button title="إدخال الرمز يدوياً" variant="outline" onPress={() => setUseCamera(false)} style={{marginTop: spacing.m, width: '100%'}} />
        </View>
      );
    }

    return (
      <View style={styles.containerCamera}>
        {cameraActive ? (
          <CameraView 
            style={StyleSheet.absoluteFillObject} 
            facing="back"
            onBarcodeScanned={loading ? undefined : handleBarcodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: ['qr'],
            }}
          />
        ) : (
          <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'black' }]} />
        )}
        
        <View style={styles.overlay}>
          <View style={styles.headerBlock}>
            <Typography variant="h2" color="white" align="center">امسح رمز QR للوحدة</Typography>
            <Typography variant="bodySmall" color="white" align="center" style={{opacity: 0.8, marginTop: 4}}>
              قم بمحاذاة الرمز داخل الإطار
            </Typography>
          </View>
          
          <View style={styles.scannerOutline} />

          <View style={styles.footerBlock}>
            <TouchableOpacity style={styles.manualBtnBox} onPress={() => setUseCamera(false)}>
              <MaterialIcons name="keyboard" size={20} color={colors.white} />
              <Typography variant="body" color="white" style={styles.manualBtnText}>
                إدخال الرمز يدوياً
              </Typography>
            </TouchableOpacity>
            
            <Button
              title="الإبلاغ عن فشل الجلسة"
              variant="outline"
              style={{ marginTop: spacing.l, borderColor: colors.error }}
              textStyle={{ color: colors.error }}
              onPress={openFailModal}
            />
          </View>
        </View>
        {renderFailModal()}
        <SOSButton
          sessionId={sessionId}
          sessionCode={sessionCode || sessionId}
          agentName={agentProfile?.fullName || 'وكيل'}
          agentCode={agentProfile?.agentCode || ''}
        />
      </View>
    );
  }

  // Fallback Manual UI
  return (
    <View style={styles.container}>
      <Typography variant="h2" align="center" style={styles.title}>
        الإدخال اليدوي
      </Typography>
      <Typography variant="body" color="textLight" align="center" style={styles.subtitle}>
        أدخل الرمز الصريح المكتوب أسفل ملصق QR الخاص بالمركبة.
      </Typography>

      <View style={styles.inputFrame}>
        <Input 
          label="رمز الوحدة"
          placeholder="EN-26-XXX-الاسم"
          value={enteredCode}
          onChangeText={handleCodeChange}
          autoCapitalize="characters"
          style={{ textAlign: 'right' }}
        />
      </View>

      <Button 
        title="التحقق من الرمز" 
        onPress={handleManualSubmit} 
        style={styles.simButton}
        loading={loading}
      />

      <TouchableOpacity style={styles.switchModeArea} onPress={() => setUseCamera(true)}>
        <MaterialIcons name="qr-code-scanner" size={20} color={colors.primary} />
        <Typography variant="body" color="primary" style={styles.switchModeText}>
          التبديل إلى مسح الكاميرا
        </Typography>
      </TouchableOpacity>

      <Button
        title="الإبلاغ عن فشل الجلسة"
        variant="outline"
        style={{ marginTop: spacing.xxl, width: '100%', borderColor: colors.error }}
        textStyle={{ color: colors.error }}
        onPress={openFailModal}
      />
      {renderFailModal()}
      <SOSButton
        sessionId={sessionId}
        sessionCode={sessionCode || sessionId}
        agentName={agentProfile?.fullName || 'وكيل'}
        agentCode={agentProfile?.agentCode || ''}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: spacing.l, alignItems: 'center' },
  containerCamera: { flex: 1, backgroundColor: colors.black },
  title: { marginTop: spacing.xl, marginBottom: spacing.s },
  subtitle: { marginBottom: spacing.xxxl },
  inputFrame: { width: '100%', marginBottom: spacing.xl },
  simButton: { marginTop: spacing.m, width: '100%' },
  switchModeArea: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.xxxl,
    padding: spacing.m,
  },
  switchModeText: {
    fontWeight: '700',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xxxl,
  },
  headerBlock: {
    paddingTop: spacing.xxl,
  },
  scannerOutline: {
    width: 250,
    height: 250,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: 'transparent',
    borderRadius: borderRadii.l,
    // Poke a hole in the overlay for pure transparency
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 100,
    elevation: 0,
  },
  footerBlock: {
    paddingBottom: spacing.xl,
  },
  manualBtnBox: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.m,
    borderRadius: borderRadii.round,
    gap: 8,
  },
  manualBtnText: {
    fontWeight: '700',
  },
  // Modal styles (copied from SessionDetailScreen)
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
