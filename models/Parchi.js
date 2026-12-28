const mongoose = require("mongoose");

function validateSafeInteger(value) {
  return value === null ||
    (Number.isSafeInteger(value) && value >= 0);
}

function validateNullableSafeInteger(value) {
  return value === null ||
    (Number.isSafeInteger(value) && value >= 0);
}

function validateSafeSignedInteger(value) {
  return value === null || Number.isSafeInteger(value);
}

function validateSafeBasisPoints(value) {
  return value === null ||
    (Number.isSafeInteger(value) && value >= 0 && value <= 100000);
}

function safeSum(values) {
  let total = 0;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || total > Number.MAX_SAFE_INTEGER - value) {
      return null;
    }
    total += value;
  }
  return total;
}

function rupeeEqualsPaise(rupee, paise) {
  if (!Number.isSafeInteger(paise)) return false;
  return Number.isFinite(rupee) &&
    Math.abs(rupee - paise / 100) <= 0.000001;
}

const gstAddressSchema = new mongoose.Schema({
  line1: { type: String, trim: true, maxlength: 200, default: "" },
  line2: { type: String, trim: true, maxlength: 200, default: "" },
  city: { type: String, trim: true, maxlength: 100, default: "" },
  district: { type: String, trim: true, maxlength: 100, default: "" },
  stateName: { type: String, trim: true, maxlength: 100, default: null },
  stateCode: { type: String, trim: true, maxlength: 2, match: /^\d{2}$/, default: null },
  postalCode: { type: String, trim: true, maxlength: 6, match: /^$|^\d{6}$/, default: "" },
  country: { type: String, trim: true, uppercase: true, maxlength: 2, enum: ["IN"], default: "IN" }
}, { _id: false });

const gstPlaceOfSupplySchema = new mongoose.Schema({
  stateName: { type: String, required: true, trim: true, maxlength: 100, immutable: true },
  stateCode: { type: String, required: true, trim: true, maxlength: 2, match: /^\d{2}$/, immutable: true }
}, { _id: false });

const gstSupplierBrandingSchema = new mongoose.Schema({
  logoUrl: { type: String, trim: true, maxlength: 500000, default: "", immutable: true },
  signatureUrl: { type: String, trim: true, maxlength: 500000, default: "", immutable: true },
  stampUrl: { type: String, trim: true, maxlength: 500000, default: "", immutable: true },
  watermarkText: { type: String, trim: true, maxlength: 100, default: "", immutable: true },
  themeColor: { type: String, trim: true, match: /^#[0-9a-fA-F]{6}$/, default: "#0f766e", immutable: true }
}, { _id: false });

const gstSupplierSchema = new mongoose.Schema({
  businessName: { type: String, required: true, trim: true, maxlength: 120, immutable: true },
  legalName: { type: String, trim: true, maxlength: 150, default: null, immutable: true },
  tradeName: { type: String, trim: true, maxlength: 150, default: null, immutable: true },
  gstin: { type: String, trim: true, uppercase: true, maxlength: 15, default: null, immutable: true },
  phone: { type: String, trim: true, maxlength: 30, default: "", immutable: true },
  upiId: { type: String, trim: true, maxlength: 100, default: null, immutable: true },
  registeredAddress: { type: gstAddressSchema, default: null, immutable: true },
  branding: { type: gstSupplierBrandingSchema, default: () => ({}), immutable: true }
}, { _id: false });

const gstCustomerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160, immutable: true },
  phone: { type: String, trim: true, maxlength: 30, default: "", immutable: true },
  address: { type: gstAddressSchema, default: null, immutable: true },
  gstin: { type: String, trim: true, uppercase: true, maxlength: 15, default: null, immutable: true },
  customerType: { type: String, enum: ["b2b", "b2c", null], default: null, immutable: true }
}, { _id: false });

const gstInvoiceSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, trim: true, immutable: true },
  invoiceDate: { type: Date, required: true, immutable: true },
  placeOfSupply: { type: gstPlaceOfSupplySchema, default: null, immutable: true }
}, { _id: false });

const gstCatalogItemSchema = new mongoose.Schema({
  hsnOrSac: { type: String, trim: true, maxlength: 20, required: true, immutable: true },
  supplyClassification: {
    type: String,
    enum: ["taxable", "nil_rated", "exempt", "zero_rated", "non_gst", "composition"],
    required: true,
    immutable: true
  },
  gstRateBps: { type: Number, validate: validateSafeBasisPoints, default: null, immutable: true },
  cessRateBps: { type: Number, validate: validateSafeBasisPoints, default: 0, immutable: true }
}, { _id: false });

const gstCatalogSchema = new mongoose.Schema({
  catalogVersion: { type: String, trim: true, required: true, immutable: true },
  effectiveFrom: { type: Date, required: true, immutable: true },
  effectiveTo: { type: Date, default: null, immutable: true },
  selectedItems: { type: [gstCatalogItemSchema], default: [], immutable: true }
}, { _id: false });

const gstItemSchema = new mongoose.Schema({
  inventoryItemId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", default: null, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 160, immutable: true },
  hsnOrSac: { type: String, trim: true, maxlength: 20, default: null, immutable: true },
  quantity: { type: Number, required: true, min: 0.0001, immutable: true },
  unitPricePaise: { type: Number, required: true, validate: validateSafeInteger, immutable: true },
  itemDiscountPaise: { type: Number, required: true, validate: validateSafeInteger, default: 0, immutable: true },
  invoiceDiscountAllocatedPaise: { type: Number, required: true, validate: validateSafeInteger, default: 0, immutable: true },
  lineSubtotalPaise: { type: Number, required: true, validate: validateSafeInteger, immutable: true },
  taxableValuePaise: { type: Number, validate: validateSafeInteger, default: null, immutable: true },
  gstClassification: {
    type: String,
    enum: ["taxable", "nil_rated", "exempt", "zero_rated", "non_gst", "composition"],
    required: true,
    immutable: true
  },
  gstRateBps: { type: Number, validate: validateSafeBasisPoints, default: null, immutable: true },
  cgstRateBps: { type: Number, validate: validateSafeBasisPoints, default: 0, immutable: true },
  cgstPaise: { type: Number, validate: validateSafeInteger, default: 0, immutable: true },
  sgstRateBps: { type: Number, validate: validateSafeBasisPoints, default: 0, immutable: true },
  sgstPaise: { type: Number, validate: validateSafeInteger, default: 0, immutable: true },
  igstRateBps: { type: Number, validate: validateSafeBasisPoints, default: 0, immutable: true },
  igstPaise: { type: Number, validate: validateSafeInteger, default: 0, immutable: true },
  cessRateBps: { type: Number, validate: validateSafeBasisPoints, default: 0, immutable: true },
  cessPaise: { type: Number, validate: validateSafeInteger, default: 0, immutable: true },
  totalTaxPaise: { type: Number, validate: validateSafeInteger, default: 0, immutable: true },
  lineTotalPaise: { type: Number, required: true, validate: validateSafeInteger, immutable: true }
}, { _id: false });

const gstTotalsSchema = new mongoose.Schema({
  subtotalPaise: { type: Number, required: true, validate: validateSafeInteger, immutable: true },
  discountPaise: { type: Number, required: true, validate: validateSafeInteger, immutable: true },
  taxableValuePaise: { type: Number, validate: validateNullableSafeInteger, default: null, immutable: true },
  cgstPaise: { type: Number, validate: validateNullableSafeInteger, default: null, immutable: true },
  sgstPaise: { type: Number, validate: validateNullableSafeInteger, default: null, immutable: true },
  igstPaise: { type: Number, validate: validateNullableSafeInteger, default: null, immutable: true },
  cessPaise: { type: Number, validate: validateNullableSafeInteger, default: null, immutable: true },
  totalTaxPaise: { type: Number, validate: validateNullableSafeInteger, default: null, immutable: true },
  grandTotalPaise: { type: Number, required: true, validate: validateSafeInteger, immutable: true },
  roundOffPaise: { type: Number, validate: validateSafeSignedInteger, default: 0, immutable: true }
}, { _id: false });

const gstSnapshotSchema = new mongoose.Schema({
  currency: { type: String, enum: ["INR"], required: true, default: "INR", immutable: true },
  pricingPreference: { type: String, enum: ["exclusive", "inclusive"], required: true, immutable: true },
  declaration: { type: String, trim: true, maxlength: 500, default: null, immutable: true },
  documentType: {
    type: String,
    enum: ["non_gst_parchi", "tax_invoice", "bill_of_supply"],
    required: true,
    immutable: true
  },
  tenantRegistrationType: {
    type: String,
    enum: ["not_configured", "unregistered", "regular", "composition"],
    required: true,
    immutable: true
  },
  snapshotVersion: {
    type: Number,
    required: true,
    default: 1,
    validate: {
      validator: Number.isSafeInteger,
      message: "Snapshot version must be a safe integer."
    },
    immutable: true
  },
  supplier: { type: gstSupplierSchema, required: true, immutable: true },
  customer: { type: gstCustomerSchema, required: true, immutable: true },
  invoice: { type: gstInvoiceSchema, required: true, immutable: true },
  items: { type: [gstItemSchema], default: [], immutable: true },
  totals: { type: gstTotalsSchema, required: true, immutable: true },
  catalog: { type: gstCatalogSchema, default: null, immutable: true }
}, { _id: false });

const parchiItemSchema = new mongoose.Schema({
  inventoryItemId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", default: null },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  quantity: { type: Number, required: true, min: 0.0001 },
  unitPrice: { type: Number, required: true, min: 0 }
}, { _id: false });

const parchiSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  parchiNumber: { type: String, required: true, trim: true },
  clientName: { type: String, required: true, trim: true, maxlength: 160 },
  clientPhone: { type: String, trim: true, default: "", maxlength: 30 },
  clientExtra: { type: mongoose.Schema.Types.Mixed, default: [] },
  items: { type: [parchiItemSchema], validate: [(items) => items.length > 0, "At least one item is required"] },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  paymentMode: { type: String, required: true, trim: true, maxlength: 60 },
  createdAt: { type: Date, default: Date.now },
  gst: { type: gstSnapshotSchema, required: false, default: undefined, immutable: true }
}, { timestamps: true });

parchiSchema.index({ tenantId: 1, parchiNumber: 1 }, { unique: true });

parchiSchema.pre("validate", function validateGstSnapshot(next) {
  if (!this.gst) return next();

  const gst = this.gst;
  const combinations = {
    not_configured: "non_gst_parchi",
    unregistered: "non_gst_parchi",
    regular: "tax_invoice",
    composition: "bill_of_supply"
  };

  if (combinations[gst.tenantRegistrationType] !== gst.documentType) {
    return next(new Error("GST documentType must match tenantRegistrationType."));
  }

  if (!rupeeEqualsPaise(this.subtotal, gst.totals.subtotalPaise) ||
      !rupeeEqualsPaise(this.discount, gst.totals.discountPaise) ||
      !rupeeEqualsPaise(this.grandTotal, gst.totals.grandTotalPaise)) {
    return next(new Error("Parchi rupee totals must reconcile with GST paise totals."));
  }

  const roundOffPaise = gst.totals.roundOffPaise === null
    ? 0
    : gst.totals.roundOffPaise;
  if (!Number.isSafeInteger(roundOffPaise)) {
    return next(new Error("GST roundOffPaise must be a safe integer."));
  }

  if (gst.documentType === "non_gst_parchi") {
    if (!Array.isArray(gst.items) || gst.items.length !== 0) {
      return next(new Error("Non-GST Parchis must not contain GST item snapshots."));
    }
    if (gst.catalog !== null) {
      return next(new Error("Non-GST Parchis must not contain a GST catalog snapshot."));
    }
    if (gst.supplier.gstin !== null) {
      return next(new Error("Non-GST Parchis must not contain a supplier GSTIN."));
    }
    if (
      gst.totals.taxableValuePaise !== null ||
      gst.totals.cgstPaise !== null ||
      gst.totals.sgstPaise !== null ||
      gst.totals.igstPaise !== null ||
      gst.totals.cessPaise !== null ||
      gst.totals.totalTaxPaise !== null
    ) {
      return next(new Error("Non-GST Parchis must have null GST tax fields."));
    }
  }

  if (gst.documentType === "bill_of_supply") {
    if (!gst.supplier.gstin ||
        !gst.supplier.legalName ||
        !gst.supplier.registeredAddress ||
        !gst.declaration) {
      return next(new Error("Composition supplier and declaration fields are required."));
    }
    if (!Array.isArray(gst.items) || gst.items.length === 0) {
      return next(new Error("Composition Parchis require item snapshots."));
    }
    if (gst.catalog !== null) {
      return next(new Error("Composition Parchis must not contain a GST catalog snapshot."));
    }
    if (gst.totals.taxableValuePaise === null) {
      return next(new Error("Composition taxableValuePaise is required."));
    }
    if (
      gst.totals.cgstPaise !== 0 ||
      gst.totals.sgstPaise !== 0 ||
      gst.totals.igstPaise !== 0 ||
      gst.totals.cessPaise !== 0 ||
      gst.totals.totalTaxPaise !== 0
    ) {
      return next(new Error("Composition GST totals must be zero."));
    }

    for (const item of gst.items) {
      if (item.taxableValuePaise === null) {
        return next(new Error("Composition taxableValuePaise is required."));
      }
      if (item.lineTotalPaise === null) {
        return next(new Error("Composition lineTotalPaise is required."));
      }
      if (
        item.gstClassification !== "composition" ||
        item.gstRateBps !== null ||
        item.cgstRateBps !== 0 ||
        item.sgstRateBps !== 0 ||
        item.igstRateBps !== 0 ||
        item.cessRateBps !== 0 ||
        item.cgstPaise !== 0 ||
        item.sgstPaise !== 0 ||
        item.igstPaise !== 0 ||
        item.cessPaise !== 0 ||
        item.totalTaxPaise !== 0 ||
        item.taxableValuePaise === null ||
        item.lineTotalPaise === null
      ) {
        return next(new Error("Composition item GST fields must use the canonical zero/null policy."));
      }
    }
  }

  if (gst.documentType === "tax_invoice") {
    if (!gst.supplier.gstin ||
        !gst.supplier.legalName ||
        !gst.supplier.registeredAddress ||
        !gst.invoice.placeOfSupply) {
      return next(new Error("Regular GST supplier and place-of-supply fields are required."));
    }
    if (!Array.isArray(gst.items) || gst.items.length === 0) {
      return next(new Error("Regular tax invoices require item tax snapshots."));
    }
    if (
      gst.totals.taxableValuePaise === null ||
      gst.totals.cgstPaise === null ||
      gst.totals.sgstPaise === null ||
      gst.totals.igstPaise === null ||
      gst.totals.cessPaise === null ||
      gst.totals.totalTaxPaise === null
    ) {
      return next(new Error("Regular GST invoice totals must be populated."));
    }

    for (const item of gst.items) {
      if (item.gstClassification === "composition") {
        return next(new Error("Regular tax invoices cannot contain composition items."));
      }

      if (
        item.gstClassification === "taxable" &&
        (!item.hsnOrSac ||
          item.gstRateBps === null ||
          item.taxableValuePaise === null ||
          item.lineTotalPaise === null)
      ) {
        return next(new Error("Taxable regular items require HSN/SAC, GST rate, taxable value, and line total."));
      }

      if (
        ["nil_rated", "exempt", "zero_rated", "non_gst"].includes(item.gstClassification) &&
        (
          (item.gstRateBps !== null && item.gstRateBps !== 0) ||
          item.cgstPaise !== 0 ||
          item.sgstPaise !== 0 ||
          item.igstPaise !== 0 ||
          item.cessPaise !== 0 ||
          item.totalTaxPaise !== 0 ||
          item.taxableValuePaise === null ||
          item.lineTotalPaise === null
        )
      ) {
        return next(new Error("Nil, exempt, zero-rated, and non-GST regular items must use zero tax fields."));
      }

      if (item.taxableValuePaise === null || item.lineTotalPaise === null) {
        return next(new Error("Every regular GST item requires taxable value and line total."));
      }
      const componentTax = safeSum([
        item.cgstPaise,
        item.sgstPaise,
        item.igstPaise,
        item.cessPaise
      ]);
      if (componentTax === null || componentTax !== item.totalTaxPaise) {
        return next(new Error("Regular item tax components must equal totalTaxPaise."));
      }
    }
  }

  if (gst.invoice.invoiceNumber !== this.parchiNumber) {
    return next(new Error("GST invoiceNumber must equal Parchi.parchiNumber."));
  }

  const itemLineSubtotal = safeSum(gst.items.map((item) => item.lineSubtotalPaise));
  const itemTaxable = safeSum(gst.items.map((item) => item.taxableValuePaise).filter((value) => value !== null));
  const itemCgst = safeSum(gst.items.map((item) => item.cgstPaise).filter((value) => value !== null));
  const itemSgst = safeSum(gst.items.map((item) => item.sgstPaise).filter((value) => value !== null));
  const itemIgst = safeSum(gst.items.map((item) => item.igstPaise).filter((value) => value !== null));
  const itemCess = safeSum(gst.items.map((item) => item.cessPaise).filter((value) => value !== null));
  const itemTax = safeSum(gst.items.map((item) => item.totalTaxPaise).filter((value) => value !== null));
  const itemLineTotal = safeSum(gst.items.map((item) => item.lineTotalPaise).filter((value) => value !== null));
  const itemDiscount = safeSum(gst.items.map((item) => item.itemDiscountPaise));
  const allocatedInvoiceDiscount = safeSum(gst.items.map((item) => item.invoiceDiscountAllocatedPaise));

  if ([itemLineSubtotal, itemTaxable, itemCgst, itemSgst, itemIgst, itemCess, itemTax, itemLineTotal, itemDiscount, allocatedInvoiceDiscount].includes(null)) {
    return next(new Error("GST item accumulated totals exceed safe integer range."));
  }
  if (!Number.isSafeInteger(itemDiscount + allocatedInvoiceDiscount)) {
    return next(new Error("GST discount accumulated totals exceed safe integer range."));
  }

  if (gst.documentType === "tax_invoice" || gst.documentType === "bill_of_supply") {
    const grandBeforeRoundOff = gst.totals.grandTotalPaise - roundOffPaise;
    if (!Number.isSafeInteger(grandBeforeRoundOff) || grandBeforeRoundOff < 0) {
      return next(new Error("GST round-off produces an unsafe or negative grand total."));
    }
    if (itemLineSubtotal !== gst.totals.subtotalPaise ||
        itemTaxable !== gst.totals.taxableValuePaise ||
        itemLineTotal !== grandBeforeRoundOff ||
        itemDiscount + allocatedInvoiceDiscount !== gst.totals.discountPaise) {
      return next(new Error("GST item and invoice totals do not reconcile."));
    }

    if (itemCgst !== gst.totals.cgstPaise ||
        itemSgst !== gst.totals.sgstPaise ||
        itemIgst !== gst.totals.igstPaise ||
        itemCess !== gst.totals.cessPaise ||
        itemTax !== gst.totals.totalTaxPaise) {
      return next(new Error("GST item tax components do not reconcile."));
    }
  }

  if (gst.documentType === "non_gst_parchi") {
    if (!rupeeEqualsPaise(this.discount, gst.totals.discountPaise)) {
      return next(new Error("Non-GST discountPaise must reconcile with Parchi.discount."));
    }
  }

  next();
});

module.exports = mongoose.model("Parchi", parchiSchema);
