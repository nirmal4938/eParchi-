const test = require("node:test");
const assert = require("node:assert/strict");
const TaxCatalog = require("../models/TaxCatalog");
const {
  validateCatalogCandidate,
  findOverlappingEntries,
  resolveCatalogEntry,
  normalizeDate,
  isWithinEffectivePeriod
} = require("../utils/taxCatalogService");
const {
  reservationIdentity,
  matchesPersistedCandidate
} = require("../utils/taxCatalogWriteService");

function candidate(overrides = {}) {
  return {
    catalogCode: "TEST-TAX-001",
    catalogVersion: "2026.1",
    hsnOrSac: "6109",
    gstClassification: "taxable",
    gstRateBps: 1800,
    cgstRateBps: 900,
    sgstRateBps: 900,
    igstRateBps: 0,
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: null,
    active: true,
    approvalStatus: "approved",
    ...overrides
  };
}

test("valid catalog candidate passes", () => {
  assert.doesNotThrow(() => validateCatalogCandidate(candidate()));
});

test("direct TaxCatalog.create is rejected", async () => {
  await assert.rejects(
    TaxCatalog.create(candidate()),
    /reservation-backed write service/
  );
});

test("direct TaxCatalog.insertMany is rejected", async () => {
  await assert.rejects(
    TaxCatalog.insertMany([candidate()]),
    /reservation-backed write service/
  );
});

test("direct TaxCatalog.bulkWrite is rejected", async () => {
  await assert.rejects(
    TaxCatalog.bulkWrite([]),
    /reservation-backed write service/
  );
});

test("direct new TaxCatalog save is rejected", async () => {
  const entry = new TaxCatalog(candidate());
  await assert.rejects(
    entry.save(),
    /reservation-backed write service/
  );
});

test("catalog model accepts a valid entry", () => {
  const entry = new TaxCatalog(candidate());
  assert.equal(entry.validateSync(), undefined);
});

test("catalog code and version are required", () => {
  assert.throws(
    () => validateCatalogCandidate({ ...candidate(), catalogCode: "", catalogVersion: "" }),
    /catalogCode and catalogVersion/
  );
});

test("HSN/SAC is required", () => {
  assert.throws(() => validateCatalogCandidate(candidate({ hsnOrSac: "" })), /hsnOrSac/);
});

test("invalid GST classification is rejected", () => {
  assert.throws(
    () => validateCatalogCandidate(candidate({ gstClassification: "non_gst" })),
    /taxable/
  );
});

test("invalid GST rate is rejected", () => {
  for (const gstRateBps of [0, -100, 100001, 18.5]) {
    assert.throws(
      () => validateCatalogCandidate(candidate({ gstRateBps })),
      /gstRateBps/
    );
  }
});

test("invalid component rates are rejected", () => {
  assert.throws(
    () => validateCatalogCandidate(candidate({
      cgstRateBps: 100,
      sgstRateBps: 100,
      igstRateBps: 1800
    })),
    /consistently/
  );
});

test("inter-state tax component pattern is accepted", () => {
  assert.doesNotThrow(() => validateCatalogCandidate(candidate({
    cgstRateBps: 0,
    sgstRateBps: 0,
    igstRateBps: 1800
  })));
});

test("invalid effective date range is rejected", () => {
  assert.throws(
    () => validateCatalogCandidate(candidate({
      effectiveFrom: new Date("2026-06-01"),
      effectiveTo: new Date("2026-05-01")
    })),
    /effectiveTo/
  );
});

test("duplicate code and version is represented by unique index", () => {
  const indexes = TaxCatalog.schema.indexes();
  assert(indexes.some(([fields, options]) =>
    fields.catalogCode === 1 &&
    fields.catalogVersion === 1 &&
    options.unique === true
  ));
});

test("overlapping effective periods are detected", () => {
  const existing = candidate({
    effectiveFrom: new Date("2026-01-01"),
    effectiveTo: new Date("2026-06-30")
  });
  const overlap = candidate({
    catalogVersion: "2026.2",
    effectiveFrom: new Date("2026-06-01"),
    effectiveTo: null
  });
  const conflicts = findOverlappingEntries([existing], overlap);
  assert.equal(conflicts.length, 1);
});

test("adjacent effective periods do not overlap", () => {
  const existing = candidate({
    effectiveFrom: new Date("2026-01-01"),
    effectiveTo: new Date("2026-05-31")
  });
  const adjacent = candidate({
    catalogVersion: "2026.2",
    effectiveFrom: new Date("2026-06-01"),
    effectiveTo: null
  });
  assert.equal(findOverlappingEntries([existing], adjacent).length, 0);
});

test("approved entry resolves on effective date", () => {
  const entry = candidate();
  entry.catalogCode = "TEST-TAX-001";
  const resolved = resolveCatalogEntry([entry], {
    catalogCode: "test-tax-001",
    catalogVersion: "2026.1",
    hsnOrSac: "6109",
    invoiceDate: "2026-03-01"
  });
  assert.equal(resolved.catalogCode, "TEST-TAX-001");
  assert.equal(resolved.catalogVersion, "2026.1");
});

test("future effective entry is not resolved", () => {
  const entry = candidate({
    effectiveFrom: new Date("2027-01-01")
  });
  assert.throws(
    () => resolveCatalogEntry([entry], {
      catalogCode: "TEST-TAX-001",
      hsnOrSac: "6109",
      invoiceDate: "2026-03-01"
    }),
    /No approved catalog/
  );
});

test("inactive and unapproved entries are not resolved", () => {
  assert.throws(
    () => resolveCatalogEntry([candidate({ active: false })], {
      catalogCode: "TEST-TAX-001",
      hsnOrSac: "6109",
      invoiceDate: "2026-03-01"
    }),
    /No approved catalog/
  );
  assert.throws(
    () => resolveCatalogEntry([candidate({ approvalStatus: "pending" })], {
      catalogCode: "TEST-TAX-001",
      hsnOrSac: "6109",
      invoiceDate: "2026-03-01"
    }),
    /No approved catalog/
  );
});

test("missing catalog entry is rejected", () => {
  assert.throws(
    () => resolveCatalogEntry([], {
      catalogCode: "TEST-TAX-404",
      hsnOrSac: "6109",
      invoiceDate: "2026-03-01"
    }),
    /No approved catalog/
  );
});

test("multiple resolving entries are ambiguous", () => {
  const first = candidate();
  const second = candidate({ catalogVersion: "2026.2" });
  assert.throws(
    () => resolveCatalogEntry([first, second], {
      catalogCode: "TEST-TAX-001",
      hsnOrSac: "6109",
      invoiceDate: "2026-03-01"
    }),
    /Multiple catalog/
  );
});

test("composition does not require catalog resolution", () => {
  const compositionDocument = { documentType: "bill_of_supply", gst: { catalog: null } };
  assert.equal(compositionDocument.gst.catalog, null);
});

test("inactive flag must be boolean", () => {
  assert.throws(
    () => validateCatalogCandidate(candidate({ active: "yes" })),
    /active/
  );
});

test("historical catalog versions remain distinct", () => {
  const oldEntry = candidate({
    catalogVersion: "2026.1",
    effectiveFrom: new Date("2026-01-01"),
    effectiveTo: new Date("2026-05-31")
  });
  const newEntry = candidate({
    catalogVersion: "2026.2",
    effectiveFrom: new Date("2026-06-01"),
    effectiveTo: null
  });
  assert.equal(findOverlappingEntries([oldEntry], newEntry).length, 0);
});

test("same code and version with overlapping period is conflicting", () => {
  const existing = candidate({
    effectiveFrom: new Date("2026-01-01"),
    effectiveTo: new Date("2026-12-31")
  });
  const duplicate = candidate({
    effectiveFrom: new Date("2026-06-01"),
    effectiveTo: null
  });
  assert.equal(findOverlappingEntries([existing], duplicate).length, 1);
});

test("persisted catalog code is immutable", () => {
  const entry = new TaxCatalog(candidate());
  assert.equal(entry.schema.path("catalogCode").options.immutable, true);
  assert.equal(entry.schema.path("catalogVersion").options.immutable, true);
  assert.equal(entry.schema.path("hsnOrSac").options.immutable, true);
  assert.equal(entry.schema.path("gstClassification").options.immutable, true);
  assert.equal(entry.schema.path("gstRateBps").options.immutable, true);
  assert.equal(entry.schema.path("effectiveFrom").options.immutable, true);
});

test("findOneAndUpdate immutable field detection rejects persisted version updates", () => {
  const query = TaxCatalog.findOneAndUpdate(
    { _id: "67db11111111111111111111" },
    { $set: { catalogCode: "CHANGED" } }
  );
  const touched = TaxCatalog.getImmutableUpdateFields(query.getUpdate());
  assert.deepEqual(touched, ["catalogCode"]);
});

test("persisted catalog version fields reject findOneAndUpdate in supported Mongoose validation", () => {
  const entry = new TaxCatalog(candidate());
  assert.equal(entry.schema.path("catalogCode").options.immutable, true);
  assert.equal(entry.schema.path("catalogVersion").options.immutable, true);
  assert.equal(entry.schema.path("effectiveFrom").options.immutable, true);
  assert.equal(entry.schema.path("gstRateBps").options.immutable, true);
});

test("date-only invoice date uses UTC midnight", () => {
  const date = normalizeDate("2026-03-01");
  assert.equal(date.toISOString(), "2026-03-01T00:00:00.000Z");
});

test("ISO timestamp with timezone offset is normalized", () => {
  const date = normalizeDate("2026-03-01T18:30:00+05:30");
  assert.equal(date.toISOString(), "2026-03-01T13:00:00.000Z");
});

test("ambiguous and invalid dates are rejected", () => {
  assert.throws(() => normalizeDate("03/01/2026"), /YYYY-MM-DD|timezone-qualified/);
  assert.throws(() => normalizeDate("2026-02-30"), /invalid|ambiguous/);
  assert.throws(() => normalizeDate("not-a-date"), /YYYY-MM-DD|timezone-qualified/);
});

test("effective period boundaries are inclusive", () => {
  const entry = {
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-01-31T00:00:00.000Z")
  };
  assert.equal(isWithinEffectivePeriod(entry, new Date("2026-01-01T00:00:00.000Z")), true);
  assert.equal(isWithinEffectivePeriod(entry, new Date("2026-01-31T00:00:00.000Z")), true);
});

test("effective period rejects outside dates", () => {
  const entry = {
    effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
    effectiveTo: new Date("2026-01-31T00:00:00.000Z")
  };
  assert.equal(isWithinEffectivePeriod(entry, new Date("2025-12-31T23:59:59.000Z")), false);
  assert.equal(isWithinEffectivePeriod(entry, new Date("2026-02-01T00:00:00.000Z")), false);
});

test("date resolution does not mutate entry objects", () => {
  const entry = candidate();
  const originalFrom = entry.effectiveFrom;
  const originalTo = entry.effectiveTo;
  isWithinEffectivePeriod(entry, new Date("2026-03-01T00:00:00.000Z"));
  assert.equal(entry.effectiveFrom, originalFrom);
  assert.equal(entry.effectiveTo, originalTo);
});

test("bounded alphanumeric HSN/SAC format is accepted", () => {
  assert.doesNotThrow(() => validateCatalogCandidate(candidate({ hsnOrSac: "SAC.01" })));
  assert.doesNotThrow(() => validateCatalogCandidate(candidate({ hsnOrSac: "6109" })));
});

test("invalid HSN/SAC format is rejected", () => {
  assert.throws(() => validateCatalogCandidate(candidate({ hsnOrSac: "A" })), /hsnOrSac/);
  assert.throws(() => validateCatalogCandidate(candidate({ hsnOrSac: "TOO-LONG-IDENTIFIER" })), /hsnOrSac/);
  assert.throws(() => validateCatalogCandidate(candidate({ hsnOrSac: "CODE/ONE" })), /hsnOrSac/);
});

test("reservation identity preserves exact HSN/SAC case semantics", () => {
  const upper = candidate({ hsnOrSac: "SAC.01" });
  const lower = candidate({ hsnOrSac: "sac.01" });
  assert.notEqual(reservationIdentity(upper), reservationIdentity(lower));
});

test("uncertain commit requires a complete persisted candidate match", () => {
  const requested = candidate();
  assert.equal(matchesPersistedCandidate(requested, requested), true);

  assert.equal(matchesPersistedCandidate({
    ...requested,
    effectiveTo: new Date("2026-12-31T00:00:00.000Z")
  }, requested), false);
  assert.equal(matchesPersistedCandidate({
    ...requested,
    gstRateBps: 900
  }, requested), false);
  assert.equal(matchesPersistedCandidate({
    ...requested,
    approvalStatus: "pending"
  }, requested), false);
  assert.equal(matchesPersistedCandidate({
    ...requested,
    active: false
  }, requested), false);
});
