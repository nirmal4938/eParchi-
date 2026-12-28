import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { parchisService } from "../../../src/services/parchis.service";
import { Parchi } from "../../../src/types/models.types";
import { Input } from "../../../src/components/common/Input";
import { Badge } from "../../../src/components/common/Badge";
import { EmptyState } from "../../../src/components/feedback/EmptyState";
import { SkeletonList } from "../../../src/components/loaders/SkeletonLoader";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import { shadows } from "../../../src/theme/shadows";
import { formatCurrency, formatISTDate } from "../../../src/utils/formatters";

export default function ParchiHistoryScreen() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPayment, setSelectedPayment] = useState<string>("All");

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["parchis"],
    queryFn: () => parchisService.getParchis(),
  });

  const parchis = data?.parchis || [];
  const paymentModes = useMemo(() => {
    const set = new Set<string>();
    parchis.forEach((p) => {
      if (p.paymentMode) set.add(p.paymentMode);
    });
    return ["All", ...Array.from(set)];
  }, [parchis]);

  const filteredParchis = useMemo(() => {
    let list = parchis;

    if (selectedPayment !== "All") {
      list = list.filter((p) => p.paymentMode === selectedPayment);
    }

    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.clientName.toLowerCase().includes(term) ||
          (p.clientPhone || "").includes(term) ||
          p.parchiNumber.toLowerCase().includes(term)
      );
    }

    return list;
  }, [parchis, selectedPayment, searchTerm]);

  const renderParchiCard = ({ item }: { item: Parchi }) => {
    const initial = (item.clientName || "?").charAt(0).toUpperCase();

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.7}
        onPress={() => router.push(`/(app)/parchis/${item._id}` as never)}
      >
        <View style={styles.cardMain}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>

          <View style={styles.cardDetails}>
            <Text style={styles.clientName} numberOfLines={1}>
              {item.clientName}
            </Text>
            <Text style={styles.clientMeta}>
              {item.clientPhone ? `+91 ${item.clientPhone} · ` : ""}
              {formatISTDate(item.createdAt)}
            </Text>
            <Text style={styles.billId}>{item.parchiNumber}</Text>
          </View>
        </View>

        <View style={styles.cardSide}>
          <Text style={styles.amount}>{formatCurrency(item.grandTotal)}</Text>
          <Badge
            label={item.paymentMode}
            variant="default"
            style={styles.paymentBadge}
          />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.screenTitle}>Bill History</Text>
          <Text style={styles.screenSubtitle}>
            {parchis.length} {parchis.length === 1 ? "bill recorded" : "bills recorded"}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => router.push("/(app)/parchis/create")}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={20} color={colors.textInverse} />
          <Text style={styles.createBtnText}>New eParchi</Text>
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View style={styles.searchWrapper}>
        <Input
          placeholder="Search by client name, mobile or bill number..."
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

      {/* Payment Filter Pills */}
      {paymentModes.length > 2 && (
        <View style={styles.filterWrapper}>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={paymentModes}
            keyExtractor={(m) => m}
            contentContainerStyle={styles.filterContent}
            renderItem={({ item }) => {
              const isSelected = selectedPayment === item;
              return (
                <TouchableOpacity
                  style={[styles.filterPill, isSelected && styles.filterPillSelected]}
                  onPress={() => setSelectedPayment(item)}
                >
                  <Text style={[styles.filterPillText, isSelected && styles.filterPillTextSelected]}>
                    {item}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {/* List */}
      {isLoading && !data ? (
        <SkeletonList count={5} />
      ) : (
        <FlatList
          data={filteredParchis}
          keyExtractor={(item) => item._id}
          renderItem={renderParchiCard}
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
              icon="receipt-outline"
              title={searchTerm ? "No matching bills" : "No bills recorded yet"}
              description={
                searchTerm
                  ? "Check client name or phone number and try again."
                  : "Create your first digital eParchi to begin tracking revenue."
              }
              actionTitle={searchTerm ? "Clear Search" : "Create First eParchi"}
              onAction={
                searchTerm
                  ? () => setSearchTerm("")
                  : () => router.push("/(app)/parchis/create")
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
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.md,
    gap: 4,
  },
  createBtnText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.textInverse,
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
  filterWrapper: {
    backgroundColor: colors.surface,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  filterContent: {
    paddingHorizontal: spacing.base,
    gap: spacing.xs,
  },
  filterPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterPillSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterPillText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
  },
  filterPillTextSelected: {
    color: colors.textInverse,
    fontWeight: typography.fontWeights.semibold,
  },
  listContent: {
    padding: spacing.base,
    paddingBottom: spacing["3xl"],
    gap: spacing.sm,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm,
  },
  cardMain: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryGhost,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  cardDetails: {
    flex: 1,
  },
  clientName: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  clientMeta: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  billId: {
    fontSize: typography.fontSizes.xs - 1,
    color: colors.textMuted,
    marginTop: 2,
    fontWeight: typography.fontWeights.regular,
  },
  cardSide: {
    alignItems: "flex-end",
  },
  amount: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
  },
  paymentBadge: {
    marginTop: 4,
  },
});
