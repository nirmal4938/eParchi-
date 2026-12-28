const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z][Z][0-9A-Z]$/;

const STATE_CODES = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh"
};

const GST_TOP_LEVEL_FIELDS = [
  "registrationType",
  "gstin",
  "legalName",
  "tradeName",
  "registeredAddress",
  "invoiceSeries",
  "pricingPreference",
  "defaultPlaceOfSupply",
  "compositionDeclaration"
];

const ADDRESS_FIELDS = [
  "line1",
  "line2",
  "city",
  "district",
  "stateName",
  "stateCode",
  "postalCode",
  "country"
];

const PLACE_FIELDS = ["stateName", "stateCode"];
const INVOICE_SERIES_FIELDS = [
  "regularPrefix",
  "compositionPrefix",
  "financialYear",
  "nextSequence",
  "sequenceReset"
];

const TENANT_UPDATE_TOP_LEVEL_FIELDS = [
  "businessName",
  "businessType",
  "phone",
  "regNumber",
  "address",
  "upiId",
  "branding",
  "gst"
];

function findUnsupportedTenantUpdateFields(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return [];
  return Object.keys(body).filter((field) => !TENANT_UPDATE_TOP_LEVEL_FIELDS.includes(field));
}

function rejectUnknownFields(object, allowedFields, label) {
  if (!object || typeof object !== "object" || Array.isArray(object)) {
    throw new Error(`${label} must be an object.`);
  }
  const unknown = Object.keys(object).filter((field) => !allowedFields.includes(field));
  if (unknown.length) {
    throw new Error(`Unsupported GST field: ${unknown[0]}.`);
  }
}

function validateState(stateName, stateCode, label) {
  if (!stateName || !stateCode) {
    throw new Error(`${label} state name and state code are required.`);
  }
  if (!/^\d{2}$/.test(stateCode)) {
    throw new Error(`${label} state code must be a two-digit code.`);
  }
  if (!STATE_CODES[stateCode]) {
    throw new Error(`${label} state code is not valid.`);
  }
  if (STATE_CODES[stateCode].toLowerCase() !== String(stateName).trim().toLowerCase()) {
    throw new Error(`${label} state name and state code do not match.`);
  }
}

function normalizeAddress(address) {
  rejectUnknownFields(address, ADDRESS_FIELDS, "registeredAddress");
  const normalized = {
    line1: String(address.line1 || "").trim(),
    line2: String(address.line2 || "").trim(),
    city: String(address.city || "").trim(),
    district: String(address.district || "").trim(),
    stateName: String(address.stateName || "").trim(),
    stateCode: String(address.stateCode || "").trim(),
    postalCode: String(address.postalCode || "").trim(),
    country: String(address.country || "IN").trim().toUpperCase()
  };
  if (normalized.country !== "IN") {
    throw new Error("registeredAddress country must be IN.");
  }
  if (normalized.postalCode && !/^\d{6}$/.test(normalized.postalCode)) {
    throw new Error("registeredAddress postalCode must be a six-digit Indian PIN.");
  }
  return normalized;
}

function normalizePlace(place) {
  rejectUnknownFields(place, PLACE_FIELDS, "defaultPlaceOfSupply");
  const normalized = {
    stateName: String(place.stateName || "").trim(),
    stateCode: String(place.stateCode || "").trim()
  };
  validateState(normalized.stateName, normalized.stateCode, "defaultPlaceOfSupply");
  return normalized;
}

function normalizeInvoiceSeries(series, existingSequencePeriod = null) {
  rejectUnknownFields(series, INVOICE_SERIES_FIELDS, "invoiceSeries");
  const regularPrefix = String(series.regularPrefix || "").trim().toUpperCase();
  const compositionPrefix = String(series.compositionPrefix || "").trim().toUpperCase();
  const financialYear = String(series.financialYear || "").trim();
  const nextSequence = series.nextSequence === undefined ? 1 : Number(series.nextSequence);
  const sequenceReset = String(series.sequenceReset || "yearly");

  for (const [label, prefix] of [["regularPrefix", regularPrefix], ["compositionPrefix", compositionPrefix]]) {
    if (prefix && (!/^[A-Z0-9-]{1,20}$/.test(prefix))) {
      throw new Error(`${label} must contain 1 to 20 uppercase letters, digits, or hyphen.`);
    }
  }
  if (financialYear && !/^\d{4}-\d{2}$/.test(financialYear)) {
    throw new Error("invoiceSeries financialYear must use YYYY-YY format.");
  }
  if (!Number.isInteger(nextSequence) || nextSequence < 1) {
    throw new Error("invoiceSeries nextSequence must be a positive integer.");
  }
  if (!["yearly", "monthly", "never"].includes(sequenceReset)) {
    throw new Error("invoiceSeries sequenceReset must be yearly, monthly, or never.");
  }
  return {
    regularPrefix,
    compositionPrefix,
    financialYear,
    nextSequence,
    sequenceReset,
    sequencePeriod: existingSequencePeriod || null
  };
}

function mergeAddress(existingAddress, incomingAddress) {
  if (incomingAddress == null) return null;
  rejectUnknownFields(incomingAddress, ADDRESS_FIELDS, "registeredAddress");
  const existing = existingAddress && typeof existingAddress === "object"
    ? existingAddress
    : {};
  return normalizeAddress({
    line1: Object.prototype.hasOwnProperty.call(incomingAddress, "line1") ? incomingAddress.line1 : existing.line1,
    line2: Object.prototype.hasOwnProperty.call(incomingAddress, "line2") ? incomingAddress.line2 : existing.line2,
    city: Object.prototype.hasOwnProperty.call(incomingAddress, "city") ? incomingAddress.city : existing.city,
    district: Object.prototype.hasOwnProperty.call(incomingAddress, "district") ? incomingAddress.district : existing.district,
    stateName: Object.prototype.hasOwnProperty.call(incomingAddress, "stateName") ? incomingAddress.stateName : existing.stateName,
    stateCode: Object.prototype.hasOwnProperty.call(incomingAddress, "stateCode") ? incomingAddress.stateCode : existing.stateCode,
    postalCode: Object.prototype.hasOwnProperty.call(incomingAddress, "postalCode") ? incomingAddress.postalCode : existing.postalCode,
    country: Object.prototype.hasOwnProperty.call(incomingAddress, "country") ? incomingAddress.country : (existing.country || "IN")
  });
}

function mergePlace(existingPlace, incomingPlace) {
  if (incomingPlace == null) return null;
  rejectUnknownFields(incomingPlace, PLACE_FIELDS, "defaultPlaceOfSupply");
  const existing = existingPlace && typeof existingPlace === "object"
    ? existingPlace
    : {};
  return normalizePlace({
    stateName: Object.prototype.hasOwnProperty.call(incomingPlace, "stateName") ? incomingPlace.stateName : existing.stateName,
    stateCode: Object.prototype.hasOwnProperty.call(incomingPlace, "stateCode") ? incomingPlace.stateCode : existing.stateCode
  });
}

function mergeInvoiceSeries(existingSeries, incomingSeries) {
  if (incomingSeries == null) return null;
  rejectUnknownFields(incomingSeries, INVOICE_SERIES_FIELDS, "invoiceSeries");
  const existing = existingSeries && typeof existingSeries === "object"
    ? existingSeries
    : {};
  const merged = normalizeInvoiceSeries({
    regularPrefix: Object.prototype.hasOwnProperty.call(incomingSeries, "regularPrefix") ? incomingSeries.regularPrefix : existing.regularPrefix,
    compositionPrefix: Object.prototype.hasOwnProperty.call(incomingSeries, "compositionPrefix") ? incomingSeries.compositionPrefix : existing.compositionPrefix,
    financialYear: Object.prototype.hasOwnProperty.call(incomingSeries, "financialYear") ? incomingSeries.financialYear : existing.financialYear,
    nextSequence: Object.prototype.hasOwnProperty.call(incomingSeries, "nextSequence") ? incomingSeries.nextSequence : existing.nextSequence,
    sequenceReset: Object.prototype.hasOwnProperty.call(incomingSeries, "sequenceReset") ? incomingSeries.sequenceReset : existing.sequenceReset
  }, existing.sequencePeriod || null);
  const resetChanged = Object.prototype.hasOwnProperty.call(incomingSeries, "sequenceReset") &&
    merged.sequenceReset !== String(existing.sequenceReset || "yearly");
  const financialYearChanged = Object.prototype.hasOwnProperty.call(incomingSeries, "financialYear") &&
    merged.financialYear !== String(existing.financialYear || "").trim();
  if (resetChanged || financialYearChanged) {
    merged.sequencePeriod = null;
  }
  return merged;
}

function normalizeGstSettings(existingGst, incomingGst) {
  rejectUnknownFields(incomingGst, GST_TOP_LEVEL_FIELDS, "gst");

  const existing = existingGst && typeof existingGst === "object"
    ? existingGst
    : {};
  const topLevelMerged = { ...existing, ...incomingGst };

  const registrationType = String(topLevelMerged.registrationType || "not_configured");
  if (!["not_configured", "unregistered", "regular", "composition"].includes(registrationType)) {
    throw new Error("Invalid GST registration type.");
  }

  let gstin = Object.prototype.hasOwnProperty.call(incomingGst, "gstin")
    ? incomingGst.gstin
    : topLevelMerged.gstin;
  gstin = gstin == null ? null : String(gstin).trim().toUpperCase();
  if (gstin !== null && gstin !== "") {
    if (!GSTIN_PATTERN.test(gstin)) {
      throw new Error("Invalid GSTIN format.");
    }
  } else {
    gstin = null;
  }

  const legalName = String(topLevelMerged.legalName || "").trim();
  const tradeName = String(topLevelMerged.tradeName || "").trim();
  const pricingPreference = String(topLevelMerged.pricingPreference || "exclusive");
  if (!["exclusive", "inclusive"].includes(pricingPreference)) {
    throw new Error("Pricing preference must be exclusive or inclusive.");
  }

  const registeredAddress = Object.prototype.hasOwnProperty.call(incomingGst, "registeredAddress")
    ? mergeAddress(existing.registeredAddress, incomingGst.registeredAddress)
    : existing.registeredAddress && typeof existing.registeredAddress === "object"
      ? normalizeAddress(existing.registeredAddress)
      : null;

  const defaultPlaceOfSupply = Object.prototype.hasOwnProperty.call(incomingGst, "defaultPlaceOfSupply")
    ? mergePlace(existing.defaultPlaceOfSupply, incomingGst.defaultPlaceOfSupply)
    : existing.defaultPlaceOfSupply && typeof existing.defaultPlaceOfSupply === "object"
      ? normalizePlace(existing.defaultPlaceOfSupply)
      : null;

  const invoiceSeries = Object.prototype.hasOwnProperty.call(incomingGst, "invoiceSeries")
    ? mergeInvoiceSeries(existing.invoiceSeries, incomingGst.invoiceSeries)
    : existing.invoiceSeries && typeof existing.invoiceSeries === "object"
      ? normalizeInvoiceSeries(existing.invoiceSeries, existing.invoiceSeries.sequencePeriod || null)
      : null;

  const compositionDeclaration = Object.prototype.hasOwnProperty.call(incomingGst, "compositionDeclaration")
    ? String(incomingGst.compositionDeclaration || "").trim()
    : String(existing.compositionDeclaration || "").trim();

  if (registrationType === "regular") {
    if (!gstin) throw new Error("GSTIN is required for regular GST registration.");
    if (!legalName) throw new Error("Legal name is required for regular GST registration.");
    if (!registeredAddress) throw new Error("Registered address is required for regular GST registration.");
    if (!registeredAddress.line1) throw new Error("Registered address line1 is required.");
    validateState(registeredAddress.stateName, registeredAddress.stateCode, "registeredAddress");
    if (!invoiceSeries || !invoiceSeries.regularPrefix) {
      throw new Error("invoiceSeries regularPrefix is required for regular GST registration.");
    }
  }

  if (registrationType === "composition") {
    if (!gstin) throw new Error("GSTIN is required for composition GST registration.");
    if (!legalName) throw new Error("Legal name is required for composition GST registration.");
    if (!registeredAddress) throw new Error("Registered address is required for composition GST registration.");
    if (!registeredAddress.line1) throw new Error("Registered address line1 is required.");
    validateState(registeredAddress.stateName, registeredAddress.stateCode, "registeredAddress");
    if (!invoiceSeries || !invoiceSeries.compositionPrefix) {
      throw new Error("invoiceSeries compositionPrefix is required for composition GST registration.");
    }
    if (!compositionDeclaration) {
      throw new Error("Composition declaration is required for composition GST registration.");
    }
  }

  if (registrationType === "not_configured" || registrationType === "unregistered") {
    if (registrationType === "not_configured") {
      return {
        registrationType,
        gstin: null,
        legalName: "",
        tradeName: "",
        registeredAddress: null,
        invoiceSeries: null,
        pricingPreference: "exclusive",
        defaultPlaceOfSupply: null,
        compositionDeclaration: "",
        gstinVerificationStatus: "not_verified",
        gstinVerifiedAt: null
      };
    }
    return {
      registrationType,
      gstin: null,
      legalName,
      tradeName,
      registeredAddress: null,
      invoiceSeries: null,
      pricingPreference,
      defaultPlaceOfSupply: null,
      compositionDeclaration: "",
      gstinVerificationStatus: "not_verified",
      gstinVerifiedAt: null
    };
  }

  const previousGstin = existing.gstin == null ? null : String(existing.gstin).trim().toUpperCase();
  const gstinChanged = previousGstin !== gstin;
  let gstinVerificationStatus = existing.gstinVerificationStatus || "not_verified";
  let gstinVerifiedAt = existing.gstinVerifiedAt || null;

  if (gstinChanged || !gstin) {
    gstinVerificationStatus = gstin ? "format_valid" : "not_verified";
    gstinVerifiedAt = null;
  }

  return {
    registrationType,
    gstin,
    legalName,
    tradeName,
    registeredAddress,
    invoiceSeries,
    pricingPreference,
    defaultPlaceOfSupply,
    compositionDeclaration,
    gstinVerificationStatus,
    gstinVerifiedAt
  };
}

function getIndiaCalendarParts(invoiceDate) {
  const date = invoiceDate instanceof Date ? invoiceDate : new Date(invoiceDate);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invoice date is invalid.");
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day)
  };
}

function deriveFinancialYear(invoiceDate) {
  const { year, month } = getIndiaCalendarParts(invoiceDate);
  const startYear = month >= 4 ? year : year - 1;
  const endYear = String(startYear + 1).slice(-2);
  return `${startYear}-${endYear}`;
}

function deriveSequencePeriod(invoiceDate, sequenceReset) {
  if (sequenceReset === "yearly") return deriveFinancialYear(invoiceDate);
  if (sequenceReset === "monthly") {
    const { year, month } = getIndiaCalendarParts(invoiceDate);
    return `${year}-${String(month).padStart(2, "0")}`;
  }
  if (sequenceReset === "never") return "GLOBAL";
  throw new Error("sequenceReset must be yearly, monthly, or never.");
}

function formatSequenceNumber(sequence) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Invoice sequence must be a positive safe integer.");
  }
  return String(sequence).padStart(4, "0");
}

function formatGstInvoiceNumber(prefix, financialYear, sequenceReset, sequencePeriod, sequence) {
  if (typeof prefix !== "string" || !prefix.trim()) {
    throw new Error("GST invoice prefix is required.");
  }
  if (!/^\d{4}-\d{2}$/.test(financialYear)) {
    throw new Error("Derived financial year is invalid.");
  }
  const paddedSequence = formatSequenceNumber(sequence);
  if (sequenceReset === "monthly") {
    if (!sequencePeriod || !/^\d{4}-\d{2}$/.test(sequencePeriod)) {
      throw new Error("Monthly sequence period is invalid.");
    }
    return `${prefix.trim().toUpperCase()}/${financialYear}/${sequencePeriod.slice(-2)}/${paddedSequence}`;
  }
  if (sequenceReset === "yearly" || sequenceReset === "never") {
    return `${prefix.trim().toUpperCase()}/${financialYear}/${paddedSequence}`;
  }
  throw new Error("sequenceReset must be yearly, monthly, or never.");
}

module.exports = {
  GSTIN_PATTERN,
  STATE_CODES,
  validateState,
  normalizeGstSettings,
  findUnsupportedTenantUpdateFields,
  getIndiaCalendarParts,
  deriveFinancialYear,
  deriveSequencePeriod,
  formatSequenceNumber,
  formatGstInvoiceNumber
};
