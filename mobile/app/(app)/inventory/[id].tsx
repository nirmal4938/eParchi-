import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Switch,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { inventoryService } from "../../../src/services/inventory.service";
import { UpdateInventoryRequest } from "../../../src/types/api.types";
import { Input } from "../../../src/components/common/Input";
import { Button } from "../../../src/components/common/Button";
import { Header } from "../../../src/components/common/Header";
import { ErrorBanner } from "../../../src/components/feedback/ErrorBanner";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";

export default function EditInventoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [skuOrCode, setSkuOrCode] = useState("");
  const [category, setCategory] = useState("");
  const [stockQty, setStockQty] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [trackStock, setTrackStock] = useState(true);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: inventoryData, isLoading } = useQuery({
    queryKey: ["inventory"],
    queryFn: inventoryService.getInventory,
  });

  const item = inventoryData?.items.find((i) => i._id === id);

  useEffect(() => {
    if (item) {
      setName(item.name || "");
      setSkuOrCode(item.skuOrCode || "");
      setCategory(item.category || "");
      setStockQty(String(item.stockQty ?? 0));
      setUnitPrice(String(item.unitPrice ?? 0));
      setTrackStock(Boolean(item.trackStock));
      setNotes((item.extraMeta?.notes as string) || "");
    }
  }, [item]);

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateInventoryRequest) =>
      inventoryService.updateItem(id as string, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.back();
    },
    onError: (err: unknown) => {
      const errorMsg = err instanceof Error ? err.message : "Failed to update item.";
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
      setError("Please enter a valid stock quantity.");
      return;
    }

    setError(null);
    updateMutation.mutate({
      name: name.trim(),
      skuOrCode: skuOrCode.trim(),
      category: category.trim(),
      stockQty: trackStock ? stock : 0,
      unitPrice: price,
      trackStock,
      extraMeta: notes.trim() ? { notes: notes.trim() } : {},
    });
  };

  if (isLoading && !item) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header
        title="Edit Inventory Item"
        subtitle={name || "Modify item details"}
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
            value={name}
            onChangeText={setName}
            required
          />

          <Input
            label="SKU or Product Code"
            value={skuOrCode}
            onChangeText={setSkuOrCode}
            autoCapitalize="characters"
          />

          <Input
            label="Category"
            value={category}
            onChangeText={setCategory}
          />

          <Input
            label="Unit Price (₹)"
            value={unitPrice}
            onChangeText={setUnitPrice}
            keyboardType="decimal-pad"
            required
          />

          <View style={styles.trackStockRow}>
            <View style={styles.trackStockTextWrap}>
              <Text style={styles.trackStockTitle}>Track Stock Inventory</Text>
              <Text style={styles.trackStockSubtitle}>
                Deduct stock automatically when billed in an eParchi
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
              label="Stock Quantity"
              value={stockQty}
              onChangeText={setStockQty}
              keyboardType="number-pad"
              required
            />
          )}

          <Input
            label="Notes or Extra Details"
            value={notes}
            onChangeText={setNotes}
          />

          <Button
            title="Save Changes"
            onPress={handleSave}
            loading={updateMutation.isPending}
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
