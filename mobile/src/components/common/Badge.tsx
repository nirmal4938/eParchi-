import React from "react";
import { View, Text, StyleSheet, ViewStyle, TextStyle } from "react-native";
import { colors } from "../../theme/colors";
import { typography } from "../../theme/typography";
import { spacing, radii } from "../../theme/spacing";

export type BadgeVariant = "default" | "success" | "warning" | "error" | "primary" | "info";

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = "default",
  style,
  textStyle,
}) => {
  return (
    <View style={[styles.base, styles[variant], style]}>
      <Text style={[styles.text, styles[`text_${variant}`], textStyle]}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xxs + 1,
    borderRadius: radii.sm,
    alignSelf: "flex-start",
  },
  text: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
  },
  default: {
    backgroundColor: colors.surfaceSecondary,
  },
  text_default: {
    color: colors.textSecondary,
  },
  primary: {
    backgroundColor: colors.primaryLight,
  },
  text_primary: {
    color: colors.primaryDark,
  },
  success: {
    backgroundColor: colors.successLight,
  },
  text_success: {
    color: colors.successText,
  },
  warning: {
    backgroundColor: colors.warningLight,
  },
  text_warning: {
    color: colors.warningText,
  },
  error: {
    backgroundColor: colors.errorLight,
  },
  text_error: {
    color: colors.errorText,
  },
  info: {
    backgroundColor: colors.infoLight,
  },
  text_info: {
    color: colors.infoText,
  },
});
