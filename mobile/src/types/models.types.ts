export type BusinessType = "shop" | "clinic" | "coaching";
export type UserRole = "owner" | "staff";

export interface TenantBranding {
  logoUrl?: string;
  signatureUrl?: string;
  stampUrl?: string;
  watermarkText?: string;
  themeColor?: string;
}

export interface Tenant {
  _id: string;
  businessName: string;
  businessType: BusinessType;
  phone: string;
  regNumber?: string;
  address?: string;
  upiId?: string;
  branding: TenantBranding;
  createdAt?: string;
  updatedAt?: string;
}

export interface User {
  id: string;
  _id?: string;
  name: string;
  profilePicture?: any;
  email: string;
  role: UserRole;
  tenantId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InventoryItem {
  _id: string;
  tenantId: string;
  name: string;
  skuOrCode?: string;
  category?: string;
  stockQty: number;
  unitPrice: number;
  trackStock: boolean;
  extraMeta?: {
    notes?: string;
    demo?: boolean;
    [key: string]: unknown;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface ParchiItem {
  inventoryItemId?: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface ClientExtraField {
  label: string;
  value: string;
}

export interface Parchi {
  _id: string;
  tenantId: string;
  createdByUserId: string;
  parchiNumber: string;
  clientName: string;
  clientPhone?: string;
  clientExtra?: ClientExtraField[];
  items: ParchiItem[];
  subtotal: number;
  discount: number;
  grandTotal: number;
  paymentMode: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DashboardStats {
  todayRevenue: number;
  totalParchis: number;
  lowStockCount: number;
  lowStockItems: Array<{
    _id: string;
    name: string;
    category?: string;
    stockQty: number;
    unitPrice: number;
  }>;
  lowStockThreshold: number;
}
