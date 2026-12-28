const rateLimit = require("express-rate-limit");
const { ipKeyGenerator } = require("express-rate-limit");

const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.email || "").trim().toLowerCase()}`,
  message: { error: "Too many password reset requests. Please try again later." }
});

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many reset attempts. Please wait before trying again." }
});

module.exports = { forgotPasswordLimiter, resetPasswordLimiter };
