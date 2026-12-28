// import * as Print from "expo-print";
// import * as Sharing from "expo-sharing";
// import { Linking, Platform } from "react-native";
// import { Parchi, Tenant } from "../../types/models.types";
// import { BUSINESS_MODES } from "../../constants/config";
// import {
//   formatCurrency,
//   formatISTDateTime,
//   digitsOnly,
// } from "../../utils/formatters";
// import { generateReceiptHtml } from "../receipt/receiptGenerator";
// import { whatsappService } from "../../services/whatsapp.service";
// import Share, { Social, type ShareSingleOptions } from "react-native-share";

// export interface ShareResult {
//   success: boolean;
//   method: "native_share" | "wa_link" | "cloud_api";
//   error?: string;
//   pdfUri?: string;
// }

// export function buildReceiptShareMessage(
//   parchi: Parchi,
//   tenant: Tenant,
// ): string {
//   const modeKey = tenant.businessType || "shop";
//   const modeConfig = BUSINESS_MODES[modeKey] || BUSINESS_MODES.shop;

//   const lines = [
//     `*eParchi from ${tenant.businessName}*`,
//     `Parchi No: ${parchi.parchiNumber}`,
//     `For: ${modeConfig.client} ${parchi.clientName}`,
//     `Date: ${formatISTDateTime(parchi.createdAt)}`,
//     "",
//     "*Items:*",
//     ...parchi.items.map(
//       (item) =>
//         `• ${item.name} × ${item.quantity} = ${formatCurrency(item.quantity * item.unitPrice)}`,
//     ),
//   ];

//   if (parchi.discount > 0) {
//     lines.push(`Discount: -${formatCurrency(parchi.discount)}`);
//   }

//   lines.push(
//     `*Total: ${formatCurrency(parchi.grandTotal)}*`,
//     `Payment: ${parchi.paymentMode}`,
//     "",
//     "Thank you for choosing us!",
//   );

//   return lines.join("\n");
// }

// export async function generateReceiptPdf(
//   parchi: Parchi,
//   tenant: Tenant,
// ): Promise<string> {
//   const html = generateReceiptHtml(parchi, tenant);
//   const { uri } = await Print.printToFileAsync({
//     html,
//     base64: false,
//   });
//   return uri;
// }

// /**
//  * METHOD A: Direct WhatsApp Receipt Sharing
//  *
//  * Generates the receipt PDF and opens WhatsApp-specific
//  * sharing with the customer's number and receipt message.
//  *
//  * Android: WhatsApp-targeted sharing.
//  * iOS: Native share sheet fallback.
//  */
// export async function shareReceiptViaWhatsApp(
//   parchi: Parchi,
//   tenant: Tenant,
// ): Promise<ShareResult> {
//   let pdfUri: string | undefined;

//   try {
//     // 1. Validate and normalize customer phone number
//     const digits = digitsOnly(parchi.clientPhone);

//     const cleanPhone = /^[6-9]\d{9}$/.test(digits)
//       ? `91${digits}`
//       : /^91[6-9]\d{9}$/.test(digits)
//         ? digits
//         : null;

//     if (!cleanPhone) {
//       return {
//         success: false,
//         method: "native_share",
//         error: "Please enter a valid Indian mobile number.",
//       };
//     }

//     // 2. Prepare receipt message
//     const message = buildReceiptShareMessage(parchi, tenant);

//     // 3. Generate receipt PDF
//     pdfUri = await generateReceiptPdf(parchi, tenant);

//     if (!pdfUri) {
//       throw new Error("Receipt PDF generation failed.");
//     }

//     // 4. Android: WhatsApp-specific sharing
//     if (Platform.OS === "android") {
//       const shareOptions = {
//         social: Social.Whatsapp,
//         whatsAppNumber: cleanPhone,
//         message,
//         url: pdfUri,
//         type: "application/pdf",
//       } as ShareSingleOptions & {
//         whatsAppNumber: string;
//       };

//       await Share.shareSingle(shareOptions);

//       return {
//         success: true,
//         method: "native_share",
//         pdfUri,
//       };
//     }

//     // 5. iOS: Native share sheet fallback
//     if (Platform.OS === "ios") {
//       await Share.open({
//         title: `eParchi ${parchi.parchiNumber}`,
//         message,
//         url: pdfUri,
//         type: "application/pdf",
//         failOnCancel: false,
//       });

//       return {
//         success: true,
//         method: "native_share",
//         pdfUri,
//       };
//     }

//     // 6. Unsupported platform
//     return {
//       success: false,
//       method: "native_share",
//       pdfUri,
//       error: "WhatsApp sharing is not supported on this platform.",
//     };
//   } catch (error: unknown) {
//     const errorMsg =
//       error instanceof Error ? error.message : "Receipt sharing failed.";

//     console.error("eParchi WhatsApp sharing error:", error);

//     return {
//       success: false,
//       method: "native_share",
//       pdfUri,
//       error: errorMsg,
//     };
//   }
// }

// /**
//  * METHOD B: Official Meta WhatsApp Business Cloud API
//  */
// export async function sendReceiptViaCloudApi(
//   parchiId: string,
//   phone?: string,
// ): Promise<ShareResult> {
//   try {
//     const result = await whatsappService.sendCloudMessage(parchiId, phone);
//     if (result.success) {
//       return { success: true, method: "cloud_api" };
//     }
//     return {
//       success: false,
//       method: "cloud_api",
//       error:
//         result.error || "WhatsApp Cloud API delivery could not be completed.",
//     };
//   } catch (error: unknown) {
//     const errorMsg =
//       error instanceof Error
//         ? error.message
//         : "WhatsApp Cloud API delivery failed.";
//     return {
//       success: false,
//       method: "cloud_api",
//       error: errorMsg,
//     };
//   }
// }

import { Linking } from "react-native";
import { Parchi, Tenant } from "../../types/models.types";
import { BUSINESS_MODES } from "../../constants/config";
import {
  formatCurrency,
  formatISTDateTime,
  digitsOnly,
} from "../../utils/formatters";
import { generateReceiptHtml } from "../receipt/receiptGenerator";
import { whatsappService } from "../../services/whatsapp.service";

export interface ShareResult {
  success: boolean;
  method: "native_share" | "wa_link" | "cloud_api";
  error?: string;
  pdfUri?: string;
}

export function buildReceiptShareMessage(
  parchi: Parchi,
  tenant: Tenant,
): string {
  const modeKey = tenant.businessType || "shop";
  const modeConfig = BUSINESS_MODES[modeKey] || BUSINESS_MODES.shop;

  const lines = [
    `*eParchi from ${tenant.businessName}*`,
    `Parchi No: ${parchi.parchiNumber}`,
    `For: ${modeConfig.client} ${parchi.clientName}`,
    `Date: ${formatISTDateTime(parchi.createdAt)}`,
    "",
    "*Items:*",
    ...parchi.items.map(
      (item) =>
        `• ${item.name} × ${item.quantity} = ${formatCurrency(
          item.quantity * item.unitPrice,
        )}`,
    ),
  ];

  if (parchi.discount > 0) {
    lines.push(`Discount: -${formatCurrency(parchi.discount)}`);
  }

  lines.push(
    `*Total: ${formatCurrency(parchi.grandTotal)}*`,
    `Payment: ${parchi.paymentMode}`,
    "",
    "Thank you for choosing us!",
  );

  return lines.join("\n");
}

/**
 * Browser printing can open the print dialog,
 * but does not provide a shareable local PDF URI.
 */
export async function generateReceiptPdf(
  _parchi: Parchi,
  _tenant: Tenant,
): Promise<string> {
  throw new Error(
    "Direct PDF file sharing is not available in the browser. " +
      "Use the browser print option to save the receipt as PDF.",
  );
}

/**
 * Browser WhatsApp sharing.
 * Opens WhatsApp Web with the recipient and prefilled message.
 */
export async function shareReceiptViaWhatsApp(
  parchi: Parchi,
  tenant: Tenant,
): Promise<ShareResult> {
  try {
    const digits = digitsOnly(parchi.clientPhone);

    const cleanPhone = /^[6-9]\d{9}$/.test(digits)
      ? `91${digits}`
      : /^91[6-9]\d{9}$/.test(digits)
        ? digits
        : null;

    if (!cleanPhone) {
      return {
        success: false,
        method: "wa_link",
        error: "Please enter a valid Indian mobile number.",
      };
    }

    const message = buildReceiptShareMessage(parchi, tenant);

    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

    await Linking.openURL(url);

    return {
      success: true,
      method: "wa_link",
    };
  } catch (error: unknown) {
    const errorMsg =
      error instanceof Error ? error.message : "WhatsApp could not be opened.";

    console.error("eParchi Web WhatsApp sharing error:", error);

    return {
      success: false,
      method: "wa_link",
      error: errorMsg,
    };
  }
}

/**
 * Official Meta WhatsApp Business Cloud API.
 */
export async function sendReceiptViaCloudApi(
  parchiId: string,
  phone?: string,
): Promise<ShareResult> {
  try {
    const result = await whatsappService.sendCloudMessage(parchiId, phone);

    if (result.success) {
      return { success: true, method: "cloud_api" };
    }

    return {
      success: false,
      method: "cloud_api",
      error:
        result.error || "WhatsApp Cloud API delivery could not be completed.",
    };
  } catch (error: unknown) {
    const errorMsg =
      error instanceof Error
        ? error.message
        : "WhatsApp Cloud API delivery failed.";

    return {
      success: false,
      method: "cloud_api",
      error: errorMsg,
    };
  }
}
