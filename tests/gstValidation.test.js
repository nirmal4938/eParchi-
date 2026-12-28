const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeGstSettings,
  findUnsupportedTenantUpdateFields,
  deriveFinancialYear,
  deriveSequencePeriod,
  formatSequenceNumber,
  formatGstInvoiceNumber
} = require("../utils/gstValidation");

test("returns not_configured for existing tenant input", () => {
  const gst = normalizeGstSettings(null, { registrationType: "not_configured" });
  assert.equal(gst.registrationType, "not_configured");
  assert.equal(gst.gstinVerificationStatus, "not_verified");
});

test("normalizes unregistered configuration", () => {
  const gst = normalizeGstSettings(null, {
    registrationType: "unregistered",
    legalName: "Usha Vastralaya",
    pricingPreference: "exclusive"
  });
  assert.equal(gst.registrationType, "unregistered");
  assert.equal(gst.gstin, null);
});

test("accepts regular configuration", () => {
  const gst = normalizeGstSettings(null, {
    registrationType: "regular",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Usha Vastralaya Retail Private Limited",
    tradeName: "Usha Vastralaya",
    registeredAddress: {
      line1: "21 Market Road",
      city: "Pune",
      stateName: "Maharashtra",
      stateCode: "27",
      postalCode: "411001",
      country: "IN"
    },
    invoiceSeries: {
      regularPrefix: "UV-R",
      compositionPrefix: "",
      financialYear: "2026-27",
      nextSequence: 101,
      sequenceReset: "yearly"
    },
    pricingPreference: "exclusive"
  });
  assert.equal(gst.registrationType, "regular");
  assert.equal(gst.gstinVerificationStatus, "format_valid");
});

test("accepts composition configuration", () => {
  const gst = normalizeGstSettings(null, {
    registrationType: "composition",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Usha Vastralaya Retail Private Limited",
    registeredAddress: {
      line1: "21 Market Road",
      city: "Pune",
      stateName: "Maharashtra",
      stateCode: "27",
      country: "IN"
    },
    invoiceSeries: {
      compositionPrefix: "UV-C",
      financialYear: "2026-27",
      nextSequence: 102,
      sequenceReset: "yearly"
    },
    compositionDeclaration: "Composition taxable person",
    pricingPreference: "exclusive"
  });
  assert.equal(gst.registrationType, "composition");
});

test("rejects invalid GSTIN format", () => {
  assert.throws(() => normalizeGstSettings(null, {
    registrationType: "regular",
    gstin: "INVALID",
    legalName: "Example",
    registeredAddress: {
      line1: "Address",
      stateName: "Maharashtra",
      stateCode: "27"
    }
  }), /Invalid GSTIN format/);
});

test("rejects mismatched state name and code", () => {
  assert.throws(() => normalizeGstSettings(null, {
    registrationType: "regular",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Example",
    registeredAddress: {
      line1: "Address",
      stateName: "Karnataka",
      stateCode: "27"
    }
  }), /state name and state code do not match/);
});

test("rejects missing composition declaration", () => {
  assert.throws(() => normalizeGstSettings(null, {
    registrationType: "composition",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Example",
    registeredAddress: {
      line1: "Address",
      stateName: "Maharashtra",
      stateCode: "27"
    },
    invoiceSeries: { compositionPrefix: "UV-C" }
  }), /Composition declaration is required/);
});

test("rejects missing required regular registration details", () => {
  assert.throws(() => normalizeGstSettings(null, {
    registrationType: "regular",
    gstin: "27ABCDE1234F1Z5",
    legalName: "",
    registeredAddress: {
      line1: "Address",
      stateName: "Maharashtra",
      stateCode: "27"
    },
    invoiceSeries: { regularPrefix: "UV-R" }
  }), /Legal name is required/);
});

test("rejects unsupported GST fields", () => {
  assert.throws(() => normalizeGstSettings(null, {
    registrationType: "regular",
    hsnOrSac: "6109"
  }), /Unsupported GST field/);
});

function regularExistingGst() {
  return {
    registrationType: "regular",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Usha Vastralaya Retail Private Limited",
    tradeName: "Usha Vastralaya",
    registeredAddress: {
      line1: "21 Market Road",
      line2: "Near Central Market",
      city: "Pune",
      district: "Pune",
      stateName: "Maharashtra",
      stateCode: "27",
      postalCode: "411001",
      country: "IN"
    },
    invoiceSeries: {
      regularPrefix: "UV-R",
      compositionPrefix: "",
      financialYear: "2026-27",
      nextSequence: 101,
      sequenceReset: "yearly"
    },
    pricingPreference: "exclusive",
    defaultPlaceOfSupply: {
      stateName: "Maharashtra",
      stateCode: "27"
    },
    compositionDeclaration: "",
    gstinVerificationStatus: "verified",
    gstinVerifiedAt: "2026-12-01T00:00:00.000Z"
  };
}

test("updates registeredAddress.city and preserves omitted fields", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    registeredAddress: { city: "Mumbai" }
  });
  assert.equal(gst.registeredAddress.city, "Mumbai");
  assert.equal(gst.registeredAddress.line1, "21 Market Road");
  assert.equal(gst.registeredAddress.stateCode, "27");
  assert.equal(gst.registeredAddress.postalCode, "411001");
});

test("updates defaultPlaceOfSupply.stateCode and preserves stateName", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    defaultPlaceOfSupply: { stateCode: "27" }
  });
  assert.equal(gst.defaultPlaceOfSupply.stateName, "Maharashtra");
  assert.equal(gst.defaultPlaceOfSupply.stateCode, "27");
});

test("updates invoiceSeries.nextSequence and preserves other fields", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    invoiceSeries: { nextSequence: 250 }
  });
  assert.equal(gst.invoiceSeries.nextSequence, 250);
  assert.equal(gst.invoiceSeries.regularPrefix, "UV-R");
  assert.equal(gst.invoiceSeries.financialYear, "2026-27");
  assert.equal(gst.invoiceSeries.sequenceReset, "yearly");
});

test("rejects unknown registeredAddress fields", () => {
  assert.throws(() => normalizeGstSettings(regularExistingGst(), {
    registeredAddress: { city: "Mumbai", unknown: "value" }
  }), /Unsupported GST field/);
});

test("rejects unknown invoiceSeries fields", () => {
  assert.throws(() => normalizeGstSettings(regularExistingGst(), {
    invoiceSeries: { nextSequence: 250, unknown: "value" }
  }), /Unsupported GST field/);
});

test("rejects a nested update that makes regular GST invalid", () => {
  assert.throws(() => normalizeGstSettings(regularExistingGst(), {
    registeredAddress: { line1: "" }
  }), /Registered address line1 is required/);
});

test("preserves verification status when GSTIN is unchanged", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    tradeName: "Updated Trade Name"
  });
  assert.equal(gst.gstinVerificationStatus, "verified");
  assert.equal(gst.gstinVerifiedAt, "2026-12-01T00:00:00.000Z");
});

test("resets verification status when GSTIN changes", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    gstin: "29ABCDE1234F1Z5"
  });
  assert.equal(gst.gstinVerificationStatus, "format_valid");
  assert.equal(gst.gstinVerifiedAt, null);
});

test("resets GST verification when registration becomes unregistered", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    registrationType: "unregistered"
  });
  assert.equal(gst.registrationType, "unregistered");
  assert.equal(gst.gstin, null);
  assert.equal(gst.gstinVerificationStatus, "not_verified");
  assert.equal(gst.gstinVerifiedAt, null);
});

test("rejects direct verification-state fields", () => {
  assert.throws(() => normalizeGstSettings(regularExistingGst(), {
    gstinVerificationStatus: "verified"
  }), /Unsupported GST field/);
});

test("unsupported top-level tenant fields are ignored", () => {
  assert.deepEqual(
    findUnsupportedTenantUpdateFields({
      businessName: "Valid",
      gst: { tradeName: "Valid" },
      hsnOrSac: "6109"
    }),
    ["hsnOrSac"]
  );
});

test("derives Indian financial year across March and April", () => {
  assert.equal(deriveFinancialYear("2026-03-31T18:29:59Z"), "2025-26");
  assert.equal(deriveFinancialYear("2026-03-31T18:30:00Z"), "2026-27");
  assert.equal(deriveFinancialYear("2027-03-31T18:29:59Z"), "2026-27");
  assert.equal(deriveFinancialYear("2027-03-31T18:30:00Z"), "2027-28");
});

test("derives yearly monthly and never sequence periods", () => {
  assert.equal(deriveSequencePeriod("2026-12-15T00:00:00Z", "yearly"), "2026-27");
  assert.equal(deriveSequencePeriod("2026-12-15T00:00:00Z", "monthly"), "2026-12");
  assert.equal(deriveSequencePeriod("2027-04-01T00:00:00Z", "never"), "GLOBAL");
});

test("formats GST invoice numbers in every approved mode", () => {
  assert.equal(
    formatGstInvoiceNumber("UV-R", "2026-27", "yearly", "2026-27", 1),
    "UV-R/2026-27/0001"
  );
  assert.equal(
    formatGstInvoiceNumber("UV-C", "2026-27", "monthly", "2026-12", 2),
    "UV-C/2026-27/12/0002"
  );
  assert.equal(
    formatGstInvoiceNumber("UV-R", "2027-28", "never", "GLOBAL", 125),
    "UV-R/2027-28/0125"
  );
  assert.equal(formatSequenceNumber(10000), "10000");
});

test("changing invoice reset mode preserves nextSequence and initializes period later", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    invoiceSeries: { sequenceReset: "monthly" }
  });
  assert.equal(gst.invoiceSeries.nextSequence, 101);
  assert.equal(gst.invoiceSeries.sequencePeriod, null);
});

test("changing invoice financialYear preserves nextSequence and initializes period later", () => {
  const gst = normalizeGstSettings(regularExistingGst(), {
    invoiceSeries: { financialYear: "2027-28" }
  });
  assert.equal(gst.invoiceSeries.nextSequence, 101);
  assert.equal(gst.invoiceSeries.sequencePeriod, null);
});

test("missing sequencePeriod initialization preserves existing nextSequence", () => {
  const existing = regularExistingGst();
  delete existing.invoiceSeries.sequencePeriod;
  const gst = normalizeGstSettings(existing, {
    tradeName: "Existing Sequence Trade Name"
  });
  assert.equal(gst.invoiceSeries.nextSequence, 101);
  assert.equal(gst.invoiceSeries.sequencePeriod, null);
});
