require("dotenv").config();
const mongoose = require("mongoose");

async function main() {
  const uri = process.env.GST_TEST_MONGODB_URI;

  if (!uri) throw new Error("Test URI missing.");

  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);

  if (!match || match[1] !== "eparchi_gst_test") {
    throw new Error("Refusing connection: unexpected database.");
  }

  if (uri === process.env.MONGODB_URI) {
    throw new Error("Test URI matches production URI.");
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
  });

  if (mongoose.connection.name !== "eparchi_gst_test") {
    throw new Error("Unexpected database connection.");
  }

  console.log("Connected successfully.");
  console.log("Database:", mongoose.connection.name);
  console.log("Ready state:", mongoose.connection.readyState);
}

main()
  .catch((error) => {
    console.error("Connection test failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
