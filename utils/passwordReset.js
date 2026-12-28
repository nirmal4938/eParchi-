const crypto = require("crypto");

const GENERIC_FORGOT_MESSAGE =
  "If an account exists for this email, a 6-digit verification code has been sent.";

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(otp) {
  return crypto.createHash("sha256").update(String(otp)).digest("hex");
}

function otpMatches(otp, storedHash) {
  if (!/^\d{6}$/.test(String(otp)) || typeof storedHash !== "string") return false;
  const incoming = Buffer.from(hashOtp(otp), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return incoming.length === stored.length && crypto.timingSafeEqual(incoming, stored);
}

function validatePasswordStrength(password) {
  if (typeof password !== "string" ||
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[\d\W]/.test(password)) {
    return "Password must be at least 8 characters and include uppercase, lowercase, and a number or special character.";
  }
  return null;
}

module.exports = {
  GENERIC_FORGOT_MESSAGE,
  normalizeEmail,
  generateOtp,
  hashOtp,
  otpMatches,
  validatePasswordStrength
};
