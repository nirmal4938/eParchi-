import { apiRequest } from "./api";
import {
  ParchisListResponse,
  ParchiResponse,
  CreateParchiRequest,
} from "../types/api.types";

export interface ParchiFilterParams {
  search?: string;
  limit?: number;
  page?: number;
}

export const parchisService = {
  async getParchis(params?: ParchiFilterParams): Promise<ParchisListResponse> {
    return apiRequest<ParchisListResponse>("parchis", {
      method: "GET",
      params: params
        ? {
            search: params.search,
            limit: params.limit,
            page: params.page,
          }
        : undefined,
    });
  },

  async getParchiById(id: string): Promise<ParchiResponse> {
    console.log("getting parchis with id", id);
    return apiRequest<ParchiResponse>(`parchis/${encodeURIComponent(id)}`, {
      method: "GET",
    });
  },

  async createParchi(payload: CreateParchiRequest): Promise<ParchiResponse> {
    return apiRequest<ParchiResponse>("parchis", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
