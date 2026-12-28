const jwt = require("jsonwebtoken");
const User = require("../models/User");

async function authenticate(req, res, next) {
  const authorization = req.get("authorization") || "";
  const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const token = req.cookies.eparchi_session || bearer;
  if (!token) return res.status(401).json({ error: "Authentication required." });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: "Your session is no longer valid. Please sign in again." });
    }
    if (payload.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({ error: "Your session is no longer valid. Please sign in again." });
    }
    if (user.role === "superadmin") {
      if (payload.role !== "superadmin" || payload.tenantId !== null) {
        return res.status(401).json({ error: "Your session is no longer valid. Please sign in again." });
      }
      req.user = user;
      req.tenantId = null;
      return next();
    }
    if (payload.role !== user.role || !user.tenantId ||
      String(user.tenantId) !== payload.tenantId) {
      return res.status(401).json({ error: "Your session is no longer valid. Please sign in again." });
    }
    req.user = user;
    req.tenantId = user.tenantId;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") {
      return res.status(401).json({ error: "Your session is invalid or expired. Please sign in again." });
    }
    next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to perform this action." });
    }
    next();
  };
}

function requireTenantUser(req, res, next) {
  if (!req.user || req.user.role === "superadmin" || !req.tenantId) {
    return res.status(403).json({ error: "This action is available only to business users." });
  }
  next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== "superadmin" || req.tenantId) {
    return res.status(403).json({ error: "Super Admin access is required." });
  }
  next();
}

module.exports = { authenticate, requireRole, requireTenantUser, requireSuperAdmin };
