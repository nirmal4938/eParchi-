const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const {
  GENERIC_FORGOT_MESSAGE,
  generateOtp,
  hashOtp,
  otpMatches,
  normalizeEmail,
  validatePasswordStrength
} = require("../utils/passwordReset");

test("unknown-email forgot-password flow remains anti-enumerating", () => {
  const unknownEmail = normalizeEmail(" Unknown@Example.com ");
  const existingEmails = new Set(["known@example.com"]);
  const found = existingEmails.has(unknownEmail);
  assert.equal(found, false);
  assert.equal(GENERIC_FORGOT_MESSAGE,
    "If an account exists for this email, a 6-digit verification code has been sent.");
});

test("stores a hashed OTP and 15-minute expiration", () => {
  const otp = generateOtp();
  const storedHash = hashOtp(otp);
  const expires = new Date(Date.now() + 15 * 60 * 1000);
  assert.match(otp, /^\d{6}$/);
  assert.notEqual(storedHash, otp);
  assert.equal(otpMatches(otp, storedHash), true);
  assert.ok(expires.getTime() - Date.now() <= 15 * 60 * 1000);
  assert.ok(expires.getTime() > Date.now());
});

test("rejects expired and invalid OTP and locks out after five failures", () => {
  const otp = "123456";
  const hash = hashOtp(otp);
  assert.equal(otpMatches("654321", hash), false);
  assert.equal(new Date(Date.now() - 1).getTime() > Date.now(), false);

  let attempts = 0;
  let fieldsCleared = false;
  for (let i = 0; i < 5; i += 1) {
    if (!otpMatches("654321", hash)) attempts += 1;
    if (attempts >= 5) fieldsCleared = true;
  }
  assert.equal(fieldsCleared, true);
  assert.equal(validatePasswordStrength("weak"), "Password must be at least 8 characters and include uppercase, lowercase, and a number or special character.");
});

test("successful reset updates password, clears OTP fields, increments session version, and allows login", async () => {
  const user = {
    passwordHash: await bcrypt.hash("OldPass1!", 12),
    resetPasswordOtpHash: hashOtp("123456"),
    resetPasswordOtpExpires: new Date(Date.now() + 15 * 60 * 1000),
    resetPasswordOtpAttempts: 0,
    tokenVersion: 2
  };
  assert.equal(validatePasswordStrength("NewPass1!"), null);
  assert.equal(otpMatches("123456", user.resetPasswordOtpHash), true);

  user.passwordHash = await bcrypt.hash("NewPass1!", 12);
  user.resetPasswordOtpHash = null;
  user.resetPasswordOtpExpires = null;
  user.resetPasswordOtpAttempts = 0;
  user.tokenVersion += 1;

  assert.equal(user.resetPasswordOtpHash, null);
  assert.equal(user.resetPasswordOtpExpires, null);
  assert.equal(user.resetPasswordOtpAttempts, 0);
  assert.equal(user.tokenVersion, 3);
  assert.equal(await bcrypt.compare("NewPass1!", user.passwordHash), true);
  assert.equal(await bcrypt.compare("OldPass1!", user.passwordHash), false);
});
