require("dotenv").config();
const mongoose = require("mongoose");
const crypto = require("crypto");

async function main() {
  const uri = process.env.GST_TEST_MONGODB_URI;

  if (!uri) throw new Error("GST_TEST_MONGODB_URI is missing.");

  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);

  if (!match || match[1] !== "eparchi_gst_test") {
    throw new Error("Refusing to run: unexpected database.");
  }

  if (uri === process.env.MONGODB_URI) {
    throw new Error("Refusing to run: test URI matches production URI.");
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });

  if (mongoose.connection.name !== "eparchi_gst_test") {
    throw new Error("Connected to an unexpected database.");
  }

  const collection = mongoose.connection.db.collection("test_setup");
  const probeId = crypto.randomUUID();
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    await collection.insertOne(
      { probeId, purpose: "transaction-rollback-test" },
      { session },
    );

    await session.abortTransaction();

    const count = await collection.countDocuments({ probeId });

    if (count !== 0) {
      throw new Error(
        "Rollback verification failed: test record still exists.",
      );
    }

    console.log("Transaction support: PASS");
    console.log("Rollback verification: PASS");
    console.log("Database:", mongoose.connection.name);
  } finally {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    await session.endSession();
  }
}

main()
  .catch((error) => {
    console.error("Transaction test failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
