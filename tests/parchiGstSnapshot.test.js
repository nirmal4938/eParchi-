const test = require("node:test");
const assert = require("node:assert/strict");
const Parchi = require("../models/Parchi");

function baseParchi(overrides = {}) {
  return new Parchi({
    tenantId: "67db22222222222222222222",
    createdByUserId: "67db33333333333333333333",
    parchiNumber: "EP-2026-TEST",
    clientName: "Test Customer",
    clientPhone: "9876543210",
    clientExtra: [],
    items: [{ name: "Test item", quantity: 1, unitPrice: 100 }],
    subtotal: 100,
    discount: 0,
    grandTotal: 100,
    paymentMode: "Cash",
    createdAt: new Date("2026-12-06T11:00:00.000Z"),
    ...overrides
  });
}

function nonGstSnapshot(registrationType) {
  return {
    documentType: "non_gst_parchi",
    tenantRegistrationType: registrationType,
    snapshotVersion: 1,
    currency: "INR",
    pricingPreference: "exclusive",
    declaration: null,
    supplier: {
      businessName: "Usha Vastralaya",
      legalName: registrationType === "unregistered" ? "Usha Vastralaya" : null,
      tradeName: "Usha Vastralaya",
      gstin: null,
      phone: "9876543210",
      upiId: "ushavastralaya@upi",
      registeredAddress: null,
      branding: {
        logoUrl: "",
        signatureUrl: "",
        stampUrl: "",
        watermarkText: "",
        themeColor: "#0f766e"
      }
    },
    customer: {
      name: "Test Customer",
      phone: "9876543210",
      address: {
        line1: "",
        line2: "",
        city: "",
        district: "",
        stateName: null,
        stateCode: null,
        postalCode: "",
        country: "IN"
      },
      gstin: null,
      customerType: null
    },
    invoice: {
      invoiceNumber: "EP-2026-TEST",
      invoiceDate: new Date("2026-12-06T11:00:00.000Z"),
      placeOfSupply: null
    },
    items: [],
    totals: {
      subtotalPaise: 10000,
      discountPaise: 0,
      taxableValuePaise: null,
      cgstPaise: null,
      sgstPaise: null,
      igstPaise: null,
      cessPaise: null,
      totalTaxPaise: null,
      grandTotalPaise: 10000,
      roundOffPaise: 0
    },
    catalog: null
  };
}

function regularSnapshot() {
  return {
    documentType: "tax_invoice",
    tenantRegistrationType: "regular",
    snapshotVersion: 1,
    currency: "INR",
    pricingPreference: "inclusive",
    declaration: null,
    supplier: {
      businessName: "Usha Vastralaya",
      legalName: "Usha Vastralaya Retail Private Limited",
      tradeName: "Usha Vastralaya",
      gstin: "27ABCDE1234F1Z5",
      phone: "9876543210",
      upiId: "ushavastralaya@upi",
      registeredAddress: {
        line1: "21 Market Road",
        line2: "",
        city: "Pune",
        district: "Pune",
        stateName: "Maharashtra",
        stateCode: "27",
        postalCode: "411001",
        country: "IN"
      },
      branding: {
        logoUrl: "",
        signatureUrl: "",
        stampUrl: "",
        watermarkText: "",
        themeColor: "#0f766e"
      }
    },
    customer: {
      name: "Example Buyer",
      phone: "9876543210",
      address: {
        line1: "45 Customer Road",
        line2: "",
        city: "Pune",
        district: "Pune",
        stateName: "Maharashtra",
        stateCode: "27",
        postalCode: "411001",
        country: "IN"
      },
      gstin: "27PQRST5678G1Z2",
      customerType: "b2b"
    },
    invoice: {
      invoiceNumber: "EP-2026-TEST",
      invoiceDate: new Date("2026-12-06T11:00:00.000Z"),
      placeOfSupply: {
        stateName: "Maharashtra",
        stateCode: "27"
      }
    },
    items: [
      {
        inventoryItemId: "67db44444444444444444444",
        name: "Illustrative sample item",
        hsnOrSac: "6109",
        quantity: 1,
        unitPricePaise: 11800,
        itemDiscountPaise: 0,
        invoiceDiscountAllocatedPaise: 0,
        lineSubtotalPaise: 11800,
        taxableValuePaise: 10000,
        gstClassification: "taxable",
        gstRateBps: 1800,
        cgstRateBps: 900,
        cgstPaise: 900,
        sgstRateBps: 900,
        sgstPaise: 900,
        igstRateBps: 0,
        igstPaise: 0,
        cessRateBps: 0,
        cessPaise: 0,
        totalTaxPaise: 1800,
        lineTotalPaise: 11800
      },
      {
        inventoryItemId: "67db55555555555555555555",
        name: "Second illustrative sample item",
        hsnOrSac: "61099090",
        quantity: 1,
        unitPricePaise: 21000,
        itemDiscountPaise: 0,
        invoiceDiscountAllocatedPaise: 0,
        lineSubtotalPaise: 21000,
        taxableValuePaise: 20000,
        gstClassification: "taxable",
        gstRateBps: 500,
        cgstRateBps: 250,
        cgstPaise: 500,
        sgstRateBps: 250,
        sgstPaise: 500,
        igstRateBps: 0,
        igstPaise: 0,
        cessRateBps: 0,
        cessPaise: 0,
        totalTaxPaise: 1000,
        lineTotalPaise: 21000
      }
    ],
    totals: {
      subtotalPaise: 32800,
      discountPaise: 0,
      taxableValuePaise: 30000,
      cgstPaise: 1400,
      sgstPaise: 1400,
      igstPaise: 0,
      cessPaise: 0,
      totalTaxPaise: 2800,
      grandTotalPaise: 32800,
      roundOffPaise: 0
    },
    catalog: {
      catalogVersion: "2026.1",
      effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
      effectiveTo: null,
      selectedItems: [
        {
          hsnOrSac: "6109",
          supplyClassification: "taxable",
          gstRateBps: 1800,
          cessRateBps: 0
        },
        {
          hsnOrSac: "61099090",
          supplyClassification: "taxable",
          gstRateBps: 500,
          cessRateBps: 0
        }
      ]
    }
  };
}

function compositionSnapshot() {
  return {
    documentType: "bill_of_supply",
    tenantRegistrationType: "composition",
    snapshotVersion: 1,
    currency: "INR",
    pricingPreference: "exclusive",
    declaration: "Composition taxable person - not eligible for input tax credit",
    supplier: {
      businessName: "Usha Vastralaya",
      legalName: "Usha Vastralaya Retail Private Limited",
      tradeName: "Usha Vastralaya",
      gstin: "27ABCDE1234F1Z5",
      phone: "9876543210",
      upiId: "ushavastralaya@upi",
      registeredAddress: {
        line1: "21 Market Road",
        line2: "",
        city: "Pune",
        district: "Pune",
        stateName: "Maharashtra",
        stateCode: "27",
        postalCode: "411001",
        country: "IN"
      },
      branding: {
        logoUrl: "",
        signatureUrl: "",
        stampUrl: "",
        watermarkText: "COMPOSITION BILL",
        themeColor: "#0f766e"
      }
    },
    customer: {
      name: "Composition Customer",
      phone: "9876501234",
      address: {
        line1: "12 Sample Road",
        line2: "",
        city: "Pune",
        district: "Pune",
        stateName: "Maharashtra",
        stateCode: "27",
        postalCode: "411001",
        country: "IN"
      },
      gstin: null,
      customerType: "b2c"
    },
    invoice: {
      invoiceNumber: "EP-2026-TEST",
      invoiceDate: new Date("2026-12-06T11:00:00.000Z"),
      placeOfSupply: {
        stateName: "Maharashtra",
        stateCode: "27"
      }
    },
    items: [
      {
        inventoryItemId: "67db44444444444444444444",
        name: "Illustrative composition item one",
        hsnOrSac: "6109",
        quantity: 1,
        unitPricePaise: 30000,
        itemDiscountPaise: 0,
        invoiceDiscountAllocatedPaise: 0,
        lineSubtotalPaise: 30000,
        taxableValuePaise: 30000,
        gstClassification: "composition",
        gstRateBps: null,
        cgstRateBps: 0,
        cgstPaise: 0,
        sgstRateBps: 0,
        sgstPaise: 0,
        igstRateBps: 0,
        igstPaise: 0,
        cessRateBps: 0,
        cessPaise: 0,
        totalTaxPaise: 0,
        lineTotalPaise: 30000
      },
      {
        inventoryItemId: "67db55555555555555555555",
        name: "Illustrative composition item two",
        hsnOrSac: "61099090",
        quantity: 1,
        unitPricePaise: 20000,
        itemDiscountPaise: 0,
        invoiceDiscountAllocatedPaise: 0,
        lineSubtotalPaise: 20000,
        taxableValuePaise: 20000,
        gstClassification: "composition",
        gstRateBps: null,
        cgstRateBps: 0,
        cgstPaise: 0,
        sgstRateBps: 0,
        sgstPaise: 0,
        igstRateBps: 0,
        igstPaise: 0,
        cessRateBps: 0,
        cessPaise: 0,
        totalTaxPaise: 0,
        lineTotalPaise: 20000
      }
    ],
    totals: {
      subtotalPaise: 50000,
      discountPaise: 0,
      taxableValuePaise: 50000,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      cessPaise: 0,
      totalTaxPaise: 0,
      grandTotalPaise: 50000,
      roundOffPaise: 0
    },
    catalog: null
  };
}

test("historical Parchi without gst remains valid", async () => {
  await assert.doesNotReject(baseParchi().validate());
});

test("not_configured non-GST snapshot is valid", async () => {
  const parchi = baseParchi({ gst: nonGstSnapshot("not_configured") });
  await assert.doesNotReject(parchi.validate());
});

test("unregistered non-GST snapshot is valid", async () => {
  const parchi = baseParchi({ gst: nonGstSnapshot("unregistered") });
  await assert.doesNotReject(parchi.validate());
});

test("regular tax invoice snapshot is valid", async () => {
  const parchi = baseParchi({
    parchiNumber: "EP-2026-TEST",
    subtotal: 328,
    grandTotal: 328,
    gst: regularSnapshot()
  });
  await assert.doesNotReject(parchi.validate());
});

test("composition bill of supply snapshot is valid", async () => {
  const parchi = baseParchi({
    subtotal: 500,
    grandTotal: 500,
    gst: compositionSnapshot()
  });
  await assert.doesNotReject(parchi.validate());
});

test("rejects mismatched registration and document type", async () => {
  const gst = regularSnapshot();
  gst.documentType = "bill_of_supply";
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /documentType must match tenantRegistrationType/);
});

test("rejects composition item GST amount", async () => {
  const gst = compositionSnapshot();
  gst.items[0].cgstPaise = 1;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /zero\/null policy/);
});

test("rejects composition missing taxable value", async () => {
  const gst = compositionSnapshot();
  gst.items[0].taxableValuePaise = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /taxableValuePaise/);
});

test("rejects unsafe paisa values", async () => {
  const gst = regularSnapshot();
  gst.totals.subtotalPaise = Number.MAX_SAFE_INTEGER + 1;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate());
});

test("rejects fractional paisa values", async () => {
  const gst = regularSnapshot();
  gst.totals.subtotalPaise = 32800.5;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate());
});

test("rejects unsafe basis points", async () => {
  const gst = regularSnapshot();
  gst.items[0].gstRateBps = Number.MAX_SAFE_INTEGER + 1;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate());
});

test("rejects non-GST tax fields", async () => {
  const gst = nonGstSnapshot("not_configured");
  gst.totals.cgstPaise = 0;
  const parchi = baseParchi({ gst });
  await assert.rejects(parchi.validate(), /null GST tax fields/);
});

test("rejects regular item tax component mismatch", async () => {
  const gst = regularSnapshot();
  gst.items[0].cgstPaise = 901;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /tax components must equal/);
});

test("rejects rupee and paise mismatch", async () => {
  const gst = regularSnapshot();
  gst.totals.grandTotalPaise = 32900;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate());
});

test("GST snapshot is immutable at schema level", () => {
  const gstPath = Parchi.schema.path("gst");
  assert.equal(gstPath.options.immutable, true);
  assert.equal(gstPath.schema.path("supplier").options.immutable, true);
  assert.equal(gstPath.schema.path("items").options.immutable, true);
  assert.equal(gstPath.schema.path("totals").options.immutable, true);
});

test("regular tax invoice does not require catalog selected items", async () => {
  const gst = regularSnapshot();
  gst.catalog.selectedItems = [];
  const parchi = baseParchi({
    parchiNumber: "EP-2026-TEST",
    subtotal: 328,
    grandTotal: 328,
    gst
  });
  await assert.doesNotReject(parchi.validate());
});

test("regular tax invoice may omit catalog", async () => {
  const gst = regularSnapshot();
  gst.catalog = null;
  const parchi = baseParchi({
    parchiNumber: "EP-2026-TEST",
    subtotal: 328,
    grandTotal: 328,
    gst
  });
  await assert.doesNotReject(parchi.validate());
});

test("composition does not require place of supply", async () => {
  const gst = compositionSnapshot();
  gst.invoice.placeOfSupply = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.doesNotReject(parchi.validate());
});

test("missing composition cessRateBps defaults to zero", () => {
  const gst = compositionSnapshot();
  delete gst.items[0].cessRateBps;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  assert.equal(parchi.gst.items[0].cessRateBps, 0);
});

test("rejects nonzero composition cess rate", async () => {
  const gst = compositionSnapshot();
  gst.items[0].cessRateBps = 1;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /zero\/null policy/);
});

test("rejects nonzero composition GST rates", async () => {
  const gst = compositionSnapshot();
  gst.items[0].cgstRateBps = 1;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /zero\/null policy/);
});

test("rejects regular composition-classified item", async () => {
  const gst = regularSnapshot();
  gst.items[0].gstClassification = "composition";
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /cannot contain composition items/);
});

test("rejects regular invalid GST classification enum", async () => {
  const gst = regularSnapshot();
  gst.items[0].gstClassification = "invalid";
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate());
});

test("rejects missing composition supplier GSTIN", async () => {
  const gst = compositionSnapshot();
  gst.supplier.gstin = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /supplier and declaration fields/);
});

test("rejects missing composition legal name", async () => {
  const gst = compositionSnapshot();
  gst.supplier.legalName = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /supplier and declaration fields/);
});

test("rejects missing composition registered address", async () => {
  const gst = compositionSnapshot();
  gst.supplier.registeredAddress = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /supplier and declaration fields/);
});

test("rejects missing composition declaration", async () => {
  const gst = compositionSnapshot();
  gst.declaration = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /supplier and declaration fields/);
});

test("rejects invoice number mismatch", async () => {
  const gst = regularSnapshot();
  gst.invoice.invoiceNumber = "UV-R-OTHER";
  const parchi = baseParchi({ parchiNumber: "EP-2026-TEST", subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /invoiceNumber must equal/);
});

test("rejects discount reconciliation mismatch", async () => {
  const gst = regularSnapshot();
  gst.totals.discountPaise = 100;
  const parchi = baseParchi({ subtotal: 328, discount: 1, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /item and invoice totals do not reconcile/);
});

test("rejects item subtotal reconciliation mismatch", async () => {
  const gst = regularSnapshot();
  gst.totals.subtotalPaise = 32700;
  const parchi = baseParchi({ subtotal: 327, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /item and invoice totals do not reconcile/);
});

test("rejects item taxable reconciliation mismatch", async () => {
  const gst = regularSnapshot();
  gst.totals.taxableValuePaise = 29900;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /item and invoice totals do not reconcile/);
});

test("rejects item grand-total reconciliation mismatch", async () => {
  const gst = regularSnapshot();
  gst.totals.grandTotalPaise = 32900;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 329, gst });
  await assert.rejects(parchi.validate(), /item and invoice totals do not reconcile/);
});

test("accepts positive round-off", async () => {
  const gst = regularSnapshot();
  gst.totals.roundOffPaise = 1;
  gst.totals.grandTotalPaise = 32801;
  gst.items[1].lineTotalPaise = 21000;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328.01, gst });
  await assert.doesNotReject(parchi.validate());
});

test("accepts negative round-off", async () => {
  const gst = regularSnapshot();
  gst.totals.roundOffPaise = -1;
  gst.totals.grandTotalPaise = 32799;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 327.99, gst });
  await assert.doesNotReject(parchi.validate());
});

test("rejects unsafe round-off arithmetic", async () => {
  const gst = regularSnapshot();
  gst.totals.roundOffPaise = -Number.MAX_SAFE_INTEGER;
  gst.totals.grandTotalPaise = 32800;
  const parchi = baseParchi({ subtotal: 328, grandTotal: 328, gst });
  await assert.rejects(parchi.validate(), /round-off|unsafe/);
});

test("rejects unsafe accumulated discount", async () => {
  const gst = regularSnapshot();
  gst.items[0].itemDiscountPaise = Number.MAX_SAFE_INTEGER;
  gst.items[1].itemDiscountPaise = 1;
  gst.totals.discountPaise = Number.MAX_SAFE_INTEGER;
  const parchi = baseParchi({
    subtotal: 328,
    discount: Number.MAX_SAFE_INTEGER / 100,
    grandTotal: 328,
    gst
  });
  await assert.rejects(parchi.validate(), /safe integer range|item and invoice totals/);
});

test("rejects non-GST populated GST items", async () => {
  const gst = nonGstSnapshot("not_configured");
  gst.items = [regularSnapshot().items[0]];
  const parchi = baseParchi({ gst });
  await assert.rejects(parchi.validate(), /must not contain GST item snapshots/);
});

test("composition does not require place of supply", async () => {
  const gst = compositionSnapshot();
  gst.invoice.placeOfSupply = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.doesNotReject(parchi.validate());
});

test("rejects composition missing line subtotal", async () => {
  const gst = compositionSnapshot();
  gst.items[0].lineSubtotalPaise = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate());
});

test("rejects composition missing line total", async () => {
  const gst = compositionSnapshot();
  gst.items[0].lineTotalPaise = null;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /lineTotalPaise/);
});

test("rejects composition taxable total mismatch", async () => {
  const gst = compositionSnapshot();
  gst.totals.taxableValuePaise = 49900;
  const parchi = baseParchi({ subtotal: 500, grandTotal: 500, gst });
  await assert.rejects(parchi.validate(), /item and invoice totals/);
});
