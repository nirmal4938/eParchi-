import { apiRequest } from "./api";
import {
  AuthResponse,
  LoginRequest,
  RegisterTenantRequest,
  DemoLoginRequest,
} from "../types/api.types";
import { User, Tenant } from "../types/models.types";

export const authService = {
  async login(payload: LoginRequest): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async registerTenant(payload: RegisterTenantRequest): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("auth/register-tenant", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async demoLogin(payload: DemoLoginRequest): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("auth/demo", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async getMe(): Promise<{ user: User; tenant: Tenant }> {
    return apiRequest<{ user: User; tenant: Tenant }>("auth/me", {
      method: "GET",
    });
  },

  async logout(): Promise<void> {
    try {
      await apiRequest<void>("auth/logout", {
        method: "POST",
      });
    } catch {
      // Ignored during client cleanup
    }
  },
};
