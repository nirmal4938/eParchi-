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
import { Header } from "../../src/components/common/Header";
import { colors } from "../../src/theme/colors";
import { typography } from "../../src/theme/typography";
import { spacing, radii } from "../../src/theme/spacing";
import { BusinessType } from "../../src/types/models.types";
import { digitsOnly } from "../../src/utils/formatters";

const BUSINESS_TYPE_OPTIONS: Array<{ type: BusinessType; title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap }> = [
  {
    type: "shop",
    title: "General Shop",
    subtitle: "Retail, Electronics, Mobile, Grocery",
    icon: "cart-outline",
  },
  {
    type: "clinic",
    title: "Clinic / Doctor",
    subtitle: "Patients, Prescriptions, Consultations",
    icon: "medkit-outline",
  },
  {
    type: "coaching",
    title: "Coaching / Institute",
    subtitle: "Students, Batches, Course Fees",
    icon: "school-outline",
  },
];

export default function RegisterScreen() {
  const { registerTenant } = useAuth();
  const [businessType, setBusinessType] = useState<BusinessType>("shop");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [address, setAddress] = useState("");
  const [upiId, setUpiId] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    if (!businessName.trim() || !name.trim() || !email.trim() || !password) {
      setError("Please fill in all mandatory business and owner fields.");
      return;
    }
    const cleanPhone = digitsOnly(phone);
    if (cleanPhone.length !== 10) {
      setError("Please provide a valid 10-digit Indian mobile number.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await registerTenant({
        businessName: businessName.trim(),
        businessType,
        phone: cleanPhone,
        regNumber: regNumber.trim(),
        address: address.trim(),
        upiId: upiId.trim(),
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      router.replace("/(app)/dashboard");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Registration could not be completed.";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header
        title="Set Up Your Business"
        subtitle="Create your private workspace"
        onBack={() => router.back()}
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

        {/* Business Type Selector */}
        <Text style={styles.sectionTitle}>Select Business Type</Text>
        <View style={styles.typeSelectorContainer}>
          {BUSINESS_TYPE_OPTIONS.map((item) => {
            const isSelected = businessType === item.type;
            return (
              <TouchableOpacity
                key={item.type}
                style={[
                  styles.typeCard,
                  isSelected && styles.typeCardSelected,
                ]}
                onPress={() => setBusinessType(item.type)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.typeIconBox,
                    isSelected && styles.typeIconBoxSelected,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={22}
                    color={isSelected ? colors.primary : colors.textSecondary}
                  />
                </View>
                <View style={styles.typeTextWrap}>
                  <Text
                    style={[
                      styles.typeTitle,
                      isSelected && styles.typeTitleSelected,
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Text style={styles.typeSubtitle}>{item.subtitle}</Text>
                </View>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={colors.primary}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Business Details */}
        <Text style={styles.sectionTitle}>Business Information</Text>
        <View style={styles.formCard}>
          <Input
            label="Business Name"
            placeholder="e.g. Star Electronics"
            value={businessName}
            onChangeText={setBusinessName}
            required
          />

          <Input
            label="Business Phone (10 digits)"
            placeholder="9876543210"
            value={phone}
            onChangeText={(text) => setPhone(digitsOnly(text))}
            keyboardType="phone-pad"
            maxLength={10}
            required
          />

          <Input
            label={
              businessType === "shop"
                ? "GST / Trade Reg. No."
                : businessType === "clinic"
                ? "MCI / Medical Reg. No."
                : "Institute / Reg. No."
            }
            placeholder="Optional registration identifier"
            value={regNumber}
            onChangeText={setRegNumber}
          />

          <Input
            label="Business Address"
            placeholder="Shop/Clinic address, city"
            value={address}
            onChangeText={setAddress}
          />

          <Input
            label="UPI ID for Digital Payment QR"
            placeholder="e.g. business@upi"
            value={upiId}
            onChangeText={setUpiId}
            autoCapitalize="none"
            autoCorrect={false}
            helperText="Printed as a QR code on receipts for instant client payments"
          />
        </View>

        {/* Owner Account Details */}
        <Text style={styles.sectionTitle}>Owner Account</Text>
        <View style={styles.formCard}>
          <Input
            label="Owner Name"
            placeholder="Your full name"
            value={name}
            onChangeText={setName}
            required
          />

          <Input
            label="Owner Email Address"
            placeholder="owner@business.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            required
          />

          <Input
            label="Account Password"
            placeholder="Minimum 8 characters"
            value={password}
            onChangeText={setPassword}
            isPassword
            required
          />

          <Button
            title="Create Business Account"
            onPress={handleRegister}
            loading={loading}
            variant="primary"
            size="lg"
            style={styles.submitButton}
          />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account?</Text>
          <TouchableOpacity onPress={() => router.push("/(auth)/login")}>
            <Text style={styles.footerLink}> Sign in</Text>
          </TouchableOpacity>
        </View>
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
    paddingBottom: spacing["3xl"],
  },
  banner: {
    marginBottom: spacing.base,
    marginHorizontal: 0,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  typeSelectorContainer: {
    marginBottom: spacing.base,
    gap: spacing.sm,
  },
  typeCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  typeCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGhost,
  },
  typeIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  typeIconBoxSelected: {
    backgroundColor: colors.primaryLight,
  },
  typeTextWrap: {
    flex: 1,
  },
  typeTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  typeTitleSelected: {
    color: colors.primaryDark,
  },
  typeSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.base,
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  submitButton: {
    marginTop: spacing.md,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: spacing.base,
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
});
