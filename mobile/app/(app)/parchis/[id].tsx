import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import { useAuth } from "../../../src/features/auth/AuthContext";
import { parchisService } from "../../../src/services/parchis.service";
import { Header } from "../../../src/components/common/Header";
import { Button } from "../../../src/components/common/Button";
import { Card } from "../../../src/components/common/Card";
import { Badge } from "../../../src/components/common/Badge";
import {
  shareReceiptViaWhatsApp,
  sendReceiptViaCloudApi,
} from "../../../src/features/whatsapp/whatsappManager";
import { generateReceiptHtml } from "../../../src/features/receipt/receiptGenerator";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import {
  formatCurrency,
  formatISTDateTime,
} from "../../../src/utils/formatters";

export default function ParchiDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tenant } = useAuth();

  const [sharingWa, setSharingWa] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);
  const [sendingCloud, setSendingCloud] = useState(false);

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

  const handleCloudWhatsApp = async () => {
    if (!parchi) return;
    setSendingCloud(true);
    try {
      const result = await sendReceiptViaCloudApi(
        parchi._id,
        parchi.clientPhone,
      );
      if (result.success) {
        Alert.alert(
          "Success",
          "eParchi delivered to client via WhatsApp Business Cloud API!",
        );
      } else {
        Alert.alert(
          "Cloud API Delivery",
          result.error ||
          "Cloud API credentials not configured. Please use Method A (WhatsApp Share).",
        );
      }
    } finally {
      setSendingCloud(false);
    }
  };

  const handleUseClient = () => {
    if (!parchi) return;
    router.push({
      pathname: "/(app)/parchis/create",
      params: {
        prefillClient: parchi.clientName,
        prefillPhone: parchi.clientPhone || "",
      },
    });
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
      <Header
        title={parchi.clientName}
        subtitle={parchi.parchiNumber}
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Bill Overview Header */}
        <Card style={styles.overviewCard}>
          <View style={styles.overviewHeader}>
            <View>
              <Text style={styles.clientTitle}>{parchi.clientName}</Text>
              {parchi.clientPhone ? (
                <Text style={styles.clientPhone}>+91 {parchi.clientPhone}</Text>
              ) : null}
            </View>
            <Badge label={parchi.paymentMode} variant="primary" />
          </View>

          <Text style={styles.dateText}>
            {formatISTDateTime(parchi.createdAt)}
          </Text>

          {/* Extra Fields */}
          {parchi.clientExtra && parchi.clientExtra.length > 0 && (
            <View style={styles.extraFieldsContainer}>
              {parchi.clientExtra.map((field, idx) => (
                <View key={idx} style={styles.extraFieldRow}>
                  <Text style={styles.extraFieldLabel}>{field.label}:</Text>
                  <Text style={styles.extraFieldValue}>{field.value}</Text>
                </View>
              ))}
            </View>
          )}
        </Card>

        {/* Line Items Table */}
        <Card style={styles.itemsCard}>
          <Text style={styles.sectionTitle}>Items & Services</Text>

          <View style={styles.itemsHeader}>
            <Text style={[styles.colHeader, { flex: 2 }]}>Description</Text>
            <Text
              style={[styles.colHeader, { flex: 0.8, textAlign: "center" }]}
            >
              Qty
            </Text>
            <Text style={[styles.colHeader, { flex: 1.2, textAlign: "right" }]}>
              Rate
            </Text>
            <Text style={[styles.colHeader, { flex: 1.2, textAlign: "right" }]}>
              Amount
            </Text>
          </View>

          {parchi.items.map((item, index) => (
            <View key={index} style={styles.itemRow}>
              <Text
                style={[
                  styles.itemText,
                  { flex: 2, fontWeight: typography.fontWeights.medium },
                ]}
              >
                {item.name}
              </Text>
              <Text
                style={[
                  styles.itemText,
                  {
                    flex: 0.8,
                    textAlign: "center",
                    color: colors.textSecondary,
                  },
                ]}
              >
                {item.quantity}
              </Text>
              <Text
                style={[
                  styles.itemText,
                  {
                    flex: 1.2,
                    textAlign: "right",
                    color: colors.textSecondary,
                  },
                ]}
              >
                {formatCurrency(item.unitPrice)}
              </Text>
              <Text
                style={[
                  styles.itemText,
                  {
                    flex: 1.2,
                    textAlign: "right",
                    fontWeight: typography.fontWeights.bold,
                  },
                ]}
              >
                {formatCurrency(item.quantity * item.unitPrice)}
              </Text>
            </View>
          ))}

          <View style={styles.totalsDivider} />

          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Subtotal</Text>
            <Text style={styles.totalsValue}>
              {formatCurrency(parchi.subtotal)}
            </Text>
          </View>

          {parchi.discount > 0 && (
            <View style={styles.totalsRow}>
              <Text style={[styles.totalsLabel, { color: colors.error }]}>
                Discount
              </Text>
              <Text style={[styles.totalsValue, { color: colors.error }]}>
                -{formatCurrency(parchi.discount)}
              </Text>
            </View>
          )}

          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>Grand Total</Text>
            <Text style={styles.grandTotalValue}>
              {formatCurrency(parchi.grandTotal)}
            </Text>
          </View>
        </Card>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <Button
            title="Share via WhatsApp"
            onPress={handleShareWhatsApp}
            loading={sharingWa}
            variant="whatsapp"
            size="md"
            leftIcon={
              <Ionicons
                name="logo-whatsapp"
                size={20}
                color={colors.textInverse}
              />
            }
          />

          <View style={styles.btnRow}>
            <Button
              title="Print / Save PDF"
              onPress={handlePrintPdf}
              loading={printingPdf}
              variant="outline"
              size="md"
              leftIcon={
                <Ionicons
                  name="print-outline"
                  size={18}
                  color={colors.textPrimary}
                />
              }
              style={styles.halfBtn}
            />

            <Button
              title="Cloud WhatsApp"
              onPress={handleCloudWhatsApp}
              loading={sendingCloud}
              variant="outline"
              size="md"
              leftIcon={
                <Ionicons
                  name="cloud-upload-outline"
                  size={18}
                  color={colors.primary}
                />
              }
              style={styles.halfBtn}
            />
          </View>

          <Button
            title="Create New Bill for this Client"
            onPress={handleUseClient}
            variant="quiet"
            size="md"
            leftIcon={
              <Ionicons
                name="person-add-outline"
                size={18}
                color={colors.primary}
              />
            }
          />
        </View>
      </ScrollView>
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
  scrollContent: {
    padding: spacing.base,
    paddingBottom: spacing["3xl"],
  },
  overviewCard: {
    marginBottom: spacing.base,
  },
  overviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  clientTitle: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  clientPhone: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  dateText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  extraFieldsContainer: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  extraFieldRow: {
    flexDirection: "row",
    gap: spacing.xs,
    marginTop: 2,
  },
  extraFieldLabel: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textSecondary,
  },
  extraFieldValue: {
    fontSize: typography.fontSizes.xs,
    color: colors.textPrimary,
  },
  itemsCard: {
    marginBottom: spacing.base,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  itemsHeader: {
    flexDirection: "row",
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.sm,
    borderRadius: radii.sm,
    marginBottom: spacing.xs,
  },
  colHeader: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textSecondary,
  },
  itemRow: {
    flexDirection: "row",
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    alignItems: "center",
  },
  itemText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textPrimary,
  },
  totalsDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: spacing.sm,
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  totalsLabel: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
  },
  totalsValue: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  grandTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: spacing.sm,
    borderTopWidth: 2,
    borderTopColor: colors.borderLight,
    marginTop: spacing.xs,
  },
  grandTotalLabel: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  grandTotalValue: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.black,
    color: colors.primary,
  },
  actionsContainer: {
    gap: spacing.sm,
  },
  btnRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
});
