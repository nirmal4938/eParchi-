import { Tenant, User, InventoryItem, Parchi, DashboardStats, BusinessType } from "./models.types";

export interface ApiErrorResponse {
  error: string;
  details?: unknown;
}

export interface AuthResponse {
  token: string;
  user: User;
  tenant: Tenant;
  demo?: boolean;
}

export interface RegisterTenantRequest {
  businessName: string;
  businessType: BusinessType;
  phone: string;
  regNumber?: string;
  address?: string;
  upiId?: string;
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface DemoLoginRequest {
  role: "owner" | "staff";
  branding: {
    stampUrl: string;
    signatureUrl: string;
  };
}

export interface InventoryListResponse {
  items: InventoryItem[];
}

export interface InventoryItemResponse {
  item: InventoryItem;
}

export interface CreateInventoryRequest {
  name: string;
  skuOrCode?: string;
  category?: string;
  stockQty?: number;
  unitPrice: number;
  trackStock?: boolean;
  extraMeta?: Record<string, unknown>;
}

export interface UpdateInventoryRequest extends Partial<CreateInventoryRequest> {}

export interface ParchisListResponse {
  parchis: Parchi[];
}

export interface ParchiResponse {
  parchi: Parchi;
}

export interface CreateParchiRequest {
  clientName: string;
  clientPhone?: string;
  clientExtra?: Array<{ label: string; value: string }>;
  items: Array<{
    inventoryItemId?: string | null;
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
  discount?: number;
  paymentMode: string;
}

export interface StaffListResponse {
  users: Array<{
    _id: string;
    name: string;
    email: string;
    role: "owner" | "staff";
    createdAt: string;
  }>;
}

export interface CreateStaffRequest {
  name: string;
  email: string;
  password: string;
}

export interface WhatsAppSendResponse {
  success: boolean;
  method: "cloud_api" | "share_sheet";
  messageId?: string;
  recipient?: string;
  available?: boolean;
  error?: string;
}
