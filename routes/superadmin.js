const express = require("express");
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const User = require("../models/User");
const Parchi = require("../models/Parchi");
const InventoryItem = require("../models/InventoryItem");
const { authenticate, requireSuperAdmin } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireSuperAdmin);

const MAX_SKIP = 1000000;

function pagination(req, res) {
  const rawPage = req.query.page;
  const rawLimit = req.query.limit;
  if (rawPage !== undefined && !/^[1-9]\d*$/.test(String(rawPage))) {
    res.status(400).json({ error: "Page must be a positive integer." });
    return null;
  }
  if (rawLimit !== undefined && !/^[1-9]\d*$/.test(String(rawLimit))) {
    res.status(400).json({ error: "Limit must be a positive integer." });
    return null;
  }
  const page = rawPage === undefined ? 1 : Number.parseInt(rawPage, 10);
  const limit = rawLimit === undefined ? 20 : Number.parseInt(rawLimit, 10);
  if (page > 10000) {
    res.status(400).json({ error: "Page exceeds the maximum allowed value." });
    return null;
  }
  if (limit > 100) {
    res.status(400).json({ error: "Limit cannot exceed 100." });
    return null;
  }
  const skip = (page - 1) * limit;
  if (skip > MAX_SKIP) {
    res.status(400).json({ error: "Requested page would exceed the maximum result offset." });
    return null;
  }
  return { page, limit, skip };
}

function dateRange(req) {
  const allowed = ["today", "7d", "30d", "90d", "year"];
  const istOffsetMs = 330 * 60 * 1000;
  const preset = String(req.query.range || "");
  if (!allowed.includes(preset) && preset) return null;
  const now = new Date();
  const istNow = new Date(now.getTime() + istOffsetMs);

  function istBoundary(year, monthIndex, day) {
    return new Date(Date.UTC(year, monthIndex, day) - istOffsetMs);
  }

  if (req.query.start || req.query.end) {
    if (!req.query.start || !req.query.end) return null;
    const startText = String(req.query.start);
    const endText = String(req.query.end);
    const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
    const startMatch = datePattern.exec(startText);
    const endMatch = datePattern.exec(endText);
    if (!startMatch || !endMatch) return null;

    const startYear = Number(startMatch[1]);
    const startMonth = Number(startMatch[2]);
    const startDay = Number(startMatch[3]);
    const endYear = Number(endMatch[1]);
    const endMonth = Number(endMatch[2]);
    const endDay = Number(endMatch[3]);
    const startCheck = new Date(Date.UTC(startYear, startMonth - 1, startDay));
    const endCheck = new Date(Date.UTC(endYear, endMonth - 1, endDay));
    if (
      startCheck.getUTCFullYear() !== startYear ||
      startCheck.getUTCMonth() + 1 !== startMonth ||
      startCheck.getUTCDate() !== startDay ||
      endCheck.getUTCFullYear() !== endYear ||
      endCheck.getUTCMonth() + 1 !== endMonth ||
      endCheck.getUTCDate() !== endDay
    ) return null;

    const start = istBoundary(startYear, startMonth - 1, startDay);
    const end = new Date(istBoundary(endYear, endMonth - 1, endDay).getTime() + 86400000 - 1);
    if (start > end) return null;
    return { start, end };
  }
  if (!preset) return { start: null, end: null };
  if (preset === "today") {
    const start = istBoundary(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    return { start, end: now };
  }
  if (preset === "7d") {
    const today = istBoundary(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    return { start: new Date(today.getTime() - 6 * 86400000), end: now };
  }
  if (preset === "30d") {
    const today = istBoundary(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    return { start: new Date(today.getTime() - 29 * 86400000), end: now };
  }
  if (preset === "90d") {
    const today = istBoundary(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    return { start: new Date(today.getTime() - 89 * 86400000), end: now };
  }
  return {
    start: istBoundary(istNow.getUTCFullYear(), 0, 1),
    end: now
  };
}

function validObjectId(value) {
  return mongoose.isValidObjectId(String(value || ""));
}

router.get("/auth/me", (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      tenantId: null
    }
  });
});

router.post("/auth/logout", (req, res) => {
  res.clearCookie("eparchi_session", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  res.status(204).end();
});

router.get("/dashboard/overview", async (req, res, next) => {
  try {
    const now = new Date();
    const istOffsetMs = 330 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffsetMs);
    const startToday = new Date(Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      istNow.getUTCDate()
    ) - istOffsetMs);
    const startMonth = new Date(Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      1
    ) - istOffsetMs);

    const [
      totalBusinesses,
      totalUsers,
      roleCounts,
      parchiStats,
      totalInventory,
      businessesToday,
      businessesMonth,
      usersToday,
      usersMonth,
      businessTypes
    ] = await Promise.all([
      Tenant.countDocuments(),
      User.countDocuments(),
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      Parchi.aggregate([
        { $group: { _id: null, count: { $sum: 1 }, totalValue: { $sum: "$grandTotal" }, averageValue: { $avg: "$grandTotal" } } }
      ]),
      InventoryItem.countDocuments(),
      Tenant.countDocuments({ createdAt: { $gte: startToday } }),
      Tenant.countDocuments({ createdAt: { $gte: startMonth } }),
      User.countDocuments({ createdAt: { $gte: startToday } }),
      User.countDocuments({ createdAt: { $gte: startMonth } }),
      Tenant.aggregate([{ $group: { _id: "$businessType", count: { $sum: 1 } } }])
    ]);

    const roles = Object.fromEntries(roleCounts.map((item) => [item._id, item.count]));
    const statistics = parchiStats[0] || { count: 0, totalValue: 0, averageValue: 0 };
    res.json({
      metrics: {
        totalBusinesses,
        activeBusinesses: null,
        totalUsers,
        totalOwners: roles.owner || 0,
        totalStaff: roles.staff || 0,
        totalSuperAdmins: roles.superadmin || 0,
        totalParchis: statistics.count,
        totalInventoryItems: totalInventory,
        recordedTransactionValue: statistics.totalValue,
        averageParchiValue: statistics.averageValue,
        newBusinessesToday: businessesToday,
        newBusinessesMonth: businessesMonth,
        newUsersToday: usersToday,
        newUsersMonth: usersMonth
      },
      activeBusinessesLimitations:
        "Active status and login activity are not tracked. activeBusinesses is unavailable.",
      revenueLimitations:
        "Recorded transaction value is business activity, not eParchi platform revenue.",
      businessTypes: businessTypes.map((item) => ({ businessType: item._id, count: item.count }))
    });
  } catch (error) {
    next(error);
  }
});

router.get("/dashboard/analytics", async (req, res, next) => {
  const range = dateRange(req);
  if (range === null) return res.status(400).json({ error: "Provide a valid preset or start/end date range." });
  try {
    const match = range.start ? { createdAt: { $gte: range.start, $lte: range.end } } : {};
    const [businessTrends, parchiTrends, transactionTrends, userTrends, tenantDistribution, roles, topParchi, topValue, inventoryBusinesses] =
      await Promise.all([
        Tenant.aggregate([{ $match: match }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
        Parchi.aggregate([{ $match: match }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
        Parchi.aggregate([{ $match: match }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, value: { $sum: "$grandTotal" }, averageValue: { $avg: "$grandTotal" } } }, { $sort: { _id: 1 } }]),
        User.aggregate([{ $match: match }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
        Tenant.aggregate([{ $group: { _id: "$businessType", count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
        User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
        Parchi.aggregate([{ $match: match }, { $group: { _id: "$tenantId", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }]),
        Parchi.aggregate([{ $match: match }, { $group: { _id: "$tenantId", value: { $sum: "$grandTotal" } } }, { $sort: { value: -1 } }, { $limit: 10 }]),
        InventoryItem.distinct("tenantId")
      ]);
    res.json({
      range: range || null,
      businessRegistrationTrends: businessTrends,
      parchiGenerationTrends: parchiTrends,
      recordedTransactionValueTrends: transactionTrends,
      newUserTrends: userTrends,
      tenantDistribution,
      roleDistribution: roles,
      topBusinessesByParchiVolume: topParchi,
      topBusinessesByTransactionValue: topValue,
      inventoryUsingTenantCount: inventoryBusinesses.length,
      tenantActivityTrend:
        "Unavailable: reliable tenant login or activity tracking is not implemented."
    });
  } catch (error) {
    next(error);
  }
});

router.get("/tenants", async (req, res, next) => {
  try {
    const paginationInfo = pagination(req, res);
    if (!paginationInfo) return;
    const { page, limit, skip } = paginationInfo;
    const search = String(req.query.search || "").trim();
    const type = String(req.query.businessType || "");
    const filter = {};
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ businessName: regex }, { phone: regex }, { regNumber: regex }, { address: regex }];
    }
    if (["shop", "clinic", "coaching"].includes(type)) filter.businessType = type;
    const sortDate = String(req.query.sort || "desc").toLowerCase() === "asc" ? 1 : -1;

    const [tenants, total] = await Promise.all([
      Tenant.aggregate([
        { $match: filter },
        { $sort: { createdAt: sortDate, _id: sortDate } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "users",
            let: { tenantId: "$_id" },
            pipeline: [
              { $match: { $expr: { $and: [{ $eq: ["$tenantId", "$$tenantId"] }, { $ne: ["$role", "superadmin"] }] } } },
              { $project: { name: 1, email: 1, role: 1 } }
            ],
            as: "users"
          }
        },
        {
          $lookup: {
            from: "parchis",
            localField: "_id",
            foreignField: "tenantId",
            pipeline: [{ $group: { _id: null, parchiCount: { $sum: 1 }, transactionValue: { $sum: "$grandTotal" } } }],
            as: "parchiStats"
          }
        },
        {
          $lookup: {
            from: "inventoryitems",
            localField: "_id",
            foreignField: "tenantId",
            pipeline: [{ $count: "count" }],
            as: "inventoryStats"
          }
        },
        {
          $project: {
            users: 1,
            businessName: 1,
            businessType: 1,
            phone: 1,
            regNumber: 1,
            address: 1,
            createdAt: 1,
            parchiCount: { $ifNull: [{ $arrayElemAt: ["$parchiStats.parchiCount", 0] }, 0] },
            transactionValue: { $ifNull: [{ $arrayElemAt: ["$parchiStats.transactionValue", 0] }, 0] },
            inventoryItemCount: { $ifNull: [{ $arrayElemAt: ["$inventoryStats.count", 0] }, 0] }
          }
        }
      ]),
      Tenant.countDocuments(filter)
    ]);
    res.json({ tenants, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
});

router.get("/tenants/:id", async (req, res, next) => {
  if (!validObjectId(req.params.id)) return res.status(400).json({ error: "Invalid business ID." });
  try {
    const tenantId = new mongoose.Types.ObjectId(req.params.id);
    const [tenant, users, parchiStats, inventoryStats, recentParchis] = await Promise.all([
      Tenant.findById(tenantId).lean(),
      User.find({ tenantId }).select("name email role createdAt").sort({ createdAt: 1 }).lean(),
      Parchi.aggregate([
        { $match: { tenantId } },
        { $group: { _id: null, count: { $sum: 1 }, transactionValue: { $sum: "$grandTotal" }, averageValue: { $avg: "$grandTotal" } } }
      ]),
      InventoryItem.aggregate([
        { $match: { tenantId } },
        { $group: { _id: null, count: { $sum: 1 }, zeroStock: { $sum: { $cond: [{ $and: [{ $eq: ["$trackStock", true] }, { $lte: ["$stockQty", 0] }] }, 1, 0] } } } }
      ]),
      Parchi.find({ tenantId }).select("parchiNumber clientName grandTotal paymentMode createdAt").sort({ createdAt: -1 }).limit(10).lean()
    ]);
    if (!tenant) return res.status(404).json({ error: "Business not found." });
    res.json({
      tenant,
      users,
      parchiStats: parchiStats[0] || { count: 0, transactionValue: 0, averageValue: 0 },
      inventoryStats: inventoryStats[0] || { count: 0, zeroStock: 0 },
      recentParchis
    });
  } catch (error) {
    next(error);
  }
});

router.get("/tenants/:id/users", async (req, res, next) => {
  if (!validObjectId(req.params.id)) return res.status(400).json({ error: "Invalid business ID." });
  try {
    const users = await User.find({ tenantId: req.params.id, role: { $ne: "superadmin" } })
      .select("name email role createdAt")
      .sort({ createdAt: 1 })
      .lean();
    res.json({ users });
  } catch (error) {
    next(error);
  }
});

router.get("/tenants/:id/parchis", async (req, res, next) => {
  if (!validObjectId(req.params.id)) return res.status(400).json({ error: "Invalid business ID." });
  const paginationInfo = pagination(req, res);
  if (!paginationInfo) return;
  const { page, limit, skip } = paginationInfo;
  try {
    const filter = { tenantId: new mongoose.Types.ObjectId(req.params.id) };
    const range = dateRange(req);
    if (range === null) return res.status(400).json({ error: "Provide a valid preset or start/end date range." });
    if (range.start) filter.createdAt = { $gte: range.start, $lte: range.end };
    const [parchis, total] = await Promise.all([
      Parchi.find(filter).select("parchiNumber clientName clientPhone grandTotal paymentMode createdAt createdByUserId").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Parchi.countDocuments(filter)
    ]);
    res.json({ parchis, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
});

router.get("/users", async (req, res, next) => {
  try {
    const paginationInfo = pagination(req, res);
    if (!paginationInfo) return;
    const { page, limit, skip } = paginationInfo;
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "");
    const filter = {};
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }
    if (["owner", "staff", "superadmin"].includes(role)) filter.role = role;
    if (req.query.tenantId) {
      if (!validObjectId(req.query.tenantId)) return res.status(400).json({ error: "Invalid business ID." });
      filter.tenantId = new mongoose.Types.ObjectId(req.query.tenantId);
    }
    const [users, total] = await Promise.all([
      User.aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "tenants",
            localField: "tenantId",
            foreignField: "_id",
            pipeline: [{ $project: { businessName: 1, businessType: 1 } }],
            as: "tenant"
          }
        },
        { $project: { tenantId: 1, name: 1, email: 1, role: 1, createdAt: 1, tenant: { $arrayElemAt: ["$tenant", 0] } } }
      ]),
      User.countDocuments(filter)
    ]);
    res.json({ users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
});

router.get("/parchis", async (req, res, next) => {
  try {
    const paginationInfo = pagination(req, res);
    if (!paginationInfo) return;
    const { page, limit, skip } = paginationInfo;
    const filter = {};
    const range = dateRange(req);
    if (range === null) return res.status(400).json({ error: "Provide a valid preset or start/end date range." });
    if (range.start) filter.createdAt = { $gte: range.start, $lte: range.end };
    if (req.query.tenantId) {
      if (!validObjectId(req.query.tenantId)) return res.status(400).json({ error: "Invalid business ID." });
      filter.tenantId = new mongoose.Types.ObjectId(req.query.tenantId);
    }
    if (req.query.businessType) {
      if (!["shop", "clinic", "coaching"].includes(req.query.businessType)) {
        return res.status(400).json({ error: "Invalid business type." });
      }
      const tenantFilter = { businessType: req.query.businessType };
      if (filter.tenantId) tenantFilter._id = filter.tenantId;
      const tenantIds = await Tenant.find(tenantFilter).distinct("_id");
      filter.tenantId = { $in: tenantIds };
    }
    if (req.query.paymentMode) filter.paymentMode = String(req.query.paymentMode).trim().slice(0, 60);
    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ parchiNumber: regex }, { clientName: regex }, { clientPhone: regex }];
    }

    const [parchis, total, analytics] = await Promise.all([
      Parchi.aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        { $lookup: { from: "tenants", localField: "tenantId", foreignField: "_id", pipeline: [{ $project: { businessName: 1, businessType: 1, phone: 1 } }], as: "tenant" } },
        { $project: { parchiNumber: 1, clientName: 1, clientPhone: 1, grandTotal: 1, subtotal: 1, discount: 1, paymentMode: 1, createdAt: 1, tenantId: 1, tenant: { $arrayElemAt: ["$tenant", 0] } } }
      ]),
      Parchi.countDocuments(filter),
      Parchi.aggregate([
        { $match: filter },
        { $group: { _id: null, count: { $sum: 1 }, totalValue: { $sum: "$grandTotal" }, averageValue: { $avg: "$grandTotal" } } }
      ])
    ]);
    res.json({
      parchis,
      analytics: analytics[0] || { count: 0, totalValue: 0, averageValue: 0 },
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
});

router.get("/inventory", async (req, res, next) => {
  try {
    const lowStockThreshold = 5;
    const [overview, categoryDistribution, businessTypeDistribution, lowStockItems, stockTrackingTenantCount] = await Promise.all([
      InventoryItem.aggregate([
        {
          $facet: {
            totals: [{ $group: { _id: null, totalItems: { $sum: 1 }, zeroStock: { $sum: { $cond: [{ $and: [{ $eq: ["$trackStock", true] }, { $lte: ["$stockQty", 0] }] }, 1, 0] } }, lowStock: { $sum: { $cond: [{ $and: [{ $eq: ["$trackStock", true] }, { $gt: ["$stockQty", 0] }, { $lte: ["$stockQty", lowStockThreshold] }] }, 1, 0] } } } }],
            tenantsUsingInventory: [{ $group: { _id: "$tenantId" } }, { $count: "count" }]
          }
        }
      ]),
      InventoryItem.aggregate([{ $match: { category: { $ne: "" } } }, { $group: { _id: "$category", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 50 }]),
      InventoryItem.aggregate([
        { $lookup: { from: "tenants", localField: "tenantId", foreignField: "_id", pipeline: [{ $project: { businessType: 1 } }], as: "tenant" } },
        { $unwind: "$tenant" },
        { $group: { _id: "$tenant.businessType", count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      InventoryItem.find({
        trackStock: true,
        stockQty: { $gt: 0, $lte: lowStockThreshold }
      }).select("tenantId name skuOrCode category stockQty unitPrice trackStock").sort({ stockQty: 1, name: 1 }).limit(100).lean(),
      InventoryItem.distinct("tenantId", { trackStock: true })
    ]);
    const facet = overview[0] || {};
    const totals = facet.totals && facet.totals[0] ? facet.totals[0] : { totalItems: 0, zeroStock: 0, lowStock: 0 };
    res.json({
      lowStockThreshold,
      metrics: {
        totalInventoryItems: totals.totalItems || 0,
        totalBusinessesUsingInventory: facet.tenantsUsingInventory && facet.tenantsUsingInventory[0] ? facet.tenantsUsingInventory[0].count : 0,
        businessesWithStockTracking: stockTrackingTenantCount.length,
        itemsWithZeroStock: totals.zeroStock || 0,
        lowStockItems: totals.lowStock || 0
      },
      categoryDistribution,
      inventoryDistributionByBusinessType: businessTypeDistribution,
      lowStockDetails: lowStockItems
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
