import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typography } from '../../components/Typography';
import { SessionItem, SessionData } from '../../components/SessionItem';
import { RootStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { supabase } from '../../services/supabaseClient';
import { sessionService } from '../../services/sessionService';
import { agentService, AgentProfile } from '../../services/agentService';
import { MaterialIcons } from '@expo/vector-icons';

type TodayScreenNavProp = NativeStackNavigationProp<RootStackParamList>;

export const TodayScreen = () => {
  const insets = useSafeAreaInsets();
  const bottomPadding = 70 + (insets.bottom > 0 ? insets.bottom : 20); // enough to clear the bottom tab bar

  const navigation = useNavigation<TodayScreenNavProp>();
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSessions = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        console.warn('No user logged in');
        return;
      }

      const [sessionsData, profileData] = await Promise.all([
        sessionService.getTodaySessionsForAgent(user.id),
        agentService.getAgentProfile(user.id).catch(() => null)
      ]);

      if (sessionsData) {
        setSessions(sessionsData as unknown as SessionData[]);
      }
      if (profileData) {
        setAgentProfile(profileData);
      }
    } catch (error) {
      console.error('Error fetching today sessions:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      fetchSessions();
    });
    return unsubscribe;
  }, [navigation]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchSessions();
  };

  const handleSessionPress = (id: string) => {
    navigation.navigate('SessionDetail', { sessionId: id });
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const activeCount = sessions.filter(s => s.status === 'en_route' || s.status === 'started').length;
  const completedCount = sessions.filter(s => s.status === 'completed').length;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Top App Bar */}
      <View style={styles.topAppBar}>
        <View style={styles.agentBrand}>
          <View style={styles.avatar}>
            <Typography variant="caption" style={styles.avatarText}>
              {agentProfile?.fullName ? agentProfile.fullName.charAt(0).toUpperCase() : 'A'}
            </Typography>
          </View>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center' }}>
            <Typography variant="h3" style={styles.brandTitle}>مرحباً </Typography>
            <Typography variant="h3" style={[styles.brandTitle, { writingDirection: 'ltr' }]}>
              {agentProfile?.fullName ? agentProfile.fullName.split(' ')[0] : 'وكيل'}
            </Typography>
          </View>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('Notifications')}>
          <MaterialIcons name="notifications-none" size={28} color={colors.textLight} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, { paddingBottom: bottomPadding }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.overviewHero}>
              <Typography variant="caption" style={styles.overviewLabel}>نظرة عامة يومية</Typography>
              <Typography variant="h1" numberOfLines={1} adjustsFontSizeToFit style={styles.heroTitle}>جدول اليوم</Typography>
            </View>

            <View style={[styles.bentoGrid, { flexDirection: 'row-reverse', gap: 8 }]}>
              <View style={[styles.bentoCard, { borderRightWidth: 4, borderRightColor: colors.primary }]}>
                <Typography variant="caption" style={styles.bentoLabel} numberOfLines={1} adjustsFontSizeToFit>المعينة</Typography>
                <Typography variant="h2">{sessions.length}</Typography>
              </View>
              <View style={styles.bentoCard}>
                <Typography variant="caption" style={styles.bentoLabel} numberOfLines={1} adjustsFontSizeToFit>النشطة</Typography>
                <Typography variant="h2" color="primary">
                  {activeCount < 10 ? `0${activeCount}` : activeCount}
                </Typography>
              </View>
              <View style={styles.bentoCard}>
                <Typography variant="caption" style={styles.bentoLabel} numberOfLines={1} adjustsFontSizeToFit>المكتملة</Typography>
                <Typography variant="h2">
                  {completedCount < 10 ? `0${completedCount}` : completedCount}
                </Typography>
              </View>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <SessionItem session={item} onPress={handleSessionPress} />
        )}
        ListEmptyComponent={
          <Typography variant="body" color="textLight" align="center" style={{marginTop: spacing.xl}}>
            لا توجد جلسات معينة لهذا اليوم.
          </Typography>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  topAppBar: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.l,
    height: 60,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  agentBrand: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.secondaryContainer,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.s,
  },
  avatarText: {
    color: colors.onSecondaryContainer,
    fontWeight: 'bold',
  },
  brandTitle: {
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  listContent: {
    padding: spacing.l,
  },
  header: {
    marginBottom: spacing.xl,
    alignItems: 'flex-end',
  },
  overviewHero: {
    marginBottom: spacing.l,
    alignItems: 'flex-end',
    width: '100%',
  },
  overviewLabel: {
    color: colors.textLight,
    fontWeight: '600',
    letterSpacing: 0,
    marginBottom: spacing.xs,
    textAlign: 'right',
  },
  heroTitle: {
    fontWeight: '800',
    textAlign: 'right',
  },
  bentoGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bentoCard: {
    flex: 1,
    backgroundColor: colors.surfaceLow,
    borderRadius: borderRadii.m,
    padding: spacing.s,
    alignItems: 'flex-end',
  },
  bentoLabel: {
    color: colors.textLight,
    fontWeight: '700',
    letterSpacing: 0,
    marginBottom: spacing.xs,
    fontSize: 10,
  },
});
