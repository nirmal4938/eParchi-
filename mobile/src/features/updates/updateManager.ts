import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { getBaseUrl } from "../../services/api";
import {
  APP_VERSION_ENDPOINT,
  AppUpdateCheckResult,
  InstalledAppInfo,
  NativeVersionConfig,
  UPDATE_CHANNELS,
  UPDATE_REQUEST_TIMEOUT_MS,
} from "./updateConfig";

let activeCheck: Promise<AppUpdateCheckResult> | null = null;

function parseVersion(value: string): {
  core: number[];
  prerelease: Array<number | string> | null;
} | null {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value);
  if (!match) return null;

  const core = match.slice(1, 4).map(Number);
  if (core.some((part) => !Number.isSafeInteger(part))) return null;

  let prerelease: Array<number | string> | null = null;
  if (match[4]) {
    prerelease = [];
    for (const part of match[4].split(".")) {
      if (/^\d+$/.test(part)) {
        if (part.length > 1 && part.startsWith("0")) return null;
        const number = Number(part);
        if (!Number.isSafeInteger(number)) return null;
        prerelease.push(number);
      } else if (/^[0-9A-Za-z-]+$/.test(part)) {
        prerelease.push(part);
      } else {
        return null;
      }
    }
  }

  return { core, prerelease };
}

function compareVersions(left: string, right: string): number | null {
  const parsedLeft = parseVersion(left);
  const parsedRight = parseVersion(right);
  if (!parsedLeft || !parsedRight) return null;

  for (let index = 0; index < parsedLeft.core.length; index += 1) {
    if (parsedLeft.core[index] !== parsedRight.core[index]) {
      return parsedLeft.core[index] < parsedRight.core[index] ? -1 : 1;
    }
  }

  if (parsedLeft.prerelease === null || parsedRight.prerelease === null) {
    if (parsedLeft.prerelease === parsedRight.prerelease) return 0;
    return parsedLeft.prerelease === null ? 1 : -1;
  }

  const count = Math.max(parsedLeft.prerelease.length, parsedRight.prerelease.length);
  for (let index = 0; index < count; index += 1) {
    const leftPart = parsedLeft.prerelease[index];
    const rightPart = parsedRight.prerelease[index];
    if (leftPart === undefined || rightPart === undefined) {
      return leftPart === rightPart ? 0 : leftPart === undefined ? -1 : 1;
    }
    if (leftPart === rightPart) continue;
    if (typeof leftPart === "number" && typeof rightPart === "string") return -1;
    if (typeof leftPart === "string" && typeof rightPart === "number") return 1;
    return leftPart < rightPart ? -1 : 1;
  }

  return 0;
}

export function getInstalledAppInfo(): InstalledAppInfo {
  return {
    version: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? null,
    buildNumber: Application.nativeBuildVersion ?? null,
  };
}

function isNativeVersionConfig(value: unknown): value is NativeVersionConfig {
  if (!value || typeof value !== "object") return false;
  const config = value as Record<string, unknown>;
  if (
    typeof config.latestVersion !== "string" ||
    typeof config.minimumSupportedVersion !== "string" ||
    typeof config.forceUpdate !== "boolean" ||
    typeof config.releaseNotes !== "string" ||
    (config.downloadUrl !== null && typeof config.downloadUrl !== "string")
  ) {
    return false;
  }

  if (
    compareVersions(config.latestVersion, config.latestVersion) === null ||
    compareVersions(config.minimumSupportedVersion, config.minimumSupportedVersion) === null
  ) {
    return false;
  }
  const minimumComparedToLatest = compareVersions(
    config.minimumSupportedVersion,
    config.latestVersion,
  );
  if (minimumComparedToLatest === null || minimumComparedToLatest > 0) return false;

  if (config.downloadUrl !== null) {
    try {
      const url = new URL(config.downloadUrl);
      if (url.protocol !== "https:") return false;
    } catch {
      return false;
    }
  }

  return true;
}

async function fetchNativeVersionConfig(): Promise<NativeVersionConfig> {
  const baseUrl = await getBaseUrl();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPDATE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/+$/, "")}/${APP_VERSION_ENDPOINT}`,
      {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      },
    );
    if (!response.ok) throw new Error("Version service unavailable");

    const payload: unknown = await response.json();
    if (!isNativeVersionConfig(payload)) throw new Error("Invalid version information");
    return payload;
  } finally {
    clearTimeout(timeoutId);
  }
}

function logUpdateError(message: string, error: unknown): void {
  if (__DEV__) console.warn(message, error);
}

async function performUpdateCheck(isUpdatePending: boolean): Promise<AppUpdateCheckResult> {
  const channel = Updates.channel;
  const releaseBuild = Updates.isEnabled && channel !== null &&
    UPDATE_CHANNELS.some((releaseChannel) => releaseChannel === channel);
  if (!releaseBuild) return { otaReady: false, nativeUpdate: null };

  let otaReady = isUpdatePending;
  if (!otaReady) {
    try {
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        const download = await Updates.fetchUpdateAsync();
        otaReady = download.isNew;
      }
    } catch (error) {
      logUpdateError("Could not check or download an app update.", error);
    }
  }

  if (channel !== "production") return { otaReady, nativeUpdate: null };

  try {
    const config = await fetchNativeVersionConfig();
    const installedVersion = getInstalledAppInfo().version;
    if (!installedVersion) return { otaReady, nativeUpdate: null };

    const comparedToLatest = compareVersions(installedVersion, config.latestVersion);
    const comparedToMinimum = compareVersions(installedVersion, config.minimumSupportedVersion);
    if (comparedToLatest === null || comparedToMinimum === null) {
      throw new Error("Installed app version is invalid");
    }

    const mandatory = config.forceUpdate || comparedToMinimum < 0;
    if (!mandatory && comparedToLatest >= 0) return { otaReady, nativeUpdate: null };

    return {
      otaReady,
      nativeUpdate: {
        mandatory,
        downloadUrl: config.downloadUrl,
        releaseNotes: config.releaseNotes,
      },
    };
  } catch (error) {
    logUpdateError("Could not retrieve native app version information.", error);
    return { otaReady, nativeUpdate: null };
  }
}

export function checkForAppUpdates(isUpdatePending: boolean): Promise<AppUpdateCheckResult> {
  if (!activeCheck) {
    activeCheck = performUpdateCheck(isUpdatePending).finally(() => {
      activeCheck = null;
    });
  }
  return activeCheck;
}
