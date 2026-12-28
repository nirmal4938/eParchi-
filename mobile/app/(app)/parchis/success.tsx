import React, { useState } from "react";
import { View, Text, StyleSheet, Alert, ActivityIndicator, Platform } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import { useAuth } from "../../../src/features/auth/AuthContext";
import { parchisService } from "../../../src/services/parchis.service";
import { Button } from "../../../src/components/common/Button";
import { Card } from "../../../src/components/common/Card";
import {
  shareReceiptViaWhatsApp,
  sendReceiptViaCloudApi,
  generateReceiptPdf,
} from "../../../src/features/whatsapp/whatsappManager";
import { generateReceiptHtml } from "../../../src/features/receipt/receiptGenerator";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import { formatCurrency, formatISTDateTime } from "../../../src/utils/formatters";

export default function ParchiSuccessScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tenant } = useAuth();

  const [sharingWa, setSharingWa] = useState(false);
  const [sendingCloud, setSendingCloud] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["parchis", id],
    queryFn: () => parchisService.getParchiById(id as string),
    enabled: Boolean(id),
  });

  const parchi = data?.parchi;

  const handleShareWhatsApp = async () => {
    if (!parchi || !tenant) return;
    setSharingWa(true);
    try {
      const result = await shareReceiptViaWhatsApp(parchi, tenant);
      if (!result.success && result.error) {
        Alert.alert("WhatsApp Share", result.error);
      }
    } finally {
      setSharingWa(false);
    }
  };

  const handleCloudApiWhatsApp = async () => {
    if (!parchi) return;
    setSendingCloud(true);
    try {
      const result = await sendReceiptViaCloudApi(parchi._id, parchi.clientPhone);
      if (result.success) {
        Alert.alert("Success", "eParchi delivered to client via WhatsApp Business Cloud API!");
      } else {
        Alert.alert(
          "Cloud API Delivery",
          result.error || "Cloud API credentials not configured. Please use Method A (WhatsApp Share)."
        );
      }
    } finally {
      setSendingCloud(false);
    }
  };

  const handlePrintPdf = async () => {
    if (!parchi || !tenant) return;
    setPrintingPdf(true);
    try {
      const html = generateReceiptHtml(parchi, tenant);
      await Print.printAsync({ html });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Print failed.";
      Alert.alert("Print Error", msg);
    } finally {
      setPrintingPdf(false);
    }
  };

  if (isLoading || !parchi) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Success Icon */}
        <View style={styles.successCircle}>
          <Ionicons name="checkmark" size={48} color={colors.textInverse} />
        </View>

        <Text style={styles.title}>eParchi Saved Successfully!</Text>
        <Text style={styles.subtitle}>
          Bill is authoritatively recorded and inventory has been deducted.
        </Text>

        {/* Bill Summary Card */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Parchi Number</Text>
            <Text style={styles.parchiNumber}>{parchi.parchiNumber}</Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Client Name</Text>
            <Text style={styles.summaryValue}>{parchi.clientName}</Text>
          </View>

          {parchi.clientPhone ? (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Client Phone</Text>
              <Text style={styles.summaryValue}>+91 {parchi.clientPhone}</Text>
            </View>
          ) : null}

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Date & Time</Text>
            <Text style={styles.summaryValue}>{formatISTDateTime(parchi.createdAt)}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.grandTotalLabel}>Grand Total ({parchi.paymentMode})</Text>
            <Text style={styles.grandTotalValue}>{formatCurrency(parchi.grandTotal)}</Text>
          </View>
        </Card>

        {/* WhatsApp & Sharing Actions */}
        <View style={styles.actionsContainer}>
          <Button
            title="Send eParchi via WhatsApp"
            onPress={handleShareWhatsApp}
            loading={sharingWa}
            variant="whatsapp"
            size="lg"
            leftIcon={<Ionicons name="logo-whatsapp" size={22} color={colors.textInverse} />}
            style={styles.actionBtn}
          />

          <View style={styles.secondaryRow}>
            <Button
              title="Print / View PDF"
              onPress={handlePrintPdf}
              loading={printingPdf}
              variant="outline"
              size="md"
              leftIcon={<Ionicons name="print-outline" size={18} color={colors.textPrimary} />}
              style={styles.halfBtn}
            />

            <Button
              title="Cloud WhatsApp"
              onPress={handleCloudApiWhatsApp}
              loading={sendingCloud}
              variant="outline"
              size="md"
              leftIcon={<Ionicons name="cloud-upload-outline" size={18} color={colors.primary} />}
              style={styles.halfBtn}
            />
          </View>

          <Button
            title="Create Another eParchi"
            onPress={() => router.replace("/(app)/parchis/create")}
            variant="quiet"
            size="md"
            style={styles.actionBtn}
          />

          <Button
            title="Go to Dashboard"
            onPress={() => router.replace("/(app)/dashboard")}
            variant="quiet"
            size="sm"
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
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    padding: spacing.base,
    alignItems: "center",
    justifyContent: "center",
  },
  successCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.base,
  },
  title: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
    maxWidth: 280,
  },
  summaryCard: {
    width: "100%",
    padding: spacing.base,
    marginBottom: spacing.xl,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  summaryLabel: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  parchiNumber: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: spacing.sm,
  },
  grandTotalLabel: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  grandTotalValue: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.black,
    color: colors.primary,
  },
  actionsContainer: {
    width: "100%",
    gap: spacing.sm,
  },
  actionBtn: {
    width: "100%",
  },
  secondaryRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
});
