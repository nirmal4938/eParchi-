require("dotenv").config();

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const User = require("../models/User");
const InventoryItem = require("../models/InventoryItem");
const Parchi = require("../models/Parchi");
const TaxCatalogReservation = require("../models/TaxCatalogReservation");
const TaxCatalog = require("../models/TaxCatalog");
const parchiRouter = require("../routes/parchis");
const { createCatalogCandidate } = require("../utils/taxCatalogWriteService");

const testUri = process.env.GST_TEST_MONGODB_URI;
if (!testUri) {
  throw new Error("GST_TEST_MONGODB_URI is required for isolated Parchi route tests.");
}
if (testUri === process.env.MONGODB_URI) {
  throw new Error("GST_TEST_MONGODB_URI must differ from MONGODB_URI.");
}
const uriMatch = testUri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
if (!uriMatch || uriMatch[1] !== "eparchi_gst_test") {
  throw new Error("GST_TEST_MONGODB_URI must target the eparchi_gst_test database.");
}

const runPrefix = `C31-${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
const created = {
  tenantIds: [],
  userIds: [],
  inventoryIds: [],
  parchiIds: [],
  catalogCodes: []
};

let server;
let baseUrl;
let originalJwtSecret;

function makeToken(user) {
  return jwt.sign(
    { sub: String(user._id), tenantId: String(user.tenantId), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

async function postParchi(token, body) {
  const response = await fetch(`${baseUrl}/api/parchis`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  let data = {};
  if (text) data = JSON.parse(text);
  return { status: response.status, data };
}

async function createTenantAndUser(options) {
  const tenant = await Tenant.create({
    businessName: `${runPrefix}-${options.name}`,
    businessType: "shop",
    phone: "9876543210",
    address: "Test Address",
    gst: options.gst
  });
  created.tenantIds.push(tenant._id);

  const user = await User.create({
    tenantId: tenant._id,
    name: `${runPrefix}-${options.name}-owner`,
    email: `${runPrefix}-${options.name}-${crypto.randomUUID()}@example.test`.toLowerCase(),
    passwordHash: await crypto.randomBytes(32).toString("hex"),
    role: "owner"
  });
  created.userIds.push(user._id);
  return { tenant, user, token: makeToken(user) };
}

function regularGst(sequenceReset = "yearly", nextSequence = 1) {
  return {
    registrationType: "regular",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Route Test Legal Name",
    tradeName: "Route Test Trade",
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
    invoiceSeries: {
      regularPrefix: "UV-R",
      compositionPrefix: "UV-C",
      financialYear: "2026-27",
      nextSequence,
      sequenceReset,
      sequencePeriod: null
    },
    pricingPreference: "exclusive",
    defaultPlaceOfSupply: {
      stateName: "Maharashtra",
      stateCode: "27"
    },
    compositionDeclaration: ""
  };
}

function compositionGst(nextSequence = 1) {
  return {
    registrationType: "composition",
    gstin: "27ABCDE1234F1Z5",
    legalName: "Route Test Legal Name",
    tradeName: "Route Test Trade",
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
    invoiceSeries: {
      regularPrefix: "UV-R",
      compositionPrefix: "UV-C",
      financialYear: "2026-27",
      nextSequence,
      sequenceReset: "yearly",
      sequencePeriod: null
    },
    pricingPreference: "exclusive",
    defaultPlaceOfSupply: {
      stateName: "Maharashtra",
      stateCode: "27"
    },
    compositionDeclaration: "Composition taxable person - not eligible for input tax credit"
  };
}

async function createInventory(tenantId, overrides = {}) {
  const item = await InventoryItem.create({
    tenantId,
    name: overrides.name || `${runPrefix}-Inventory`,
    skuOrCode: overrides.skuOrCode || `${runPrefix}-${crypto.randomUUID()}`,
    category: "Test",
    stockQty: overrides.stockQty === undefined ? 10 : overrides.stockQty,
    unitPrice: overrides.unitPrice === undefined ? 100 : overrides.unitPrice,
    trackStock: overrides.trackStock === undefined ? true : overrides.trackStock,
    taxCatalogCode: overrides.taxCatalogCode || "",
    hsnOrSac: overrides.hsnOrSac || "",
    extraMeta: {}
  });
  created.inventoryIds.push(item._id);
  return item;
}

async function addCatalog(code, hsnOrSac = "6109") {
  created.catalogCodes.push(code);
  return createCatalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.1",
    hsnOrSac,
    gstClassification: "taxable",
    gstRateBps: 1800,
    cgstRateBps: 900,
    sgstRateBps: 900,
    igstRateBps: 0,
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: null,
    active: true,
    approvalStatus: "approved"
  });
}

test.before(async () => {
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 15000 });
  if (mongoose.connection.name !== "eparchi_gst_test") {
    throw new Error("Connected to an unexpected database.");
  }

  originalJwtSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = `C31-test-secret-${crypto.randomUUID()}`;

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/parchis", parchiRouter);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(500).json({ error: "An unexpected server error occurred." });
  });

  server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));

  await Parchi.deleteMany({ _id: { $in: created.parchiIds } });
  await InventoryItem.deleteMany({ _id: { $in: created.inventoryIds } });
  await User.deleteMany({ _id: { $in: created.userIds } });
  await Tenant.deleteMany({ _id: { $in: created.tenantIds } });

  if (created.catalogCodes.length) {
    await TaxCatalog.deleteMany({ catalogCode: { $in: created.catalogCodes } });
    await TaxCatalogReservation.deleteMany({ catalogCode: { $in: created.catalogCodes } });
  }

  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  await mongoose.disconnect();
});

test("POST route creates regular GST invoice, deducts stock and saves snapshot", async () => {
  const { tenant, token } = await createTenantAndUser({ name: "REGULAR", gst: regularGst("yearly", 1) });
  const catalogCode = `${runPrefix}-REGULAR`;
  await addCatalog(catalogCode);
  const item = await createInventory(tenant._id, {
    name: "Regular GST Product",
    stockQty: 5,
    unitPrice: 100,
    taxCatalogCode: catalogCode,
    hsnOrSac: "6109"
  });

  const response = await postParchi(token, {
    clientName: "Regular Buyer",
    clientPhone: "9876543210",
    clientExtra: [],
    items: [{ inventoryItemId: String(item._id), quantity: 1, itemDiscount: 0 }],
    discount: 0,
    paymentMode: "UPI / QR",
    gst: {
      roundOffPaise: 0,
      placeOfSupply: { stateName: "Maharashtra", stateCode: "27" },
      customer: {
        name: "Regular Buyer",
        phone: "9876543210",
        gstin: "27PQRST5678G1Z2",
        address: {
          line1: "45 Customer Road",
          line2: "",
          city: "Pune",
          district: "Pune",
          stateName: "Maharashtra",
          stateCode: "27",
          postalCode: "411001",
          country: "IN"
        }
      }
    }
  });

  assert.equal(response.status, 201);
  assert.equal(response.data.parchi.gst.documentType, "tax_invoice");
  assert.equal(response.data.parchi.gst.tenantRegistrationType, "regular");
  assert.equal(response.data.parchi.gst.invoice.invoiceNumber, response.data.parchi.parchiNumber);
  assert.match(response.data.parchi.parchiNumber, /^UV-R\/2026-27\/0001$/);
  assert.equal(response.data.parchi.gst.totals.subtotalPaise, 10000);
  assert.equal(response.data.parchi.gst.totals.cgstPaise, 900);
  assert.equal(response.data.parchi.gst.totals.sgstPaise, 900);
  assert.equal(response.data.parchi.gst.totals.igstPaise, 0);
  assert.equal(response.data.parchi.gst.totals.grandTotalPaise, 11800);

  created.parchiIds.push(response.data.parchi._id);
  const saved = await Parchi.findById(response.data.parchi._id).lean();
  assert(saved);
  assert.equal(saved.gst.invoice.invoiceNumber, saved.parchiNumber);
  const updatedItem = await InventoryItem.findById(item._id).lean();
  assert.equal(updatedItem.stockQty, 4);

  const detail = await fetch(`${baseUrl}/api/parchis/${response.data.parchi._id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(detail.status, 200);
});

test("POST route creates composition bill, bypasses catalog and shares sequence", async () => {
  const { tenant, token } = await createTenantAndUser({ name: "COMPOSITION", gst: compositionGst(1) });
  const item = await createInventory(tenant._id, {
    name: "Composition Product",
    stockQty: 5,
    unitPrice: 200
  });

  const response = await postParchi(token, {
    clientName: "Composition Buyer",
    clientPhone: "9876543210",
    clientExtra: [],
    items: [{ inventoryItemId: String(item._id), quantity: 1, itemDiscount: 0 }],
    discount: 0,
    paymentMode: "Cash",
    gst: {
      roundOffPaise: 0,
      customer: { name: "Composition Buyer", phone: "9876543210", gstin: null, address: {} }
    }
  });

  assert.equal(response.status, 201);
  assert.equal(response.data.parchi.gst.documentType, "bill_of_supply");
  assert.equal(response.data.parchi.gst.catalog, null);
  assert.equal(response.data.parchi.gst.totals.cgstPaise, 0);
  assert.equal(response.data.parchi.gst.totals.sgstPaise, 0);
  assert.equal(response.data.parchi.gst.totals.igstPaise, 0);
  assert.equal(response.data.parchi.gst.totals.totalTaxPaise, 0);
  assert.equal(response.data.parchi.gst.items[0].gstClassification, "composition");
  assert.match(response.data.parchi.parchiNumber, /^UV-C\/2026-27\/0001$/);

  created.parchiIds.push(response.data.parchi._id);
  const updatedItem = await InventoryItem.findById(item._id).lean();
  assert.equal(updatedItem.stockQty, 4);
});

test("POST route preserves legacy non-GST manual Parchi behavior", async () => {
  const { tenant, token } = await createTenantAndUser({
    name: "NON-GST",
    gst: {
      registrationType: "not_configured",
      gstin: null,
      legalName: "",
      tradeName: "",
      registeredAddress: null,
      invoiceSeries: null,
      pricingPreference: "exclusive",
      defaultPlaceOfSupply: null,
      compositionDeclaration: ""
    }
  });
  assert(tenant);

  const response = await postParchi(token, {
    clientName: "Legacy Customer",
    clientPhone: "9876543210",
    clientExtra: [],
    items: [{ name: "Manual legacy item", quantity: 2, unitPrice: 500 }],
    discount: 100,
    paymentMode: "Cash"
  });

  assert.equal(response.status, 201);
  assert.match(response.data.parchi.parchiNumber, /^EP-\d{4}-[A-F0-9]{16}$/);
  assert.equal(response.data.parchi.subtotal, 1000);
  assert.equal(response.data.parchi.discount, 100);
  assert.equal(response.data.parchi.grandTotal, 900);
  assert.equal(response.data.parchi.gst.documentType, "non_gst_parchi");
  assert.equal(response.data.parchi.gst.items.length, 0);
  assert.equal(response.data.parchi.gst.totals.taxableValuePaise, null);

  created.parchiIds.push(response.data.parchi._id);
  const savedTenant = await Tenant.findById(tenant._id).lean();
  assert.equal(savedTenant.gst.invoiceSeries, null);
});

test("unavailable catalog rejects creation and leaves stock and sequence unchanged", async () => {
  const { tenant, token } = await createTenantAndUser({ name: "MISSING-CATALOG", gst: regularGst("yearly", 7) });
  const item = await createInventory(tenant._id, {
    name: "Missing Catalog Product",
    stockQty: 5,
    unitPrice: 100,
    taxCatalogCode: `${runPrefix}-NO-CATALOG`,
    hsnOrSac: "6109"
  });

  const beforeTenant = await Tenant.findById(tenant._id).lean();
  const beforeSequence = beforeTenant.gst.invoiceSeries.nextSequence;
  const beforeParchiCount = await Parchi.countDocuments({ tenantId: tenant._id });

  const response = await postParchi(token, {
    clientName: "Missing Catalog Buyer",
    items: [{ inventoryItemId: String(item._id), quantity: 1, itemDiscount: 0 }],
    discount: 0,
    paymentMode: "Cash",
    gst: {
      placeOfSupply: { stateName: "Maharashtra", stateCode: "27" }
    }
  });

  assert.equal(response.status, 400);
  assert.equal(await Parchi.countDocuments({ tenantId: tenant._id }), beforeParchiCount);
  const afterTenant = await Tenant.findById(tenant._id).lean();
  assert.equal(afterTenant.gst.invoiceSeries.nextSequence, beforeSequence);
  const afterItem = await InventoryItem.findById(item._id).lean();
  assert.equal(afterItem.stockQty, 5);
});

test("another tenant inventory cannot be used", async () => {
  const owner = await createTenantAndUser({ name: "OWNER-A", gst: regularGst("yearly", 1) });
  const foreign = await createTenantAndUser({ name: "OWNER-B", gst: regularGst("yearly", 1) });
  const foreignItem = await createInventory(foreign.tenant._id, {
    name: "Foreign Item",
    stockQty: 5,
    unitPrice: 100
  });

  const beforeStock = foreignItem.stockQty;
  const beforeParchiCount = await Parchi.countDocuments({ tenantId: owner.tenant._id });
  const response = await postParchi(owner.token, {
    clientName: "Isolation Buyer",
    items: [{ inventoryItemId: String(foreignItem._id), quantity: 1 }],
    discount: 0,
    paymentMode: "Cash",
    gst: { placeOfSupply: { stateName: "Maharashtra", stateCode: "27" } }
  });

  assert.equal(response.status, 404);
  assert.equal(await Parchi.countDocuments({ tenantId: owner.tenant._id }), beforeParchiCount);
  const afterStock = await InventoryItem.findById(foreignItem._id).lean();
  assert.equal(afterStock.stockQty, beforeStock);
});

test("Parchi save failure rolls back stock and sequence", async () => {
  const { tenant, token } = await createTenantAndUser({ name: "SAVE-ROLLBACK", gst: regularGst("yearly", 12) });
  const catalogCode = `${runPrefix}-ROLLBACK`;
  await addCatalog(catalogCode);
  const item = await createInventory(tenant._id, {
    name: "Save Rollback Product",
    stockQty: 5,
    unitPrice: 100,
    taxCatalogCode: catalogCode,
    hsnOrSac: "6109"
  });

  const beforeTenant = await Tenant.findById(tenant._id).lean();
  const beforeSequence = beforeTenant.gst.invoiceSeries.nextSequence;
  const beforeParchiCount = await Parchi.countDocuments({ tenantId: tenant._id });

  const response = await postParchi(token, {
    clientName: "Rollback Buyer",
    items: [{ inventoryItemId: String(item._id), quantity: 1 }],
    discount: 0,
    paymentMode: "X".repeat(61),
    gst: { placeOfSupply: { stateName: "Maharashtra", stateCode: "27" } }
  });

  assert.equal(response.status, 400);
  assert.equal(await Parchi.countDocuments({ tenantId: tenant._id }), beforeParchiCount);
  const afterTenant = await Tenant.findById(tenant._id).lean();
  assert.equal(afterTenant.gst.invoiceSeries.nextSequence, beforeSequence);
  const afterItem = await InventoryItem.findById(item._id).lean();
  assert.equal(afterItem.stockQty, 5);
});
