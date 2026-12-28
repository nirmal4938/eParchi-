import { useEffect, useRef } from "react";
import { Alert, AppState, Linking } from "react-native";
import * as Updates from "expo-updates";
import { useAuth } from "../auth/AuthContext";
import { checkForAppUpdates } from "./updateManager";
import { AppUpdateCheckResult, NativeVersionUpdate } from "./updateConfig";

function showOtaUpdatePrompt(): void {
  Alert.alert(
    "Update Ready",
    "A new version of eParchi is ready. Restart the app to enjoy the latest improvements.",
    [
      { text: "Later", style: "cancel" },
      {
        text: "Update Now",
        onPress: () => {
          void Updates.reloadAsync().catch((error: unknown) => {
            if (__DEV__) console.warn("Could not restart to apply the app update.", error);
            Alert.alert("Restart Unavailable", "Please close and reopen eParchi to apply the update.");
          });
        },
      },
    ],
  );
}

function openDownloadPage(update: NativeVersionUpdate): void {
  if (!update.downloadUrl) {
    Alert.alert(
      "Update Unavailable",
      "The download link is not available right now. Please try again later.",
    );
    return;
  }

  void Linking.openURL(update.downloadUrl).catch((error: unknown) => {
    if (__DEV__) console.warn("Could not open the app download page.", error);
    Alert.alert("Unable to Open Link", "Please try opening the update link again later.");
  });
}

function showNativeUpdatePrompt(
  update: NativeVersionUpdate,
  otaReady: boolean,
): void {
  if (!update.downloadUrl) {
    Alert.alert(
      "Update Unavailable",
      "The download link is not available right now. Please try again later.",
      otaReady ? [{ text: "OK", onPress: showOtaUpdatePrompt }] : undefined,
    );
    return;
  }

  if (update.mandatory) {
    Alert.alert(
      "New Version Required",
      "A newer version of eParchi is available. Please update to continue using the latest version.",
      [{ text: "Download Update", onPress: () => openDownloadPage(update) }],
      { cancelable: false },
    );
    return;
  }

  Alert.alert(
    "Update Available",
    "A newer version of eParchi is available with improvements and new features.",
    [
      {
        text: "Later",
        style: "cancel",
        onPress: otaReady ? showOtaUpdatePrompt : undefined,
      },
      { text: "Update Now", onPress: () => openDownloadPage(update) },
    ],
    { cancelable: false },
  );
}

function presentUpdate(result: AppUpdateCheckResult): void {
  if (result.nativeUpdate) {
    showNativeUpdatePrompt(result.nativeUpdate, result.otaReady);
  } else if (result.otaReady) {
    showOtaUpdatePrompt();
  }
}

export function AppUpdateLifecycle(): null {
  const { isInitialized } = useAuth();
  const { isUpdatePending } = Updates.useUpdates();
  const checkStarted = useRef(false);
  const pendingUpdateAtStartup = useRef(isUpdatePending);

  useEffect(() => {
    if (!checkStarted.current && isUpdatePending) {
      pendingUpdateAtStartup.current = true;
    }
  }, [isUpdatePending]);

  useEffect(() => {
    if (!isInitialized || checkStarted.current) return;

    let active = true;
    const check = () => {
      if (!active || checkStarted.current || AppState.currentState !== "active") return;
      checkStarted.current = true;
      void checkForAppUpdates(pendingUpdateAtStartup.current)
        .then((result) => {
          if (active) presentUpdate(result);
        })
        .catch((error: unknown) => {
          if (__DEV__) console.warn("App update check failed.", error);
        });
    };

    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [isInitialized]);

  return null;
}
