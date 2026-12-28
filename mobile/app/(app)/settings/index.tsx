import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "../../../src/features/auth/AuthContext";
import { tenantService } from "../../../src/services/tenant.service";
import { Input } from "../../../src/components/common/Input";
import { Button } from "../../../src/components/common/Button";
import { Header } from "../../../src/components/common/Header";
import { Card } from "../../../src/components/common/Card";
import { Badge } from "../../../src/components/common/Badge";
import { ErrorBanner } from "../../../src/components/feedback/ErrorBanner";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import { digitsOnly } from "../../../src/utils/formatters";
import { getApiUrl, saveApiUrl } from "../../../src/utils/storage";
import { DEFAULT_API_URL } from "../../../src/constants/config";

const THEME_COLOR_OPTIONS = [
  "#0F766E", // eParchi Classic Teal
  "#1E40AF", // Royal Blue
  "#7C3AED", // Deep Violet
  "#B91C1C", // Crimson
  "#15803D", // Forest Emerald
  "#D97706", // Amber Gold
];

export default function SettingsScreen() {
  const { user, tenant, logout, refreshTenant } = useAuth();
  const queryClient = useQueryClient();

  const isOwner = user?.role === "owner";

  const [businessName, setBusinessName] = useState(tenant?.businessName || "");
  const [phone, setPhone] = useState(tenant?.phone || "");
  const [regNumber, setRegNumber] = useState(tenant?.regNumber || "");
  const [address, setAddress] = useState(tenant?.address || "");
  const [upiId, setUpiId] = useState(tenant?.upiId || "");
  const [themeColor, setThemeColor] = useState(tenant?.branding?.themeColor || "#0F766E");

  const [logoBase64, setLogoBase64] = useState<string | undefined>(tenant?.branding?.logoUrl);
  const [signatureBase64, setSignatureBase64] = useState<string | undefined>(tenant?.branding?.signatureUrl);
  const [stampBase64, setStampBase64] = useState<string | undefined>(tenant?.branding?.stampUrl);

  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadUrl() {
      const stored = await getApiUrl();
      if (stored) setApiUrl(stored);
    }
    loadUrl();
  }, []);

  const updateSettingsMutation = useMutation({
    mutationFn: (payload: {
      businessName: string;
      phone: string;
      regNumber: string;
      address: string;
      upiId: string;
      branding: {
        logoUrl?: string;
        signatureUrl?: string;
        stampUrl?: string;
        themeColor?: string;
      };
    }) => tenantService.updateSettings(payload),
    onSuccess: async () => {
      setSuccessMsg("Business profile & branding saved successfully!");
      setError(null);
      await refreshTenant();
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to update settings.";
      setError(msg);
      setSuccessMsg(null);
    },
  });

  const pickImage = async (type: "logo" | "signature" | "stamp") => {
    if (!isOwner) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets && result.assets[0].base64) {
      const dataUrl = `data:image/png;base64,${result.assets[0].base64}`;
      if (type === "logo") setLogoBase64(dataUrl);
      if (type === "signature") setSignatureBase64(dataUrl);
      if (type === "stamp") setStampBase64(dataUrl);
    }
  };

  const handleSave = () => {
    if (!isOwner) {
      setError("Only business owners can update profile and branding settings.");
      return;
    }

    if (!businessName.trim()) {
      setError("Business name is required.");
      return;
    }

    const cleanPhone = digitsOnly(phone);
    if (cleanPhone.length !== 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    updateSettingsMutation.mutate({
      businessName: businessName.trim(),
      phone: cleanPhone,
      regNumber: regNumber.trim(),
      address: address.trim(),
      upiId: upiId.trim(),
      branding: {
        logoUrl: logoBase64 || "",
        signatureUrl: signatureBase64 || "",
        stampUrl: stampBase64 || "",
        themeColor,
      },
    });
  };

  const handleLogout = () => {
    Alert.alert(
      "Sign Out",
      "Are you sure you want to sign out from this business workspace?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign Out",
          style: "destructive",
          onPress: async () => {
            await logout();
            router.replace("/(auth)/login");
          },
        },
      ]
    );
  };

  const handleSaveApiUrl = async () => {
    if (apiUrl.trim()) {
      await saveApiUrl(apiUrl.trim());
      Alert.alert("Server Config", "API URL saved. Requests will now route to: " + apiUrl.trim());
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header
        title="Settings"
        subtitle={`${tenant?.businessName || ""} · ${user?.role === "owner" ? "Owner Account" : "Staff Account"}`}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {error && (
          <ErrorBanner
            message={error}
            onDismiss={() => setError(null)}
            style={styles.banner}
          />
        )}

        {successMsg && (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={18} color={colors.successText} />
            <Text style={styles.successText}>{successMsg}</Text>
          </View>
        )}

        {/* User Account Info Card */}
        <Card style={styles.card}>
          <View style={styles.profileRow}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarText}>
                {(user?.name || "U").charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>{user?.name}</Text>
              <Text style={styles.profileEmail}>{user?.email}</Text>
              <Badge
                label={user?.role === "owner" ? "Business Owner" : "Staff Member"}
                variant={user?.role === "owner" ? "primary" : "default"}
                style={styles.roleBadge}
              />
            </View>
          </View>
        </Card>

        {/* Staff Management Link (Owner Only) */}
        {isOwner && (
          <TouchableOpacity
            style={styles.staffLinkCard}
            onPress={() => router.push("/(app)/settings/staff")}
            activeOpacity={0.7}
          >
            <View style={styles.staffLinkIcon}>
              <Ionicons name="people" size={22} color={colors.primary} />
            </View>
            <View style={styles.staffLinkTextWrap}>
              <Text style={styles.staffLinkTitle}>Manage Staff Members</Text>
              <Text style={styles.staffLinkSubtitle}>
                Add team members who can create bills and check inventory
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        )}

        {/* Business Profile Section */}
        <Text style={styles.sectionHeader}>BUSINESS PROFILE</Text>
        <Card style={styles.card}>
          <Input
            label="Business Name"
            value={businessName}
            onChangeText={setBusinessName}
            editable={isOwner}
            required
          />

          <Input
            label="Business Phone (10 digits)"
            value={phone}
            onChangeText={(text) => setPhone(digitsOnly(text))}
            keyboardType="phone-pad"
            maxLength={10}
            editable={isOwner}
            required
          />

          <Input
            label="Registration / GST / MCI Number"
            value={regNumber}
            onChangeText={setRegNumber}
            editable={isOwner}
          />

          <Input
            label="Address"
            value={address}
            onChangeText={setAddress}
            editable={isOwner}
          />

          <Input
            label="UPI ID for Receipt Payment QR"
            value={upiId}
            onChangeText={setUpiId}
            editable={isOwner}
            helperText="Generates dynamic QR codes printed on receipts"
          />
        </Card>

        {/* Branding & Visual Assets */}
        {isOwner && (
          <>
            <Text style={styles.sectionHeader}>BRANDING & RECEIPT THEME</Text>
            <Card style={styles.card}>
              <Text style={styles.fieldLabel}>Theme Color</Text>
              <View style={styles.colorPalette}>
                {THEME_COLOR_OPTIONS.map((color) => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorCircle,
                      { backgroundColor: color },
                      themeColor === color && styles.colorCircleSelected,
                    ]}
                    onPress={() => setThemeColor(color)}
                  >
                    {themeColor === color && (
                      <Ionicons name="checkmark" size={16} color={colors.textInverse} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { marginTop: spacing.base }]}>Brand Assets</Text>
              <View style={styles.assetsGrid}>
                <TouchableOpacity
                  style={styles.assetUploadBtn}
                  onPress={() => pickImage("logo")}
                >
                  <Ionicons name="image-outline" size={20} color={colors.primary} />
                  <Text style={styles.assetUploadText}>
                    {logoBase64 ? "Change Logo" : "Upload Logo"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.assetUploadBtn}
                  onPress={() => pickImage("signature")}
                >
                  <Ionicons name="pencil-outline" size={20} color={colors.primary} />
                  <Text style={styles.assetUploadText}>
                    {signatureBase64 ? "Change Signature" : "Upload Signature"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.assetUploadBtn}
                  onPress={() => pickImage("stamp")}
                >
                  <Ionicons name="shield-outline" size={20} color={colors.primary} />
                  <Text style={styles.assetUploadText}>
                    {stampBase64 ? "Change Stamp" : "Upload Stamp"}
                  </Text>
                </TouchableOpacity>
              </View>

              <Button
                title="Save Business Profile"
                onPress={handleSave}
                loading={updateSettingsMutation.isPending}
                variant="primary"
                size="md"
                style={styles.saveBtn}
              />
            </Card>
          </>
        )}

        {/* Server Endpoint Config */}
        <Text style={styles.sectionHeader}>APP CONFIGURATION</Text>
        <Card style={styles.card}>
          <Input
            label="API Server Base URL"
            value={apiUrl}
            onChangeText={setApiUrl}
            placeholder="http://10.0.2.2:3000/api"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button
            title="Update Server URL"
            onPress={handleSaveApiUrl}
            variant="outline"
            size="sm"
          />
        </Card>

        {/* Logout Button */}
        <Button
          title="Sign Out from eParchi"
          onPress={handleLogout}
          variant="danger"
          size="lg"
          leftIcon={<Ionicons name="log-out-outline" size={20} color={colors.textInverse} />}
          style={styles.logoutBtn}
        />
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
    padding: spacing.base,
    paddingBottom: spacing["4xl"],
  },
  banner: {
    marginBottom: spacing.base,
    marginHorizontal: 0,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.successLight,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.base,
    gap: spacing.xs,
  },
  successText: {
    fontSize: typography.fontSizes.sm,
    color: colors.successText,
    fontWeight: typography.fontWeights.medium,
  },
  card: {
    marginBottom: spacing.base,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primaryGhost,
    borderWidth: 2,
    borderColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  profileAvatarText: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  profileEmail: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  roleBadge: {
    marginTop: spacing.xs,
  },
  staffLinkCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: spacing.base,
  },
  staffLinkIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primaryGhost,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  staffLinkTextWrap: {
    flex: 1,
  },
  staffLinkTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  staffLinkSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  sectionHeader: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  fieldLabel: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  colorPalette: {
    flexDirection: "row",
    gap: spacing.md,
    marginVertical: spacing.xs,
  },
  colorCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  colorCircleSelected: {
    borderWidth: 3,
    borderColor: colors.surface,
    elevation: 4,
  },
  assetsGrid: {
    flexDirection: "row",
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  assetUploadBtn: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xxs,
  },
  assetUploadText: {
    fontSize: typography.fontSizes.xs - 1,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
    textAlign: "center",
  },
  saveBtn: {
    marginTop: spacing.base,
  },
  logoutBtn: {
    marginTop: spacing.base,
  },
});
