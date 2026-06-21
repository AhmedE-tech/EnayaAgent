import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Typography } from './Typography';
import { colors } from '../theme/colors';
import { spacing, borderRadii } from '../theme/spacing';
import { MaterialIcons } from '@expo/vector-icons';

export interface SessionData {
  id: string;
  customer_name: string;
  vehicle_make: string;
  vehicle_model: string;
  license_plate: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  wash_type: string;
  scheduled_time: string;
  status: 'confirmed' | 'en_route' | 'started' | 'completed' | 'failed';
}

export const translateWashType = (type: string) => {
  if (type === 'inside_outside') return 'داخلي و خارجي';
  if (type === 'outside_only') return 'خارجي فقط';
  return type;
};

interface SessionItemProps {
  session: SessionData;
  onPress: (id: string) => void;
}

export const SessionItem: React.FC<SessionItemProps> = ({ session, onPress }) => {
  const isCompleted = session.status === 'completed' || session.status === 'failed';
  const isActive = session.status === 'en_route' || session.status === 'started';

  const getStatusDisplay = () => {
    switch (session.status) {
      case 'confirmed': return { text: 'قادمة', color: colors.textLight };
      case 'en_route': return { text: 'في الطريق', color: colors.primary };
      case 'started': return { text: 'قيد التقدم', color: colors.primary };
      case 'completed': return { text: 'مكتملة', color: colors.success };
      case 'failed': return { text: 'فشلت', color: colors.error };
      default: return { text: 'غير معروف', color: colors.textLight };
    }
  };

  const statusDisplay = getStatusDisplay();

  return (
    <TouchableOpacity 
      onPress={() => onPress(session.id)} 
      activeOpacity={0.9}
      style={[
        styles.card, 
        isCompleted && styles.cardCompleted,
        isActive && styles.cardActive 
      ]}
    >
      <View style={styles.cardLayout}>
        {/* Left Side */}
        <View style={styles.leftColumn}>
          <View style={styles.identityRow}>
            <View style={styles.vehicleThumbnail}>
              <MaterialIcons name="directions-car" size={24} color={colors.textLight} />
            </View>
            <View style={styles.identityText}>
              <Typography variant="h3" style={styles.customerTitle}>
                {session.customer_name}
              </Typography>
              <Typography variant="caption" color="textLight">
                <Typography style={{ writingDirection: 'ltr' }}>{session.license_plate}</Typography> • {session.vehicle_make} {session.vehicle_model}
              </Typography>
            </View>
          </View>
          
          <View style={styles.locationRow}>
            <MaterialIcons name="location-on" size={14} color={colors.textLight} />
            <Typography variant="caption" color="textLight" style={styles.locationText} numberOfLines={1}>
              {session.address}
            </Typography>
          </View>

          <View style={styles.washTypePill}>
            <Typography variant="caption" style={styles.washTypeText}>
              {translateWashType(session.wash_type)}
            </Typography>
          </View>

          {isActive && (
            <View style={styles.openSessionBtn}>
              <Typography variant="caption" style={styles.openSessionText}>افتح الجلسة</Typography>
              <MaterialIcons name="arrow-forward-ios" size={10} color={colors.primary} />
            </View>
          )}
        </View>

        {/* Right Side */}
        <View style={styles.rightColumn}>
          <Typography variant="h3" style={styles.timeText}>
            {session.scheduled_time?.slice(0, 5) || 'يحدد لاحقاً'}
          </Typography>
          <Typography variant="caption" color="textLight" style={styles.timeLabel}>
            {isCompleted ? 'مسجلة' : 'مجدولة'}
          </Typography>
          <Typography variant="caption" style={[styles.statusTag, { color: statusDisplay.color }]}>
            {statusDisplay.text}
          </Typography>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceLow,
    borderRadius: borderRadii.l,
    padding: spacing.l,
    marginBottom: spacing.m,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cardActive: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    elevation: 2,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  cardCompleted: {
    opacity: 0.7,
  },
  cardLayout: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  leftColumn: {
    flex: 1,
    alignItems: 'flex-start',
    paddingRight: spacing.m,
  },
  rightColumn: {
    alignItems: 'flex-end',
    minWidth: 70,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.s,
  },
  vehicleThumbnail: {
    width: 40,
    height: 40,
    borderRadius: borderRadii.m,
    backgroundColor: colors.surfaceHigh,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.s,
  },
  identityText: {
    alignItems: 'flex-start',
  },
  customerTitle: {
    fontWeight: '800',
    lineHeight: 22,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.s,
    gap: 4,
  },
  locationText: {
    flex: 1,
    textAlign: 'left',
  },
  washTypePill: {
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: spacing.s,
    paddingVertical: 4,
    borderRadius: borderRadii.s,
    marginBottom: spacing.xs,
  },
  washTypeText: {
    color: colors.textLight,
    fontWeight: '700',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  openSessionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.s,
  },
  openSessionText: {
    color: colors.primary,
    fontWeight: '800',
    fontSize: 11,
  },
  timeText: {
    fontWeight: '800',
    color: colors.text,
  },
  timeLabel: {
    textAlign: 'right',
    marginBottom: spacing.s,
  },
  statusTag: {
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    fontSize: 11,
  },
});
