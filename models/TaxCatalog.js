const mongoose = require("mongoose");

function validateSafeBasisPoints(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000;
}

function overlap(left, right) {
  const leftStart = new Date(left.effectiveFrom).getTime();
  const leftEnd = left.effectiveTo ? new Date(left.effectiveTo).getTime() : null;
  const rightStart = new Date(right.effectiveFrom).getTime();
  const rightEnd = right.effectiveTo ? new Date(right.effectiveTo).getTime() : null;
  if (Number.isNaN(leftStart) || Number.isNaN(rightStart)) return false;
  if (leftEnd !== null && rightStart > leftEnd) return false;
  if (rightEnd !== null && leftStart > rightEnd) return false;
  return true;
}

const taxCatalogSchema = new mongoose.Schema(
  {
    catalogCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
      immutable: true
    },
    catalogVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      immutable: true
    },
    hsnOrSac: {
      type: String,
      required: true,
      trim: true,
      match: /^[A-Z0-9][A-Z0-9.-]{3,7}$/i,
      immutable: true
    },
    gstClassification: {
      type: String,
      enum: ["taxable"],
      required: true,
      immutable: true
    },
    gstRateBps: {
      type: Number,
      required: true,
      validate: [
        (value) => validateSafeBasisPoints(value) && value > 0,
        "gstRateBps must be a positive safe integer basis-point rate"
      ],
      immutable: true,
      immutable: true
    },
    cgstRateBps: {
      type: Number,
      required: true,
      validate: validateSafeBasisPoints,
      default: 0,
      immutable: true,
      immutable: true
    },
    sgstRateBps: {
      type: Number,
      required: true,
      validate: validateSafeBasisPoints,
      default: 0,
      immutable: true,
      immutable: true
    },
    igstRateBps: {
      type: Number,
      required: true,
      validate: validateSafeBasisPoints,
      default: 0,
      immutable: true,
      immutable: true
    },
    effectiveFrom: {
      type: Date,
      required: true,
      immutable: true
    },
    effectiveTo: {
      type: Date,
      default: null,
      immutable: true
    },
    active: {
      type: Boolean,
      required: true,
      default: true
    },
    approvalStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      required: true,
      default: "pending"
    }
  },
  { timestamps: true }
);

taxCatalogSchema.index(
  { catalogCode: 1, catalogVersion: 1 },
  { unique: true, name: "unique_tax_catalog_code_version" }
);

taxCatalogSchema.index(
  { catalogCode: 1, hsnOrSac: 1, effectiveFrom: 1, effectiveTo: 1 },
  { name: "tax_catalog_effective_lookup" }
);

taxCatalogSchema.pre("validate", function validateCatalog(next) {
  if (!Number.isSafeInteger(this.gstRateBps) ||
      this.gstRateBps <= 0 ||
      this.gstRateBps > 100000) {
    return next(new Error("gstRateBps must be a positive safe integer basis-point rate."));
  }

  if (!Number.isSafeInteger(this.cgstRateBps) ||
      !Number.isSafeInteger(this.sgstRateBps) ||
      !Number.isSafeInteger(this.igstRateBps)) {
    return next(new Error("CGST, SGST, and IGST rates must be safe integers."));
  }

  const intraState = this.cgstRateBps + this.sgstRateBps === this.gstRateBps &&
    this.igstRateBps === 0;
  const interState = this.igstRateBps === this.gstRateBps &&
    this.cgstRateBps === 0 &&
    this.sgstRateBps === 0;
  if (!intraState && !interState) {
    return next(new Error("Tax components must be consistently split or set to IGST."));
  }

  if (Number.isNaN(this.effectiveFrom.getTime())) {
    return next(new Error("effectiveFrom must be a valid date."));
  }
  if (this.effectiveTo) {
    if (Number.isNaN(this.effectiveTo.getTime())) {
      return next(new Error("effectiveTo must be a valid date."));
    }
    if (this.effectiveTo < this.effectiveFrom) {
      return next(new Error("effectiveTo must not precede effectiveFrom."));
    }
  }

  next();
});

taxCatalogSchema.pre("validate", function validateNoHistoricalMutation(next) {
  if (!this.isNew) {
    const immutableFields = [
      "catalogCode",
      "catalogVersion",
      "hsnOrSac",
      "gstClassification",
      "gstRateBps",
      "cgstRateBps",
      "sgstRateBps",
      "igstRateBps",
      "effectiveFrom",
      "effectiveTo"
    ];
    const changed = immutableFields.find((field) => this.isModified(field));
    if (changed) {
      return next(new Error(`Persisted TaxCatalog field ${changed} is immutable.`));
    }
  }
  next();
});

taxCatalogSchema.pre("save", function rejectUnprotectedCreation(next) {
  if (this.isNew && this.$locals?.reservationWriteAuthorized !== true) {
    return next(new Error("New TaxCatalog records must be created through the reservation-backed write service."));
  }
  next();
});

taxCatalogSchema.statics.findConflictingEntry = function (candidate, entries) {
  const candidateId = candidate._id ? String(candidate._id) : null;
  return (entries || []).find((entry) => {
    if (candidateId && entry._id && String(entry._id) === candidateId) return false;
    if (entry.catalogCode !== candidate.catalogCode) return false;
    if (entry.hsnOrSac !== candidate.hsnOrSac) return false;
    if (entry.gstClassification !== candidate.gstClassification) return false;
    return overlap(entry, candidate);
  }) || null;
};

const immutableCatalogFields = [
  "catalogCode",
  "catalogVersion",
  "hsnOrSac",
  "gstClassification",
  "gstRateBps",
  "cgstRateBps",
  "sgstRateBps",
  "igstRateBps",
  "effectiveFrom",
  "effectiveTo"
];

taxCatalogSchema.statics.getImmutableUpdateFields = function (update) {
  if (!update || typeof update !== "object") return [];
  const touched = [];
  for (const key of Object.keys(update)) {
    if (!key.startsWith("$")) {
      if (immutableCatalogFields.includes(key)) touched.push(key);
      continue;
    }
    if (["$set", "$unset", "$rename"].includes(key)) {
      const operators = update[key] || {};
      for (const field of Object.keys(operators)) {
        if (immutableCatalogFields.includes(field)) touched.push(field);
        if (key === "$rename" &&
            immutableCatalogFields.includes(operators[field])) touched.push(operators[field]);
      }
    }
  }
  return [...new Set(touched)];
};

const immutableUpdateFields = [
  "catalogCode",
  "catalogVersion",
  "hsnOrSac",
  "gstClassification",
  "gstRateBps",
  "cgstRateBps",
  "sgstRateBps",
  "igstRateBps",
  "effectiveFrom",
  "effectiveTo"
];

function rejectImmutableUpdates(next, update) {
  if (!update || typeof update !== "object") return next();
  const touched = [];
  for (const key of Object.keys(update)) {
    if (!key.startsWith("$")) {
      if (immutableUpdateFields.includes(key)) touched.push(key);
      continue;
    }
    if (key === "$set" || key === "$setOnInsert" || key === "$unset" || key === "$rename") {
      const operators = update[key] || {};
      if (key === "$unset") {
        Object.keys(operators).forEach((field) => {
          if (immutableUpdateFields.includes(field)) touched.push(field);
        });
      } else if (key === "$rename") {
        Object.keys(operators).forEach((field) => {
          if (immutableUpdateFields.includes(field) || immutableUpdateFields.includes(operators[field])) touched.push(field);
        });
      } else {
        Object.keys(operators).forEach((field) => {
          if (immutableUpdateFields.includes(field)) touched.push(field);
        });
      }
    }
  }
  if (touched.length) {
    return next(new Error(`Persisted TaxCatalog fields are immutable: ${touched.join(", ")}.`));
  }
  next();
}

["findOneAndUpdate", "updateOne", "updateMany", "findByIdAndUpdate", "replaceOne", "findOneAndReplace"].forEach((hookName) => {
  taxCatalogSchema.pre(hookName, function rejectImmutableUpdate(next) {
    if (hookName === "findOneAndUpdate" ||
        hookName === "updateOne" ||
        hookName === "updateMany" ||
        hookName === "findByIdAndUpdate" ||
        hookName === "replaceOne" ||
        hookName === "findOneAndReplace") {
      if (this.getOptions().upsert === true) {
        return next(new Error("TaxCatalog upserts must be created through the reservation-backed write service."));
      }
    }
    rejectImmutableUpdates(next, this.getUpdate());
  });
});

const TaxCatalog = mongoose.model("TaxCatalog", taxCatalogSchema);

TaxCatalog.create = function rejectDirectCreate() {
  return Promise.reject(new Error("TaxCatalog records must be created through the reservation-backed write service."));
};

TaxCatalog.insertMany = function rejectDirectInsertMany() {
  return Promise.reject(new Error("TaxCatalog records must be created through the reservation-backed write service."));
};

TaxCatalog.bulkWrite = function rejectDirectBulkWrite() {
  return Promise.reject(new Error("TaxCatalog records must be created through the reservation-backed write service."));
};

module.exports = TaxCatalog;
