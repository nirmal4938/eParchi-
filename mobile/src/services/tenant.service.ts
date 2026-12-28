import { apiRequest } from "./api";
import { StaffListResponse, CreateStaffRequest } from "../types/api.types";
import { Tenant } from "../types/models.types";

export const tenantService = {
  async updateSettings(payload: Partial<Tenant>): Promise<{ tenant: Tenant }> {
    return apiRequest<{ tenant: Tenant }>("tenant", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async getStaff(): Promise<StaffListResponse> {
    return apiRequest<StaffListResponse>("tenant/staff", {
      method: "GET",
    });
  },

  async createStaff(payload: CreateStaffRequest): Promise<{ user: { id: string; name: string; email: string; role: string } }> {
    return apiRequest<{ user: { id: string; name: string; email: string; role: string } }>("tenant/staff", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async deleteStaff(userId: string): Promise<void> {
    return apiRequest<void>(`tenant/staff/${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
  },
};
