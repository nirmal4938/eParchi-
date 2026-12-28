import React from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/features/auth/AuthContext";
import { dashboardService } from "../../src/services/dashboard.service";
import { Card } from "../../src/components/common/Card";
import { Badge } from "../../src/components/common/Badge";
import { Button } from "../../src/components/common/Button";
import { SkeletonDashboard } from "../../src/components/loaders/SkeletonLoader";
import { ErrorBanner } from "../../src/components/feedback/ErrorBanner";
import { colors } from "../../src/theme/colors";
import { typography } from "../../src/theme/typography";
import { spacing, radii } from "../../src/theme/spacing";
import { formatCurrency } from "../../src/utils/formatters";
import { Image } from "react-native";
export default function DashboardScreen() {
  const { user, tenant, refreshTenant } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: stats,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["dashboard"],
    queryFn: dashboardService.getDashboardStats,
  });

  const onRefresh = async () => {
    await Promise.all([refetch(), refreshTenant()]);
  };

  const getGreeting = (): string => {
    const hour = new Date().getHours();

    if (hour < 12) {
      return "Good morning";
    }

    if (hour < 17) {
      return "Good afternoon";
    }

    return "Good evening";
  };
  if (isLoading && !stats) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.businessTitle}>{tenant?.businessName || "eParchi"}</Text>
          <Text style={styles.welcomeSubtitle}>Loading dashboard...</Text>
        </View>
        <SkeletonDashboard />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={onRefresh}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }
    >
      {/* Top Business Greeting Bar */}

      <View style={styles.header}>
        <View style={styles.headerIdentity}>
          {/* User Profile Avatar */}
          <View style={styles.businessAvatar}>
            {user?.profilePicture ? (
              <Image
                source={{ uri: user.profilePicture }}
                style={styles.profileImage}
              />
            ) : (
              <Text style={styles.businessAvatarText}>
                {(tenant?.businessName?.trim()?.charAt(0) || "E").toUpperCase()}
              </Text>
            )}
          </View>

          {/* Business Name & Greeting */}
          <View style={styles.headerTextWrap}>
            <Text style={styles.businessTitle} numberOfLines={1}>
              {tenant?.businessName || "My Business"}
            </Text>

            <Text style={styles.welcomeSubtitle} numberOfLines={1}>
              {getGreeting()}, {user?.name || "Business Owner"}
            </Text>
          </View>

          {/* User Role */}
          <View
            style={[
              styles.roleBadge,
              user?.role === "owner"
                ? styles.ownerBadge
                : styles.staffBadge,
            ]}
          >
            <Text
              style={[
                styles.roleBadgeText,
                user?.role === "owner"
                  ? styles.ownerBadgeText
                  : styles.staffBadgeText,
              ]}
            >
              {user?.role === "owner" ? "OWNER" : "STAFF"}
            </Text>
          </View>
        </View>
      </View>


      {error && (
        <ErrorBanner
          message="Could not load recent metrics. Pull down to refresh."
          onRetry={refetch}
          style={styles.errorBanner}
        />
      )}

      {/* Quick Action Floating Bar */}
      <View style={styles.quickActionsContainer}>
        <TouchableOpacity
          style={styles.quickActionButton}
          onPress={() => router.push("/(app)/parchis/create")}
          activeOpacity={0.8}
        >
          <View style={[styles.quickActionIcon, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="add" size={24} color={colors.primary} />
          </View>
          <Text style={styles.quickActionText}>Create eParchi</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickActionButton}
          onPress={() => router.push("/(app)/inventory/add" as never)}
          activeOpacity={0.8}
        >
          <View style={[styles.quickActionIcon, { backgroundColor: "#E0E7FF" }]}>
            <Ionicons name="cube" size={22} color="#4338CA" />
          </View>
          <Text style={styles.quickActionText}>Add Item</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickActionButton}
          onPress={() => router.push("/(app)/parchis/" as never)}
          activeOpacity={0.8}
        >
          <View style={[styles.quickActionIcon, { backgroundColor: "#FEF3C7" }]}>
            <Ionicons name="receipt" size={22} color="#B45309" />
          </View>
          <Text style={styles.quickActionText}>Bill History</Text>
        </TouchableOpacity>
      </View>

      {/* Primary KPI Card: Today's Revenue */}
      <Card style={styles.revenueCard}>
        <View style={styles.revenueHeader}>
          <Text style={styles.revenueLabel}>TODAY'S REVENUE (IST)</Text>
          <View style={styles.revenueIconWrap}>
            <Ionicons name="trending-up" size={18} color={colors.primary} />
          </View>
        </View>
        <Text style={styles.revenueAmount}>
          {formatCurrency(stats?.todayRevenue ?? 0)}
        </Text>
        <Text style={styles.revenueDateNote}>
          Calculated for today from 12:00 AM IST
        </Text>
      </Card>

      {/* Secondary Metrics Grid */}
      <View style={styles.metricsGrid}>
        <Card style={styles.gridCard}>
          <View style={styles.metricIconWrap}>
            <Ionicons name="document-text-outline" size={20} color={colors.primary} />
          </View>
          <Text style={styles.metricValue}>{stats?.totalParchis ?? 0}</Text>
          <Text style={styles.metricLabel}>Total Bills Generated</Text>
        </Card>

        <Card style={styles.gridCard}>
          <View
            style={[
              styles.metricIconWrap,
              { backgroundColor: (stats?.lowStockCount ?? 0) > 0 ? colors.warningLight : colors.surfaceSecondary },
            ]}
          >
            <Ionicons
              name="alert-circle-outline"
              size={20}
              color={(stats?.lowStockCount ?? 0) > 0 ? colors.warningText : colors.textSecondary}
            />
          </View>
          <Text
            style={[
              styles.metricValue,
              (stats?.lowStockCount ?? 0) > 0 && { color: colors.warningText },
            ]}
          >
            {stats?.lowStockCount ?? 0}
          </Text>
          <Text style={styles.metricLabel}>Low Stock Items</Text>
        </Card>
      </View>

      {/* Low Stock Items Section */}
      {(stats?.lowStockCount ?? 0) > 0 && (
        <Card style={styles.lowStockCard}>
          <View style={styles.lowStockHeader}>
            <View style={styles.lowStockTitleRow}>
              <Ionicons name="warning" size={18} color={colors.warning} />
              <Text style={styles.lowStockTitle}>Low Stock Warnings</Text>
            </View>
            <Badge
              label={`Threshold: ≤ ${stats?.lowStockThreshold ?? 5} units`}
              variant="warning"
            />
          </View>

          <View style={styles.lowStockList}>
            {stats?.lowStockItems?.map((item) => (
              <View key={item._id} style={styles.lowStockRow}>
                <View style={styles.lowStockItemInfo}>
                  <Text style={styles.lowStockItemName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.lowStockCategory}>
                    {item.category || "General"} · {formatCurrency(item.unitPrice)}
                  </Text>
                </View>
                <Badge
                  label={`${item.stockQty} left`}
                  variant={item.stockQty === 0 ? "error" : "warning"}
                />
              </View>
            ))}
          </View>

          <Button
            title="Manage Inventory"
            onPress={() => router.push("/(app)/inventory" as never)}
            variant="quiet"
            size="sm"
            style={styles.manageInventoryButton}
          />
        </Card>
      )}
    </ScrollView>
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

  // Dashboard Header
  header: {
    width: "100%",
    paddingTop: spacing.lg,
    paddingBottom: spacing.base,
  },
  headerIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },

  // Profile Avatar
  businessAvatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.primaryGhost,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  profileImage: {
    width: "100%",
    height: "100%",
    borderRadius: 13,
  },
  businessAvatarText: {
    fontSize: 19,
    fontWeight: typography.fontWeights.bold,
    color: colors.primary,
    textTransform: "uppercase",
  },

  // Business Name & Greeting
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: 3,
  },
  businessTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  welcomeSubtitle: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
  },

  // Role Badge
  roleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  ownerBadge: {
    backgroundColor: colors.primaryGhost,
  },
  staffBadge: {
    backgroundColor: colors.borderLight,
  },
  roleBadgeText: {
    fontSize: 9,
    fontWeight: typography.fontWeights.bold,
    letterSpacing: 0.7,
  },
  ownerBadgeText: {
    color: colors.primary,
  },
  staffBadgeText: {
    color: colors.textSecondary,
  },

  errorBanner: {
    marginBottom: spacing.base,
    marginHorizontal: 0,
  },
  quickActionsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.base,
    gap: spacing.sm,
  },
  quickActionButton: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.lg,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  quickActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  quickActionText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  revenueCard: {
    padding: spacing.xl,
    marginBottom: spacing.base,
    backgroundColor: colors.surface,
  },
  revenueHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  revenueLabel: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  revenueIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryGhost,
    alignItems: "center",
    justifyContent: "center",
  },
  revenueAmount: {
    fontSize: typography.fontSizes["3xl"],
    fontWeight: typography.fontWeights.black,
    color: colors.primary,
    letterSpacing: -0.5,
  },
  revenueDateNote: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  metricsGrid: {
    flexDirection: "row",
    gap: spacing.md,
    marginBottom: spacing.base,
  },
  gridCard: {
    flex: 1,
    padding: spacing.base,
  },
  metricIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primaryGhost,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  metricValue: {
    fontSize: typography.fontSizes["2xl"],
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  metricLabel: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  lowStockCard: {
    padding: spacing.base,
    borderLeftWidth: 4,
    borderLeftColor: colors.warning,
  },
  lowStockHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  lowStockTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  lowStockTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  lowStockList: {
    gap: spacing.sm,
  },
  lowStockRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  lowStockItemInfo: {
    flex: 1,
    marginRight: spacing.sm,
  },
  lowStockItemName: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.semibold,
    color: colors.textPrimary,
  },
  lowStockCategory: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  manageInventoryButton: {
    marginTop: spacing.sm,
    alignSelf: "flex-end",
  },
});

