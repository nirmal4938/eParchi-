import React from "react";
import { Stack } from "expo-router";
import { colors } from "../../../src/theme/colors";

export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="staff" />
    </Stack>
  );
}
