export const UPDATE_CHANNELS = ["preview", "production"] as const;
export const APP_VERSION_ENDPOINT = "app-version";
export const UPDATE_REQUEST_TIMEOUT_MS = 10_000;

export interface NativeVersionConfig {
  latestVersion: string;
  minimumSupportedVersion: string;
  downloadUrl: string | null;
  forceUpdate: boolean;
  releaseNotes: string;
}

export interface NativeVersionUpdate {
  mandatory: boolean;
  downloadUrl: string | null;
  releaseNotes: string;
}

export interface InstalledAppInfo {
  version: string | null;
  buildNumber: string | null;
}

export interface AppUpdateCheckResult {
  otaReady: boolean;
  nativeUpdate: NativeVersionUpdate | null;
}
