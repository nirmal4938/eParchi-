import { BusinessType } from "../types/models.types";

export interface BusinessModeConfig {
  label: string;
  registration: string;
  client: string;
  extra: Array<{
    name: string;
    label: string;
    placeholder: string;
    type?: "text" | "number";
    options?: string[];
    wide?: boolean;
  }>;
}

export const BUSINESS_MODES: Record<BusinessType, BusinessModeConfig> = {
  shop: {
    label: "General Shop",
    registration: "Reg. / GST No.",
    client: "Customer",
    extra: [
      { name: "imei", label: "IMEI / Serial number", placeholder: "Device IMEI or serial number" },
      { name: "clientAddress", label: "Customer address", placeholder: "Street, area, city" }
    ]
  },
  clinic: {
    label: "Clinic / Doctor",
    registration: "MCI / Reg. No.",
    client: "Patient",
    extra: [
      { name: "age", label: "Age", placeholder: "Age in years", type: "number" },
      { name: "gender", label: "Gender", placeholder: "Select gender", options: ["Female", "Male", "Other"] },
      { name: "symptoms", label: "Symptoms / notes", placeholder: "Brief symptoms or notes", wide: true }
    ]
  },
  coaching: {
    label: "Coaching / Institute",
    registration: "Institute / Reg. No.",
    client: "Student",
    extra: [
      { name: "course", label: "Course", placeholder: "Course name" },
      { name: "batch", label: "Class / Batch", placeholder: "Class or batch" }
    ]
  }
};

export const PAYMENT_MODES = [
  "Cash",
  "UPI / QR",
  "Card",
  "Bank Transfer",
  "Credit / Udhaar",
  "Other"
] as const;

export const DEFAULT_API_URL = "https://eparchi-1g5w.onrender.com/api/";
// export const DEFAULT_API_URL = "http://localhost:3000/api/";