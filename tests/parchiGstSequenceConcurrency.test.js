require("dotenv").config();

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const parchiRouter = require("../routes/parchis");

const testUri = process.env.GST_TEST_MONGODB_URI;
if (!testUri) {
  throw new Error("GST_TEST_MONGODB_URI is required for isolated Parchi GST tests.");
}
if (testUri === process.env.MONGODB_URI) {
  throw new Error("GST_TEST_MONGODB_URI must differ from MONGODB_URI.");
}
const uriMatch = testUri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
if (!uriMatch || uriMatch[1] !== "eparchi_gst_test") {
  throw new Error("GST_TEST_MONGODB_URI must target the eparchi_gst_test database.");
}

const runPrefix = `GST-C3-${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
const allocate = parchiRouter.allocateSharedGstSequence;

async function createTenant(resetMode = "yearly", nextSequence = 1) {
  return Tenant.create({
    businessName: `${runPrefix}-BUSINESS`,
    businessType: "shop",
    phone: "9876543210",
    gst: {
      registrationType: "regular",
      gstin: "27ABCDE1234F1Z5",
      legalName: "Test Legal Name",
      tradeName: "Test Trade",
      registeredAddress: {
        line1: "Test Address",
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
        sequenceReset: resetMode,
        sequencePeriod: null
      },
      pricingPreference: "exclusive",
      defaultPlaceOfSupply: {
        stateName: "Maharashtra",
        stateCode: "27"
      }
    }
  });
}

async function allocateInTransaction(tenantId, documentType, invoiceDate) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const tenant = await Tenant.findById(tenantId).session(session);
      result = await allocate({
        tenant,
        tenantId,
        documentType,
        invoiceDate,
        session
      });
    });
    return result;
  } finally {
    await session.endSession();
  }
}

test.before(async () => {
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 15000 });
  if (mongoose.connection.name !== "eparchi_gst_test") {
    throw new Error("Connected to an unexpected database.");
  }
});

test.after(async () => {
  await Tenant.deleteMany({ businessName: new RegExp(`^${runPrefix}`) });
  await mongoose.disconnect();
});

test("regular and composition invoices share a yearly sequence", async () => {
  const tenant = await createTenant("yearly", 1);
  const regular = await allocateInTransaction(tenant._id, "tax_invoice", new Date("2026-12-15T00:00:00Z"));
  const composition = await allocateInTransaction(tenant._id, "bill_of_supply", new Date("2026-12-16T00:00:00Z"));
  assert.equal(regular.invoiceNumber, "UV-R/2026-27/0001");
  assert.equal(composition.invoiceNumber, "UV-C/2026-27/0002");
});

test("monthly sequence resets when the month changes", async () => {
  const tenant = await createTenant("monthly", 1);
  const december = await allocateInTransaction(tenant._id, "tax_invoice", new Date("2026-12-15T00:00:00Z"));
  const january = await allocateInTransaction(tenant._id, "bill_of_supply", new Date("2027-01-15T00:00:00Z"));
  assert.equal(december.invoiceNumber, "UV-R/2026-27/12/0001");
  assert.equal(january.invoiceNumber, "UV-C/2026-27/01/0001");
});

test("never mode preserves the shared sequence across financial years", async () => {
  const tenant = await createTenant("never", 125);
  const regular = await allocateInTransaction(tenant._id, "tax_invoice", new Date("2026-12-15T00:00:00Z"));
  const composition = await allocateInTransaction(tenant._id, "bill_of_supply", new Date("2027-05-15T00:00:00Z"));
  assert.equal(regular.invoiceNumber, "UV-R/2026-27/0125");
  assert.equal(composition.invoiceNumber, "UV-C/2027-28/0126");
});

test("yearly rollover resets concurrent allocation to one", async () => {
  const tenant = await createTenant("yearly", 99);
  const first = await allocateInTransaction(tenant._id, "tax_invoice", new Date("2027-03-31T18:29:59Z"));
  const second = await allocateInTransaction(tenant._id, "bill_of_supply", new Date("2027-03-31T18:30:00Z"));
  assert.equal(first.invoiceNumber, "UV-R/2026-27/0099");
  assert.equal(second.invoiceNumber, "UV-C/2027-28/0001");
});

test("concurrent regular and composition writes allocate distinct numbers", async () => {
  const tenant = await createTenant("yearly", 1);
  const results = await Promise.all([
    allocateInTransaction(tenant._id, "tax_invoice", new Date("2026-12-15T00:00:00Z")),
    allocateInTransaction(tenant._id, "bill_of_supply", new Date("2026-12-15T00:00:00Z"))
  ]);
  assert.equal(new Set(results.map((result) => result.invoiceNumber)).size, 2);
  assert(results.every((result) => /\/000[12]$/.test(result.invoiceNumber)));
});

test("transaction rollback restores the shared sequence", async () => {
  const tenant = await createTenant("yearly", 1);
  const session = await mongoose.startSession();
  try {
    await assert.rejects(
      session.withTransaction(async () => {
        const loaded = await Tenant.findById(tenant._id).session(session);
        await allocate({
          tenant: loaded,
          tenantId: tenant._id,
          documentType: "tax_invoice",
          invoiceDate: new Date("2026-12-15T00:00:00Z"),
          session
        });
        throw new Error("intentional rollback");
      })
    );
  } finally {
    await session.endSession();
  }
  const unchanged = await Tenant.findById(tenant._id).lean();
  assert.equal(unchanged.gst.invoiceSeries.nextSequence, 1);
});
