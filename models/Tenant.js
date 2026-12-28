const mongoose = require("mongoose");

const brandingSchema = new mongoose.Schema({
  logoUrl: { type: String, trim: true, default: "", maxlength: 500000 },
  signatureUrl: { type: String, trim: true, default: "", maxlength: 500000 },
  stampUrl: { type: String, trim: true, default: "", maxlength: 500000 },
  watermarkText: { type: String, trim: true, default: "", maxlength: 100 },
  themeColor: { type: String, trim: true, default: "#0f766e", match: /^#[0-9a-fA-F]{6}$/ }
}, { _id: false });

const addressSchema = new mongoose.Schema({
  line1: { type: String, trim: true, maxlength: 200, default: "" },
  line2: { type: String, trim: true, maxlength: 200, default: "" },
  city: { type: String, trim: true, maxlength: 100, default: "" },
  district: { type: String, trim: true, maxlength: 100, default: "" },
  stateName: { type: String, trim: true, maxlength: 100, default: "" },
  stateCode: { type: String, trim: true, maxlength: 2, default: "" },
  postalCode: { type: String, trim: true, maxlength: 6, default: "" },
  country: { type: String, trim: true, maxlength: 2, default: "IN" }
}, { _id: false });

const placeSchema = new mongoose.Schema({
  stateName: { type: String, trim: true, maxlength: 100, default: "" },
  stateCode: { type: String, trim: true, maxlength: 2, default: "" }
}, { _id: false });

const invoiceSeriesSchema = new mongoose.Schema({
  regularPrefix: { type: String, trim: true, uppercase: true, maxlength: 20, default: "" },
  compositionPrefix: { type: String, trim: true, uppercase: true, maxlength: 20, default: "" },
  financialYear: { type: String, trim: true, maxlength: 9, default: "" },
  nextSequence: { type: Number, min: 1, default: 1 },
  sequenceReset: { type: String, enum: ["yearly", "monthly", "never"], default: "yearly" },
  sequencePeriod: { type: String, trim: true, maxlength: 20, default: null }
}, { _id: false });

const gstSchema = new mongoose.Schema({
  registrationType: {
    type: String,
    enum: ["not_configured", "unregistered", "regular", "composition"],
    default: "not_configured"
  },
  gstin: { type: String, trim: true, uppercase: true, maxlength: 15, default: null },
  legalName: { type: String, trim: true, maxlength: 150, default: "" },
  tradeName: { type: String, trim: true, maxlength: 150, default: "" },
  registeredAddress: { type: addressSchema, default: null },
  invoiceSeries: { type: invoiceSeriesSchema, default: null },
  pricingPreference: { type: String, enum: ["exclusive", "inclusive"], default: "exclusive" },
  defaultPlaceOfSupply: { type: placeSchema, default: null },
  compositionDeclaration: { type: String, trim: true, maxlength: 500, default: "" },
  gstinVerificationStatus: {
    type: String,
    enum: ["not_verified", "format_valid", "verified"],
    default: "not_verified"
  },
  gstinVerifiedAt: { type: Date, default: null }
}, { _id: false });

const tenantSchema = new mongoose.Schema({
  demoKey: { type: String, unique: true, sparse: true, select: false },
  businessName: { type: String, required: true, trim: true, maxlength: 120 },
  businessType: { type: String, enum: ["shop", "clinic", "coaching"], required: true },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  regNumber: { type: String, trim: true, default: "", maxlength: 100 },
  address: { type: String, trim: true, default: "", maxlength: 300 },
  upiId: { type: String, trim: true, default: "", maxlength: 100 },
  branding: { type: brandingSchema, default: () => ({}) },
  gst: { type: gstSchema, default: null }
}, { timestamps: true });

module.exports = mongoose.model("Tenant", tenantSchema);
