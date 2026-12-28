import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { inventoryService } from "../../../src/services/inventory.service";
import { InventoryItem } from "../../../src/types/models.types";
import { Input } from "../../../src/components/common/Input";
import { Badge } from "../../../src/components/common/Badge";
import { Button } from "../../../src/components/common/Button";
import { EmptyState } from "../../../src/components/feedback/EmptyState";
import { SkeletonList } from "../../../src/components/loaders/SkeletonLoader";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import { shadows } from "../../../src/theme/shadows";
import { formatCurrency } from "../../../src/utils/formatters";

export default function InventoryScreen() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["inventory"],
    queryFn: inventoryService.getInventory,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => inventoryService.deleteItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error: Error) => {
      Alert.alert("Error", error.message || "Could not delete inventory item.");
    },
  });

  const handleDelete = (item: InventoryItem) => {
    Alert.alert(
      "Remove Item",
      `Are you sure you want to remove "${item.name}" from your business inventory?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => deleteMutation.mutate(item._id),
        },
      ]
    );
  };

  const categories = useMemo(() => {
    const list = data?.items || [];
    const set = new Set<string>();
    list.forEach((item) => {
      if (item.category && item.category.trim()) {
        set.add(item.category.trim());
      }
    });
    return ["All", ...Array.from(set)];
  }, [data]);

  const filteredItems = useMemo(() => {
    let items = data?.items || [];

    if (selectedCategory !== "All") {
      items = items.filter((item) => (item.category || "").trim() === selectedCategory);
    }

    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(term) ||
          (item.skuOrCode || "").toLowerCase().includes(term) ||
          (item.category || "").toLowerCase().includes(term)
      );
    }

    return items;
  }, [data, selectedCategory, searchTerm]);

  const renderProductCard = ({ item }: { item: InventoryItem }) => {
    let stockBadgeVariant: "success" | "warning" | "error" | "info" = "success";
    let stockLabel = `${item.stockQty} in stock`;

    if (!item.trackStock) {
      stockBadgeVariant = "info";
      stockLabel = "Service";
    } else if (item.stockQty === 0) {
      stockBadgeVariant = "error";
      stockLabel = "Out of Stock";
    } else if (item.stockQty <= 5) {
      stockBadgeVariant = "warning";
      stockLabel = `${item.stockQty} left (Low)`;
    }

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardInfo}>
            <Text style={styles.itemName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.itemMeta}>
              {[item.category, item.skuOrCode].filter(Boolean).join(" · ") || "No category / SKU"}
            </Text>
          </View>

          <Text style={styles.itemPrice}>{formatCurrency(item.unitPrice)}</Text>
        </View>

        <View style={styles.cardFooter}>
          <Badge label={stockLabel} variant={stockBadgeVariant} />

          <View style={styles.actionButtons}>
            <TouchableOpacity
              onPress={() => router.push(`/(app)/inventory/${item._id}` as never)}
              style={styles.actionButton}
              accessibilityLabel={`Edit ${item.name}`}
            >
              <Ionicons name="create-outline" size={18} color={colors.primary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleDelete(item)}
              style={styles.actionButton}
              accessibilityLabel={`Delete ${item.name}`}
            >
              <Ionicons name="trash-outline" size={18} color={colors.error} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.screenTitle}>Inventory</Text>
          <Text style={styles.screenSubtitle}>
            {data?.items ? `${data.items.length} items registered` : "Manage products & services"}
          </Text>
        </View>

        <Button
          title="Add Item"
          onPress={() => router.push("/(app)/inventory/add")}
          size="sm"
          variant="primary"
          leftIcon={<Ionicons name="add" size={18} color={colors.textInverse} />}
        />
      </View>

      {/* Search Input */}
      <View style={styles.searchWrapper}>
        <Input
          placeholder="Search items by name, code or category..."
          value={searchTerm}
          onChangeText={setSearchTerm}
          leftIcon={<Ionicons name="search-outline" size={18} color={colors.textSecondary} />}
          rightIcon={
            searchTerm ? (
              <TouchableOpacity onPress={() => setSearchTerm("")}>
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            ) : undefined
          }
          containerStyle={styles.searchInputContainer}
        />
      </View>

      {/* Category Filter Pills */}
      {categories.length > 2 && (
        <View style={styles.categoriesWrapper}>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={categories}
            keyExtractor={(cat) => cat}
            contentContainerStyle={styles.categoriesContent}
            renderItem={({ item }) => {
              const isSelected = selectedCategory === item;
              return (
                <TouchableOpacity
                  style={[styles.categoryPill, isSelected && styles.categoryPillSelected]}
                  onPress={() => setSelectedCategory(item)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.categoryPillText, isSelected && styles.categoryPillTextSelected]}>
                    {item}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {/* Product List */}
      {isLoading && !data ? (
        <SkeletonList count={5} />
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item._id}
          renderItem={renderProductCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="cube-outline"
              title={searchTerm ? "No matching items found" : "No inventory items yet"}
              description={
                searchTerm
                  ? "Try searching with a different keyword or change category."
                  : "Start adding products or services to issue bills quickly."
              }
              actionTitle={searchTerm ? "Clear Search" : "Add First Item"}
              onAction={
                searchTerm
                  ? () => {
                      setSearchTerm("");
                      setSelectedCategory("All");
                    }
                  : () => router.push("/(app)/inventory/add")
              }
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.base,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
  },
  screenTitle: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  screenSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  searchWrapper: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  searchInputContainer: {
    marginBottom: 0,
  },
  categoriesWrapper: {
    backgroundColor: colors.surface,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  categoriesContent: {
    paddingHorizontal: spacing.base,
    gap: spacing.xs,
  },
  categoryPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryPillSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryPillText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
  },
  categoryPillTextSelected: {
    color: colors.textInverse,
    fontWeight: typography.fontWeights.semibold,
  },
  listContent: {
    padding: spacing.base,
    paddingBottom: spacing["3xl"],
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: spacing.md,
  },
  cardInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  itemName: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  itemMeta: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  itemPrice: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  actionButtons: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  actionButton: {
    padding: spacing.xs + 2,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSecondary,
  },
});
