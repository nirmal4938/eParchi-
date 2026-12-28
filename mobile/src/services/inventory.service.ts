import { apiRequest } from "./api";
import {
  InventoryListResponse,
  InventoryItemResponse,
  CreateInventoryRequest,
  UpdateInventoryRequest,
} from "../types/api.types";

export const inventoryService = {
  async getInventory(): Promise<InventoryListResponse> {
    return apiRequest<InventoryListResponse>("inventory", {
      method: "GET",
    });
  },

  async createItem(payload: CreateInventoryRequest): Promise<InventoryItemResponse> {
    return apiRequest<InventoryItemResponse>("inventory", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateItem(id: string, payload: UpdateInventoryRequest): Promise<InventoryItemResponse> {
    return apiRequest<InventoryItemResponse>(`inventory/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteItem(id: string): Promise<void> {
    return apiRequest<void>(`inventory/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};
