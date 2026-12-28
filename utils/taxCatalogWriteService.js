const crypto = require("crypto");
const mongoose = require("mongoose");
const TaxCatalog = require("../models/TaxCatalog");
const TaxCatalogReservation = require("../models/TaxCatalogReservation");
const {
  normalizeCatalogCode,
  validateCatalogCandidate,
  findOverlappingEntries
} = require("./taxCatalogService");

function reservationIdentity(candidate) {
  const normalized = [
    normalizeCatalogCode(candidate.catalogCode),
    String(candidate.hsnOrSac || "").trim(),
    candidate.gstClassification
  ].join("|");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

function isDuplicateKeyError(error) {
  return error && (error.code === 11000 || error.codeName === "DuplicateKey");
}

function sameDate(left, right) {
  const leftDate = left == null ? null : new Date(left);
  const rightDate = right == null ? null : new Date(right);
  if (leftDate === null || rightDate === null) return leftDate === rightDate;
  return Number.isNaN(leftDate.getTime()) || Number.isNaN(rightDate.getTime())
    ? false
    : leftDate.getTime() === rightDate.getTime();
}

function matchesPersistedCandidate(existing, candidate) {
  if (!existing) return false;
  return normalizeCatalogCode(existing.catalogCode) === normalizeCatalogCode(candidate.catalogCode) &&
    existing.catalogVersion === candidate.catalogVersion &&
    existing.hsnOrSac === candidate.hsnOrSac &&
    existing.gstClassification === candidate.gstClassification &&
    existing.gstRateBps === candidate.gstRateBps &&
    existing.cgstRateBps === candidate.cgstRateBps &&
    existing.sgstRateBps === candidate.sgstRateBps &&
    existing.igstRateBps === candidate.igstRateBps &&
    sameDate(existing.effectiveFrom, candidate.effectiveFrom) &&
    sameDate(existing.effectiveTo, candidate.effectiveTo) &&
    existing.approvalStatus === candidate.approvalStatus &&
    existing.active === (candidate.active === undefined ? true : candidate.active);
}

function hasTransientTransactionError(error) {
  return error &&
    (
      error.hasErrorLabel?.("TransientTransactionError") ||
      error.codeName === "TransientTransactionError" ||
      error.code === 112 ||
      error.code === 244
    );
}

async function createCatalogCandidate(candidate, options = {}) {
  validateCatalogCandidate(candidate);

  const normalizedCandidate = {
    ...candidate,
    catalogCode: normalizeCatalogCode(candidate.catalogCode),
    hsnOrSac: String(candidate.hsnOrSac).trim(),
    effectiveFrom: new Date(candidate.effectiveFrom),
    effectiveTo: candidate.effectiveTo ? new Date(candidate.effectiveTo) : null
  };

  const maxAttempts = options.maxAttempts || 3;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const session = await mongoose.startSession();
    try {
      let createdEntry = null;
      await session.withTransaction(async () => {
        const reservationKey = reservationIdentity(normalizedCandidate);

        await TaxCatalogReservation.findOneAndUpdate(
          { _id: reservationKey },
          {
            $inc: { lockVersion: 1 },
            $setOnInsert: {
              _id: reservationKey,
              catalogCode: normalizedCandidate.catalogCode,
              hsnOrSac: normalizedCandidate.hsnOrSac,
              gstClassification: normalizedCandidate.gstClassification
            }
          },
          {
            upsert: true,
            new: true,
            session,
            setDefaultsOnInsert: true,
            runValidators: true
          }
        );

        const existing = await TaxCatalog.find({
          catalogCode: normalizedCandidate.catalogCode,
          hsnOrSac: normalizedCandidate.hsnOrSac,
          gstClassification: normalizedCandidate.gstClassification
        }).session(session).lean();

        const duplicate = existing.find((entry) =>
          entry.catalogVersion === normalizedCandidate.catalogVersion
        );
        if (duplicate) {
          throw new Error("A catalog entry with this catalogCode and catalogVersion already exists.");
        }

        const conflicts = findOverlappingEntries(existing, normalizedCandidate);
        if (conflicts.length) {
          throw new Error("A conflicting tax catalog effective period already exists.");
        }

        const entry = new TaxCatalog(normalizedCandidate);
        entry.$locals.reservationWriteAuthorized = true;
        await entry.validate();
        await entry.save({ session });
        createdEntry = entry;
      });

      return createdEntry;
    } catch (error) {
      lastError = error;
      if (error.hasErrorLabel?.("UnknownTransactionCommitResult")) {
        const existing = await TaxCatalog.findOne({
          catalogCode: normalizedCandidate.catalogCode,
          catalogVersion: normalizedCandidate.catalogVersion
        }).lean();
        if (matchesPersistedCandidate(existing, normalizedCandidate)) {
          return existing;
        }
        throw error;
      }
      if (isDuplicateKeyError(error)) {
        throw new Error("A catalog entry or reservation with this unique identity already exists.");
      }
      if (hasTransientTransactionError(error) && attempt < maxAttempts) continue;
      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw lastError || new Error("Catalog transaction failed.");
}

module.exports = {
  reservationIdentity,
  hasTransientTransactionError,
  isDuplicateKeyError,
  matchesPersistedCandidate,
  createCatalogCandidate
};
