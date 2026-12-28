require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const mongoose = require("mongoose");

const authRoutes = require("./routes/auth");
const tenantRoutes = require("./routes/tenant");
const inventoryRoutes = require("./routes/inventory");
const parchiRoutes = require("./routes/parchis");
const dashboardRoutes = require("./routes/dashboard");
const whatsappRoutes = require("./routes/whatsapp");
const superAdminRoutes = require("./routes/superadmin");

const cors = require("cors");
const app = express();
const port = Number(process.env.PORT) || 3000;

// CORS configuration for eParchi web development
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (e.g. native apps, Postman).
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

if (!process.env.MONGODB_URI)
  throw new Error("MONGODB_URI must be set in the environment.");
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET must be set to a random value of at least 32 characters.",
  );
}

app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "script-src": ["'self'", "https://cdnjs.cloudflare.com"],
        "img-src": ["'self'", "data:", "https:"],
        "style-src": ["'self'", "'unsafe-inline'"],
      },
    },
  }),
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    database:
      mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});
app.get("/api/app-version", (req, res) => {
  res.set("Cache-Control", "no-store");
  const latestVersion = process.env.APP_LATEST_VERSION;
  const minimumSupportedVersion = process.env.APP_MINIMUM_SUPPORTED_VERSION;
  const downloadUrl = process.env.APP_DOWNLOAD_URL || null;
  const forceUpdate = process.env.APP_FORCE_UPDATE || "false";
  const releaseNotes = process.env.APP_RELEASE_NOTES || "";
  const validVersion = (value) =>
    typeof value === "string" &&
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      value,
    );

  if (
    !validVersion(latestVersion) ||
    !validVersion(minimumSupportedVersion) ||
    !["true", "false"].includes(forceUpdate) ||
    (downloadUrl && !/^https:\/\/\S+$/i.test(downloadUrl)) ||
    releaseNotes.length > 1000
  ) {
    return res
      .status(503)
      .json({ error: "App version information is unavailable." });
  }

  res.json({
    latestVersion,
    minimumSupportedVersion,
    downloadUrl,
    forceUpdate: forceUpdate === "true",
    releaseNotes,
  });
});
app.use("/api/auth", authRoutes);
app.use("/api/tenant", tenantRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/parchis", parchiRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/superadmin", superAdminRoutes);
app.use("/api", (req, res) =>
  res.status(404).json({ error: "API endpoint not found." }),
);
app.use(
  express.static(path.join(__dirname, "public"), { extensions: ["html"] }),
);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") {
    return res.status(413).json({
      error:
        "Request is too large. Reduce the size of the uploaded image assets.",
    });
  }
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
  console.error(error);
  res.status(500).json({ error: "An unexpected server error occurred." });
});

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    app.listen(port, () =>
      console.log(`eParchi server listening on port ${port}`),
    );
  })
  .catch((error) => {
    console.error("Could not connect to MongoDB:", error.message);
    process.exitCode = 1;
  });
