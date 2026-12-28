const MAX_SAFE_BIGINT = 9007199254740991n;
const QUANTITY_SCALE = 1000n;

function invalidDecimal(message) {
  const error = new Error(message);
  error.code = "INVALID_DECIMAL";
  return error;
}

function toDecimalString(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw invalidDecimal("A valid finite decimal value is required.");
    return String(value);
  }
  if (typeof value === "bigint") return value.toString();
  throw invalidDecimal("A decimal string or number is required.");
}

function parseDecimal(value, maximumDecimalPlaces, fieldName, allowNegative = false) {
  const text = toDecimalString(value);
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text) &&
      !(allowNegative && /^-\d+(?:\.\d+)?$/.test(text))) {
    throw invalidDecimal(`${fieldName} must be a valid decimal value.`);
  }
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const parts = unsigned.split(".");
  const whole = parts[0];
  const fraction = parts[1] || "";
  if (fraction.length > maximumDecimalPlaces) {
    throw invalidDecimal(`${fieldName} supports at most ${maximumDecimalPlaces} decimal places.`);
  }
  if (negative && !allowNegative) {
    throw invalidDecimal(`${fieldName} cannot be negative.`);
  }
  const scaled = BigInt(whole) * (10n ** BigInt(maximumDecimalPlaces)) +
    BigInt(fraction.padEnd(maximumDecimalPlaces, "0"));
  return negative ? -scaled : scaled;
}

function roundHalfUp(numerator, denominator) {
  if (denominator <= 0n) throw invalidDecimal("Rounding denominator must be positive.");
  if (numerator >= 0n) {
    return (numerator * 2n + denominator) / (2n * denominator);
  }
  return -roundHalfUp(-numerator, denominator);
}

function assertSafeInteger(value, fieldName = "Value") {
  if (typeof value === "bigint") {
    if (value > MAX_SAFE_BIGINT || value < -MAX_SAFE_BIGINT) {
      throw invalidDecimal(`${fieldName} exceeds JavaScript safe integer range.`);
    }
  } else {
    if (!Number.isSafeInteger(value)) {
      throw invalidDecimal(`${fieldName} exceeds JavaScript safe integer range.`);
    }
  }
  return typeof value === "bigint" ? value : BigInt(value);
}

function assertNonNegativeSafeInteger(value, fieldName = "Value") {
  const bigint = assertSafeInteger(value, fieldName);
  if (bigint < 0n) throw invalidDecimal(`${fieldName} cannot be negative.`);
  return bigint;
}

function parseRupeesToPaise(value, fieldName = "Rupees") {
  const scale = parseDecimal(value, 2, fieldName);
  return assertNonNegativeSafeInteger(scale, fieldName);
}

function parseQuantityToScaledInteger(value, fieldName = "Quantity") {
  const scaled = parseDecimal(value, 3, fieldName);
  return assertNonNegativeSafeInteger(scaled, fieldName);
}

function parseQuantityToUnit(value, fieldName = "Quantity") {
  const scaled = parseQuantityToScaledInteger(value, fieldName);
  if (scaled <= 0n) throw invalidDecimal(`${fieldName} must be greater than zero.`);
  return scaled;
}

function multiplyAndRound(numerator, denominator) {
  if (denominator <= 0n) throw invalidDecimal("Multiplication denominator must be positive.");
  return roundHalfUp(numerator, denominator);
}

function safeAdd(values, fieldName = "Accumulated value") {
  let total = 0n;
  for (const value of values) {
    if (typeof value !== "bigint") throw invalidDecimal(`${fieldName} must use BigInt values.`);
    if (value < 0n) throw invalidDecimal(`${fieldName} cannot contain negative values.`);
    total += value;
  }
  return assertNonNegativeSafeInteger(total, fieldName);
}

module.exports = {
  MAX_SAFE_BIGINT,
  QUANTITY_SCALE,
  parseDecimal,
  roundHalfUp,
  assertSafeInteger,
  assertNonNegativeSafeInteger,
  parseRupeesToPaise,
  parseQuantityToScaledInteger,
  parseQuantityToUnit,
  multiplyAndRound,
  safeAdd,
  toDecimalString
};
