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
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../../src/features/auth/AuthContext";
import { inventoryService } from "../../../src/services/inventory.service";
import { parchisService } from "../../../src/services/parchis.service";
import { InventoryItem } from "../../../src/types/models.types";
import { BUSINESS_MODES, PAYMENT_MODES } from "../../../src/constants/config";
import { Input } from "../../../src/components/common/Input";
import { Button } from "../../../src/components/common/Button";
import { Header } from "../../../src/components/common/Header";
import { ErrorBanner } from "../../../src/components/feedback/ErrorBanner";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import { shadows } from "../../../src/theme/shadows";
import { formatCurrency, digitsOnly } from "../../../src/utils/formatters";

interface LineItemRow {
  key: string;
  inventoryItemId: string | null;
  name: string;
  quantity: string;
  unitPrice: string;
}

export default function CreateParchiScreen() {
  const { tenant } = useAuth();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ prefillClient?: string; prefillPhone?: string }>();

  const modeKey = tenant?.businessType || "shop";
  const modeConfig = BUSINESS_MODES[modeKey] || BUSINESS_MODES.shop;

  const [clientName, setClientName] = useState(params.prefillClient || "");
  const [clientPhone, setClientPhone] = useState(params.prefillPhone || "");
  const [dynamicValues, setDynamicValues] = useState<Record<string, string>>({});

  const [items, setItems] = useState<LineItemRow[]>([
    {
      key: "item_0",
      inventoryItemId: null,
      name: "",
      quantity: "1",
      unitPrice: "",
    },
  ]);

  const [discount, setDiscount] = useState("0");
  const [paymentMode, setPaymentMode] = useState<string>("UPI / QR");
  const [error, setError] = useState<string | null>(null);

  // Load Inventory for autocomplete selection
  const { data: inventoryData } = useQuery({
    queryKey: ["inventory"],
    queryFn: inventoryService.getInventory,
  });

  const [activePickerIndex, setActivePickerIndex] = useState<number | null>(null);

  // Dynamic calculations
  const subtotal = items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    return sum + qty * price;
  }, 0);

  const discountAmount = Number(discount) || 0;
  const grandTotal = Math.max(0, subtotal - discountAmount);

  const addLineItem = () => {
    setItems((prev) => [
      ...prev,
      {
        key: `item_${Date.now()}_${Math.random()}`,
        inventoryItemId: null,
        name: "",
        quantity: "1",
        unitPrice: "",
      },
    ]);
  };

  const removeLineItem = (index: number) => {
    if (items.length === 1) {
      setItems([
        {
          key: `item_${Date.now()}`,
          inventoryItemId: null,
          name: "",
          quantity: "1",
          unitPrice: "",
        },
      ]);
    } else {
      setItems((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const updateLineItem = (index: number, field: keyof LineItemRow, value: string) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const selectInventoryItem = (index: number, invItem: InventoryItem) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        inventoryItemId: invItem._id,
        name: invItem.name,
        unitPrice: String(invItem.unitPrice),
      };
      return updated;
    });
    setActivePickerIndex(null);
  };

  const createMutation = useMutation({
    mutationFn: (payload: {
      clientName: string;
      clientPhone?: string;
      clientExtra: Array<{ label: string; value: string }>;
      items: Array<{
        name: string;
        quantity: number;
        unitPrice: number;
        inventoryItemId?: string | null;
      }>;
      discount: number;
      paymentMode: string;
    }) => parchisService.createParchi(payload),
    onSuccess: (response) => {
      console.log("[CreateParchi] onSuccess response:", JSON.stringify(response));
      queryClient.invalidateQueries({ queryKey: ["parchis"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      if (response?.parchi?._id) {
        console.log("[CreateParchi] Navigating to success screen with id:", response.parchi._id);
        router.replace({
          pathname: "/(app)/parchis/success",
          params: { id: response.parchi._id },
        });
      } else {
        console.error("[CreateParchi] Missing parchi._id in response:", response);
        setError("eParchi was created but we could not read the response. Please check your bills list.");
      }
    },
    onError: (err: unknown) => {
      console.error("[CreateParchi] onError:", err);
      const errorMsg = err instanceof Error ? err.message : "Failed to create eParchi.";
      setError(errorMsg);
    },
  });

  const handleSubmit = () => {
    if (!clientName.trim()) {
      setError(`Please enter the ${modeConfig.client.toLowerCase()} name.`);
      return;
    }

    const cleanPhone = digitsOnly(clientPhone);
    if (cleanPhone && cleanPhone.length !== 10) {
      setError("If entered, mobile number must be exactly 10 digits.");
      return;
    }

    const validItems = items.filter((item) => item.name.trim() && Number(item.quantity) > 0);
    if (validItems.length === 0) {
      setError("Add at least one item with a valid name, quantity, and rate.");
      return;
    }

    if (discountAmount > subtotal) {
      setError("Discount amount cannot be greater than the subtotal.");
      return;
    }

    const clientExtra = modeConfig.extra
      .map((field) => ({
        label: field.label,
        value: dynamicValues[field.name]?.trim() || "",
      }))
      .filter((field) => field.value);

    setError(null);
    createMutation.mutate({
      clientName: clientName.trim(),
      clientPhone: cleanPhone,
      clientExtra,
      items: validItems.map((item) => ({
        inventoryItemId: item.inventoryItemId || null,
        name: item.name.trim(),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice) || 0,
      })),
      discount: discountAmount,
      paymentMode,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header
        title="Create eParchi"
        subtitle={`${modeConfig.label} · ${tenant?.businessName || ""}`}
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

        {/* STEP 1: Customer Details */}
        <Text style={styles.sectionHeader}>1. {modeConfig.client.toUpperCase()} DETAILS</Text>
        <View style={styles.card}>
          <Input
            label={`${modeConfig.client} Name`}
            placeholder={`Enter ${modeConfig.client.toLowerCase()} full name`}
            value={clientName}
            onChangeText={setClientName}
            required
            leftIcon={<Ionicons name="person-outline" size={18} color={colors.textSecondary} />}
          />

          <Input
            label="Mobile Number (10 digits)"
            placeholder="e.g. 9876543210"
            value={clientPhone}
            onChangeText={(text) => setClientPhone(digitsOnly(text))}
            keyboardType="phone-pad"
            maxLength={10}
            leftIcon={<Ionicons name="call-outline" size={18} color={colors.textSecondary} />}
            helperText="Used for automatic WhatsApp eParchi delivery"
          />

          {/* Dynamic Extra Fields for Business Mode */}
          {modeConfig.extra.map((field) => (
            <Input
              key={field.name}
              label={field.label}
              placeholder={field.placeholder}
              value={dynamicValues[field.name] || ""}
              onChangeText={(text) =>
                setDynamicValues((prev) => ({ ...prev, [field.name]: text }))
              }
              keyboardType={field.type === "number" ? "numeric" : "default"}
            />
          ))}
        </View>

        {/* STEP 2: Line Items */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeader}>2. ITEMS & SERVICES</Text>
          <TouchableOpacity onPress={addLineItem} style={styles.addItemHeaderBtn}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={styles.addItemHeaderText}>Add Item</Text>
          </TouchableOpacity>
        </View>

        {items.map((item, index) => (
          <View key={item.key} style={styles.itemCard}>
            <View style={styles.itemCardHeader}>
              <Text style={styles.itemNumberText}>Item #{index + 1}</Text>
              <TouchableOpacity
                onPress={() => removeLineItem(index)}
                style={styles.removeItemBtn}
                accessibilityLabel="Remove line item"
              >
                <Ionicons name="close" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>

            {/* Quick Autocomplete Button from Inventory */}
            {inventoryData?.items && inventoryData.items.length > 0 && (
              <TouchableOpacity
                style={styles.pickerTrigger}
                onPress={() =>
                  setActivePickerIndex(activePickerIndex === index ? null : index)
                }
              >
                <Ionicons name="cube-outline" size={16} color={colors.primary} />
                <Text style={styles.pickerTriggerText} numberOfLines={1}>
                  {item.inventoryItemId
                    ? `Linked: ${item.name}`
                    : "Pick from Inventory (or type below)"}
                </Text>
                <Ionicons
                  name={activePickerIndex === index ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            )}

            {/* Inventory Quick Picker Dropdown */}
            {activePickerIndex === index && (
              <View style={styles.pickerDropdown}>
                <Text style={styles.pickerDropdownTitle}>Select Inventory Item:</Text>
                {inventoryData?.items.map((invItem) => (
                  <TouchableOpacity
                    key={invItem._id}
                    style={styles.pickerOption}
                    onPress={() => selectInventoryItem(index, invItem)}
                  >
                    <View style={styles.pickerOptionInfo}>
                      <Text style={styles.pickerOptionName}>{invItem.name}</Text>
                      <Text style={styles.pickerOptionMeta}>
                        {invItem.trackStock ? `${invItem.stockQty} in stock` : "Service"} · {formatCurrency(invItem.unitPrice)}
                      </Text>
                    </View>
                    <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Input
              label="Description / Item Name"
              placeholder="e.g. Tempered Glass, Consultation, Service"
              value={item.name}
              onChangeText={(text) => updateLineItem(index, "name", text)}
              required
            />

            <View style={styles.itemRowInputs}>
              <View style={styles.itemQtyWrap}>
                <Input
                  label="Quantity"
                  value={item.quantity}
                  onChangeText={(text) => updateLineItem(index, "quantity", text)}
                  keyboardType="numeric"
                  required
                />
              </View>

              <View style={styles.itemRateWrap}>
                <Input
                  label="Unit Rate (₹)"
                  placeholder="0.00"
                  value={item.unitPrice}
                  onChangeText={(text) => updateLineItem(index, "unitPrice", text)}
                  keyboardType="decimal-pad"
                  required
                />
              </View>

              <View style={styles.itemTotalWrap}>
                <Text style={styles.itemTotalLabel}>Amount</Text>
                <Text style={styles.itemTotalAmount}>
                  {formatCurrency((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0))}
                </Text>
              </View>
            </View>
          </View>
        ))}

        <Button
          title="+ Add Another Line Item"
          onPress={addLineItem}
          variant="outline"
          size="sm"
          style={styles.addAnotherBtn}
        />

        {/* STEP 3: Payment & Summary */}
        <Text style={styles.sectionHeader}>3. PAYMENT & SUMMARY</Text>
        <View style={styles.card}>
          <Text style={styles.paymentModeLabel}>Payment Mode</Text>
          <View style={styles.paymentModesGrid}>
            {PAYMENT_MODES.map((mode) => {
              const isSelected = paymentMode === mode;
              return (
                <TouchableOpacity
                  key={mode}
                  style={[styles.paymentModePill, isSelected && styles.paymentModePillSelected]}
                  onPress={() => setPaymentMode(mode)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.paymentModeText,
                      isSelected && styles.paymentModeTextSelected,
                    ]}
                  >
                    {mode}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Input
            label="Special Discount (₹)"
            placeholder="0"
            value={discount}
            onChangeText={setDiscount}
            keyboardType="decimal-pad"
          />

          <View style={styles.summaryBreakdown}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryValue}>{formatCurrency(subtotal)}</Text>
            </View>

            {discountAmount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.error }]}>Discount</Text>
                <Text style={[styles.summaryValue, { color: colors.error }]}>
                  -{formatCurrency(discountAmount)}
                </Text>
              </View>
            )}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Grand Total</Text>
              <Text style={styles.totalValue}>{formatCurrency(grandTotal)}</Text>
            </View>
          </View>

          <Button
            title={`Issue eParchi · ${formatCurrency(grandTotal)}`}
            onPress={handleSubmit}
            loading={createMutation.isPending}
            variant="primary"
            size="lg"
            style={styles.submitBtn}
          />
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
    paddingBottom: spacing["4xl"],
  },
  banner: {
    marginBottom: spacing.base,
    marginHorizontal: 0,
  },
  sectionHeader: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  addItemHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  addItemHeaderText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: spacing.base,
    ...shadows.sm,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  itemCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  itemNumberText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  removeItemBtn: {
    padding: spacing.xxs,
  },
  pickerTrigger: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primaryGhost,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    marginBottom: spacing.base,
    gap: spacing.xs,
  },
  pickerTriggerText: {
    flex: 1,
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
    color: colors.primaryDark,
  },
  pickerDropdown: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.base,
    maxHeight: 180,
  },
  pickerDropdownTitle: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  pickerOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  pickerOptionInfo: {
    flex: 1,
  },
  pickerOptionName: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
  },
  pickerOptionMeta: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
  },
  itemRowInputs: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  itemQtyWrap: {
    flex: 1,
  },
  itemRateWrap: {
    flex: 1.5,
  },
  itemTotalWrap: {
    flex: 1.5,
    paddingTop: 24,
    alignItems: "flex-end",
  },
  itemTotalLabel: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
  },
  itemTotalAmount: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    marginTop: 2,
  },
  addAnotherBtn: {
    marginBottom: spacing.base,
  },
  paymentModeLabel: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  paymentModesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginBottom: spacing.base,
  },
  paymentModePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  paymentModePillSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  paymentModeText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
  },
  paymentModeTextSelected: {
    color: colors.textInverse,
    fontWeight: typography.fontWeights.bold,
  },
  summaryBreakdown: {
    marginTop: spacing.sm,
    paddingTop: spacing.base,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: spacing.xs,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryLabel: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: spacing.sm,
    borderTopWidth: 2,
    borderTopColor: colors.borderLight,
    marginTop: spacing.xs,
  },
  totalLabel: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  totalValue: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.black,
    color: colors.primary,
  },
  submitBtn: {
    marginTop: spacing.xl,
  },
});
