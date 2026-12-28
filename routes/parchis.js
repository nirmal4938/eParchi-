const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");
const Parchi = require("../models/Parchi");
const InventoryItem = require("../models/InventoryItem");
const Tenant = require("../models/Tenant");
const TaxCatalog = require("../models/TaxCatalog");
const { authenticate, requireTenantUser } = require("../middleware/auth");
const { calculateInvoice } = require("../utils/gstCalculations");
const { parseRupeesToPaise, parseQuantityToUnit } = require("../utils/decimalArithmetic");
const {
  GSTIN_PATTERN,
  STATE_CODES,
  validateState,
  deriveFinancialYear,
  deriveSequencePeriod,
  formatGstInvoiceNumber
} = require("../utils/gstValidation");
const { resolveCatalogEntry } = require("../utils/taxCatalogService");

const router = express.Router();
router.use(authenticate);
router.use(requireTenantUser);

router.get("/", async (req, res, next) => {
  try {
    const filter = { tenantId: req.tenantId };
    if (req.query.search) {
      const term = String(req.query.search).trim();
      const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { clientName: regex },
        { clientPhone: regex },
        { parchiNumber: regex }
      ];
    }
    const limit = Math.min(Number(req.query.limit) || 500, 500);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const skip = req.query.page ? (page - 1) * limit : 0;

    const parchis = await Parchi.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    res.json({ parchis });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  console.log("server to get parchis by id", req.tenantId);
  try {
    const parchi = await Parchi.findOne({ _id: req.params.id, tenantId: req.tenantId }).lean();
    if (!parchi) return res.status(404).json({ error: "Bill not found in this business." });
    res.json({ parchi });
  } catch (error) {
    if (error.name === "CastError") return res.status(400).json({ error: "Invalid bill ID." });
    next(error);
  }
});

function paiseToRupees(paise) {
  return Number(paise) / 100;
}

function normalizeAddress(address, allowNull) {
  if (!address) return allowNull ? null : null;
  if (typeof address !== "object" || Array.isArray(address)) {
    throw Object.assign(new Error("GST address must be an object."), { code: "INVALID_GST_ADDRESS" });
  }
  return {
    line1: String(address.line1 || "").trim(),
    line2: String(address.line2 || "").trim(),
    city: String(address.city || "").trim(),
    district: String(address.district || "").trim(),
    stateName: address.stateName == null ? null : String(address.stateName).trim(),
    stateCode: address.stateCode == null ? null : String(address.stateCode).trim(),
    postalCode: String(address.postalCode || "").trim(),
    country: String(address.country || "IN").trim().toUpperCase()
  };
}

function normalizePlaceOfSupply(place) {
  if (!place || typeof place !== "object" || Array.isArray(place)) return null;
  const normalized = {
    stateName: String(place.stateName || "").trim(),
    stateCode: String(place.stateCode || "").trim()
  };
  validateState(normalized.stateName, normalized.stateCode, "placeOfSupply");
  return normalized;
}

function buildSupplierSnapshot(tenant, registrationType) {
  const gst = tenant.gst || {};
  const registeredAddress = gst.registeredAddress
    ? normalizeAddress(gst.registeredAddress, false)
    : null;
  const branding = tenant.branding || {};
  return {
    businessName: String(tenant.businessName || "").trim(),
    legalName: ["regular", "composition"].includes(registrationType)
      ? String(gst.legalName || "").trim() || null
      : (String(gst.legalName || "").trim() || null),
    tradeName: String(gst.tradeName || "").trim() || null,
    gstin: ["regular", "composition"].includes(registrationType)
      ? String(gst.gstin || "").trim().toUpperCase() || null
      : null,
    phone: String(tenant.phone || "").trim(),
    upiId: String(tenant.upiId || "").trim() || null,
    registeredAddress: ["regular", "composition"].includes(registrationType)
      ? registeredAddress
      : null,
    branding: {
      logoUrl: String(branding.logoUrl || "").trim(),
      signatureUrl: String(branding.signatureUrl || "").trim(),
      stampUrl: String(branding.stampUrl || "").trim(),
      watermarkText: String(branding.watermarkText || "").trim(),
      themeColor: String(branding.themeColor || "#0f766e")
    }
  };
}

function buildCustomerSnapshot(req, documentType) {
  const gstRequest = req.body.gst && typeof req.body.gst === "object" ? req.body.gst : {};
  const customer = gstRequest.customer && typeof gstRequest.customer === "object"
    ? gstRequest.customer
    : {};
  const gstin = customer.gstin == null || String(customer.gstin).trim() === ""
    ? null
    : String(customer.gstin).trim().toUpperCase();
  if (gstin && !GSTIN_PATTERN.test(gstin)) {
    throw Object.assign(new Error("Customer GSTIN format is invalid."), { code: "INVALID_CUSTOMER_GSTIN" });
  }
  return {
    name: String(customer.name || req.body.clientName).trim(),
    phone: String(customer.phone || req.body.clientPhone || "").trim(),
    address: normalizeAddress(customer.address, true),
    gstin,
    customerType: gstin ? "b2b" : "b2c"
  };
}

async function allocateSharedGstSequence({ tenant, tenantId, documentType, invoiceDate, session }) {
  const gst = tenant.gst;
  if (!gst || !gst.invoiceSeries) {
    throw Object.assign(new Error("GST invoice series is not configured."), { code: "GST_CONFIGURATION_REQUIRED" });
  }
  const series = gst.invoiceSeries;
  const sequenceReset = ["yearly", "monthly", "never"].includes(series.sequenceReset)
    ? series.sequenceReset
    : "yearly";
  const prefix = documentType === "tax_invoice"
    ? String(series.regularPrefix || "").trim()
    : String(series.compositionPrefix || "").trim();
  if (!prefix) {
    throw Object.assign(new Error("The GST invoice prefix is not configured."), { code: "GST_CONFIGURATION_REQUIRED" });
  }

  const financialYear = deriveFinancialYear(invoiceDate);
  const sequencePeriod = deriveSequencePeriod(invoiceDate, sequenceReset);

  const updatedTenant = await Tenant.findOneAndUpdate(
    { _id: tenantId },
    [
      {
        $set: {
          "gst.invoiceSeries.financialYear": financialYear,
          "gst.invoiceSeries.sequencePeriod": sequencePeriod,
          "gst.invoiceSeries.nextSequence": {
            $cond: [
              {
                $or: [
                  { $eq: ["$gst.invoiceSeries.sequenceReset", "never"] },
                  { $eq: ["$gst.invoiceSeries.sequencePeriod", null] },
                  { $eq: ["$gst.invoiceSeries.sequencePeriod", sequencePeriod] }
                ]
              },
              {
                $add: [
                  { $ifNull: ["$gst.invoiceSeries.nextSequence", 1] },
                  1
                ]
              },
              2
            ]
          }
        }
      }
    ],
    { new: true, session }
  );

  if (!updatedTenant) {
    throw Object.assign(new Error("Business account not found."), { code: "TENANT_NOT_FOUND" });
  }
  const newSequence = updatedTenant.gst.invoiceSeries.nextSequence;
  const allocatedSequence = newSequence - 1;
  if (!Number.isSafeInteger(allocatedSequence) || allocatedSequence < 1) {
    throw Object.assign(new Error("GST invoice sequence is invalid."), { code: "GST_SEQUENCE_INVALID" });
  }
  const invoiceNumber = formatGstInvoiceNumber(
    prefix,
    financialYear,
    sequenceReset,
    sequencePeriod,
    allocatedSequence
  );
  return { invoiceNumber, financialYear, sequencePeriod, sequenceReset };
}

router.post("/", async (req, res, next) => {
  const { clientName, clientPhone, clientExtra, items, discount, paymentMode } = req.body;
  if (!String(clientName || "").trim() || !Array.isArray(items) || items.length === 0 || !String(paymentMode || "").trim()) {
    return res.status(400).json({ error: "Client name, at least one item, and payment mode are required." });
  }
  if (items.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
    return res.status(400).json({ error: "Every Parchi item must be an object." });
  }

  const normalizedItems = items.map((item) => ({
    inventoryItemId: item.inventoryItemId || null,
    name: String(item.name || item.description || "").trim(),
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice === undefined ? item.rate : item.unitPrice),
    itemDiscount: item.itemDiscount === undefined ? 0 : item.itemDiscount
  }));
  if (normalizedItems.some((item) =>
    !Number.isFinite(item.quantity) || item.quantity <= 0 ||
    (item.inventoryItemId
      ? typeof item.inventoryItemId !== "string" || !mongoose.isValidObjectId(item.inventoryItemId)
      : !item.name || !Number.isFinite(item.unitPrice) || item.unitPrice < 0)
  )) {
    return res.status(400).json({ error: "Each item needs a valid name, quantity, and price; inventory items must have a valid ID." });
  }

  const safeDiscount = discount === undefined ? 0 : Number(discount);
  if (!Number.isFinite(safeDiscount) || safeDiscount < 0) {
    return res.status(400).json({ error: "Discount must be a non-negative amount." });
  }

  let session;
  let createdParchi;
  try {
    session = await mongoose.startSession();
    const invoiceDate = new Date();
    await session.withTransaction(async () => {
      const tenant = await Tenant.findById(req.tenantId).session(session);
      if (!tenant) {
        throw Object.assign(new Error("Business account not found."), { code: "TENANT_NOT_FOUND" });
      }
      const tenantGst = tenant.gst && typeof tenant.gst === "object" ? tenant.gst : null;
      const registrationType = tenantGst && tenantGst.registrationType
        ? tenantGst.registrationType
        : "not_configured";
      const documentType = {
        not_configured: "non_gst_parchi",
        unregistered: "non_gst_parchi",
        regular: "tax_invoice",
        composition: "bill_of_supply"
      }[registrationType];
      if (!documentType) {
        throw Object.assign(new Error("GST registration type is invalid."), { code: "GST_CONFIGURATION_REQUIRED" });
      }

      const savedItems = [];
      const resolvedInventory = [];
      for (const item of normalizedItems) {
        if (documentType !== "non_gst_parchi") {
          const originalItem = items[savedItems.length];
          if (originalItem && typeof originalItem === "object") {
            const authoritativeFields = [
              "gstClassification",
              "gstRateBps",
              "cgstRateBps",
              "sgstRateBps",
              "igstRateBps",
              "cessRateBps",
              "cgstPaise",
              "sgstPaise",
              "igstPaise",
              "cessPaise",
              "totalTaxPaise",
              "catalogCode",
              "hsnOrSac"
            ];
            const supplied = authoritativeFields.find((field) =>
              Object.prototype.hasOwnProperty.call(originalItem, field)
            );
            if (supplied) {
              throw Object.assign(
                new Error(`${supplied} must be derived from server-controlled GST configuration.`),
                { code: "CLIENT_GST_DATA_NOT_ALLOWED" }
              );
            }
          }
        }
        if (!item.inventoryItemId) {
          if (documentType !== "non_gst_parchi") {
            throw Object.assign(
              new Error("Regular and composition Parchis require inventory-backed items."),
              { code: "MANUAL_GST_ITEM_NOT_ALLOWED" }
            );
          }
          savedItems.push({ name: item.name, quantity: item.quantity, unitPrice: item.unitPrice });
          resolvedInventory.push({
            inventoryItem: null,
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice
          });
          continue;
        }

        const inventoryItem = await InventoryItem.findOne({
          _id: item.inventoryItemId,
          tenantId: req.tenantId
        }).session(session);
        if (!inventoryItem) {
          throw Object.assign(
            new Error("An inventory item was not found in this business."),
            { code: "INVENTORY_ITEM_NOT_FOUND" }
          );
        }
        if (inventoryItem.trackStock) {
          const deduction = await InventoryItem.updateOne({
            _id: inventoryItem._id,
            tenantId: req.tenantId,
            stockQty: { $gte: item.quantity }
          }, {
            $inc: { stockQty: -item.quantity }
          }, { session });
          if (deduction.matchedCount !== 1) {
            throw Object.assign(
              new Error(`${inventoryItem.name} does not have enough stock.`),
              { code: "INSUFFICIENT_STOCK" }
            );
          }
        }
        savedItems.push({
          inventoryItemId: inventoryItem._id,
          name: inventoryItem.name,
          quantity: item.quantity,
          unitPrice: inventoryItem.unitPrice
        });
        resolvedInventory.push({
          inventoryItem,
          name: inventoryItem.name,
          quantity: item.quantity,
          unitPrice: inventoryItem.unitPrice
        });
      }

      let invoiceDiscountPaise;
      try {
        invoiceDiscountPaise = parseRupeesToPaise(safeDiscount, "Invoice discount");
      } catch (error) {
        throw Object.assign(new Error(error.message), { code: "INVALID_DISCOUNT" });
      }
      if (invoiceDiscountPaise > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw Object.assign(new Error("Invoice discount exceeds the safe integer range."), { code: "INVALID_DISCOUNT" });
      }

      let subtotal;
      let discount;
      let grandTotal;
      let parchiNumber;
      let gstSnapshot;

      if (documentType === "non_gst_parchi") {
        const calculationItems = [];
        for (let index = 0; index < resolvedInventory.length; index++) {
          const resolved = resolvedInventory[index];
          let itemDiscountPaise;
          try {
            itemDiscountPaise = parseRupeesToPaise(normalizedItems[index].itemDiscount || 0, "Item discount");
          } catch (error) {
            throw Object.assign(new Error(error.message), { code: "INVALID_DISCOUNT" });
          }
          if (itemDiscountPaise > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw Object.assign(new Error("Item discount exceeds the safe integer range."), { code: "INVALID_DISCOUNT" });
          }
          let unitPricePaise = parseRupeesToPaise(resolved.unitPrice, "Unit price");
          if (unitPricePaise > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw Object.assign(new Error("Unit price exceeds the safe integer range."), { code: "INVALID_PRICE" });
          }
          calculationItems.push({
            quantity: resolved.quantity,
            unitPricePaise: Number(unitPricePaise),
            itemDiscountPaise: Number(itemDiscountPaise),
            gstClassification: "non_gst",
            gstRateBps: null,
            cgstRateBps: 0,
            sgstRateBps: 0,
            igstRateBps: 0,
            cessRateBps: 0,
            cgstPaise: 0,
            sgstPaise: 0,
            igstPaise: 0,
            cessPaise: 0,
            totalTaxPaise: null
          });
        }
        const result = calculateInvoice({
          documentType,
          pricingPreference: "exclusive",
          items: calculationItems,
          invoiceDiscountPaise: Number(invoiceDiscountPaise),
          roundOffPaise: req.body.gst && req.body.gst.roundOffPaise !== undefined
            ? req.body.gst.roundOffPaise
            : 0
        });
        subtotal = paiseToRupees(result.totals.subtotalPaise);
        discount = paiseToRupees(result.totals.discountPaise);
        grandTotal = paiseToRupees(result.totals.grandTotalPaise);
        parchiNumber = `EP-${invoiceDate.getFullYear()}-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
        gstSnapshot = {
          currency: "INR",
          pricingPreference: "exclusive",
          declaration: null,
          documentType,
          tenantRegistrationType: registrationType,
          snapshotVersion: 1,
          supplier: buildSupplierSnapshot(tenant, registrationType),
          customer: buildCustomerSnapshot(req, documentType),
          invoice: {
            invoiceNumber: parchiNumber,
            invoiceDate,
            placeOfSupply: null
          },
          items: [],
          totals: result.totals,
          catalog: null
        };
      }

      if (documentType === "tax_invoice") {
        if (!tenantGst || !tenantGst.gstin || !tenantGst.legalName ||
            !tenantGst.registeredAddress || !tenantGst.invoiceSeries) {
          throw Object.assign(new Error("Regular GST tenant configuration is incomplete."), { code: "GST_CONFIGURATION_REQUIRED" });
        }
        const gstRequest = req.body.gst && typeof req.body.gst === "object" ? req.body.gst : {};
        const placeInput = gstRequest.placeOfSupply ||
          (tenantGst.defaultPlaceOfSupply && typeof tenantGst.defaultPlaceOfSupply === "object"
            ? tenantGst.defaultPlaceOfSupply
            : null);
        let placeOfSupply;
        try {
          placeOfSupply = normalizePlaceOfSupply(placeInput);
        } catch (error) {
          throw Object.assign(error, { code: "INVALID_PLACE_OF_SUPPLY" });
        }
        if (!placeOfSupply) {
          throw Object.assign(new Error("Place of supply is required for a tax invoice."), { code: "INVALID_PLACE_OF_SUPPLY" });
        }

        const supplierAddress = normalizeAddress(tenantGst.registeredAddress, false);
        if (!supplierAddress || !supplierAddress.stateCode) {
          throw Object.assign(new Error("Registered address state is required for regular GST."), { code: "GST_CONFIGURATION_REQUIRED" });
        }
        validateState(supplierAddress.stateName, supplierAddress.stateCode, "registeredAddress");

        const calculationItems = [];
        const resolvedCatalogEntries = [];
        for (let index = 0; index < resolvedInventory.length; index++) {
          const resolved = resolvedInventory[index];
          const inventoryItem = resolved.inventoryItem;
          if (!inventoryItem || !inventoryItem.taxCatalogCode || !inventoryItem.hsnOrSac) {
            throw Object.assign(new Error("Regular GST inventory items require a TaxCatalog association."), { code: "CATALOG_ASSOCIATION_REQUIRED" });
          }
          const catalogCode = String(inventoryItem.taxCatalogCode).trim().toUpperCase();
          const hsnOrSac = String(inventoryItem.hsnOrSac).trim();
          const entries = await TaxCatalog.find({
            catalogCode,
            hsnOrSac,
            gstClassification: "taxable"
          }).session(session).lean();
          let resolvedEntry;
          try {
            resolvedEntry = resolveCatalogEntry(entries, {
              catalogCode,
              hsnOrSac,
              invoiceDate
            });
          } catch (error) {
            throw Object.assign(new Error(error.message), { code: "CATALOG_ENTRY_NOT_RESOLVED" });
          }
          if (placeOfSupply.stateCode === supplierAddress.stateCode) {
            if (resolvedEntry.igstRateBps !== 0 ||
                resolvedEntry.cgstRateBps + resolvedEntry.sgstRateBps !== resolvedEntry.gstRateBps) {
              throw Object.assign(new Error("The resolved catalog entry is incompatible with intra-state supply."), { code: "CATALOG_SUPPLY_INCOMPATIBLE" });
            }
          } else if (resolvedEntry.igstRateBps !== resolvedEntry.gstRateBps ||
                     resolvedEntry.cgstRateBps !== 0 ||
                     resolvedEntry.sgstRateBps !== 0) {
            throw Object.assign(new Error("The resolved catalog entry is incompatible with inter-state supply."), { code: "CATALOG_SUPPLY_INCOMPATIBLE" });
          }

          let itemDiscountPaise;
          try {
            itemDiscountPaise = parseRupeesToPaise(normalizedItems[index].itemDiscount || 0, "Item discount");
          } catch (error) {
            throw Object.assign(new Error(error.message), { code: "INVALID_DISCOUNT" });
          }
          const unitPricePaise = parseRupeesToPaise(resolved.unitPrice, "Unit price");
          calculationItems.push({
            inventoryItemId: inventoryItem._id,
            name: inventoryItem.name,
            hsnOrSac,
            quantity: resolved.quantity,
            unitPricePaise: Number(unitPricePaise),
            itemDiscountPaise: Number(itemDiscountPaise),
            gstClassification: "taxable",
            gstRateBps: resolvedEntry.gstRateBps,
            cessRateBps: 0,
            supplyType: placeOfSupply.stateCode === supplierAddress.stateCode
              ? "intra_state"
              : "inter_state"
          });
          resolvedCatalogEntries.push(resolvedEntry);
        }

        const result = calculateInvoice({
          documentType,
          pricingPreference: tenantGst.pricingPreference || "exclusive",
          items: calculationItems,
          invoiceDiscountPaise: Number(invoiceDiscountPaise),
          roundOffPaise: gstRequest.roundOffPaise !== undefined ? gstRequest.roundOffPaise : 0
        });

        const sequence = await allocateSharedGstSequence({
          tenant,
          tenantId: req.tenantId,
          documentType,
          invoiceDate,
          session
        });
        parchiNumber = sequence.invoiceNumber;
        subtotal = paiseToRupees(result.totals.subtotalPaise);
        discount = paiseToRupees(result.totals.discountPaise);
        grandTotal = paiseToRupees(result.totals.grandTotalPaise);

        const snapshotItems = result.items.map((item, index) => ({
          inventoryItemId: calculationItems[index].inventoryItemId,
          name: calculationItems[index].name,
          hsnOrSac: calculationItems[index].hsnOrSac,
          quantity: calculationItems[index].quantity,
          ...item
        }));

        gstSnapshot = {
          currency: "INR",
          pricingPreference: result.pricingPreference,
          declaration: null,
          documentType,
          tenantRegistrationType: registrationType,
          snapshotVersion: 1,
          supplier: buildSupplierSnapshot(tenant, registrationType),
          customer: buildCustomerSnapshot(req, documentType),
          invoice: {
            invoiceNumber: parchiNumber,
            invoiceDate,
            placeOfSupply
          },
          items: snapshotItems,
          totals: result.totals,
          catalog: resolvedCatalogEntries.every((entry) =>
            entry.catalogVersion === resolvedCatalogEntries[0].catalogVersion
          ) ? {
              catalogVersion: resolvedCatalogEntries[0].catalogVersion,
              effectiveFrom: resolvedCatalogEntries[0].effectiveFrom,
              effectiveTo: resolvedCatalogEntries[0].effectiveTo,
              selectedItems: resolvedCatalogEntries.map((entry) => ({
                hsnOrSac: entry.hsnOrSac,
                supplyClassification: "taxable",
                gstRateBps: entry.gstRateBps,
                cessRateBps: 0
              }))
            } : null
        };
      }

      if (documentType === "bill_of_supply") {
        if (!tenantGst || !tenantGst.gstin || !tenantGst.legalName ||
            !tenantGst.registeredAddress || !tenantGst.invoiceSeries ||
            !tenantGst.compositionDeclaration) {
          throw Object.assign(new Error("Composition tenant configuration is incomplete."), { code: "GST_CONFIGURATION_REQUIRED" });
        }
        const gstRequest = req.body.gst && typeof req.body.gst === "object" ? req.body.gst : {};
        let placeOfSupply = null;
        if (gstRequest.placeOfSupply) {
          try {
            placeOfSupply = normalizePlaceOfSupply(gstRequest.placeOfSupply);
          } catch (error) {
            throw Object.assign(error, { code: "INVALID_PLACE_OF_SUPPLY" });
          }
        } else if (tenantGst.defaultPlaceOfSupply) {
          placeOfSupply = normalizePlaceOfSupply(tenantGst.defaultPlaceOfSupply);
        }

        const supplierAddress = normalizeAddress(tenantGst.registeredAddress, false);
        validateState(supplierAddress.stateName, supplierAddress.stateCode, "registeredAddress");

        const calculationItems = [];
        for (let index = 0; index < resolvedInventory.length; index++) {
          const resolved = resolvedInventory[index];
          if (!resolved.inventoryItem) {
            throw Object.assign(new Error("Composition Parchis require inventory-backed items."), { code: "MANUAL_GST_ITEM_NOT_ALLOWED" });
          }
          let itemDiscountPaise;
          try {
            itemDiscountPaise = parseRupeesToPaise(normalizedItems[index].itemDiscount || 0, "Item discount");
          } catch (error) {
            throw Object.assign(new Error(error.message), { code: "INVALID_DISCOUNT" });
          }
          const unitPricePaise = parseRupeesToPaise(resolved.unitPrice, "Unit price");
          calculationItems.push({
            inventoryItemId: resolved.inventoryItem._id,
            name: resolved.name,
            hsnOrSac: resolved.inventoryItem.hsnOrSac || null,
            quantity: resolved.quantity,
            unitPricePaise: Number(unitPricePaise),
            itemDiscountPaise: Number(itemDiscountPaise),
            gstClassification: "composition",
            gstRateBps: null,
            cgstRateBps: 0,
            sgstRateBps: 0,
            igstRateBps: 0,
            cessRateBps: 0,
            cgstPaise: 0,
            sgstPaise: 0,
            igstPaise: 0,
            cessPaise: 0,
            totalTaxPaise: 0
          });
        }

        const result = calculateInvoice({
          documentType,
          pricingPreference: tenantGst.pricingPreference || "exclusive",
          items: calculationItems,
          invoiceDiscountPaise: Number(invoiceDiscountPaise),
          roundOffPaise: gstRequest.roundOffPaise !== undefined ? gstRequest.roundOffPaise : 0
        });
        const sequence = await allocateSharedGstSequence({
          tenant,
          tenantId: req.tenantId,
          documentType,
          invoiceDate,
          session
        });
        parchiNumber = sequence.invoiceNumber;
        subtotal = paiseToRupees(result.totals.subtotalPaise);
        discount = paiseToRupees(result.totals.discountPaise);
        grandTotal = paiseToRupees(result.totals.grandTotalPaise);

        const snapshotItems = result.items.map((item, index) => ({
          inventoryItemId: calculationItems[index].inventoryItemId,
          name: calculationItems[index].name,
          hsnOrSac: calculationItems[index].hsnOrSac,
          quantity: calculationItems[index].quantity,
          ...item
        }));

        gstSnapshot = {
          currency: "INR",
          pricingPreference: result.pricingPreference,
          declaration: tenantGst.compositionDeclaration,
          documentType,
          tenantRegistrationType: registrationType,
          snapshotVersion: 1,
          supplier: buildSupplierSnapshot(tenant, registrationType),
          customer: buildCustomerSnapshot(req, documentType),
          invoice: {
            invoiceNumber: parchiNumber,
            invoiceDate,
            placeOfSupply
          },
          items: snapshotItems,
          totals: result.totals,
          catalog: null
        };
      }

      const legacySubtotal = savedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      if (!Number.isFinite(legacySubtotal) || safeDiscount > legacySubtotal) {
        throw Object.assign(
          new Error("Discount must be a valid amount no greater than the subtotal."),
          { code: "INVALID_DISCOUNT" }
        );
      }
      createdParchi = new Parchi({
        tenantId: req.tenantId,
        createdByUserId: req.user._id,
        parchiNumber,
        clientName: String(clientName).trim(),
        clientPhone: String(clientPhone || "").trim(),
        clientExtra: clientExtra === undefined ? [] : clientExtra,
        items: savedItems,
        subtotal,
        discount,
        grandTotal,
        paymentMode: String(paymentMode).trim(),
        createdAt: invoiceDate,
        gst: gstSnapshot
      });
      await createdParchi.save({ session });
    });
    res.status(201).json({ parchi: createdParchi });
  } catch (error) {
    if (error.code === "INSUFFICIENT_STOCK") return res.status(409).json({ error: error.message });
    if (error.code === "INVENTORY_ITEM_NOT_FOUND") return res.status(404).json({ error: error.message });
    if (error.code === "INVALID_DISCOUNT" || error.name === "ValidationError") {
      return res.status(400).json({ error: error.message });
    }
    if (error.code === 11000) return res.status(409).json({ error: "The invoice number or Parchi number already exists." });
    if (error.name === "CastError") return res.status(400).json({ error: "Invalid inventory item ID." });
    if ([
      "GST_CONFIGURATION_REQUIRED",
      "INVALID_PLACE_OF_SUPPLY",
      "INVALID_CUSTOMER_GSTIN",
      "MANUAL_GST_ITEM_NOT_ALLOWED",
      "CATALOG_ASSOCIATION_REQUIRED",
      "CATALOG_ENTRY_NOT_RESOLVED",
      "CATALOG_SUPPLY_INCOMPATIBLE",
      "CLIENT_GST_DATA_NOT_ALLOWED",
      "INVALID_GST_ADDRESS"
    ].includes(error.code)) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  } finally {
    if (session) await session.endSession();
  }
});

router.allocateSharedGstSequence = allocateSharedGstSequence;

module.exports = router;
