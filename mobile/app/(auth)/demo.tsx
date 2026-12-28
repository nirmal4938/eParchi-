import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/features/auth/AuthContext";
import { Button } from "../../src/components/common/Button";
import { Header } from "../../src/components/common/Header";
import { ErrorBanner } from "../../src/components/feedback/ErrorBanner";
import { colors } from "../../src/theme/colors";
import { typography } from "../../src/theme/typography";
import { spacing, radii } from "../../src/theme/spacing";
import { DEMO_STAMP_PNG, DEMO_SIGNATURE_PNG } from "../../src/features/auth/demoAssets";

export default function DemoLauncherScreen() {
  const { demoLogin } = useAuth();
  const [selectedRole, setSelectedRole] = useState<"owner" | "staff">("owner");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunchDemo = async () => {
    setError(null);
    setLoading(true);
    try {
      await demoLogin(selectedRole, {
        stampUrl: DEMO_STAMP_PNG,
        signatureUrl: DEMO_SIGNATURE_PNG,
      });
      router.replace("/(app)/dashboard");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Failed to launch demo session.";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title="Interactive Demo"
        subtitle="Explore eParchi with preloaded store data"
        onBack={() => router.back()}
      />

      <View style={styles.content}>
        {error && (
          <ErrorBanner
            message={error}
            onDismiss={() => setError(null)}
            style={styles.banner}
          />
        )}

        <View style={styles.bannerCard}>
          <Ionicons name="sparkles" size={24} color={colors.accentGold} />
          <View style={styles.bannerTextWrap}>
            <Text style={styles.bannerTitle}>eParchi Demo Mobile Shop</Text>
            <Text style={styles.bannerSubtitle}>
              Pre-seeded with smartphones, accessories, branded stamp, and signature.
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Choose Your Role</Text>

        <TouchableOpacity
          style={[
            styles.roleCard,
            selectedRole === "owner" && styles.roleCardSelected,
          ]}
          onPress={() => setSelectedRole("owner")}
          activeOpacity={0.7}
        >
          <View
            style={[
              styles.iconBox,
              selectedRole === "owner" && styles.iconBoxSelected,
            ]}
          >
            <Ionicons
              name="shield-checkmark"
              size={24}
              color={selectedRole === "owner" ? colors.primary : colors.textSecondary}
            />
          </View>
          <View style={styles.roleTextWrap}>
            <Text
              style={[
                styles.roleTitle,
                selectedRole === "owner" && styles.roleTitleSelected,
              ]}
            >
              Demo Business Owner
            </Text>
            <Text style={styles.roleDescription}>
              Full administrative access: billing, inventory CRUD, business branding, and staff management.
            </Text>
          </View>
          {selectedRole === "owner" && (
            <Ionicons name="radio-button-on" size={22} color={colors.primary} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.roleCard,
            selectedRole === "staff" && styles.roleCardSelected,
          ]}
          onPress={() => setSelectedRole("staff")}
          activeOpacity={0.7}
        >
          <View
            style={[
              styles.iconBox,
              selectedRole === "staff" && styles.iconBoxSelected,
            ]}
          >
            <Ionicons
              name="person"
              size={24}
              color={selectedRole === "staff" ? colors.primary : colors.textSecondary}
            />
          </View>
          <View style={styles.roleTextWrap}>
            <Text
              style={[
                styles.roleTitle,
                selectedRole === "staff" && styles.roleTitleSelected,
              ]}
            >
              Demo Staff Member
            </Text>
            <Text style={styles.roleDescription}>
              Fast counter billing and inventory viewing with locked business settings.
            </Text>
          </View>
          {selectedRole === "staff" && (
            <Ionicons name="radio-button-on" size={22} color={colors.primary} />
          )}
        </TouchableOpacity>

        <View style={styles.actions}>
          <Button
            title={`Enter Demo as ${selectedRole === "owner" ? "Owner" : "Staff"}`}
            onPress={handleLaunchDemo}
            loading={loading}
            variant="primary"
            size="lg"
            leftIcon={<Ionicons name="arrow-forward" size={20} color={colors.textInverse} />}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    padding: spacing.base,
  },
  banner: {
    marginBottom: spacing.base,
    marginHorizontal: 0,
  },
  bannerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: radii.lg,
    padding: spacing.base,
    marginBottom: spacing.xl,
  },
  bannerTextWrap: {
    marginLeft: spacing.md,
    flex: 1,
  },
  bannerTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: "#92400E",
  },
  bannerSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: "#B45309",
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  roleCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.xl,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  roleCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGhost,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  iconBoxSelected: {
    backgroundColor: colors.primaryLight,
  },
  roleTextWrap: {
    flex: 1,
  },
  roleTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  roleTitleSelected: {
    color: colors.primaryDark,
  },
  roleDescription: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: typography.lineHeights.sm,
  },
  actions: {
    marginTop: spacing.xl,
  },
});
