const test = require("node:test");
const assert = require("node:assert/strict");
const decimal = require("../utils/decimalArithmetic");
const gst = require("../utils/gstCalculations");

test("rupees to paise converts exactly", () => {
  assert.equal(decimal.parseRupeesToPaise("118.00"), 11800n);
  assert.equal(decimal.parseRupeesToPaise("0.01"), 1n);
  assert.equal(decimal.parseRupeesToPaise(118), 11800n);
});

test("decimal quantity conversion uses scaled integers", () => {
  assert.equal(decimal.parseQuantityToUnit("1.125"), 1125n);
  assert.equal(decimal.parseQuantityToScaledInteger("0.001"), 1n);
});

test("invalid decimal precision is rejected", () => {
  assert.throws(() => decimal.parseRupeesToPaise("1.001"), /decimal places|valid decimal/);
  assert.throws(() => decimal.parseQuantityToUnit("1.0001"), /decimal places/);
});

test("exclusive intra-state GST uses CGST and SGST", () => {
  const result = gst.calculateTaxExclusiveItem({
    quantity: "1",
    unitPrice: "100",
    itemDiscount: 0,
    gstClassification: "taxable",
    gstRateBps: 1800,
    supplyType: "intra_state"
  });
  assert.equal(result.taxableValuePaise, 10000);
  assert.equal(result.cgstPaise, 900);
  assert.equal(result.sgstPaise, 900);
  assert.equal(result.igstPaise, 0);
  assert.equal(result.lineTotalPaise, 11800);
});

test("exclusive inter-state GST uses IGST", () => {
  const result = gst.calculateTaxExclusiveItem({
    quantity: "1",
    unitPrice: "100",
    itemDiscount: 0,
    gstClassification: "taxable",
    gstRateBps: 1800,
    supplyType: "inter_state"
  });
  assert.equal(result.igstPaise, 1800);
  assert.equal(result.cgstPaise, 0);
  assert.equal(result.sgstPaise, 0);
  assert.equal(result.lineTotalPaise, 11800);
});

test("inclusive intra-state GST extracts taxable value", () => {
  const result = gst.calculateTaxInclusiveItem({
    quantity: "1",
    unitPrice: "118",
    itemDiscount: 0,
    gstClassification: "taxable",
    gstRateBps: 1800,
    supplyType: "intra_state"
  });
  assert.equal(result.taxableValuePaise, 10000);
  assert.equal(result.cgstPaise, 900);
  assert.equal(result.sgstPaise, 900);
  assert.equal(result.lineTotalPaise, 11800);
});

test("inclusive inter-state GST extracts IGST", () => {
  const result = gst.calculateTaxInclusiveItem({
    quantity: "1",
    unitPrice: "118",
    itemDiscount: 0,
    gstClassification: "taxable",
    gstRateBps: 1800,
    supplyType: "inter_state"
  });
  assert.equal(result.taxableValuePaise, 10000);
  assert.equal(result.igstPaise, 1800);
  assert.equal(result.lineTotalPaise, 11800);
});

test("composition calculation has no GST", () => {
  const result = gst.calculateCompositionItem({
    quantity: "1",
    unitPrice: "500",
    itemDiscount: 0,
    gstClassification: "composition",
    gstRateBps: null,
    cgstRateBps: 0,
    sgstRateBps: 0,
    igstRateBps: 0,
    cessRateBps: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    cessPaise: 0,
    totalTaxPaise: 0
  });
  assert.equal(result.taxableValuePaise, 50000);
  assert.equal(result.gstRateBps, null);
  assert.equal(result.totalTaxPaise, 0);
  assert.equal(result.lineTotalPaise, 50000);
});

test("non-GST calculation has null tax fields", () => {
  const result = gst.calculateNonGstItem({
    quantity: "1",
    unitPrice: "500",
    itemDiscount: 0,
    gstClassification: "non_gst",
    gstRateBps: null,
    cgstRateBps: 0,
    sgstRateBps: 0,
    igstRateBps: 0,
    cessRateBps: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    cessPaise: 0,
    totalTaxPaise: null
  });
  assert.equal(result.taxableValuePaise, null);
  assert.equal(result.totalTaxPaise, null);
  assert.equal(result.lineTotalPaise, 50000);
});

test("item discount is applied exactly once", () => {
  const result = gst.calculateTaxExclusiveItem({
    quantity: "1",
    unitPrice: "200",
    itemDiscount: "20",
    gstClassification: "taxable",
    gstRateBps: 1800,
    supplyType: "intra_state"
  });
  assert.equal(result.lineSubtotalPaise, 20000);
  assert.equal(result.itemDiscountPaise, 2000);
  assert.equal(result.taxableValuePaise, 18000);
  assert.equal(result.lineTotalPaise, 21240);
});

test("invoice discount is allocated to items", () => {
  const allocations = gst.allocateInvoiceDiscount([
    { quantity: "1", unitPrice: "100", itemDiscount: 0 },
    { quantity: "1", unitPrice: "200", itemDiscount: 0 }
  ], 1000n);
  assert.deepEqual(allocations, [333, 667]);
});

test("largest-remainder allocation ties by original item index", () => {
  const allocations = gst.allocateInvoiceDiscount([
    { quantity: "1", unitPrice: "100", itemDiscount: 0 },
    { quantity: "1", unitPrice: "100", itemDiscount: 0 }
  ], 1n);
  assert.deepEqual(allocations, [1, 0]);
});

test("zero-base items receive no invoice discount", () => {
  const allocations = gst.allocateInvoiceDiscount([
    { quantity: "1", unitPrice: "100", itemDiscount: "100" },
    { quantity: "1", unitPrice: "100", itemDiscount: 0 }
  ], 100n);
  assert.deepEqual(allocations, [0, 100]);
});

test("excess invoice discount is rejected", () => {
  assert.throws(
    () => gst.allocateInvoiceDiscount([
      { quantity: "1", unitPrice: "100", itemDiscount: 0 }
    ], 10001n),
    /exceeds/
  );
});

test("combined invoice base exceeding safe integer limit is rejected", () => {
  assert.throws(
    () => gst.allocateInvoiceDiscount([
      { quantity: "1", unitPricePaise: 9007199254740991n, itemDiscountPaise: 0 },
      { quantity: "1", unitPricePaise: 1n, itemDiscountPaise: 0 }
    ], 0n),
    /safe integer/
  );
});

test("combined invoice base exactly at safe integer limit is allowed", () => {
  const allocations = gst.allocateInvoiceDiscount([
    { quantity: "1", unitPricePaise: 4503599627370495n, itemDiscountPaise: 0 },
    { quantity: "1", unitPricePaise: 4503599627370496n, itemDiscountPaise: 0 }
  ], 1n);
  assert.deepEqual(allocations, [0, 1]);
});

test("positive round-off is applied once", () => {
  const result = gst.calculateRegularInvoice({
    pricingPreference: "exclusive",
    roundOffPaise: 1,
    items: [{
      quantity: "1",
      unitPrice: "100",
      gstClassification: "taxable",
      gstRateBps: 1800,
      supplyType: "intra_state"
    }]
  });
  assert.equal(result.totals.grandTotalPaise, 11801);
});

test("negative round-off is applied once", () => {
  const result = gst.calculateRegularInvoice({
    pricingPreference: "exclusive",
    roundOffPaise: -1,
    items: [{
      quantity: "1",
      unitPrice: "100",
      gstClassification: "taxable",
      gstRateBps: 1800,
      supplyType: "intra_state"
    }]
  });
  assert.equal(result.totals.grandTotalPaise, 11799);
});

test("cess is rejected", () => {
  assert.throws(
    () => gst.calculateTaxExclusiveItem({
      quantity: "1",
      unitPrice: "100",
      gstClassification: "taxable",
      gstRateBps: 1800,
      cessRateBps: 100,
      supplyType: "intra_state"
    }),
    /Cess/
  );
});

test("nil and exempt classifications are rejected", () => {
  assert.throws(
    () => gst.calculateRegularInvoice({
      pricingPreference: "exclusive",
      items: [{ quantity: "1", unitPrice: "100", gstClassification: "nil_rated", gstRateBps: 0 }]
    }),
    /deferred/
  );
  assert.throws(
    () => gst.calculateRegularInvoice({
      pricingPreference: "exclusive",
      items: [{ quantity: "1", unitPrice: "100", gstClassification: "exempt", gstRateBps: 0 }]
    }),
    /deferred/
  );
});

test("zero-rated classification is rejected", () => {
  assert.throws(
    () => gst.calculateRegularInvoice({
      pricingPreference: "exclusive",
      items: [{ quantity: "1", unitPrice: "100", gstClassification: "zero_rated", gstRateBps: 0 }]
    }),
    /deferred/
  );
});

test("unsafe integer accumulation is rejected", () => {
  assert.throws(
    () => decimal.assertSafeInteger(9007199254740992n),
    /safe integer/
  );
});

test("item and invoice totals reconcile", () => {
  const result = gst.calculateRegularInvoice({
    pricingPreference: "exclusive",
    items: [
      { quantity: "1", unitPrice: "100", gstClassification: "taxable", gstRateBps: 1800, supplyType: "intra_state" },
      { quantity: "1", unitPrice: "200", gstClassification: "taxable", gstRateBps: 500, supplyType: "intra_state" }
    ]
  });
  const itemSubtotal = result.items.reduce((sum, item) => sum + item.lineSubtotalPaise, 0);
  const itemTax = result.items.reduce((sum, item) => sum + item.totalTaxPaise, 0);
  assert.equal(itemSubtotal, result.totals.subtotalPaise);
  assert.equal(itemTax, result.totals.totalTaxPaise);
  assert.equal(
    result.items.reduce((sum, item) => sum + item.lineTotalPaise, 0),
    result.totals.grandTotalPaise
  );
});

test("composition rejects wrong gstClassification", () => {
  assert.throws(
    () => gst.calculateCompositionItem({
      quantity: "1",
      unitPrice: "500",
      gstClassification: "taxable",
      gstRateBps: null,
      cgstRateBps: 0,
      sgstRateBps: 0,
      igstRateBps: 0,
      cessRateBps: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      cessPaise: 0,
      totalTaxPaise: 0
    }),
    /gstClassification/
  );
});

test("composition rejects non-null gstRateBps", () => {
  assert.throws(
    () => gst.calculateCompositionItem({
      quantity: "1",
      unitPrice: "500",
      gstClassification: "composition",
      gstRateBps: 1800,
      cgstRateBps: 0,
      sgstRateBps: 0,
      igstRateBps: 0,
      cessRateBps: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      cessPaise: 0,
      totalTaxPaise: 0
    }),
    /gstRateBps/
  );
});

test("composition rejects nonzero GST or cess fields", () => {
  const base = {
    quantity: "1",
    unitPrice: "500",
    gstClassification: "composition",
    gstRateBps: null,
    cgstRateBps: 0,
    sgstRateBps: 0,
    igstRateBps: 0,
    cessRateBps: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    cessPaise: 0,
    totalTaxPaise: 0
  };
  for (const [field, value] of [
    ["cgstRateBps", 1],
    ["sgstRateBps", 1],
    ["igstRateBps", 1],
    ["cessRateBps", 1],
    ["cgstPaise", 1],
    ["sgstPaise", 1],
    ["igstPaise", 1],
    ["cessPaise", 1],
    ["totalTaxPaise", 1]
  ]) {
    assert.throws(
      () => gst.calculateCompositionItem({ ...base, [field]: value }),
      /zero|Cess/
    );
  }
});

test("composition rejects missing canonical zero fields", () => {
  assert.throws(
    () => gst.calculateCompositionItem({
      quantity: "1",
      unitPrice: "500",
      gstClassification: "composition",
      gstRateBps: null
    }),
    /explicitly provided/
  );
});

test("non-GST rejects taxable or composition classification", () => {
  for (const gstClassification of ["taxable", "composition"]) {
    assert.throws(
      () => gst.calculateNonGstItem({
        quantity: "1",
        unitPrice: "500",
        gstClassification,
        gstRateBps: gstClassification === "taxable" ? 1800 : null,
        cgstRateBps: 0,
        sgstRateBps: 0,
        igstRateBps: 0,
        cessRateBps: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        cessPaise: 0,
        totalTaxPaise: null
      }),
      /gstClassification|Non-GST/
    );
  }
});

test("non-GST rejects non-null taxable GST fields", () => {
  const base = {
    quantity: "1",
    unitPrice: "500",
    gstClassification: "non_gst",
    gstRateBps: null,
    cgstRateBps: 0,
    sgstRateBps: 0,
    igstRateBps: 0,
    cessRateBps: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    cessPaise: 0,
    totalTaxPaise: null
  };
  for (const [field, value] of [
    ["gstRateBps", 1800],
    ["cgstRateBps", 1],
    ["sgstRateBps", 1],
    ["igstRateBps", 1],
    ["cessRateBps", 1],
    ["cgstPaise", 1],
    ["sgstPaise", 1],
    ["igstPaise", 1],
    ["cessPaise", 1],
    ["totalTaxPaise", 1]
  ]) {
    assert.throws(
      () => gst.calculateNonGstItem({ ...base, [field]: value }),
      /non-GST|Non-GST|totalTaxPaise/
    );
  }
});

test("non-GST rejects missing canonical zero fields", () => {
  assert.throws(
    () => gst.calculateNonGstItem({
      quantity: "1",
      unitPrice: "500",
      gstClassification: "non_gst",
      gstRateBps: null,
      totalTaxPaise: null
    }),
    /explicitly provided/
  );
});

test("safeAdd rejects accumulated overflow", () => {
  const decimal = require("../utils/decimalArithmetic");
  assert.throws(
    () => decimal.safeAdd([
      9007199254740991n,
      1n
    ], "Overflow test"),
    /safe integer/
  );
});
