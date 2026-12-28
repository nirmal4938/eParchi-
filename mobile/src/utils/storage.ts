import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const TOKEN_KEY = "eparchi_auth_token";
const USER_KEY = "eparchi_user_data";
const TENANT_KEY = "eparchi_tenant_data";
const API_URL_KEY = "eparchi_api_url";

// Web/memory fallback for local development or non-native platforms
const memoryStore: Record<string, string> = {};

export async function setItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, value);
      } else {
        memoryStore[key] = value;
      }
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch (error) {
    console.warn(`SecureStore.setItem failed for key "${key}":`, error);
    memoryStore[key] = value;
  }
}

export async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return memoryStore[key] || null;
    }
    return await SecureStore.getItemAsync(key);
  } catch (error) {
    console.warn(`SecureStore.getItem failed for key "${key}":`, error);
    return memoryStore[key] || null;
  }
}

export async function deleteItem(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(key);
      }
      delete memoryStore[key];
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch (error) {
    console.warn(`SecureStore.deleteItem failed for key "${key}":`, error);
    delete memoryStore[key];
  }
}

export async function saveAuthToken(token: string): Promise<void> {
  await setItem(TOKEN_KEY, token);
}

export async function getAuthToken(): Promise<string | null> {
  return getItem(TOKEN_KEY);
}

export async function clearAuthSession(): Promise<void> {
  await Promise.all([
    deleteItem(TOKEN_KEY),
    deleteItem(USER_KEY),
    deleteItem(TENANT_KEY),
  ]);
}

export async function saveApiUrl(url: string): Promise<void> {
  await setItem(API_URL_KEY, url);
}

export async function getApiUrl(): Promise<string | null> {
  return getItem(API_URL_KEY);
}
