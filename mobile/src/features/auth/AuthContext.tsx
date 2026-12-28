import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { User, Tenant } from "../../types/models.types";
import { LoginRequest, RegisterTenantRequest } from "../../types/api.types";
import { authService } from "../../services/auth.service";
import {
  saveAuthToken,
  getAuthToken,
  clearAuthSession,
} from "../../utils/storage";
import { setOnUnauthorized } from "../../services/api";

export interface AuthContextType {
  user: User | null;
  tenant: Tenant | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  login: (data: LoginRequest) => Promise<void>;
  registerTenant: (data: RegisterTenantRequest) => Promise<void>;
  demoLogin: (role: "owner" | "staff", branding: { stampUrl: string; signatureUrl: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshTenant: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);

  const handleLogout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      await clearAuthSession();
      setUser(null);
      setTenant(null);
      setToken(null);
    }
  }, []);

  // Set up 401 Unauthorized interceptor
  useEffect(() => {
    setOnUnauthorized(() => {
      handleLogout();
    });
  }, [handleLogout]);

  // Session restoration on startup
  useEffect(() => {
    async function restoreSession() {
      try {
        const storedToken = await getAuthToken();
        if (storedToken) {
          setToken(storedToken);
          const response = await authService.getMe();
          setUser(response.user);
          setTenant(response.tenant);
        }
      } catch (error) {
        console.warn("Session restore failed, clearing token:", error);
        await clearAuthSession();
        setUser(null);
        setTenant(null);
        setToken(null);
      } finally {
        setIsInitialized(true);
      }
    }

    restoreSession();
  }, []);

  const login = async (data: LoginRequest) => {
    setIsLoading(true);
    try {
      const response = await authService.login(data);
      if (response.token) {
        await saveAuthToken(response.token);
        setToken(response.token);
      }
      setUser(response.user);
      setTenant(response.tenant);
    } finally {
      setIsLoading(false);
    }
  };

  const registerTenant = async (data: RegisterTenantRequest) => {
    setIsLoading(true);
    try {
      const response = await authService.registerTenant(data);
      if (response.token) {
        await saveAuthToken(response.token);
        setToken(response.token);
      }
      setUser(response.user);
      setTenant(response.tenant);
    } finally {
      setIsLoading(false);
    }
  };

  const demoLogin = async (
    role: "owner" | "staff",
    branding: { stampUrl: string; signatureUrl: string }
  ) => {
    setIsLoading(true);
    try {
      const response = await authService.demoLogin({ role, branding });
      if (response.token) {
        await saveAuthToken(response.token);
        setToken(response.token);
      }
      setUser(response.user);
      setTenant(response.tenant);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshTenant = async () => {
    try {
      const response = await authService.getMe();
      setUser(response.user);
      setTenant(response.tenant);
    } catch (error) {
      console.warn("Failed to refresh tenant:", error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        tenant,
        token,
        isAuthenticated: Boolean(user && tenant),
        isLoading,
        isInitialized,
        login,
        registerTenant,
        demoLogin,
        logout: handleLogout,
        refreshTenant,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
