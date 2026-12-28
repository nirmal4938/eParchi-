import { apiRequest } from "./api";
import { DashboardStats } from "../types/models.types";

export const dashboardService = {
  async getDashboardStats(): Promise<DashboardStats> {
    return apiRequest<DashboardStats>("dashboard", {
      method: "GET",
    });
  },
};
