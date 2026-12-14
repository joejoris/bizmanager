import { supabase } from "./supabaseClient.js";

"use strict";

const STORAGE_KEY = "bizmanager_phase2";
let products = [];
let sales = [];
let expenses = [];
let editingProductId = null;
let businessId = null;
let appReady = false;
const $ = (id) => document.getElementById(id);

function money(amount) {
  return "KSh " + Number(amount || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function createId() { return crypto.randomUUID(); }
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function showMessage(message) { window.alert(message); }
function sum(items, property) { return items.reduce((total, item) => total + Number(item[property] || 0), 0); }
function saveLocalRecords() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ sales, expenses })); }
  catch (error) { console.error("Could not save local records:", error); showMessage("Could not save local sales/expenses in this browser."); }
}
function loadLocalRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.sales)) sales = saved.sales;
    if (saved && Array.isArray(saved.expenses)) expenses = saved.expenses;
  } catch (error) { console.error("Could not load local records:", error); }
}
function mapProduct(row) {
  return { id: row.id, name: row.name, category: row.category, cost: Number(row.cost_price), price: Number(row.selling_price), stock: Number(row.stock_quantity) };
}

async function getBusinessId() {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Your login session has expired. Please log in again.");
  const { data, error } = await supabase.from("businesses").select("id").eq("owner_id", userData.user.id).single();
  if (error) throw error;
  businessId = data.id;
}

async function loadProducts() {
  const { data, error } = await supabase.from("products").select("id,business_id,name,category,cost_price,selling_price,stock_quantity,created_at").eq("business_id", businessId).order("created_at", { ascending: false });
  if (error) throw error;
  products = (data || []).map(mapProduct);
}

async function migrateOldProductsIfNeeded() {
  const { count, error } = await supabase.from("products").select("id", { count: "exact", head: true }).eq("business_id", businessId);
  if (error) throw error;
  if (count > 0) return;
  let old;
  try { old = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return; }
  if (!old || !Array.isArray(old.products) || old.products.length === 0) return;
  const rows = old.products.map((p) => ({
    business_id: businessId,
    name: String(p.name || "Unnamed product"),
    category: String(p.category || "Other"),
    cost_price: Number(p.cost ?? 0),
    selling_price: Number(p.price ?? 0),
    stock_quantity: Number(p.stock ?? 0)
  })).filter((p) => p.name && Number.isFinite(p.cost_price) && Number.isFinite(p.selling_price) && Number.isSafeInteger(p.stock_quantity));
  if (!rows.length) return;
  const { error: insertError } = await supabase.from("products").insert(rows);
  if (insertError) throw insertError;
}

function showPage(page) {
  document.querySelectorAll(".page").forEach((section) => section.classList.add("hidden"));
  $(page)?.classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
  const titles = { dashboard: "Dashboard", products: "Products", sales: "Sales", expenses: "Expenses", reports: "Reports" };
  $("pageTitle").textContent = titles[page] || "Dashboard";
  updateDashboard();
}
document.querySelectorAll(".nav-btn").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));

function renderProducts() {
  const list = $("productList");
  const search = $("productSearch").value.toLowerCase().trim();
  const filtered = products.filter((p) => p.name.toLowerCase().includes(search) || p.category.toLowerCase().includes(search));
  list.innerHTML = filtered.length ? filtered.map((p) => `
    <tr><td>${escapeHTML(p.name)}</td><td>${escapeHTML(p.category)}</td><td>${money(p.cost)}</td><td>${money(p.price)}</td><td>${p.stock}</td>
    <td><button class="action-btn edit-btn" data-action="edit-product" data-id="${escapeHTML(p.id)}">Edit</button>
    <button class="action-btn delete-btn" data-action="delete-product" data-id="${escapeHTML(p.id)}">Delete</button></td></tr>`).join("") : '<tr><td colspan="6" class="empty">No products found.</td></tr>';
  const select = $("saleProduct");
  const previous = select.value;
  select.innerHTML = '<option value="">Select product</option>';
  products.filter((p) => p.stock > 0).forEach((p) => {
    const option = document.createElement("option");
    option.value = p.id;
    option.textContent = `${p.name} - ${money(p.price)} (${p.stock} available)`;
    select.appendChild(option);
  });
  if (products.some((p) => p.id === previous && p.stock > 0)) select.value = previous;
}

function resetProductForm() {
  $("productForm").reset();
  editingProductId = null;
  $("productFormTitle").textContent = "Add New Product";
  $("productSubmit").textContent = "Add Product";
  $("cancelEdit").classList.add("hidden");
}
$("productSearch").addEventListener("input", renderProducts);
$("cancelEdit").addEventListener("click", resetProductForm);

$("productForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("productName").value.trim();
  const category = $("productCategory").value;
  const cost = Number($("productCost").value);
  const price = Number($("productPrice").value);
  const stock = Number($("productStock").value);
  if (!name || !category || !Number.isFinite(cost) || cost < 0 || !Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(stock) || stock < 0) {
    showMessage("Please enter valid product details."); return;
  }
  if (price < cost && !confirm("Selling price is below buying price. Continue?")) return;
  const submit = $("productSubmit");
  submit.disabled = true;
  try {
    const values = { name, category, cost_price: cost, selling_price: price, stock_quantity: stock };
    if (editingProductId) {
      const { error } = await supabase.from("products").update(values).eq("id", editingProductId).eq("business_id", businessId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("products").insert({ ...values, business_id: businessId });
      if (error) throw error;
    }
    await loadProducts();
    resetProductForm(); renderProducts(); updateDashboard();
    showMessage("Product saved successfully to Supabase.");
  } catch (error) { console.error(error); showMessage("Could not save product: " + error.message); }
  finally { submit.disabled = false; }
});

$("productList").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.action === "edit-product") {
    const p = products.find((item) => item.id === id);
    if (!p) return;
    editingProductId = id;
    $("productName").value = p.name; $("productCategory").value = p.category;
    $("productCost").value = p.cost; $("productPrice").value = p.price; $("productStock").value = p.stock;
    $("productFormTitle").textContent = "Edit Product"; $("productSubmit").textContent = "Save Changes";
    $("cancelEdit").classList.remove("hidden"); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (button.dataset.action === "delete-product") {
    const p = products.find((item) => item.id === id);
    if (!p) return;
    if (sales.some((sale) => sale.productId === id)) { showMessage("This product has sales records in this browser. It cannot be deleted so those records remain understandable."); return; }
    if (!confirm(`Delete ${p.name}?`)) return;
    button.disabled = true;
    try {
      const { error } = await supabase.from("products").delete().eq("id", id).eq("business_id", businessId);
      if (error) throw error;
      await loadProducts(); renderProducts(); updateDashboard();
      showMessage("Product deleted from Supabase.");
    } catch (error) { console.error(error); showMessage("Could not delete product: " + error.message); }
    finally { button.disabled = false; }
  }
});

function renderSales() {
  const list = $("salesList");
  if (!sales.length) { list.innerHTML = '<p class="empty">No sales recorded yet.</p>'; return; }
  list.innerHTML = [...sales].reverse().map((s) => `<div class="record"><div><strong>${escapeHTML(s.product)}</strong><small>${s.quantity} units · ${new Date(s.date).toLocaleString()}</small></div><strong>${money(s.total)}</strong></div>`).join("");
}

$("salesForm").addEventListener("submit", async function(event) {
  event.preventDefault();
  const id = $("saleProduct").value;
  const quantity = Number($("saleQuantity").value);
  const p = products.find((item) => item.id === id);
  if (!p || !Number.isSafeInteger(quantity) || quantity <= 0 || quantity > p.stock) { showMessage("Invalid sale or insufficient stock."); return; }
  const newStock = p.stock - quantity;
  try {
    const { error } = await supabase.from("products").update({ stock_quantity: newStock }).eq("id", p.id).eq("business_id", businessId);
    if (error) throw error;
    const sale = { id: createId(), productId: p.id, product: p.name, quantity, total: p.price * quantity, costTotal: p.cost * quantity, date: new Date().toISOString() };
    sales.push(sale); saveLocalRecords(); await loadProducts();
    this.reset(); renderProducts(); renderSales(); updateDashboard();
    showMessage("Sale recorded. Product stock was updated in Supabase. Sales history is still saved in this browser only.");
  } catch (error) { console.error(error); showMessage("Could not complete sale: " + error.message); }
});

function renderExpenses() {
  const list = $("expenseList");
  if (!expenses.length) { list.innerHTML = '<p class="empty">No expenses recorded.</p>'; return; }
  list.innerHTML = [...expenses].reverse().map((e) => `<div class="record"><div><strong>${escapeHTML(e.name)}</strong><small>${new Date(e.date).toLocaleString()}</small></div><div><strong>${money(e.amount)}</strong> <button class="action-btn delete-btn" data-action="delete-expense" data-id="${escapeHTML(e.id)}">Delete</button></div></div>`).join("");
}
$("expenseForm").addEventListener("submit", function(event) {
  event.preventDefault();
  const name = $("expenseName").value.trim(); const amount = Number($("expenseAmount").value);
  if (!name || !Number.isFinite(amount) || amount <= 0) { showMessage("Enter a valid expense."); return; }
  expenses.push({ id: createId(), name, amount, date: new Date().toISOString() });
  saveLocalRecords(); this.reset(); renderExpenses(); updateDashboard();
  showMessage("Expense recorded in this browser. Cloud expense storage will be added in a later step.");
});
$("expenseList").addEventListener("click", (event) => {
  const button = event.target.closest('button[data-action="delete-expense"]');
  if (!button || !confirm("Delete this expense?")) return;
  expenses = expenses.filter((e) => e.id !== button.dataset.id); saveLocalRecords(); renderExpenses(); updateDashboard();
});

function calculateTotals() {
  const revenue = sum(sales, "total"); const cost = sum(sales, "costTotal"); const expenseTotal = sum(expenses, "amount");
  const stockValue = products.reduce((total, p) => total + p.cost * p.stock, 0);
  return { revenue, cost, expenseTotal, grossProfit: revenue - cost, netProfit: revenue - cost - expenseTotal, stockValue, stockUnits: sum(products, "stock") };
}
function renderRecentSales() {
  const list = $("recentSales"); const recent = [...sales].reverse().slice(0, 5);
  list.innerHTML = recent.length ? recent.map((s) => `<div class="record"><div><strong>${escapeHTML(s.product)}</strong><small>${new Date(s.date).toLocaleString()}</small></div><strong>${money(s.total)}</strong></div>`).join("") : '<p class="empty">Your sales will appear here.</p>';
}
function renderLowStock() {
  const low = products.filter((p) => p.stock <= 5);
  $("lowStock").innerHTML = low.length ? low.map((p) => `<div class="record"><strong>${escapeHTML(p.name)}</strong><strong class="low-stock">${p.stock} remaining</strong></div>`).join("") : '<p class="empty">No low-stock products.</p>';
}
function updateDashboard() {
  const t = calculateTotals();
  $("totalSales").textContent = money(t.revenue); $("totalCost").textContent = money(t.cost);
  $("totalExpenses").textContent = money(t.expenseTotal); $("totalProfit").textContent = money(t.netProfit);
  $("totalProducts").textContent = products.length; $("stockValue").textContent = money(t.stockValue);
  $("stockUnits").textContent = t.stockUnits; $("salesCount").textContent = sales.length;
  $("reportSales").textContent = money(t.revenue); $("reportCost").textContent = money(t.cost);
  $("reportGross").textContent = money(t.grossProfit); $("reportExpenses").textContent = money(t.expenseTotal);
  $("reportProfit").textContent = money(t.netProfit); renderRecentSales(); renderLowStock();
}

async function initializeApp() {
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session) { window.location.replace("auth.html"); return; }
    if (!sessionData.session.user.phone_confirmed_at) { window.location.replace("auth.html"); return; }
    loadLocalRecords();
    await getBusinessId();
    await migrateOldProductsIfNeeded();
    await loadProducts();
    $("todayDate").textContent = new Date().toLocaleDateString("en-KE", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    renderProducts(); renderSales(); renderExpenses(); updateDashboard(); showPage("dashboard");
    document.body.classList.remove("auth-checking");
    appReady = true;
  } catch (error) {
    console.error("BizManager could not initialize:", error);
    document.body.classList.remove("auth-checking");
    document.querySelector(".main")?.insertAdjacentHTML("afterbegin", `<div class="panel" style="color:#b42318">Could not load BizManager: ${escapeHTML(error.message)}. Check your internet connection, Supabase settings and table policies, then refresh.</div>`);
  }
}
initializeApp();
