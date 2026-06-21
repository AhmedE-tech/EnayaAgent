import React from 'react';
import { Text, TextProps } from 'react-native';
import { typography } from '../theme/typography';
import { colors } from '../theme/colors';

interface TypographyProps extends TextProps {
  variant?: keyof typeof typography;
  color?: keyof typeof colors;
  align?: 'auto' | 'left' | 'right' | 'center' | 'justify';
}

export const Typography: React.FC<TypographyProps> = ({
  variant = 'body',
  color = 'text',
  align = 'auto',
  style,
  children,
  ...rest
}) => {
  return (
    <Text
      style={[
        typography[variant],
        { color: colors[color], textAlign: align },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
};
