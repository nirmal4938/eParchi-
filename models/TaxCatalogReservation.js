const mongoose = require("mongoose");

const taxCatalogReservationSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    catalogCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    hsnOrSac: { type: String, required: true, trim: true, maxlength: 8 },
    gstClassification: {
      type: String,
      enum: ["taxable"],
      required: true
    },
    lockVersion: { type: Number, required: true, default: 1, min: 1 }
  },
  { timestamps: true }
);

taxCatalogReservationSchema.index(
  { catalogCode: 1, hsnOrSac: 1, gstClassification: 1 },
  { unique: true, name: "unique_tax_catalog_reservation_identity" }
);

module.exports = mongoose.model("TaxCatalogReservation", taxCatalogReservationSchema);
