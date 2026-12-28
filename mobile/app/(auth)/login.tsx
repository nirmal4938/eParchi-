import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/features/auth/AuthContext";
import { Input } from "../../src/components/common/Input";
import { Button } from "../../src/components/common/Button";
import { ErrorBanner } from "../../src/components/feedback/ErrorBanner";
import { colors } from "../../src/theme/colors";
import { typography } from "../../src/theme/typography";
import { spacing, radii } from "../../src/theme/spacing";
import { getApiUrl, saveApiUrl } from "../../src/utils/storage";
import { DEFAULT_API_URL } from "../../src/constants/config";

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Advanced server URL toggle for custom IP/emulator
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(DEFAULT_API_URL);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await login({ email: email.trim(), password });
      router.replace("/(app)/dashboard");
    } catch (err: unknown) {
      console.log("error-", err)
      const errorMsg = err instanceof Error ? err.message : "Invalid email or password.";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveServerUrl = async () => {
    if (customServerUrl.trim()) {
      await saveApiUrl(customServerUrl.trim());
      setShowServerConfig(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandBadge}>
            <Ionicons name="receipt" size={32} color={colors.primary} />
          </View>
          <Text style={styles.title}>Welcome to eParchi</Text>
          <Text style={styles.subtitle}>
            Sign in to manage your digital billing & inventory
          </Text>
        </View>

        {error && (
          <ErrorBanner
            message={error}
            onDismiss={() => setError(null)}
            style={styles.banner}
          />
        )}

        {/* Login Form */}
        <View style={styles.formCard}>
          <Input
            label="Email Address"
            placeholder="owner@business.com"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (error) setError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            leftIcon={
              <Ionicons
                name="mail-outline"
                size={20}
                color={colors.textSecondary}
              />
            }
          />

          <Input
            label="Password"
            placeholder="Enter your password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (error) setError(null);
            }}
            isPassword
            leftIcon={
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={colors.textSecondary}
              />
            }
          />

          <Button
            title="Sign In"
            onPress={handleLogin}
            loading={loading}
            variant="primary"
            size="lg"
            style={styles.submitButton}
          />

          {/* 1-Click Interactive Demo */}
          <View style={styles.demoSection}>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR TRY INSTANTLY</Text>
              <View style={styles.dividerLine} />
            </View>

            <Button
              title="Launch 1-Click Demo"
              onPress={() => router.push("/(auth)/demo")}
              variant="outline"
              size="md"
              leftIcon={
                <Ionicons
                  name="flash-outline"
                  size={18}
                  color={colors.primary}
                />
              }
              style={styles.demoButton}
            />
          </View>
        </View>

        {/* Footer links */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>New to eParchi?</Text>
          <TouchableOpacity
            onPress={() => router.push("/(auth)/register")}
            activeOpacity={0.7}
          >
            <Text style={styles.footerLink}> Register your business</Text>
          </TouchableOpacity>
        </View>

        {/* Server Endpoint Config Link */}
        <TouchableOpacity
          onPress={() => setShowServerConfig(!showServerConfig)}
          style={styles.serverConfigToggle}
        >
          <Ionicons name="settings-outline" size={14} color={colors.textMuted} />
          <Text style={styles.serverConfigText}> Server Settings</Text>
        </TouchableOpacity>

        {showServerConfig && (
          <View style={styles.serverConfigBox}>
            <Input
              label="API Base URL"
              value={customServerUrl}
              onChangeText={setCustomServerUrl}
              placeholder="https://eparchi-1g5w.onrender.com/api"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Button
              title="Save Server URL"
              onPress={handleSaveServerUrl}
              size="sm"
              variant="quiet"
            />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.base,
    paddingTop: spacing["3xl"],
    paddingBottom: spacing["2xl"],
  },
  header: {
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  brandBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.primaryGhost,
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: {
    fontSize: typography.fontSizes["2xl"],
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    textAlign: "center",
    maxWidth: 260,
  },
  banner: {
    marginBottom: spacing.base,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  submitButton: {
    marginTop: spacing.sm,
  },
  demoSection: {
    marginTop: spacing.xl,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.base,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    marginHorizontal: spacing.sm,
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontWeight: typography.fontWeights.bold,
  },
  demoButton: {
    borderColor: colors.primaryLight,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: spacing.xl,
  },
  footerText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
  },
  footerLink: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  serverConfigToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xl,
    padding: spacing.xs,
  },
  serverConfigText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
  },
  serverConfigBox: {
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.base,
    borderRadius: radii.md,
    marginTop: spacing.sm,
  },
});
