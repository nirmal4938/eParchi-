import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Switch,
  StyleSheet,
} from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { inventoryService } from "../../../src/services/inventory.service";
import { CreateInventoryRequest } from "../../../src/types/api.types";
import { Input } from "../../../src/components/common/Input";
import { Button } from "../../../src/components/common/Button";
import { Header } from "../../../src/components/common/Header";
import { ErrorBanner } from "../../../src/components/feedback/ErrorBanner";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";

export default function AddInventoryScreen() {
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [skuOrCode, setSkuOrCode] = useState("");
  const [category, setCategory] = useState("");
  const [stockQty, setStockQty] = useState("10");
  const [unitPrice, setUnitPrice] = useState("");
  const [trackStock, setTrackStock] = useState(true);
  const [notes, setNotes] = useState("");

  const [error, setError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreateInventoryRequest) => inventoryService.createItem(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.back();
    },
    onError: (err: unknown) => {
      const errorMsg = err instanceof Error ? err.message : "Failed to add inventory item.";
      setError(errorMsg);
    },
  });

  const handleSave = () => {
    if (!name.trim()) {
      setError("Item name is required.");
      return;
    }

    const price = Number(unitPrice);
    if (!Number.isFinite(price) || price < 0) {
      setError("Please enter a valid unit price.");
      return;
    }

    const stock = Number(stockQty);
    if (trackStock && (!Number.isFinite(stock) || stock < 0)) {
      setError("Please enter a valid non-negative stock quantity.");
      return;
    }

    setError(null);
    createMutation.mutate({
      name: name.trim(),
      skuOrCode: skuOrCode.trim(),
      category: category.trim(),
      stockQty: trackStock ? stock : 0,
      unitPrice: price,
      trackStock,
      extraMeta: notes.trim() ? { notes: notes.trim() } : {},
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header
        title="Add Inventory Item"
        subtitle="Register a product or service"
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

        <View style={styles.formCard}>
          <Input
            label="Item / Service Name"
            placeholder="e.g. Smartphone X 128 GB"
            value={name}
            onChangeText={setName}
            required
          />

          <Input
            label="SKU or Product Code"
            placeholder="e.g. PHONE-X128 (Optional)"
            value={skuOrCode}
            onChangeText={setSkuOrCode}
            autoCapitalize="characters"
          />

          <Input
            label="Category"
            placeholder="e.g. Mobile phones, Accessories"
            value={category}
            onChangeText={setCategory}
          />

          <Input
            label="Unit Price (₹)"
            placeholder="0.00"
            value={unitPrice}
            onChangeText={setUnitPrice}
            keyboardType="decimal-pad"
            required
          />

          {/* Track Stock Toggle */}
          <View style={styles.trackStockRow}>
            <View style={styles.trackStockTextWrap}>
              <Text style={styles.trackStockTitle}>Track Stock Inventory</Text>
              <Text style={styles.trackStockSubtitle}>
                Automatically decrement stock when billed in an eParchi
              </Text>
            </View>
            <Switch
              value={trackStock}
              onValueChange={setTrackStock}
              trackColor={{ false: colors.borderDark, true: colors.primaryLight }}
              thumbColor={trackStock ? colors.primary : colors.surface}
            />
          </View>

          {trackStock && (
            <Input
              label="Available Stock Quantity"
              placeholder="0"
              value={stockQty}
              onChangeText={setStockQty}
              keyboardType="number-pad"
              required
            />
          )}

          <Input
            label="Notes or Extra Details"
            placeholder="Auxiliary notes, warranty, specs..."
            value={notes}
            onChangeText={setNotes}
          />

          <Button
            title="Save to Inventory"
            onPress={handleSave}
            loading={createMutation.isPending}
            variant="primary"
            size="lg"
            style={styles.submitButton}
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
    paddingBottom: spacing["3xl"],
  },
  banner: {
    marginBottom: spacing.base,
    marginHorizontal: 0,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  trackStockRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: spacing.base,
  },
  trackStockTextWrap: {
    flex: 1,
    marginRight: spacing.md,
  },
  trackStockTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  trackStockSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  submitButton: {
    marginTop: spacing.md,
  },
});
