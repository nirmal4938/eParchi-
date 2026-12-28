import React from "react";
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
} from "react-native";
import { colors } from "../../theme/colors";
import { typography } from "../../theme/typography";
import { spacing, radii } from "../../theme/spacing";
import { shadows } from "../../theme/shadows";

export type ButtonVariant = "primary" | "outline" | "quiet" | "danger" | "success" | "whatsapp";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  style,
  textStyle,
}) => {
  const isInteractive = !disabled && !loading;

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={isInteractive ? onPress : undefined}
      disabled={!isInteractive}
      style={[
        styles.base,
        styles[variant],
        styles[`size_${size}`],
        disabled && styles.disabled,
        variant === "primary" && !disabled && shadows.sm,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={
            variant === "outline" || variant === "quiet"
              ? colors.primary
              : colors.textInverse
          }
        />
      ) : (
        <>
          {leftIcon && <>{leftIcon}</>}
          <Text
            style={[
              styles.text,
              styles[`text_${variant}`],
              styles[`textSize_${size}`],
              disabled && styles.textDisabled,
              textStyle,
            ]}
          >
            {title}
          </Text>
          {rightIcon && <>{rightIcon}</>}
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    gap: spacing.sm,
  },
  size_sm: {
    height: 36,
    paddingHorizontal: spacing.md,
  },
  size_md: {
    height: 48,
    paddingHorizontal: spacing.base,
  },
  size_lg: {
    height: 54,
    paddingHorizontal: spacing.xl,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  outline: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  quiet: {
    backgroundColor: "transparent",
  },
  danger: {
    backgroundColor: colors.error,
  },
  success: {
    backgroundColor: colors.success,
  },
  whatsapp: {
    backgroundColor: colors.whatsapp,
  },
  disabled: {
    backgroundColor: colors.border,
    borderColor: colors.border,
    opacity: 0.6,
  },
  text: {
    fontWeight: typography.fontWeights.semibold,
    textAlign: "center",
  },
  textSize_sm: {
    fontSize: typography.fontSizes.sm,
  },
  textSize_md: {
    fontSize: typography.fontSizes.base,
  },
  textSize_lg: {
    fontSize: typography.fontSizes.md,
  },
  text_primary: {
    color: colors.textInverse,
  },
  text_outline: {
    color: colors.textPrimary,
  },
  text_quiet: {
    color: colors.primary,
  },
  text_danger: {
    color: colors.textInverse,
  },
  text_success: {
    color: colors.textInverse,
  },
  text_whatsapp: {
    color: colors.textInverse,
  },
  textDisabled: {
    color: colors.textMuted,
  },
});
