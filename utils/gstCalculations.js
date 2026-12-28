const {
  MAX_SAFE_BIGINT,
  QUANTITY_SCALE,
  roundHalfUp,
  assertSafeInteger,
  assertNonNegativeSafeInteger,
  parseRupeesToPaise,
  parseQuantityToUnit,
  safeAdd
} = require("./decimalArithmetic");

const SUPPORTED_DOCUMENT_TYPES = ["tax_invoice", "bill_of_supply", "non_gst_parchi"];
const SUPPORTED_CLASSIFICATIONS = ["taxable", "nil_rated", "exempt", "zero_rated", "non_gst", "composition"];

function codeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function paiseToSafeNumber(value) {
  const safe = assertSafeInteger(value, "Paise");
  if (safe > MAX_SAFE_BIGINT) throw codeError("SAFE_INTEGER_OVERFLOW", "Calculated paisa exceeds the safe integer range.");
  return Number(safe);
}

function parseBasisPoints(value, fieldName = "GST rate") {
  if (value === null || value === undefined) return null;
  let bigint;
  if (typeof value === "bigint") bigint = value;
  else if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw codeError("INVALID_BASIS_POINTS", `${fieldName} must be a safe integer.`);
    bigint = BigInt(value);
  } else if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    bigint = BigInt(value.trim());
  } else {
    throw codeError("INVALID_BASIS_POINTS", `${fieldName} must be integer basis points.`);
  }
  if (bigint < 0n || bigint > 100000n) {
    throw codeError("INVALID_BASIS_POINTS", `${fieldName} must be between 0 and 100000 basis points.`);
  }
  return bigint;
}

function parseRoundOffPaise(value) {
  if (value === undefined || value === null || value === "" || value === 0) return 0n;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw codeError("INVALID_ROUNDOFF", "Round-off paise must be a safe integer.");
    return BigInt(value);
  }
  if (typeof value === "bigint") {
    return assertSafeInteger(value, "Round-off paise");
  }
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return assertSafeInteger(BigInt(value.trim()), "Round-off paise");
  }
  throw codeError("INVALID_ROUNDOFF", "Round-off paise must be an integer.");
}

function calculateTaxExclusiveItem(item) {
  if (!item || typeof item !== "object") throw codeError("INVALID_ITEM", "Every item must be an object.");
  if (!SUPPORTED_CLASSIFICATIONS.includes(item.gstClassification)) {
    throw codeError("UNSUPPORTED_CLASSIFICATION", "GST classification is not supported.");
  }
  if (["nil_rated", "exempt", "zero_rated", "non_gst"].includes(item.gstClassification)) {
    throw codeError("CLASSIFICATION_UNSUPPORTED", "Nil, exempt, zero-rated, and non-GST item calculations are deferred.");
  }
  if (item.gstClassification === "composition") {
    throw codeError("INVALID_DOCUMENT_TYPE", "Composition items must use composition calculation.");
  }
  if (item.gstClassification !== "taxable") {
    throw codeError("UNSUPPORTED_CLASSIFICATION", "This item classification is not supported by regular GST calculation.");
  }
  if (item.cessRateBps !== undefined && item.cessRateBps !== null && parseBasisPoints(item.cessRateBps, "Cess rate") !== 0n) {
    throw codeError("CESS_UNSUPPORTED", "Cess calculation is unsupported in release 1.");
  }

  const quantity = parseQuantityToUnit(item.quantity);
  const unitPricePaise = item.unitPricePaise !== undefined
    ? assertNonNegativeSafeInteger(item.unitPricePaise, "Unit price paise")
    : parseRupeesToPaise(item.unitPrice, "Unit price");
  const itemDiscountPaise = item.itemDiscountPaise !== undefined
    ? assertNonNegativeSafeInteger(item.itemDiscountPaise, "Item discount paise")
    : parseRupeesToPaise(item.itemDiscount || 0, "Item discount");
  const invoiceDiscountAllocatedPaise = assertNonNegativeSafeInteger(
    item.invoiceDiscountAllocatedPaise || 0,
    "Allocated invoice discount paise"
  );
  const gstRateBps = parseBasisPoints(item.gstRateBps, "GST rate");
  if (gstRateBps === null) throw codeError("GST_RATE_REQUIRED", "GST rate is required for a taxable item.");

  const lineSubtotalPaise = roundHalfUp(quantity * unitPricePaise, QUANTITY_SCALE);
  if (itemDiscountPaise + invoiceDiscountAllocatedPaise > lineSubtotalPaise) {
    throw codeError("DISCOUNT_EXCEEDS_LINE", "Item and allocated discounts exceed the line subtotal.");
  }
  const taxableValuePaise = lineSubtotalPaise - itemDiscountPaise - invoiceDiscountAllocatedPaise;
  if (taxableValuePaise < 0n) throw codeError("INVALID_TAXABLE_VALUE", "Taxable value cannot be negative.");

  const supplyType = item.supplyType || "intra_state";
  let cgstPaise = 0n;
  let sgstPaise = 0n;
  let igstPaise = 0n;
  let cgstRateBps = 0n;
  let sgstRateBps = 0n;
  let igstRateBps = 0n;

  if (supplyType === "intra_state") {
    cgstRateBps = roundHalfUp(gstRateBps, 2n);
    sgstRateBps = gstRateBps - cgstRateBps;
    cgstPaise = roundHalfUp(taxableValuePaise * cgstRateBps, 10000n);
    sgstPaise = roundHalfUp(taxableValuePaise * sgstRateBps, 10000n);
  } else if (supplyType === "inter_state") {
    igstRateBps = gstRateBps;
    igstPaise = roundHalfUp(taxableValuePaise * igstRateBps, 10000n);
  } else {
    throw codeError("INVALID_SUPPLY_TYPE", "Supply type must be intra_state or inter_state.");
  }

  const totalTaxPaise = safeAdd([cgstPaise, sgstPaise, igstPaise, 0n], "Item tax");
  const lineTotalPaise = safeAdd([taxableValuePaise, totalTaxPaise], "Item line total");
  return {
    lineSubtotalPaise: paiseToSafeNumber(lineSubtotalPaise),
    itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
    invoiceDiscountAllocatedPaise: paiseToSafeNumber(invoiceDiscountAllocatedPaise),
    taxableValuePaise: paiseToSafeNumber(taxableValuePaise),
    gstClassification: "taxable",
    gstRateBps: paiseToSafeNumber(gstRateBps),
    cgstRateBps: paiseToSafeNumber(cgstRateBps),
    cgstPaise: paiseToSafeNumber(cgstPaise),
    sgstRateBps: paiseToSafeNumber(sgstRateBps),
    sgstPaise: paiseToSafeNumber(sgstPaise),
    igstRateBps: paiseToSafeNumber(igstRateBps),
    igstPaise: paiseToSafeNumber(igstPaise),
    cessRateBps: 0,
    cessPaise: 0,
    totalTaxPaise: paiseToSafeNumber(totalTaxPaise),
    lineTotalPaise: paiseToSafeNumber(lineTotalPaise),
    pricingPreference: "exclusive"
  };
}

function calculateTaxInclusiveItem(item) {
  if (!item || typeof item !== "object") throw codeError("INVALID_ITEM", "Every item must be an object.");
  if (item.gstClassification !== "taxable") {
    if (SUPPORTED_CLASSIFICATIONS.includes(item.gstClassification)) {
      throw codeError("CLASSIFICATION_UNSUPPORTED", "Nil, exempt, zero-rated, composition, and non-GST inclusive calculations are deferred.");
    }
    throw codeError("INVALID_CLASSIFICATION", "GST classification is invalid.");
  }
  if (item.cessRateBps !== undefined && item.cessRateBps !== null && parseBasisPoints(item.cessRateBps, "Cess rate") !== 0n) {
    throw codeError("CESS_UNSUPPORTED", "Cess calculation is unsupported in release 1.");
  }

  const quantity = parseQuantityToUnit(item.quantity);
  const unitPricePaise = item.unitPricePaise !== undefined
    ? assertNonNegativeSafeInteger(item.unitPricePaise, "Unit price paise")
    : parseRupeesToPaise(item.unitPrice, "Unit price");
  const itemDiscountPaise = item.itemDiscountPaise !== undefined
    ? assertNonNegativeSafeInteger(item.itemDiscountPaise, "Item discount paise")
    : parseRupeesToPaise(item.itemDiscount || 0, "Item discount");
  const invoiceDiscountAllocatedPaise = assertNonNegativeSafeInteger(
    item.invoiceDiscountAllocatedPaise || 0,
    "Allocated invoice discount paise"
  );
  const gstRateBps = parseBasisPoints(item.gstRateBps, "GST rate");
  if (gstRateBps === null) throw codeError("GST_RATE_REQUIRED", "GST rate is required for a taxable item.");

  const lineSubtotalPaise = roundHalfUp(quantity * unitPricePaise, QUANTITY_SCALE);
  if (itemDiscountPaise + invoiceDiscountAllocatedPaise > lineSubtotalPaise) {
    throw codeError("DISCOUNT_EXCEEDS_LINE", "Item and allocated discounts exceed the line subtotal.");
  }
  const discountedGrossPaise = lineSubtotalPaise - itemDiscountPaise - invoiceDiscountAllocatedPaise;
  const denominator = 10000n + gstRateBps;
  const taxableValuePaise = roundHalfUp(discountedGrossPaise * 10000n, denominator);
  const totalGSTPaise = discountedGrossPaise - taxableValuePaise;

  const supplyType = item.supplyType || "intra_state";
  let cgstPaise = 0n;
  let sgstPaise = 0n;
  let igstPaise = 0n;
  let cgstRateBps = 0n;
  let sgstRateBps = 0n;
  let igstRateBps = 0n;

  if (supplyType === "intra_state") {
    cgstPaise = roundHalfUp(totalGSTPaise, 2n);
    sgstPaise = totalGSTPaise - cgstPaise;
    cgstRateBps = roundHalfUp(gstRateBps, 2n);
    sgstRateBps = gstRateBps - cgstRateBps;
  } else if (supplyType === "inter_state") {
    igstRateBps = gstRateBps;
    igstPaise = totalGSTPaise;
  } else {
    throw codeError("INVALID_SUPPLY_TYPE", "Supply type must be intra_state or inter_state.");
  }

  const totalTaxPaise = safeAdd([cgstPaise, sgstPaise, igstPaise, 0n], "Item tax");
  if (totalTaxPaise !== totalGSTPaise) {
    throw codeError("INCLUSIVE_RECONCILIATION", "Inclusive GST tax split did not reconcile.");
  }

  return {
    lineSubtotalPaise: paiseToSafeNumber(lineSubtotalPaise),
    itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
    invoiceDiscountAllocatedPaise: paiseToSafeNumber(invoiceDiscountAllocatedPaise),
    taxableValuePaise: paiseToSafeNumber(taxableValuePaise),
    gstClassification: "taxable",
    gstRateBps: paiseToSafeNumber(gstRateBps),
    cgstRateBps: paiseToSafeNumber(cgstRateBps),
    cgstPaise: paiseToSafeNumber(cgstPaise),
    sgstRateBps: paiseToSafeNumber(sgstRateBps),
    sgstPaise: paiseToSafeNumber(sgstPaise),
    igstRateBps: paiseToSafeNumber(igstRateBps),
    igstPaise: paiseToSafeNumber(igstPaise),
    cessRateBps: 0,
    cessPaise: 0,
    totalTaxPaise: paiseToSafeNumber(totalTaxPaise),
    lineTotalPaise: paiseToSafeNumber(discountedGrossPaise),
    pricingPreference: "inclusive"
  };
}

function calculateCompositionItem(item) {
  if (!item || typeof item !== "object") throw codeError("INVALID_ITEM", "Every item must be an object.");
  if (item.gstClassification !== "composition") {
    throw codeError("INVALID_COMPOSITION_CLASSIFICATION", "Composition items must use gstClassification composition.");
  }
  if (item.gstRateBps !== null) {
    throw codeError("INVALID_COMPOSITION_GST_RATE", "Composition gstRateBps must be null.");
  }

  const zeroRateFields = [
    ["cgstRateBps", item.cgstRateBps],
    ["sgstRateBps", item.sgstRateBps],
    ["igstRateBps", item.igstRateBps],
    ["cessRateBps", item.cessRateBps]
  ];
  for (const [fieldName, fieldValue] of zeroRateFields) {
    if (fieldValue === undefined || fieldValue === null) {
      throw codeError("INVALID_COMPOSITION_FIELD", `${fieldName} must be explicitly provided as zero.`);
    }
    if (parseBasisPoints(fieldValue, fieldName) !== 0n) {
      throw codeError(fieldName === "cessRateBps" ? "CESS_UNSUPPORTED" : "INVALID_COMPOSITION_RATES",
        `Composition ${fieldName} must be zero.`);
    }
  }

  const zeroAmountFields = [
    ["cgstPaise", item.cgstPaise],
    ["sgstPaise", item.sgstPaise],
    ["igstPaise", item.igstPaise],
    ["cessPaise", item.cessPaise],
    ["totalTaxPaise", item.totalTaxPaise]
  ];
  for (const [fieldName, fieldValue] of zeroAmountFields) {
    if (fieldValue === undefined || fieldValue === null) {
      throw codeError("INVALID_COMPOSITION_FIELD", `${fieldName} must be explicitly provided as zero.`);
    }
    if (assertSafeInteger(fieldValue, fieldName) !== 0n) {
      throw codeError("INVALID_COMPOSITION_AMOUNTS", `Composition ${fieldName} must be zero.`);
    }
  }

  const quantity = parseQuantityToUnit(item.quantity);
  const unitPricePaise = item.unitPricePaise !== undefined
    ? assertNonNegativeSafeInteger(item.unitPricePaise, "Unit price paise")
    : parseRupeesToPaise(item.unitPrice, "Unit price");
  const itemDiscountPaise = item.itemDiscountPaise !== undefined
    ? assertNonNegativeSafeInteger(item.itemDiscountPaise, "Item discount paise")
    : parseRupeesToPaise(item.itemDiscount || 0, "Item discount");
  const invoiceDiscountAllocatedPaise = assertNonNegativeSafeInteger(
    item.invoiceDiscountAllocatedPaise || 0,
    "Allocated invoice discount paise"
  );
  if (item.cessRateBps !== undefined && item.cessRateBps !== null && parseBasisPoints(item.cessRateBps, "Cess rate") !== 0n) {
    throw codeError("CESS_UNSUPPORTED", "Cess calculation is unsupported in release 1.");
  }
  const lineSubtotalPaise = roundHalfUp(quantity * unitPricePaise, QUANTITY_SCALE);
  if (itemDiscountPaise + invoiceDiscountAllocatedPaise > lineSubtotalPaise) {
    throw codeError("DISCOUNT_EXCEEDS_LINE", "Item and allocated discounts exceed the line subtotal.");
  }
  const taxableValuePaise = lineSubtotalPaise - itemDiscountPaise - invoiceDiscountAllocatedPaise;
  return {
    lineSubtotalPaise: paiseToSafeNumber(lineSubtotalPaise),
    itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
    invoiceDiscountAllocatedPaise: paiseToSafeNumber(invoiceDiscountAllocatedPaise),
    taxableValuePaise: paiseToSafeNumber(taxableValuePaise),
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
    lineTotalPaise: paiseToSafeNumber(taxableValuePaise)
  };
}

function calculateNonGstItem(item) {
  if (!item || typeof item !== "object") throw codeError("INVALID_ITEM", "Every item must be an object.");
  if (item.gstClassification !== "non_gst") {
    throw codeError("INVALID_NON_GST_CLASSIFICATION", "Non-GST items must use gstClassification non_gst.");
  }
  if (item.gstRateBps !== null) {
    throw codeError("INVALID_NON_GST_GST_RATE", "Non-GST gstRateBps must be null.");
  }

  const zeroRateFields = [
    ["cgstRateBps", item.cgstRateBps],
    ["sgstRateBps", item.sgstRateBps],
    ["igstRateBps", item.igstRateBps],
    ["cessRateBps", item.cessRateBps]
  ];
  for (const [fieldName, fieldValue] of zeroRateFields) {
    if (fieldValue === undefined || fieldValue === null) {
      throw codeError("INVALID_NON_GST_FIELD", `${fieldName} must be explicitly provided as zero.`);
    }
    if (parseBasisPoints(fieldValue, fieldName) !== 0n) {
      throw codeError(fieldName === "cessRateBps" ? "CESS_UNSUPPORTED" : "INVALID_NON_GST_RATES",
        `Non-GST ${fieldName} must be zero.`);
    }
  }

  const zeroAmountFields = [
    ["cgstPaise", item.cgstPaise],
    ["sgstPaise", item.sgstPaise],
    ["igstPaise", item.igstPaise],
    ["cessPaise", item.cessPaise]
  ];
  for (const [fieldName, fieldValue] of zeroAmountFields) {
    if (fieldValue === undefined || fieldValue === null) {
      throw codeError("INVALID_NON_GST_FIELD", `${fieldName} must be explicitly provided as zero.`);
    }
    if (assertSafeInteger(fieldValue, fieldName) !== 0n) {
      throw codeError("INVALID_NON_GST_AMOUNTS", `Non-GST ${fieldName} must be zero.`);
    }
  }
  if (item.totalTaxPaise !== null) {
    if (item.totalTaxPaise === undefined) {
      throw codeError("INVALID_NON_GST_FIELD", "totalTaxPaise must be explicitly null.");
    }
    throw codeError("INVALID_NON_GST_AMOUNTS", "Non-GST totalTaxPaise must be null.");
  }

  const quantity = parseQuantityToUnit(item.quantity);
  const unitPricePaise = item.unitPricePaise !== undefined
    ? assertNonNegativeSafeInteger(item.unitPricePaise, "Unit price paise")
    : parseRupeesToPaise(item.unitPrice, "Unit price");
  const itemDiscountPaise = item.itemDiscountPaise !== undefined
    ? assertNonNegativeSafeInteger(item.itemDiscountPaise, "Item discount paise")
    : parseRupeesToPaise(item.itemDiscount || 0, "Item discount");
  const invoiceDiscountAllocatedPaise = assertNonNegativeSafeInteger(
    item.invoiceDiscountAllocatedPaise || 0,
    "Allocated invoice discount paise"
  );
  const lineSubtotalPaise = roundHalfUp(quantity * unitPricePaise, QUANTITY_SCALE);
  if (itemDiscountPaise + invoiceDiscountAllocatedPaise > lineSubtotalPaise) {
    throw codeError("DISCOUNT_EXCEEDS_LINE", "Item and allocated discounts exceed the line subtotal.");
  }
  const lineTotalPaise = lineSubtotalPaise - itemDiscountPaise - invoiceDiscountAllocatedPaise;
  return {
    lineSubtotalPaise: paiseToSafeNumber(lineSubtotalPaise),
    itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
    invoiceDiscountAllocatedPaise: paiseToSafeNumber(invoiceDiscountAllocatedPaise),
    taxableValuePaise: null,
    gstClassification: "non_gst",
    gstRateBps: null,
    cgstRateBps: 0,
    cgstPaise: 0,
    sgstRateBps: 0,
    sgstPaise: 0,
    igstRateBps: 0,
    igstPaise: 0,
    cessRateBps: 0,
    cessPaise: 0,
    totalTaxPaise: null,
    lineTotalPaise: paiseToSafeNumber(lineTotalPaise)
  };
}

function parseInvoiceDiscount(invoiceDiscountPaise, invoiceDiscount) {
  if (invoiceDiscountPaise !== undefined) {
    return assertNonNegativeSafeInteger(invoiceDiscountPaise, "Invoice discount paise");
  }
  return requireDecimalRupees(invoiceDiscount);
}

function requireDecimalRupees(value) {
  if (value === undefined || value === null) return 0n;
  if (typeof value === "object") throw codeError("INVALID_DISCOUNT", "Invoice discount must be a decimal value.");
  return parseRupeesToPaise(value, "Invoice discount");
}

function allocateInvoiceDiscount(items, invoiceDiscountPaise) {
  if (!Array.isArray(items) || items.length === 0) {
    throw codeError("INVALID_ITEMS", "At least one item is required.");
  }
  const invoiceDiscount = assertNonNegativeSafeInteger(invoiceDiscountPaise, "Invoice discount paise");
  const allocations = [];
  let totalBase = 0n;

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const quantity = parseQuantityToUnit(item.quantity);
    const unitPricePaise = item.unitPricePaise !== undefined
      ? assertNonNegativeSafeInteger(item.unitPricePaise, "Unit price paise")
      : parseRupeesToPaise(item.unitPrice, "Unit price");
    const itemDiscountPaise = item.itemDiscountPaise !== undefined
      ? assertNonNegativeSafeInteger(item.itemDiscountPaise, "Item discount paise")
      : requireDecimalRupees(item.itemDiscount);
    const lineSubtotalPaise = roundHalfUp(quantity * unitPricePaise, QUANTITY_SCALE);
    const base = lineSubtotalPaise - itemDiscountPaise;
    if (base < 0n) throw codeError("DISCOUNT_EXCEEDS_LINE", "An item discount exceeds the line subtotal.");
    totalBase += base;
    if (totalBase > MAX_SAFE_BIGINT) {
      throw codeError("SAFE_INTEGER_OVERFLOW", "Post-discount invoice base exceeds the safe integer range.");
    }
    allocations.push({ index, base, allocated: 0n, remainder: 0n });
  }

  if (invoiceDiscount > totalBase) {
    throw codeError("INVOICE_DISCOUNT_EXCEEDS_BASE", "Invoice discount exceeds the available post-item-discount base.");
  }
  if (invoiceDiscount === 0n) return allocations.map((item) => paiseToSafeNumber(item.allocated));
  if (totalBase === 0n) throw codeError("ZERO_BASE_DISCOUNT", "Invoice discount cannot be allocated across zero bases.");

  let allocatedTotal = 0n;
  for (const allocation of allocations) {
    if (allocation.base === 0n) continue;
    const numerator = invoiceDiscount * allocation.base;
    allocation.allocated = numerator / totalBase;
    allocation.remainder = numerator % totalBase;
    allocatedTotal += allocation.allocated;
  }

  let residual = invoiceDiscount - allocatedTotal;
  if (residual < 0n || residual > BigInt(allocations.length)) {
    throw codeError("ALLOCATION_ERROR", "Invoice discount residual cannot be allocated safely.");
  }
  const ranked = allocations
    .filter((allocation) => allocation.base > 0n)
    .sort((a, b) => {
      if (a.remainder === b.remainder) return a.index - b.index;
      return a.remainder > b.remainder ? -1 : 1;
    });

  for (let position = 0; position < ranked.length && residual > 0n; position++) {
    ranked[position].allocated += 1n;
    residual -= 1n;
  }
  const allocatedSum = safeAdd(allocations.map((allocation) => allocation.allocated), "Invoice discount allocation");
  if (allocatedSum !== invoiceDiscount) {
    throw codeError("ALLOCATION_ERROR", "Allocated invoice discount does not equal the requested discount.");
  }
  return allocations.map((allocation) => paiseToSafeNumber(allocation.allocated));
}

function calculateRegularInvoice(input) {
  if (!input || typeof input !== "object") throw codeError("INVALID_INPUT", "Invoice input is required.");
  const pricingPreference = input.pricingPreference || "exclusive";
  if (!["exclusive", "inclusive"].includes(pricingPreference)) {
    throw codeError("INVALID_PRICING_PREFERENCE", "Pricing preference must be exclusive or inclusive.");
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw codeError("INVALID_ITEMS", "At least one item is required.");
  }
  if (input.items.some((item) => item.gstClassification === "composition")) {
    throw codeError("INVALID_DOCUMENT_TYPE", "Composition items require composition calculation.");
  }
  if (input.items.some((item) => ["nil_rated", "exempt", "zero_rated", "non_gst"].includes(item.gstClassification))) {
    throw codeError("CLASSIFICATION_UNSUPPORTED", "Nil, exempt, zero-rated, and non-GST invoice items are deferred.");
  }

  const invoiceDiscountPaise = parseInvoiceDiscount(
    input.invoiceDiscountPaise,
    input.invoiceDiscount !== undefined ? input.invoiceDiscount : input.discount
  );
  const allocated = allocateInvoiceDiscount(input.items, invoiceDiscountPaise);

  const calculatedItems = input.items.map((item, index) => {
    const withAllocation = {
      ...item,
      invoiceDiscountAllocatedPaise: allocated[index]
    };
    return pricingPreference === "inclusive"
      ? calculateTaxInclusiveItem(withAllocation)
      : calculateTaxExclusiveItem(withAllocation);
  });

  const subtotalPaise = safeAdd(calculatedItems.map((item) => BigInt(item.lineSubtotalPaise)), "Invoice subtotal");
  const itemDiscountPaise = safeAdd(calculatedItems.map((item) => BigInt(item.itemDiscountPaise)), "Item discounts");
  const allocatedInvoiceDiscountPaise = safeAdd(
    calculatedItems.map((item) => BigInt(item.invoiceDiscountAllocatedPaise)),
    "Allocated invoice discounts"
  );
  if (allocatedInvoiceDiscountPaise !== invoiceDiscountPaise) {
    throw codeError("DISCOUNT_ALLOCATION_ERROR", "Allocated invoice discount does not equal requested discount.");
  }
  const discountPaise = safeAdd([itemDiscountPaise, allocatedInvoiceDiscountPaise], "Total discount");
  const taxableValuePaise = safeAdd(calculatedItems.map((item) => BigInt(item.taxableValuePaise)), "Taxable value");
  const cgstPaise = safeAdd(calculatedItems.map((item) => BigInt(item.cgstPaise)), "CGST");
  const sgstPaise = safeAdd(calculatedItems.map((item) => BigInt(item.sgstPaise)), "SGST");
  const igstPaise = safeAdd(calculatedItems.map((item) => BigInt(item.igstPaise)), "IGST");
  const cessPaise = safeAdd(calculatedItems.map((item) => BigInt(item.cessPaise)), "Cess");
  if (cessPaise !== 0n) throw codeError("CESS_UNSUPPORTED", "Cess calculation is unsupported in release 1.");
  const totalTaxPaise = safeAdd([cgstPaise, sgstPaise, igstPaise, cessPaise], "Total tax");
  const roundOffPaise = parseRoundOffPaise(input.roundOffPaise);

  let grandTotalPaise;
  if (pricingPreference === "inclusive") {
    const sumLineTotals = safeAdd(calculatedItems.map((item) => BigInt(item.lineTotalPaise)), "Invoice line totals");
    grandTotalPaise = safeAdd([sumLineTotals, roundOffPaise < 0n ? 0n : roundOffPaise], "Invoice grand total");
    if (roundOffPaise < 0n) {
      if (grandTotalPaise < -roundOffPaise) throw codeError("INVALID_ROUNDOFF", "Negative round-off exceeds grand total.");
      grandTotalPaise -= -roundOffPaise;
    }
  } else {
    grandTotalPaise = safeAdd(
      [taxableValuePaise, totalTaxPaise, roundOffPaise < 0n ? 0n : roundOffPaise],
      "Invoice grand total"
    );
    if (roundOffPaise < 0n) {
      if (grandTotalPaise < -roundOffPaise) throw codeError("INVALID_ROUNDOFF", "Negative round-off exceeds grand total.");
      grandTotalPaise -= -roundOffPaise;
    }
  }

  assertSafeInteger(subtotalPaise, "Subtotal");
  assertSafeInteger(discountPaise, "Discount");
  assertSafeInteger(grandTotalPaise, "Grand total");

  return {
    documentType: "tax_invoice",
    pricingPreference,
    items: calculatedItems,
    totals: {
      subtotalPaise: paiseToSafeNumber(subtotalPaise),
      discountPaise: paiseToSafeNumber(discountPaise),
      itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
      invoiceDiscountPaise: paiseToSafeNumber(invoiceDiscountPaise),
      taxableValuePaise: paiseToSafeNumber(taxableValuePaise),
      cgstPaise: paiseToSafeNumber(cgstPaise),
      sgstPaise: paiseToSafeNumber(sgstPaise),
      igstPaise: paiseToSafeNumber(igstPaise),
      cessPaise: paiseToSafeNumber(cessPaise),
      totalTaxPaise: paiseToSafeNumber(totalTaxPaise),
      grandTotalPaise: paiseToSafeNumber(grandTotalPaise),
      roundOffPaise: paiseToSafeNumber(roundOffPaise)
    }
  };
}

function calculateComposition(input) {
  if (!input || typeof input !== "object") throw codeError("INVALID_INPUT", "Invoice input is required.");
  if (!Array.isArray(input.items) || input.items.length === 0) throw codeError("INVALID_ITEMS", "At least one item is required.");
  const invoiceDiscountPaise = parseInvoiceDiscount(
    input.invoiceDiscountPaise,
    input.invoiceDiscount !== undefined ? input.invoiceDiscount : input.discount
  );
  const allocated = allocateInvoiceDiscount(input.items, invoiceDiscountPaise);
  const calculatedItems = input.items.map((item, index) => calculateCompositionItem({
    ...item,
    invoiceDiscountAllocatedPaise: allocated[index]
  }));
  const subtotalPaise = safeAdd(calculatedItems.map((item) => BigInt(item.lineSubtotalPaise)), "Composition subtotal");
  const itemDiscountPaise = safeAdd(calculatedItems.map((item) => BigInt(item.itemDiscountPaise)), "Composition item discounts");
  const allocatedInvoiceDiscountPaise = safeAdd(
    calculatedItems.map((item) => BigInt(item.invoiceDiscountAllocatedPaise)),
    "Composition allocated discounts"
  );
  if (allocatedInvoiceDiscountPaise !== invoiceDiscountPaise) {
    throw codeError("DISCOUNT_ALLOCATION_ERROR", "Allocated invoice discount does not equal requested discount.");
  }
  const discountPaise = safeAdd([itemDiscountPaise, allocatedInvoiceDiscountPaise], "Composition discount");
  const taxableValuePaise = safeAdd(calculatedItems.map((item) => BigInt(item.taxableValuePaise)), "Composition taxable value");
  const roundOffPaise = parseRoundOffPaise(input.roundOffPaise);
  let grandTotalPaise = safeAdd([taxableValuePaise, roundOffPaise < 0n ? 0n : roundOffPaise], "Composition grand total");
  if (roundOffPaise < 0n) {
    if (grandTotalPaise < -roundOffPaise) throw codeError("INVALID_ROUNDOFF", "Negative round-off exceeds grand total.");
    grandTotalPaise -= -roundOffPaise;
  }

  return {
    documentType: "bill_of_supply",
    pricingPreference: input.pricingPreference || "exclusive",
    items: calculatedItems,
    totals: {
      subtotalPaise: paiseToSafeNumber(subtotalPaise),
      discountPaise: paiseToSafeNumber(discountPaise),
      itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
      invoiceDiscountPaise: paiseToSafeNumber(invoiceDiscountPaise),
      taxableValuePaise: paiseToSafeNumber(taxableValuePaise),
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      cessPaise: 0,
      totalTaxPaise: 0,
      grandTotalPaise: paiseToSafeNumber(grandTotalPaise),
      roundOffPaise: paiseToSafeNumber(roundOffPaise)
    }
  };
}

function calculateNonGst(input) {
  if (!input || typeof input !== "object") throw codeError("INVALID_INPUT", "Invoice input is required.");
  if (!Array.isArray(input.items) || input.items.length === 0) throw codeError("INVALID_ITEMS", "At least one item is required.");
  const invoiceDiscountPaise = parseInvoiceDiscount(
    input.invoiceDiscountPaise,
    input.invoiceDiscount !== undefined ? input.invoiceDiscount : input.discount
  );
  const allocated = allocateInvoiceDiscount(input.items, invoiceDiscountPaise);
  const calculatedItems = input.items.map((item, index) => calculateNonGstItem({
    ...item,
    invoiceDiscountAllocatedPaise: allocated[index]
  }));
  const subtotalPaise = safeAdd(calculatedItems.map((item) => BigInt(item.lineSubtotalPaise)), "Non-GST subtotal");
  const itemDiscountPaise = safeAdd(calculatedItems.map((item) => BigInt(item.itemDiscountPaise)), "Non-GST item discounts");
  const allocatedInvoiceDiscountPaise = safeAdd(
    calculatedItems.map((item) => BigInt(item.invoiceDiscountAllocatedPaise)),
    "Non-GST allocated discounts"
  );
  const discountPaise = safeAdd([itemDiscountPaise, allocatedInvoiceDiscountPaise], "Non-GST discount");
  const roundOffPaise = parseRoundOffPaise(input.roundOffPaise);
  let grandTotalPaise = subtotalPaise - discountPaise;
  if (roundOffPaise >= 0n) {
    grandTotalPaise = safeAdd([grandTotalPaise, roundOffPaise], "Non-GST grand total");
  } else {
    if (grandTotalPaise < -roundOffPaise) throw codeError("INVALID_ROUNDOFF", "Negative round-off exceeds grand total.");
    grandTotalPaise -= -roundOffPaise;
  }

  return {
    documentType: "non_gst_parchi",
    pricingPreference: "exclusive",
    items: calculatedItems,
    totals: {
      subtotalPaise: paiseToSafeNumber(subtotalPaise),
      discountPaise: paiseToSafeNumber(discountPaise),
      itemDiscountPaise: paiseToSafeNumber(itemDiscountPaise),
      invoiceDiscountPaise: paiseToSafeNumber(invoiceDiscountPaise),
      taxableValuePaise: null,
      cgstPaise: null,
      sgstPaise: null,
      igstPaise: null,
      cessPaise: null,
      totalTaxPaise: null,
      grandTotalPaise: paiseToSafeNumber(grandTotalPaise),
      roundOffPaise: paiseToSafeNumber(roundOffPaise)
    }
  };
}

function calculateInvoice(input) {
  if (!input || typeof input !== "object") throw codeError("INVALID_INPUT", "Invoice input is required.");
  if (input.documentType === "tax_invoice") return calculateRegularInvoice(input);
  if (input.documentType === "bill_of_supply") return calculateComposition(input);
  if (input.documentType === "non_gst_parchi") return calculateNonGst(input);
  throw codeError("INVALID_DOCUMENT_TYPE", "Document type must be tax_invoice, bill_of_supply, or non_gst_parchi.");
}

module.exports = {
  parseInvoiceDiscount,
  allocateInvoiceDiscount,
  calculateTaxExclusiveItem,
  calculateTaxInclusiveItem,
  calculateCompositionItem,
  calculateNonGstItem,
  calculateRegularInvoice,
  calculateComposition,
  calculateNonGst,
  calculateInvoice
};
