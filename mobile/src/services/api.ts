import { getAuthToken, getApiUrl } from "../utils/storage";
import { DEFAULT_API_URL } from "../constants/config";

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorized(callback: () => void) {
  onUnauthorizedCallback = callback;
}

export async function getBaseUrl(): Promise<string> {
  const customUrl = await getApiUrl();
  return customUrl || DEFAULT_API_URL;
}

export async function apiRequest<T = unknown>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = await getBaseUrl();
  const token = await getAuthToken();

  let url = `${baseUrl.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;
  
  if (options.params) {
    const searchParams = new URLSearchParams();
    Object.entries(options.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes("?") ? "&" : "?") + queryString;
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 204) {
      return null as T;
    }

    let data: unknown;
    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = text ? { message: text } : null;
    }

    if (!response.ok) {
      if (response.status === 401) {
        if (onUnauthorizedCallback) {
          onUnauthorizedCallback();
        }
      }
      const errorMsg = (data as { error?: string })?.error || `Request failed with status ${response.status}`;
      const err = new Error(errorMsg);
      (err as unknown as { status: number; data: unknown }).status = response.status;
      (err as unknown as { status: number; data: unknown }).data = data;
      throw err;
    }

    return data as T;
  } catch (error: unknown) {
    clearTimeout(timeoutId);
    if ((error as { name?: string }).name === "AbortError") {
      throw new Error("Request timed out. Please check your network connection.");
    }
    throw error;
  }
}
