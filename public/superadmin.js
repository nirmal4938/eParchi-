(() => {
  "use strict";

  const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value) || 0);
  const date = (value) => value ? new Date(value).toLocaleDateString("en-IN") : "-";
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

  async function api(path, options) {
    const response = await fetch(path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...options });
    if (response.status === 401) window.location.replace("/");
    if (response.status === 204) return null;
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "The request could not be completed.");
    return body;
  }

  function showError(error) {
    const notice = document.getElementById("errorNotice");
    notice.textContent = error.message;
    notice.hidden = false;
  }

  function clearError() {
    document.getElementById("errorNotice").hidden = true;
  }

  function metricCards(containerId, cards) {
    document.getElementById(containerId).innerHTML = cards.map((card) =>
      `<article class="metric-card"><span>${escapeHtml(card.label)}</span><strong>${escapeHtml(card.value)}</strong>${card.note ? `<small>${escapeHtml(card.note)}</small>` : ""}</article>`
    ).join("");
  }

  function renderBars(containerId, rows, valueKey, labelKey) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    if (!rows || !rows.length) {
      container.innerHTML = '<p class="empty-panel">No data for this period</p>';
      return;
    }
    const max = Math.max(1, ...rows.map((row) => Number(row[valueKey] || row.count || 0)));
    rows.slice(-12).forEach((row) => {
      const value = Number(row[valueKey] || row.count || 0);
      const column = document.createElement("div");
      column.className = "bar-col";
      const bar = document.createElement("div");
      bar.className = "bar";
      bar.style.height = `${Math.max(2, (value / max) * 145)}px`;
      const label = document.createElement("span");
      label.textContent = String(row[labelKey || "_id"] || "").slice(5) || String(row[labelKey || "_id"] || "");
      column.append(bar, label);
      container.append(column);
    });
  }

  async function loadMe() {
    try {
      const result = await api("/api/superadmin/auth/me");
      document.getElementById("adminName").textContent = result.user.name;
    } catch (error) {
      showError(error);
    }
  }

  async function loadOverview() {
    clearError();
    try {
      const [overview, analytics] = await Promise.all([
        api("/api/superadmin/dashboard/overview"),
        api(`/api/superadmin/dashboard/analytics${analyticsQuery()}`)
      ]);
      const metrics = overview.metrics;
      metricCards("overviewCards", [
        { label: "Registered businesses", value: metrics.totalBusinesses },
        { label: "Registered users", value: metrics.totalUsers },
        { label: "Owners", value: metrics.totalOwners },
        { label: "Staff", value: metrics.totalStaff },
        { label: "Super Admin accounts", value: metrics.totalSuperAdmins },
        { label: "Parchis generated", value: metrics.totalParchis },
        { label: "Inventory items", value: metrics.totalInventoryItems },
        { label: "Recorded transaction value", value: money(metrics.recordedTransactionValue), note: "Business activity, not platform revenue" },
        { label: "Average Parchi value", value: money(metrics.averageParchiValue) },
        { label: "Businesses today", value: metrics.newBusinessesToday },
        { label: "Businesses this month", value: metrics.newBusinessesMonth },
        { label: "Users today", value: metrics.newUsersToday }
      ]);
      renderBars("businessChart", analytics.businessRegistrationTrends, "count");
      renderBars("parchiChart", analytics.parchiGenerationTrends, "count");
      renderBars("valueChart", analytics.recordedTransactionValueTrends, "value");
      renderBars("typeChart", analytics.tenantDistribution, "count");
    } catch (error) {
      showError(error);
    }
  }

  function analyticsQuery() {
    const start = document.getElementById("analyticsStart").value;
    const end = document.getElementById("analyticsEnd").value;
    if (start && end) return `?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
    const range = document.getElementById("analyticsRange").value;
    return range ? `?range=${encodeURIComponent(range)}` : "";
  }

  let tenantPage = 1;
  async function loadTenants() {
    clearError();
    const search = document.getElementById("tenantSearch").value.trim();
    const type = document.getElementById("tenantType").value;
    const params = new URLSearchParams({ page: String(tenantPage), limit: "20" });
    if (search) params.set("search", search);
    if (type) params.set("businessType", type);
    try {
      const result = await api(`/api/superadmin/tenants?${params}`);
      const tbody = document.getElementById("tenantTable");
      tbody.innerHTML = result.tenants.length ? result.tenants.map((tenant) =>
        `<tr data-tenant-id="${tenant._id}"><td>${escapeHtml(tenant.businessName)}</td><td>${escapeHtml(tenant.businessType)}</td><td>${escapeHtml(tenant.phone)}</td><td>${tenant.users ? tenant.users.length : 0}</td><td>${tenant.parchiCount || 0}</td><td>${money(tenant.transactionValue)}</td><td>${tenant.inventoryItemCount || 0}</td><td>${date(tenant.createdAt)}</td></tr>`
      ).join("") : '<tr><td colspan="8">No businesses found</td></tr>';
      renderPagination("tenantPagination", result.pagination, (page) => { tenantPage = page; loadTenants(); });
    } catch (error) {
      showError(error);
    }
  }

  async function loadTenantDetail(id) {
    try {
      const result = await api(`/api/superadmin/tenants/${id}`);
      const detail = document.getElementById("tenantDetail");
      detail.hidden = false;
      detail.innerHTML = `
        <h2>${escapeHtml(result.tenant.businessName)}</h2>
        <div class="detail-grid">
          <div><strong>Type</strong><br>${escapeHtml(result.tenant.businessType)}</div>
          <div><strong>Phone</strong><br>${escapeHtml(result.tenant.phone)}</div>
          <div><strong>Registration</strong><br>${escapeHtml(result.tenant.regNumber || "-")}</div>
          <div><strong>Address</strong><br>${escapeHtml(result.tenant.address || "-")}</div>
          <div><strong>Parchis</strong><br>${result.parchiStats.count || 0}</div>
          <div><strong>Recorded value</strong><br>${money(result.parchiStats.transactionValue)}</div>
          <div><strong>Inventory items</strong><br>${result.inventoryStats.count || 0}</div>
          <div><strong>Users</strong><br>${result.users.length}</div>
        </div>`;
    } catch (error) {
      showError(error);
    }
  }

  function renderPagination(containerId, pagination, callback) {
    const container = document.getElementById(containerId);
    container.innerHTML = `<button ${pagination.page <= 1 ? "disabled" : ""} data-page="${pagination.page - 1}">Previous</button><span>Page ${pagination.page} of ${pagination.pages || 1}</span><button ${pagination.page >= pagination.pages ? "disabled" : ""} data-page="${pagination.page + 1}">Next</button>`;
    container.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => callback(Number(button.dataset.page))));
  }

  let userPage = 1;
  async function loadUsers() {
    clearError();
    const params = new URLSearchParams({ page: String(userPage), limit: "20" });
    const search = document.getElementById("userSearch").value.trim();
    const role = document.getElementById("roleFilter").value;
    if (search) params.set("search", search);
    if (role) params.set("role", role);
    try {
      const result = await api(`/api/superadmin/users?${params}`);
      document.getElementById("userTable").innerHTML = result.users.length ? result.users.map((user) =>
        `<tr><td>${escapeHtml(user.name)}</td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.role)}</td><td>${escapeHtml(user.tenant && user.tenant.businessName ? user.tenant.businessName : "-")}</td><td>${date(user.createdAt)}</td></tr>`
      ).join("") : '<tr><td colspan="5">No users found</td></tr>';
      renderPagination("userPagination", result.pagination, (page) => { userPage = page; loadUsers(); });
    } catch (error) {
      showError(error);
    }
  }

  let parchiPage = 1;
  async function loadParchis() {
    clearError();
    const params = new URLSearchParams({ page: String(parchiPage), limit: "20" });
    const search = document.getElementById("parchiSearch").value.trim();
    const range = document.getElementById("parchiRange").value;
    if (search) params.set("search", search);
    if (range) params.set("range", range);
    try {
      const result = await api(`/api/superadmin/parchis?${params}`);
      metricCards("parchiCards", [
        { label: "Parchis", value: result.analytics.count || 0 },
        { label: "Recorded value", value: money(result.analytics.totalValue) },
        { label: "Average value", value: money(result.analytics.averageValue) }
      ]);
      document.getElementById("parchiTable").innerHTML = result.parchis.length ? result.parchis.map((parchi) =>
        `<tr><td>${escapeHtml(parchi.parchiNumber)}</td><td>${escapeHtml(parchi.tenant && parchi.tenant.businessName ? parchi.tenant.businessName : "-")}</td><td>${escapeHtml(parchi.clientName)}</td><td>${escapeHtml(parchi.paymentMode)}</td><td>${money(parchi.grandTotal)}</td><td>${date(parchi.createdAt)}</td></tr>`
      ).join("") : '<tr><td colspan="6">No Parchis found</td></tr>';
      renderPagination("parchiPagination", result.pagination, (page) => { parchiPage = page; loadParchis(); });
    } catch (error) {
      showError(error);
    }
  }

  async function loadInventory() {
    clearError();
    try {
      const result = await api("/api/superadmin/inventory");
      const metrics = result.metrics;
      metricCards("inventoryCards", [
        { label: "Inventory items", value: metrics.totalInventoryItems },
        { label: "Businesses using inventory", value: metrics.totalBusinessesUsingInventory },
        { label: "Businesses tracking stock", value: metrics.businessesWithStockTracking },
        { label: "Low-stock / zero-stock", value: `${metrics.lowStockItems} / ${metrics.itemsWithZeroStock}`, note: `Low stock threshold: ${result.lowStockThreshold}` }
      ]);
      renderBars("categoryChart", result.categoryDistribution, "count");
      renderBars("inventoryTypeChart", result.inventoryDistributionByBusinessType, "count");
      document.getElementById("inventoryTable").innerHTML = result.lowStockDetails.length ? result.lowStockDetails.map((item) =>
        `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.category || "-")}</td><td>${item.stockQty}</td><td>${money(item.unitPrice)}</td></tr>`
      ).join("") : '<tr><td colspan="4">No low-stock items found</td></tr>';
    } catch (error) {
      showError(error);
    }
  }

  function showView(name) {
    document.querySelectorAll(".view").forEach((view) => { view.hidden = view.id !== `view-${name}`; });
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === name));
    const titles = { overview: "Overview", businesses: "Businesses", users: "Users", parchis: "Parchi Analytics", inventory: "Inventory Analytics", audit: "Audit Logs", settings: "Settings" };
    document.getElementById("pageTitle").textContent = titles[name];
  }

  document.getElementById("adminNav").addEventListener("click", (event) => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    const name = button.dataset.view;
    showView(name);
    if (name === "overview") loadOverview();
    if (name === "businesses") loadTenants();
    if (name === "users") loadUsers();
    if (name === "parchis") loadParchis();
    if (name === "inventory") loadInventory();
  });
  document.getElementById("analyticsRange").addEventListener("change", () => { document.getElementById("analyticsStart").value = ""; document.getElementById("analyticsEnd").value = ""; loadOverview(); });
  document.getElementById("analyticsStart").addEventListener("change", loadOverview);
  document.getElementById("analyticsEnd").addEventListener("change", loadOverview);
  document.getElementById("tenantSearch").addEventListener("change", () => { tenantPage = 1; loadTenants(); });
  document.getElementById("tenantType").addEventListener("change", () => { tenantPage = 1; loadTenants(); });
  document.getElementById("tenantTable").addEventListener("click", (event) => { const row = event.target.closest("[data-tenant-id]"); if (row) loadTenantDetail(row.dataset.tenantId); });
  document.getElementById("userSearch").addEventListener("change", () => { userPage = 1; loadUsers(); });
  document.getElementById("roleFilter").addEventListener("change", () => { userPage = 1; loadUsers(); });
  document.getElementById("parchiSearch").addEventListener("change", () => { parchiPage = 1; loadParchis(); });
  document.getElementById("parchiRange").addEventListener("change", () => { parchiPage = 1; loadParchis(); });
  document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
      await api("/api/superadmin/auth/logout", { method: "POST" });
    } catch (error) {
      showError(error);
    }
    window.location.replace("/");
  });

  loadMe();
  loadOverview();
})();
