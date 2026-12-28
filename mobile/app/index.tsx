import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/features/auth/AuthContext";
import { colors } from "../src/theme/colors";
import { typography } from "../src/theme/typography";
import { spacing } from "../src/theme/spacing";

export default function SplashScreen() {
  const { isAuthenticated, isInitialized } = useAuth();
  const scale = useRef(new Animated.Value(0.85)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
    ]).start();
  }, [scale, opacity]);

  useEffect(() => {
    if (!isInitialized) return;

    const timer = setTimeout(() => {
      if (isAuthenticated) {
        router.replace("/(app)/dashboard");
      } else {
        router.replace("/(auth)/login");
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [isInitialized, isAuthenticated]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[styles.content, { transform: [{ scale }], opacity }]}
      >
        <View style={styles.iconContainer}>
          <Ionicons name="receipt" size={54} color={colors.textInverse} />
        </View>
        <Text style={styles.title}>eParchi</Text>
        <Text style={styles.subtitle}>Digital Billing & Inventory</Text>
      </Animated.View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Made for Indian MSMEs</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    alignItems: "center",
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 24,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.base,
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.25)",
  },
  title: {
    fontSize: typography.fontSizes["3xl"],
    fontWeight: typography.fontWeights.bold,
    color: colors.textInverse,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: typography.fontSizes.sm,
    color: colors.primaryLight,
    marginTop: spacing.xs,
    fontWeight: typography.fontWeights.medium,
  },
  footer: {
    position: "absolute",
    bottom: spacing["2xl"],
  },
  footerText: {
    fontSize: typography.fontSizes.xs,
    color: "rgba(255, 255, 255, 0.6)",
    fontWeight: typography.fontWeights.medium,
  },
});
