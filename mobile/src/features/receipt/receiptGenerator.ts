import { Parchi, Tenant } from "../../types/models.types";
import { BUSINESS_MODES } from "../../constants/config";
import { formatCurrency, formatISTDateTime } from "../../utils/formatters";

export function generateReceiptHtml(parchi: Parchi, tenant: Tenant): string {
  const modeKey = tenant.businessType || "shop";
  const modeConfig = BUSINESS_MODES[modeKey] || BUSINESS_MODES.shop;
  const branding = tenant.branding || {};
  const themeColor = branding.themeColor || "#0F766E";

  const rowsHtml = parchi.items
    .map(
      (item, index) => `
      <tr class="${index % 2 === 1 ? "alt-row" : ""}">
        <td style="padding: 10px 12px; font-weight: 500; color: #17212B;">${item.name}</td>
        <td style="padding: 10px 12px; text-align: center; color: #475569;">${item.quantity}</td>
        <td style="padding: 10px 12px; text-align: right; color: #475569;">${formatCurrency(item.unitPrice)}</td>
        <td style="padding: 10px 12px; text-align: right; font-weight: 600; color: #17212B;">${formatCurrency(item.quantity * item.unitPrice)}</td>
      </tr>`
    )
    .join("");

  const extraFieldsHtml = (parchi.clientExtra || [])
    .filter((field) => field.value)
    .map(
      (field) => `
      <div style="font-size: 13px; color: #475569; margin-top: 2px;">
        <span style="font-weight: 600; color: #1E293B;">${field.label}:</span> ${field.value}
      </div>`
    )
    .join("");

  const logoHtml = branding.logoUrl
    ? `<img src="${branding.logoUrl}" alt="Logo" style="max-height: 64px; max-width: 140px; object-fit: contain; margin-bottom: 8px;" />`
    : "";

  const stampHtml = branding.stampUrl
    ? `<img src="${branding.stampUrl}" alt="Stamp" style="max-width: 110px; max-height: 110px; object-fit: contain; opacity: 0.9;" />`
    : "";

  const signatureHtml = branding.signatureUrl
    ? `<img src="${branding.signatureUrl}" alt="Signature" style="max-width: 130px; max-height: 50px; object-fit: contain;" />`
    : "";

  const watermarkHtml = branding.watermarkText
    ? `<div style="position: absolute; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); font-size: 42px; font-weight: 900; color: rgba(15, 118, 110, 0.05); text-transform: uppercase; letter-spacing: 4px; pointer-events: none; z-index: 0; white-space: nowrap;">${branding.watermarkText}</div>`
    : "";

  const upiQrParams = tenant.upiId
    ? `pa=${encodeURIComponent(tenant.upiId)}&pn=${encodeURIComponent(tenant.businessName)}&am=${parchi.grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(parchi.parchiNumber)}`
    : "";
  const qrCodeUrl = tenant.upiId
    ? `https://api.qrserver.com/v1/create-qr-code/?size=100x100&margin=4&data=${encodeURIComponent("upi://pay?" + upiQrParams)}`
    : "";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>eParchi - ${parchi.parchiNumber}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #F8FAFC;
      color: #17212B;
      padding: 24px;
      margin: 0;
    }
    .receipt-container {
      position: relative;
      background: #FFFFFF;
      max-width: 600px;
      margin: 0 auto;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 32px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
    }
    .alt-row { background: #F8FAFC; }
    .header-rule { height: 3px; background: ${themeColor}; border: none; margin: 20px 0; border-radius: 2px; }
  </style>
</head>
<body>
  <div class="receipt-container">
    ${watermarkHtml}
    
    <!-- Header -->
    <div style="display: flex; justify-content: space-between; align-items: flex-start; z-index: 1; position: relative;">
      <div>
        ${logoHtml}
        <h1 style="font-size: 22px; font-weight: 700; color: #0F172A; margin-bottom: 4px;">${tenant.businessName}</h1>
        <p style="font-size: 13px; color: #475569; margin-bottom: 2px;">${tenant.address || "Main Market"}</p>
        <p style="font-size: 13px; color: #475569; margin-bottom: 2px;">Phone: +91 ${tenant.phone}</p>
        ${tenant.regNumber ? `<p style="font-size: 12px; font-weight: 600; color: ${themeColor};">${modeConfig.registration}: ${tenant.regNumber}</p>` : ""}
      </div>
      <div style="text-align: right;">
        <span style="display: inline-block; padding: 4px 10px; background: ${themeColor}15; color: ${themeColor}; font-weight: 700; font-size: 12px; border-radius: 6px; text-transform: uppercase; margin-bottom: 8px;">
          ${modeConfig.label}
        </span>
        <div style="font-size: 12px; color: #64748B;">Parchi No.</div>
        <div style="font-size: 14px; font-weight: 700; color: #0F172A; font-family: monospace;">${parchi.parchiNumber}</div>
        <div style="font-size: 12px; color: #64748B; margin-top: 4px;">${formatISTDateTime(parchi.createdAt)}</div>
      </div>
    </div>

    <hr class="header-rule" />

    <!-- Client Info -->
    <div style="display: flex; justify-content: space-between; margin-bottom: 20px; z-index: 1; position: relative;">
      <div>
        <div style="font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; letter-spacing: 0.5px;">Billed To (${modeConfig.client})</div>
        <div style="font-size: 16px; font-weight: 700; color: #0F172A; margin: 2px 0;">${parchi.clientName}</div>
        ${parchi.clientPhone ? `<div style="font-size: 13px; color: #475569;">+91 ${parchi.clientPhone}</div>` : ""}
        ${extraFieldsHtml}
      </div>
      <div style="text-align: right;">
        <div style="font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase; letter-spacing: 0.5px;">Payment Mode</div>
        <div style="font-size: 14px; font-weight: 600; color: #0F172A; margin-top: 2px;">${parchi.paymentMode}</div>
      </div>
    </div>

    <!-- Items Table -->
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; z-index: 1; position: relative; font-size: 14px;">
      <thead>
        <tr style="background: #F1F5F9; border-bottom: 2px solid #E2E8F0;">
          <th style="padding: 10px 12px; text-align: left; font-weight: 600; color: #334155;">Item / Service</th>
          <th style="padding: 10px 12px; text-align: center; font-weight: 600; color: #334155; width: 60px;">Qty</th>
          <th style="padding: 10px 12px; text-align: right; font-weight: 600; color: #334155; width: 100px;">Rate</th>
          <th style="padding: 10px 12px; text-align: right; font-weight: 600; color: #334155; width: 110px;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <!-- Totals & Payment QR -->
    <div style="display: flex; justify-content: space-between; align-items: flex-end; padding-top: 12px; border-top: 1px solid #E2E8F0; z-index: 1; position: relative;">
      <div>
        ${qrCodeUrl ? `
          <div style="display: flex; align-items: center; gap: 12px;">
            <img src="${qrCodeUrl}" alt="UPI QR" style="width: 80px; height: 80px; border: 1px solid #CBD5E1; border-radius: 6px; padding: 2px;" />
            <div>
              <div style="font-size: 11px; font-weight: 700; color: #64748B; text-transform: uppercase;">Scan to Pay via UPI</div>
              <div style="font-size: 12px; font-weight: 600; color: #0F172A;">${tenant.upiId}</div>
              <div style="font-size: 11px; color: #16A34A; font-weight: 600; margin-top: 2px;">${formatCurrency(parchi.grandTotal)}</div>
            </div>
          </div>
        ` : `
          <div style="font-size: 12px; color: #94A3B8; font-style: italic;">Thank you for your business!</div>
        `}
      </div>

      <div style="min-width: 200px;">
        <div style="display: flex; justify-content: space-between; font-size: 13px; color: #64748B; margin-bottom: 6px;">
          <span>Subtotal</span>
          <span style="font-weight: 500; color: #1E293B;">${formatCurrency(parchi.subtotal)}</span>
        </div>
        ${parchi.discount > 0 ? `
          <div style="display: flex; justify-content: space-between; font-size: 13px; color: #DC2626; margin-bottom: 6px;">
            <span>Discount</span>
            <span>-${formatCurrency(parchi.discount)}</span>
          </div>
        ` : ""}
        <div style="display: flex; justify-content: space-between; font-size: 17px; font-weight: 700; color: #0F172A; padding-top: 8px; border-top: 2px solid #E2E8F0;">
          <span>Grand Total</span>
          <span style="color: ${themeColor};">${formatCurrency(parchi.grandTotal)}</span>
        </div>
      </div>
    </div>

    <!-- Signatures & Stamps Footer -->
    <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 36px; padding-top: 16px; z-index: 1; position: relative;">
      <div style="text-align: center;">
        ${stampHtml}
      </div>
      <div style="text-align: right; min-width: 140px;">
        ${signatureHtml}
        <div style="border-top: 1px dashed #CBD5E1; margin-top: 6px; padding-top: 4px; font-size: 11px; color: #64748B; font-weight: 600;">
          Authorized Signatory
        </div>
      </div>
    </div>

    <!-- Footer Note -->
    <div style="text-align: center; margin-top: 24px; font-size: 11px; color: #94A3B8;">
      Generated digitally via eParchi
    </div>
  </div>
</body>
</html>
`;
}
