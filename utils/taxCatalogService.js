function normalizeCatalogCode(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("catalogCode is required.");
  }
  return value.trim().toUpperCase();
}

function normalizeDate(value) {
  if (!value) throw new Error("Invoice date is required.");
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error("Invoice date is invalid.");
    return new Date(value.getTime());
  }
  if (typeof value !== "string") throw new Error("Invoice date must be a date-only or ISO timestamp string.");
  const text = value.trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) throw new Error("Invoice date is invalid.");
    if (date.toISOString().slice(0, 10) !== text) throw new Error("Invoice date is ambiguous or invalid.");
    return date;
  }

  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) throw new Error("Invoice date is invalid.");
    return date;
  }

  throw new Error("Invoice date must use YYYY-MM-DD or a timezone-qualified ISO timestamp.");
}

function isWithinEffectivePeriod(entry, invoiceDate) {
  const effectiveFrom = entry.effectiveFrom instanceof Date
    ? new Date(entry.effectiveFrom.getTime())
    : new Date(entry.effectiveFrom);
  const effectiveTo = entry.effectiveTo
    ? (entry.effectiveTo instanceof Date
      ? new Date(entry.effectiveTo.getTime())
      : new Date(entry.effectiveTo))
    : null;
  if (Number.isNaN(effectiveFrom.getTime())) return false;
  if (effectiveTo && Number.isNaN(effectiveTo.getTime())) return false;
  if (invoiceDate < effectiveFrom) return false;
  if (effectiveTo && invoiceDate > effectiveTo) return false;
  return true;
}

function findOverlappingEntries(entries, candidate) {
  return (entries || []).filter((entry) => {
    if (String(entry.catalogCode || "").trim().toUpperCase() !== normalizeCatalogCode(candidate.catalogCode)) return false;
    if (entry.hsnOrSac !== String(candidate.hsnOrSac || "").trim()) return false;
    if (entry.gstClassification !== candidate.gstClassification) return false;
    const entryFrom = new Date(entry.effectiveFrom);
    const entryTo = entry.effectiveTo ? new Date(entry.effectiveTo) : null;
    const candidateFrom = new Date(candidate.effectiveFrom);
    const candidateTo = candidate.effectiveTo ? new Date(candidate.effectiveTo) : null;
    if (Number.isNaN(entryFrom.getTime()) || Number.isNaN(candidateFrom.getTime())) return false;
    if (entryTo && candidateFrom > entryTo) return false;
    if (candidateTo && entryFrom > candidateTo) return false;
    return true;
  });
}

function resolveCatalogEntry(entries, options) {
  if (!Array.isArray(entries)) throw new Error("Catalog entries must be an array.");
  const catalogCode = normalizeCatalogCode(options.catalogCode);
  const hsnOrSac = typeof options.hsnOrSac === "string" ? options.hsnOrSac.trim() : "";
  if (!hsnOrSac) throw new Error("hsnOrSac is required.");
  const invoiceDate = normalizeDate(options.invoiceDate);

  const candidates = entries.filter((entry) =>
    String(entry.catalogCode || "").trim().toUpperCase() === catalogCode &&
    (!options.catalogVersion || entry.catalogVersion === options.catalogVersion) &&
    entry.hsnOrSac === hsnOrSac &&
    entry.gstClassification === "taxable" &&
    entry.active === true &&
    entry.approvalStatus === "approved" &&
    isWithinEffectivePeriod(entry, invoiceDate)
  );

  if (candidates.length === 0) throw new Error("No approved catalog entry was resolved.");
  if (candidates.length > 1) throw new Error("Multiple catalog entries resolve for the requested code and date.");
  return candidates[0];
}

function validateCatalogCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") throw new Error("Catalog candidate is required.");
  if (!candidate.catalogCode || !candidate.catalogVersion) throw new Error("catalogCode and catalogVersion are required.");
  if (!candidate.hsnOrSac) throw new Error("hsnOrSac is required.");
  if (!/^[A-Z0-9][A-Z0-9.-]{3,7}$/i.test(String(candidate.hsnOrSac).trim())) {
    throw new Error("hsnOrSac must contain 4 to 8 letters, digits, dots, or hyphens.");
  }
  if (candidate.gstClassification !== "taxable") throw new Error("GST classification must be taxable.");
  if (!Number.isSafeInteger(candidate.gstRateBps) || candidate.gstRateBps <= 0 || candidate.gstRateBps > 100000) {
    throw new Error("gstRateBps must be a positive safe integer.");
  }
  if (!Number.isSafeInteger(candidate.cgstRateBps) ||
      !Number.isSafeInteger(candidate.sgstRateBps) ||
      !Number.isSafeInteger(candidate.igstRateBps)) {
    throw new Error("CGST, SGST, and IGST rates must be safe integers.");
  }
  const intraState = candidate.cgstRateBps + candidate.sgstRateBps === candidate.gstRateBps &&
    candidate.igstRateBps === 0;
  const interState = candidate.igstRateBps === candidate.gstRateBps &&
    candidate.cgstRateBps === 0 &&
    candidate.sgstRateBps === 0;
  if (!intraState && !interState) throw new Error("Tax components must consistently represent intra-state or inter-state rates.");

  const effectiveFrom = new Date(candidate.effectiveFrom);
  if (Number.isNaN(effectiveFrom.getTime())) throw new Error("effectiveFrom is invalid.");
  if (candidate.effectiveTo) {
    const effectiveTo = new Date(candidate.effectiveTo);
    if (Number.isNaN(effectiveTo.getTime()) || effectiveTo < effectiveFrom) {
      throw new Error("effectiveTo must be valid and not precede effectiveFrom.");
    }
  }
  if (!["pending", "approved", "rejected"].includes(candidate.approvalStatus)) {
    throw new Error("approvalStatus is invalid.");
  }
  if (candidate.active !== undefined && typeof candidate.active !== "boolean") {
    throw new Error("active must be a boolean.");
  }
  return true;
}

module.exports = {
  normalizeCatalogCode,
  normalizeDate,
  findOverlappingEntries,
  resolveCatalogEntry,
  validateCatalogCandidate,
  isWithinEffectivePeriod
};
