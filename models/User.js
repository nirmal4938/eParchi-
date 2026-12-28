const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: function () { return this.role !== "superadmin"; }, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["owner", "staff", "superadmin"], required: true },
  tokenVersion: { type: Number, default: 0 },
  resetPasswordOtpHash: { type: String, default: null, select: false },
  resetPasswordOtpExpires: { type: Date, default: null, select: false },
  resetPasswordOtpAttempts: { type: Number, default: 0, select: false }
}, { timestamps: true });

userSchema.pre("validate", function (next) {
  if (this.role === "superadmin" && this.tenantId) {
    this.invalidate("tenantId", "A super admin account cannot be associated with a business.");
  }
  next();
});

module.exports = mongoose.model("User", userSchema);
