import React from 'react';
import { TouchableOpacity, ActivityIndicator, StyleSheet, TouchableOpacityProps, View } from 'react-native';
import { Typography } from './Typography';
import { colors } from '../theme/colors';
import { spacing, borderRadii } from '../theme/spacing';

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'small' | 'medium' | 'large';
  loading?: boolean;
  leftIcon?: React.ReactNode;
  textStyle?: object;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  size = 'medium',
  loading = false,
  leftIcon,
  style,
  textStyle,
  disabled,
  ...rest
}) => {
  const getBackgroundColor = () => {
    if (disabled) return colors.border;
    if (variant === 'primary') return colors.primary;
    if (variant === 'secondary') return colors.text;
    if (variant === 'danger') return colors.error;
    return colors.transparent;
  };

  const getTextColor = () => {
    if (disabled) return 'textLight';
    if (variant === 'outline') return 'primary';
    return 'white';
  };

  const getBorder = () => {
    if (variant === 'outline') {
      return { borderWidth: 1, borderColor: disabled ? colors.border : colors.primary };
    }
    return {};
  };

  const getPadding = () => {
    if (size === 'small') return { paddingVertical: spacing.s, paddingHorizontal: spacing.m };
    if (size === 'large') return { paddingVertical: spacing.l, paddingHorizontal: spacing.xl };
    return { paddingVertical: spacing.m, paddingHorizontal: spacing.l };
  };

  return (
    <TouchableOpacity
      disabled={disabled || loading}
      style={[
        styles.button,
        { backgroundColor: getBackgroundColor() },
        getBorder(),
        getPadding(),
        style,
      ]}
      activeOpacity={0.8}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={colors[getTextColor()]} />
      ) : (
        <View style={styles.content}>
          {leftIcon && <View style={styles.iconContainer}>{leftIcon}</View>}
          <Typography variant="body" color={getTextColor()} style={[styles.text, textStyle]}>
            {title}
          </Typography>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    borderRadius: borderRadii.l,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row-reverse',
  },
  content: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontWeight: '600',
  },
  iconContainer: {
    marginLeft: spacing.s,
  },
});
