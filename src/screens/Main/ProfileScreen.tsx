import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../contexts/AuthContext';
import { MaterialIcons } from '@expo/vector-icons';
import { agentService, AgentProfile } from '../../services/agentService';

type ProfileNavProp = NativeStackNavigationProp<RootStackParamList>;

export const ProfileScreen = () => {
  const insets = useSafeAreaInsets();
  const bottomPadding = 90 + (insets.bottom > 0 ? insets.bottom : 20); // Extra 10px breathing room for bottom
  const { session, signOut } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [profile, setProfile] = useState<AgentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const fetchProfile = async () => {
      if (!session?.user?.id) return;
      try {
        setLoading(true);
        setError(null);
        const data = await agentService.getAgentProfile(session.user.id);
        if (mounted) setProfile(data);
      } catch (err: any) {
        if (mounted) setError(err.message || 'Failed to load profile.');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchProfile();
    return () => { mounted = false; };
  }, [session]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to log out.');
    } finally {
      if (loggingOut) setLoggingOut(false);
    }
  };

  const InfoRow = ({ icon, label, value }: { icon: any, label: string, value: string }) => (
    <View style={styles.infoRow}>
      <View style={styles.iconContainer}>
        <MaterialIcons name={icon} size={20} color={colors.textLight} />
      </View>
      <View style={styles.infoTextContainer}>
        <Typography variant="caption" style={styles.infoLabel}>{label}</Typography>
        <Typography variant="body" style={styles.infoValue}>{value}</Typography>
      </View>
    </View>
  );

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: spacing.xl }]}>
        <MaterialIcons name="error-outline" size={48} color={colors.error} style={{ marginBottom: spacing.m }} />
        <Typography variant="h3" color="error" align="center">{error || 'الملف الشخصي غير موجود.'}</Typography>
        <Button title="إعادة المحاولة" variant="outline" onPress={() => { setLoading(true); setError(null); }} style={{ marginTop: spacing.l }} />
        <Button title="تسجيل الخروج" variant="danger" onPress={handleLogout} style={{ marginTop: spacing.m }} />
      </View>
    );
  }

  const roleDisplay = profile.role === 'leader' ? 'OPERATIONAL ADMIN' : profile.role.toUpperCase();
  const nameDisplay = profile.fullName || 'وكيل غير معروف';
  const displayId = profile.agentCode || 'UNKNOWN'; 

  return (
    <ScrollView 
      style={styles.container} 
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top, spacing.xxl),
          paddingBottom: bottomPadding
        }
      ]}
    >
      <View style={styles.header}>
        <View style={styles.avatarMain}>
          <Typography variant="h1" style={styles.avatarTextMain}>
            {nameDisplay.charAt(0)}
          </Typography>
          {profile.isActive && <View style={styles.activeBadge} />}
        </View>
        <Typography variant="h2" style={styles.agentName}>{nameDisplay}</Typography>
        <Typography variant="caption" style={styles.agentRole}>{roleDisplay}</Typography>
        <View style={styles.idBadge}>
          <Typography variant="caption" style={styles.idText}>رقم الوكيل: </Typography>
          <Typography variant="caption" style={[styles.idText, { writingDirection: 'ltr' }]}>{displayId}</Typography>
        </View>
      </View>

      <View style={styles.cardGroup}>
        <Typography variant="caption" style={styles.sectionTitle}>تفاصيل الاتصال</Typography>
        <View style={styles.detailCard}>
          <InfoRow icon="email" label="البريد الإلكتروني" value={profile.email || 'غير متوفر'} />
          <View style={styles.divider} />
          <InfoRow icon="phone" label="رقم الهاتف" value={profile.phoneNumber || 'غير متوفر'} />
        </View>
      </View>

      <View style={styles.cardGroup}>
        <Typography variant="caption" style={styles.sectionTitle}>معلومات العمل</Typography>
        <View style={styles.detailCard}>
          <InfoRow icon="calendar-today" label="عضو منذ" value={formatDate(profile.createdAt)} />
        </View>
      </View>

      <Button
        title="تسجيل خروج آمن"
        variant="outline"
        onPress={handleLogout}
        loading={loggingOut}
        style={styles.logoutButton}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.l,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  avatarMain: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.secondaryContainer,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.m,
    position: 'relative',
  },
  avatarTextMain: {
    color: colors.primary,
    fontSize: 40,
    fontWeight: '800',
  },
  activeBadge: {
    position: 'absolute',
    bottom: 4,
    right: 8,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.success,
    borderWidth: 3,
    borderColor: colors.background,
  },
  agentName: {
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
  },
  agentRole: {
    color: colors.textLight,
    fontWeight: '600',
    marginTop: 4,
  },
  idBadge: {
    marginTop: spacing.m,
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: spacing.m,
    paddingVertical: 6,
    borderRadius: borderRadii.l,
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  idText: {
    color: colors.textLight,
    fontWeight: '800',
    letterSpacing: 0,
    fontSize: 10,
  },
  cardGroup: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    color: colors.textLight,
    fontWeight: '800',
    letterSpacing: 0,
    marginBottom: spacing.m,
    marginRight: 4,
    textAlign: 'right',
  },
  detailCard: {
    backgroundColor: colors.surfaceLow,
    borderRadius: borderRadii.l,
    padding: spacing.m,
  },
  infoRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: spacing.s,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.m,
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    color: colors.textLight,
    fontWeight: '600',
    marginBottom: 2,
    fontSize: 11,
    textAlign: 'right',
  },
  infoValue: {
    fontWeight: '700',
    color: colors.text,
    textAlign: 'right',
    writingDirection: 'ltr', // specifically protecting internal elements like emails/numbers
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
    marginRight: 56, // Align with text
  },
  logoutButton: {
    marginTop: spacing.l,
    borderColor: colors.error,
    borderWidth: 1.5,
  },
});
