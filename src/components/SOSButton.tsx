import React, { useState } from 'react';
import { TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Text } from 'react-native';
import { sendNotification } from '../utils/sendNotification';

interface SOSButtonProps {
  sessionId: string;
  sessionCode: string;
  agentName: string;
  agentCode: string;
  onPress?: () => void;
}

export const SOSButton: React.FC<SOSButtonProps> = ({
  sessionId,
  sessionCode,
  agentName,
  agentCode,
  onPress,
}) => {
  const [sending, setSending] = useState(false);

  const handleSOS = () => {
    Alert.alert(
      '🆘 طلب مساعدة',
      'هل تريد إرسال طلب مساعدة؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'إرسال',
          style: 'destructive',
          onPress: async () => {
            if (sending) return;
            setSending(true);
            try {
              await sendNotification({
                type: 'agent_request',
                title: '🆘 طلب مساعدة عاجل',
                message: `الوكيل ${agentName} (${agentCode}) يحتاج إلى مساعدة في الجلسة ${sessionCode}. يرجى التواصل معه فوراً.`,
                targets: ['admin_dashboard', 'supervisor_app'],
                referenceTable: 'sessions',
                referenceId: sessionId,
                actionUrl: '/today-operations',
              });
              onPress?.();
              Alert.alert(
                'تم الإرسال ✅',
                'تم إرسال طلب المساعدة. سيتواصل معك المشرف قريباً.'
              );
            } catch (e: any) {
              Alert.alert('خطأ', 'تعذر إرسال طلب المساعدة. حاول مرة أخرى.');
            } finally {
              setSending(false);
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={handleSOS}
      activeOpacity={0.8}
      disabled={sending}
    >
      {sending ? (
        <ActivityIndicator color="#FFFFFF" size="small" />
      ) : (
        <Text style={styles.label}>SOS</Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    bottom: 28,
    left: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    // Shadow for visibility
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 6,
    zIndex: 999,
  },
  label: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.5,
  },
});
