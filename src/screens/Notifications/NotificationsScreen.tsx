import React, { useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typography } from '../../components/Typography';
import { Button } from '../../components/Button';
import { colors } from '../../theme/colors';
import { spacing, borderRadii } from '../../theme/spacing';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { notificationService, AppNotification } from '../../services/notificationService';

export const NotificationsScreen = () => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = async (isRefresh = false) => {
    if (!session?.user?.id) return;
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      
      const data = await notificationService.getUserNotifications(session.user.id);
      setNotifications(data);
    } catch (err: any) {
      setError(err.message || 'فشل تحميل الإشعارات.');
    } finally {
      if (isRefresh) setRefreshing(false);
      else setLoading(false);
    }
  };

  useEffect(() => {
    if (session?.user?.id) {
      fetchNotifications();
    }
  }, [session]);

  const getIconForType = (type: string) => {
    switch (type?.toLowerCase()) {
      case 'assignment': return 'assignment';
      case 'schedule': return 'update';
      case 'alert': return 'warning';
      case 'system': return 'cloud-done';
      default: return 'notifications';
    }
  };

  const formatTime = (dateString: string) => {
    if (!dateString) return '';
    const d = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) return 'الآن';
    if (diffInHours < 24) return `منذ ${diffInHours} ساعة`;
    return d.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' });
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error && !notifications.length) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: spacing.xl }]}>
        <MaterialIcons name="error-outline" size={48} color={colors.error} style={{ marginBottom: spacing.m }} />
        <Typography variant="h3" color="error" align="center">{error}</Typography>
        <Button title="إعادة المحاولة" variant="outline" onPress={() => fetchNotifications()} style={{ marginTop: spacing.l }} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent, 
          { paddingBottom: 40 + insets.bottom }
        ]}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={() => fetchNotifications(true)} 
            tintColor={colors.primary} 
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Typography variant="h2" style={styles.pageTitle}>النشاط الأخير</Typography>
            <Typography variant="bodySmall" color="textLight" style={{textAlign: 'right'}}>
              تحديثات وتنبيهات بخصوص مناوباتك.
            </Typography>
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: 'center', marginTop: 100 }}>
            <MaterialIcons name="notifications-none" size={64} color={colors.border} />
            <Typography variant="h3" color="textLight" style={{ marginTop: spacing.m }}>لا يوجد إشعارات</Typography>
            <Typography variant="bodySmall" color="textLight" align="center" style={{ marginTop: spacing.xs }}>
              أنت على اطلاع دائم!
            </Typography>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, !item.is_read && styles.unreadCard]}>
            <View style={styles.iconContainer}>
              <MaterialIcons 
                name={getIconForType(item.type) as any} 
                size={24} 
                color={!item.is_read ? colors.primary : colors.textLight} 
              />
            </View>
            <View style={styles.contentContainer}>
              <View style={styles.topRow}>
                <Typography variant="h3" style={styles.cardTitle}>{item.title}</Typography>
                <Typography variant="caption" color="textLight">
                  {formatTime(item.created_at || item.sent_at)}
                </Typography>
              </View>
              <Typography variant="bodySmall" color={(!item.is_read ? 'text' : 'textLight')} style={styles.message}>
                {item.message}
              </Typography>
            </View>
            {!item.is_read && <View style={styles.unreadDot} />}
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    padding: spacing.l,
    paddingTop: spacing.l,
  },
  header: {
    marginBottom: spacing.xxl,
    alignItems: 'flex-end',
  },
  pageTitle: {
    fontWeight: '800',
    letterSpacing: 0,
    marginBottom: spacing.xs,
    textAlign: 'right',
  },
  card: {
    flexDirection: 'row-reverse',
    backgroundColor: colors.surfaceLow,
    borderRadius: borderRadii.l,
    padding: spacing.m,
    marginBottom: spacing.m,
    alignItems: 'center',
  },
  unreadCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(115, 92, 0, 0.1)',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceHigh,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.m,
  },
  contentContainer: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  cardTitle: {
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'right',
  },
  message: {
    lineHeight: 20,
    paddingLeft: spacing.m,
    textAlign: 'right',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginRight: spacing.m,
  },
});
