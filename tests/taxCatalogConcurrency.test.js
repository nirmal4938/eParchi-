require("dotenv").config();

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const mongoose = require("mongoose");
const TaxCatalog = require("../models/TaxCatalog");
const TaxCatalogReservation = require("../models/TaxCatalogReservation");
const {
  createCatalogCandidate,
  reservationIdentity
} = require("../utils/taxCatalogWriteService");

const testUri = process.env.GST_TEST_MONGODB_URI;
if (!testUri) {
  throw new Error("GST_TEST_MONGODB_URI is required for isolated TaxCatalog concurrency tests.");
}
if (testUri === process.env.MONGODB_URI) {
  throw new Error("GST_TEST_MONGODB_URI must differ from MONGODB_URI.");
}
const uriMatch = testUri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
if (!uriMatch || uriMatch[1] !== "eparchi_gst_test") {
  throw new Error("GST_TEST_MONGODB_URI must target the eparchi_gst_test database.");
}

const runPrefix = `C24-${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;

function testCatalogCode(suffix) {
  const code = `${runPrefix}-${suffix}`;
  assert(code.length <= 40, `Test catalogCode exceeds 40 characters: ${code}`);
  return code;
}

async function cleanupRunRecords() {
  const runCodePattern = new RegExp(`^${runPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  await TaxCatalog.deleteMany({ catalogCode: runCodePattern });
  await TaxCatalogReservation.deleteMany({ catalogCode: runCodePattern });
}

function catalogCandidate(overrides = {}) {
  return {
    catalogCode: testCatalogCode("CONCURRENT"),
    catalogVersion: "2026.1",
    hsnOrSac: "6109",
    gstClassification: "taxable",
    gstRateBps: 1800,
    cgstRateBps: 900,
    sgstRateBps: 900,
    igstRateBps: 0,
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-06-30T23:59:59.999Z"),
    active: true,
    approvalStatus: "approved",
    ...overrides
  };
}

test.before(async () => {
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 15000 });
  if (mongoose.connection.name !== "eparchi_gst_test") {
    throw new Error("Connected to an unexpected database.");
  }
});

test.after(async () => {
  await cleanupRunRecords();
  await mongoose.disconnect();
});

test("normal catalog insert succeeds", async () => {
  const code = testCatalogCode("NORMAL");
  const entry = await createCatalogCandidate(catalogCandidate({ catalogCode: code }));
  assert.equal(entry.catalogCode, code);
  assert.equal(await TaxCatalog.countDocuments({ catalogCode: code }), 1);
});

test("non-overlapping effective periods succeed", async () => {
  const code = testCatalogCode("NONOVERLAP");
  const first = await createCatalogCandidate(catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.1",
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-05-31T23:59:59.999Z")
  }));
  const second = await createCatalogCandidate(catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.2",
    effectiveFrom: new Date("2026-06-01T00:00:00.000Z"),
    effectiveTo: null
  }));
  assert(first);
  assert(second);
});

test("overlapping effective period is rejected", async () => {
  const code = testCatalogCode("OVERLAP");
  await createCatalogCandidate(catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.1",
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-06-30T23:59:59.999Z")
  }));
  await assert.rejects(
    createCatalogCandidate(catalogCandidate({
      catalogCode: code,
      catalogVersion: "2026.2",
      effectiveFrom: new Date("2026-06-01T00:00:00.000Z"),
      effectiveTo: null
    })),
    /overlap|conflict/
  );
});

test("concurrent overlapping writes accept exactly one record", async () => {
  const code = testCatalogCode("CONCURRENT-OVERLAP");
  const a = catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.A",
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-12-31T23:59:59.999Z")
  });
  const b = catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.B",
    effectiveFrom: new Date("2026-06-01T00:00:00.000Z"),
    effectiveTo: null
  });
  const results = await Promise.allSettled([
    createCatalogCandidate(a),
    createCatalogCandidate(b)
  ]);
  const fulfilled = results.filter((result) => result.status === "fulfilled");
  const rejected = results.filter((result) => result.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(
    await TaxCatalog.countDocuments({ catalogCode: code }),
    1
  );
  assert.equal(
    await TaxCatalogReservation.countDocuments({ catalogCode: code }),
    1
  );
});

test("concurrent writes contend on an existing reservation and accept exactly one record", async () => {
  const code = testCatalogCode("EXISTING-RESERVATION");
  await createCatalogCandidate(catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.A",
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-05-31T23:59:59.999Z")
  }));

  const overlappingA = catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.B",
    effectiveFrom: new Date("2026-06-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-10-31T23:59:59.999Z")
  });
  const overlappingB = catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.C",
    effectiveFrom: new Date("2026-08-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-12-31T23:59:59.999Z")
  });

  const results = await Promise.allSettled([
    createCatalogCandidate(overlappingA),
    createCatalogCandidate(overlappingB)
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(await TaxCatalog.countDocuments({ catalogCode: code }), 2);
});

test("different reservation identities write independently", async () => {
  const codeA = testCatalogCode("DIFFERENT-A");
  const codeB = testCatalogCode("DIFFERENT-B");
  const a = catalogCandidate({
    catalogCode: codeA,
    catalogVersion: "2026.1",
    hsnOrSac: "6109"
  });
  const b = catalogCandidate({
    catalogCode: codeB,
    catalogVersion: "2026.1",
    hsnOrSac: "6110"
  });
  const results = await Promise.allSettled([
    createCatalogCandidate(a),
    createCatalogCandidate(b)
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 2);
});

test("overlap transaction failure leaves no partial new record or reservation", async () => {
  const code = testCatalogCode("ROLLBACK");
  await createCatalogCandidate(catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.1"
  }));
  const catalogCountBefore = await TaxCatalog.countDocuments({ catalogCode: code });
  const reservationCountBefore = await TaxCatalogReservation.countDocuments({ catalogCode: code });
  await assert.rejects(
    createCatalogCandidate(catalogCandidate({
      catalogCode: code,
      catalogVersion: "2026.2",
      effectiveFrom: new Date("2026-02-01T00:00:00.000Z")
    })),
    /overlap|conflict/
  );
  assert.equal(
    await TaxCatalog.countDocuments({ catalogCode: code }),
    catalogCountBefore
  );
  assert.equal(
    await TaxCatalogReservation.countDocuments({ catalogCode: code }),
    reservationCountBefore
  );
});

test("duplicate catalog version is rejected", async () => {
  const code = testCatalogCode("DUPLICATE");
  await createCatalogCandidate(catalogCandidate({
    catalogCode: code,
    catalogVersion: "2026.1"
  }));
  await assert.rejects(
    createCatalogCandidate(catalogCandidate({
      catalogCode: code,
      catalogVersion: "2026.1",
      effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
      effectiveTo: null
    })),
    /catalogVersion|already exists/
  );
});
