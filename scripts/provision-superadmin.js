require("dotenv").config();

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");

async function provision() {
  const email = String(process.env.SUPERADMIN_EMAIL || "").trim().toLowerCase();
  const name = String(process.env.SUPERADMIN_NAME || "").trim();
  const password = process.env.SUPERADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("SUPERADMIN_EMAIL must be a valid email address.");
  }
  if (!name || name.length > 100) {
    throw new Error("SUPERADMIN_NAME is required and must be 100 characters or fewer.");
  }
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be set.");
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new Error("SUPERADMIN_PASSWORD must be between 12 and 128 characters.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const existing = await User.findOne({ email }).select("_id role");
  if (existing) {
    throw new Error("Provisioning stopped: an account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name,
    email,
    passwordHash,
    role: "superadmin",
    tenantId: undefined
  });
  console.log("Super Admin account provisioned successfully.");
}

provision()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
