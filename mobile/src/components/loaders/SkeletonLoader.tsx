import React, { useEffect, useRef } from "react";
import { View, Animated, StyleSheet, ViewStyle } from "react-native";
import { colors } from "../../theme/colors";
import { spacing, radii } from "../../theme/spacing";

export interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = "100%",
  height = 20,
  borderRadius = radii.sm,
  style,
}) => {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.8,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width: width as unknown as number,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
};

export const SkeletonDashboard: React.FC = () => {
  return (
    <View style={styles.dashboardContainer}>
      <Skeleton height={80} borderRadius={radii.lg} style={styles.mb} />
      <View style={styles.row}>
        <Skeleton width="48%" height={90} borderRadius={radii.lg} />
        <Skeleton width="48%" height={90} borderRadius={radii.lg} />
      </View>
      <Skeleton height={140} borderRadius={radii.lg} style={styles.mt} />
      <Skeleton height={60} borderRadius={radii.md} style={styles.mt} />
      <Skeleton height={60} borderRadius={radii.md} style={styles.mt} />
    </View>
  );
};

export const SkeletonList: React.FC<{ count?: number }> = ({ count = 4 }) => {
  return (
    <View style={styles.listContainer}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={styles.listItem}>
          <Skeleton width="60%" height={18} style={styles.mbXs} />
          <Skeleton width="40%" height={14} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: colors.borderDark,
  },
  dashboardContainer: {
    padding: spacing.base,
  },
  listContainer: {
    padding: spacing.base,
  },
  listItem: {
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  mb: {
    marginBottom: spacing.base,
  },
  mbXs: {
    marginBottom: spacing.xs,
  },
  mt: {
    marginTop: spacing.base,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
