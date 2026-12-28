import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { tenantService } from "../../../src/services/tenant.service";
import { Header } from "../../../src/components/common/Header";
import { Input } from "../../../src/components/common/Input";
import { Button } from "../../../src/components/common/Button";
import { Card } from "../../../src/components/common/Card";
import { Badge } from "../../../src/components/common/Badge";
import { EmptyState } from "../../../src/components/feedback/EmptyState";
import { ErrorBanner } from "../../../src/components/feedback/ErrorBanner";
import { colors } from "../../../src/theme/colors";
import { typography } from "../../../src/theme/typography";
import { spacing, radii } from "../../../src/theme/spacing";
import { formatISTDate } from "../../../src/utils/formatters";

export default function StaffManagementScreen() {
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["staff"],
    queryFn: tenantService.getStaff,
  });

  const staffMembers = (data?.users || []).filter((u) => u.role === "staff");

  const addStaffMutation = useMutation({
    mutationFn: (payload: { name: string; email: string; password: string }) =>
      tenantService.createStaff(payload),
    onSuccess: () => {
      setName("");
      setEmail("");
      setPassword("");
      setShowAddForm(false);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to add staff member.";
      setError(msg);
    },
  });

  const deleteStaffMutation = useMutation({
    mutationFn: (userId: string) => tenantService.deleteStaff(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to remove staff member.";
      Alert.alert("Error", msg);
    },
  });

  const handleAddStaff = () => {
    if (!name.trim() || !email.trim() || !password) {
      setError("Name, valid email, and password are required.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    addStaffMutation.mutate({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    });
  };

  const handleRemoveStaff = (member: { _id: string; name: string }) => {
    Alert.alert(
      "Remove Staff Member",
      `Are you sure you want to remove ${member.name} from this business workspace?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => deleteStaffMutation.mutate(member._id),
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Header
        title="Staff Members"
        subtitle="Manage business operator accounts"
        onBack={() => router.back()}
        rightAction={
          <TouchableOpacity
            onPress={() => setShowAddForm(!showAddForm)}
            style={styles.headerBtn}
          >
            <Ionicons
              name={showAddForm ? "close" : "person-add"}
              size={20}
              color={colors.primary}
            />
          </TouchableOpacity>
        }
      />

      {error && (
        <ErrorBanner
          message={error}
          onDismiss={() => setError(null)}
          style={styles.banner}
        />
      )}

      {/* Add Staff Form Drawer */}
      {showAddForm && (
        <Card style={styles.addFormCard}>
          <Text style={styles.formTitle}>Add New Staff Member</Text>
          <Input
            label="Staff Full Name"
            placeholder="e.g. Rahul Sharma"
            value={name}
            onChangeText={setName}
            required
          />
          <Input
            label="Staff Email Address"
            placeholder="staff@business.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            required
          />
          <Input
            label="Temporary Password"
            placeholder="Min 8 characters"
            value={password}
            onChangeText={setPassword}
            isPassword
            required
          />

          <View style={styles.formBtnRow}>
            <Button
              title="Add Staff Account"
              onPress={handleAddStaff}
              loading={addStaffMutation.isPending}
              variant="primary"
              size="md"
              style={styles.flex1}
            />
            <Button
              title="Cancel"
              onPress={() => setShowAddForm(false)}
              variant="quiet"
              size="md"
            />
          </View>
        </Card>
      )}

      {/* Staff List */}
      <FlatList
        data={staffMembers}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.staffCard}>
            <View style={styles.staffAvatar}>
              <Text style={styles.staffAvatarText}>
                {item.name.charAt(0).toUpperCase()}
              </Text>
            </View>

            <View style={styles.staffInfo}>
              <Text style={styles.staffName}>{item.name}</Text>
              <Text style={styles.staffEmail}>{item.email}</Text>
              <Text style={styles.staffMeta}>Added {formatISTDate(item.createdAt)}</Text>
            </View>

            <TouchableOpacity
              onPress={() => handleRemoveStaff(item)}
              style={styles.removeBtn}
              accessibilityLabel={`Remove ${item.name}`}
            >
              <Ionicons name="trash-outline" size={18} color={colors.error} />
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={
          !isLoading ? (
            <EmptyState
              icon="people-outline"
              title="No Staff Members Added"
              description="Staff accounts allow your team to create bills and view inventory without giving them access to business settings."
              actionTitle="+ Add Staff Member"
              onAction={() => setShowAddForm(true)}
            />
          ) : null
        }
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerBtn: {
    padding: spacing.xs,
  },
  banner: {
    margin: spacing.base,
  },
  addFormCard: {
    margin: spacing.base,
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
  },
  formTitle: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  formBtnRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flex1: {
    flex: 1,
  },
  listContent: {
    padding: spacing.base,
    gap: spacing.sm,
  },
  staffCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  staffAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  staffAvatarText: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textSecondary,
  },
  staffInfo: {
    flex: 1,
  },
  staffName: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.bold,
    color: colors.textPrimary,
  },
  staffEmail: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  staffMeta: {
    fontSize: typography.fontSizes.xs - 1,
    color: colors.textMuted,
    marginTop: 2,
  },
  removeBtn: {
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSecondary,
  },
});
