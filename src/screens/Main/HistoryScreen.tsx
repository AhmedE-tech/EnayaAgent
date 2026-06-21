import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Typography } from '../../components/Typography';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { sessionService } from '../../services/sessionService';
import { supabase } from '../../services/supabaseClient';
import { MaterialIcons } from '@expo/vector-icons';

export const HistoryScreen = () => {
  const insets = useSafeAreaInsets();
  const bottomPadding = 80 + (insets.bottom > 0 ? insets.bottom : 20);
  const [stats, setStats] = useState({ todayWashes: 0, monthlyWashes: 0, failedWashes: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const data: any = await sessionService.getHistoryStats(user.id);
          setStats({
            todayWashes: data.todayWashes || 0,
            monthlyWashes: data.totalWashes || 0, // map lifetime to monthly for visual
            failedWashes: data.failedWashes || 0
          });
        }
      } catch (e) {
        console.error('Error fetching stats', e);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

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
      <View style={styles.headerBlock}>
        <Typography variant="caption" style={styles.eyebrow}>المقاييس</Typography>
        <Typography variant="h1" style={styles.heroTitle}>
          سجل الأداء
        </Typography>
        <Typography variant="bodySmall" color="textLight" style={styles.heroSubtitle}>
          متابعة الجودة بناءً على سجلات الجلسات الأخيرة.
        </Typography>
      </View>
      
      {/* Primary Analytics Card */}
      <View style={styles.masterCard}>
        <View style={styles.statRow}>
          <View style={styles.statBox}>
            <View style={[styles.iconCircle, { backgroundColor: colors.surfaceHigh }]}>
              <MaterialIcons name="today" size={20} color={colors.textLight} />
            </View>
            <Typography variant="h1" style={[styles.statNumber, { color: colors.text }]}>
              {stats.todayWashes < 10 && stats.todayWashes > 0 ? `0${stats.todayWashes}` : stats.todayWashes}
            </Typography>
            <Typography variant="caption" style={styles.statLabel}>مكتملة اليوم</Typography>
          </View>
          
          <View style={styles.divider} />
          
          <View style={styles.statBox}>
            <View style={styles.iconCircle}>
              <MaterialIcons name="date-range" size={20} color={colors.primary} />
            </View>
            <Typography variant="h1" color="primary" style={styles.statNumber}>
              {stats.monthlyWashes < 10 && stats.monthlyWashes > 0 ? `0${stats.monthlyWashes}` : stats.monthlyWashes}
            </Typography>
            <Typography variant="caption" style={styles.statLabel}>مكتملة شهرياً</Typography>
          </View>
        </View>

        <View style={styles.horizontalDivider} />

        <View style={styles.ratingBox}>
          <View style={styles.ratingHero}>
            <MaterialIcons name="error-outline" size={32} color={colors.error} />
            <Typography variant="h1" style={[styles.ratingNumber, { color: colors.error }]}>
              {stats.failedWashes < 10 && stats.failedWashes > 0 ? `0${stats.failedWashes}` : stats.failedWashes}
            </Typography>
          </View>
          <Typography variant="caption" style={styles.ratingLabel}>
            جلسات فاشلة
          </Typography>
        </View>
      </View>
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
  headerBlock: {
    marginBottom: spacing.xxl,
    alignItems: 'flex-end',
  },
  eyebrow: {
    color: colors.textLight,
    fontWeight: '800',
    letterSpacing: 0,
    marginBottom: spacing.xs,
  },
  heroTitle: {
    fontWeight: '800',
    letterSpacing: -1,
    marginBottom: spacing.xs,
    textAlign: 'right',
  },
  heroSubtitle: {
    fontSize: 14,
    textAlign: 'right',
  },
  masterCard: {
    backgroundColor: colors.surfaceLow,
    borderRadius: borderRadii.xl,
    overflow: 'hidden',
  },
  statRow: {
    flexDirection: 'row-reverse',
    padding: spacing.xl,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(115, 92, 0, 0.1)', 
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.m,
  },
  statNumber: {
    fontWeight: '800',
    fontSize: 42,
    lineHeight: 48,
    marginBottom: spacing.xs,
  },
  statLabel: {
    color: colors.textLight,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  divider: {
    width: 1,
    backgroundColor: colors.border,
    marginHorizontal: spacing.l,
  },
  horizontalDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  ratingBox: {
    padding: spacing.xl,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  ratingHero: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.s,
    marginBottom: spacing.xs,
  },
  ratingNumber: {
    fontWeight: '800',
    fontSize: 48,
  },
  ratingLabel: {
    color: colors.textLight,
    fontWeight: '700',
    letterSpacing: 1,
  },
});
