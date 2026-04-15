/* =====================================================
   نظام المبيعات والمشتريات المتكامل - JavaScript
   ===================================================== */

// ============ DATA STORE ============
let DB = {
  customers: [],
  suppliers: [],
  products: [],
  sales: [],
  purchases: [],
  receipts: [],
  ledger: [],
  settings: {
    companyName: 'شركة عادل ومحمد التجارية',
    companyPhone: '07801234567',
    companyAddress: 'بغداد - العراق',
    currency: 'د.ع',
    nextSaleNo: 1,
    nextPurchaseNo: 1,
    nextReceiptNo: 1,
  }
};

// ============ UTILITY FUNCTIONS ============
function genId() { return Date.now() + Math.random().toString(36).substr(2, 9); }
function today() { return new Date().toISOString().split('T')[0]; }
function fmtDate(d) { if (!d) return '—'; return new Date(d).toLocaleDateString('ar-IQ'); }
function fmtNum(n) { return (parseFloat(n) || 0).toLocaleString('ar-IQ'); }
function fmtMoney(n) { return fmtNum(n) + ' ' + DB.settings.currency; }

function saveData() { localStorage.setItem('accountingDB', JSON.stringify(DB)); }
function loadData() {
  const raw = localStorage.getItem('accountingDB');
  if (raw) {
    try { DB = JSON.parse(raw); } catch(e) { console.error('Load error', e); }
  }
}

// ============ TOAST ============
function showToast(msg, type = 'success') {
  const tc = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  t.innerHTML = `<span>${icons[type] || ''}</span><span>${msg}</span>`;
  tc.appendChild(t);
  setTimeout(() => {
    t.style.animation = 'toastOut 0.35s ease forwards';
    setTimeout(() => t.remove(), 350);
  }, 3000);
}

// ============ NAVIGATION ============
function switchPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById('page-' + page);
  const nav = document.getElementById('nav-' + page);
  if (pg) pg.classList.add('active');
  if (nav) nav.classList.add('active');
  const titles = {
    dashboard: 'لوحة التحكم', sales: 'المبيعات', purchases: 'المشتريات',
    receipts: 'الوصولات', customers: 'الزبائن', suppliers: 'شركات التجهيز',
    ledger: 'دائن ومدين', statement: 'كشف الحساب',
    products: 'المنتجات والمواد', movement: 'حركة المادة'
  };
  document.getElementById('pageTitle').textContent = titles[page] || page;
  if (page === 'dashboard') updateDashboard();
  if (page === 'statement') updateStatementParties();
  if (page === 'movement') updateMovementProducts();
  if (page === 'ledger') updateLedgerFilterParties();

  // Close mobile sidebar
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar').classList.remove('mobile-open');
  }
}

// ============ DATE/TIME ============
function updateClock() {
  const now = new Date();
  const timeEl = document.getElementById('currentTime');
  const dateEl = document.getElementById('currentDate');
  if (timeEl) timeEl.textContent = now.toLocaleTimeString('ar-IQ');
  if (dateEl) dateEl.textContent = now.toLocaleDateString('ar-IQ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

// ============ DASHBOARD ============
function updateDashboard() {
  // Totals
  const totalSales = DB.sales.reduce((s, r) => s + (r.total || 0), 0);
  const totalPurchases = DB.purchases.reduce((s, r) => s + (r.total || 0), 0);
  const receivable = DB.customers.reduce((s, c) => s + getPartyBalance('customer', c.id), 0);
  const payable = DB.suppliers.reduce((s, sp) => s + getPartyBalance('supplier', sp.id), 0);

  document.getElementById('stat-sales').textContent = fmtMoney(totalSales);
  document.getElementById('stat-purchases').textContent = fmtMoney(totalPurchases);
  document.getElementById('stat-customers').textContent = DB.customers.length;
  document.getElementById('stat-products').textContent = DB.products.length;
  document.getElementById('stat-receivable').textContent = fmtMoney(receivable);
  document.getElementById('stat-payable').textContent = fmtMoney(Math.abs(payable));

  // Last 5 sales
  const salesBody = document.getElementById('dash-sales-body');
  if (DB.sales.length === 0) {
    salesBody.innerHTML = '<tr><td colspan="5" class="empty-state">لا توجد مبيعات بعد</td></tr>';
  } else {
    salesBody.innerHTML = [...DB.sales].reverse().slice(0, 5).map(s => {
      const cust = DB.customers.find(c => c.id === s.customerId);
      const st = s.remaining <= 0 ? '<span class="badge badge-success">مسدد</span>' : '<span class="badge badge-warning">جزئي</span>';
      return `<tr>
        <td>${s.invoiceNo}</td>
        <td>${cust ? cust.name : '—'}</td>
        <td class="text-credit">${fmtMoney(s.total)}</td>
        <td>${st}</td>
        <td>${fmtDate(s.date)}</td>
      </tr>`;
    }).join('');
  }

  // Last 5 purchases
  const purchasesBody = document.getElementById('dash-purchases-body');
  if (DB.purchases.length === 0) {
    purchasesBody.innerHTML = '<tr><td colspan="5" class="empty-state">لا توجد مشتريات بعد</td></tr>';
  } else {
    purchasesBody.innerHTML = [...DB.purchases].reverse().slice(0, 5).map(p => {
      const supp = DB.suppliers.find(s => s.id === p.supplierId);
      const st = p.remaining <= 0 ? '<span class="badge badge-success">مسدد</span>' : '<span class="badge badge-warning">جزئي</span>';
      return `<tr>
        <td>${p.invoiceNo}</td>
        <td>${supp ? supp.name : '—'}</td>
        <td class="text-debit">${fmtMoney(p.total)}</td>
        <td>${st}</td>
        <td>${fmtDate(p.date)}</td>
      </tr>`;
    }).join('');
  }
}

// ============ PRODUCTS ============
function openProductModal(id = null) {
  document.getElementById('product-edit-id').value = id || '';
  if (id) {
    const p = DB.products.find(x => x.id === id);
    if (!p) return;
    document.getElementById('product-code').value = p.code;
    document.getElementById('product-name').value = p.name;
    document.getElementById('product-category').value = p.category || '';
    document.getElementById('product-unit').value = p.unit || '';
    document.getElementById('product-buy-price').value = p.buyPrice;
    document.getElementById('product-sell-price').value = p.sellPrice;
    document.getElementById('product-qty').value = p.qty;
    document.getElementById('product-min-qty').value = p.minQty || 5;
    document.getElementById('product-desc').value = p.desc || '';
    document.getElementById('productModalTitle').textContent = 'تعديل المنتج';
  } else {
    document.getElementById('product-code').value = 'P' + String(DB.products.length + 1).padStart(3, '0');
    document.getElementById('product-name').value = '';
    document.getElementById('product-category').value = '';
    document.getElementById('product-unit').value = '';
    document.getElementById('product-buy-price').value = '';
    document.getElementById('product-sell-price').value = '';
    document.getElementById('product-qty').value = 0;
    document.getElementById('product-min-qty').value = 5;
    document.getElementById('product-desc').value = '';
    document.getElementById('productModalTitle').textContent = 'إضافة منتج جديد';
  }
  document.getElementById('productModal').classList.add('open');
}

function closeProductModal() { document.getElementById('productModal').classList.remove('open'); }

function saveProduct() {
  const name = document.getElementById('product-name').value.trim();
  const code = document.getElementById('product-code').value.trim();
  const sellPrice = parseFloat(document.getElementById('product-sell-price').value) || 0;
  if (!name || !code || sellPrice <= 0) { showToast('يرجى تعبئة الحقول المطلوبة (الكود، الاسم، سعر البيع)', 'error'); return; }

  const id = document.getElementById('product-edit-id').value;
  const data = {
    code, name,
    category: document.getElementById('product-category').value.trim(),
    unit: document.getElementById('product-unit').value.trim() || 'قطعة',
    buyPrice: parseFloat(document.getElementById('product-buy-price').value) || 0,
    sellPrice,
    qty: parseFloat(document.getElementById('product-qty').value) || 0,
    minQty: parseFloat(document.getElementById('product-min-qty').value) || 5,
    desc: document.getElementById('product-desc').value.trim(),
    updatedAt: new Date().toISOString()
  };

  if (id) {
    const idx = DB.products.findIndex(x => x.id === id);
    if (idx !== -1) DB.products[idx] = { ...DB.products[idx], ...data };
    showToast('تم تعديل المنتج بنجاح');
  } else {
    data.id = genId();
    data.createdAt = new Date().toISOString();
    DB.products.push(data);
    showToast('تم إضافة المنتج بنجاح');
  }

  saveData();
  closeProductModal();
  renderProducts();
  updateCategoryDatalist();
}

function deleteProduct(id) {
  showConfirm('هل أنت متأكد من حذف هذا المنتج؟', () => {
    DB.products = DB.products.filter(x => x.id !== id);
    saveData();
    renderProducts();
    showToast('تم حذف المنتج');
  });
}

function renderProducts() {
  const tbody = document.getElementById('products-table-body');
  if (!DB.products.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty-state">لا توجد منتجات مسجلة</td></tr>';
    return;
  }
  tbody.innerHTML = DB.products.map((p, i) => {
    const lowStock = p.qty <= p.minQty;
    return `<tr>
      <td>${i+1}</td>
      <td><code>${p.code}</code></td>
      <td>${p.name}</td>
      <td>${p.category || '—'}</td>
      <td>${fmtMoney(p.buyPrice)}</td>
      <td class="text-credit">${fmtMoney(p.sellPrice)}</td>
      <td class="${lowStock ? 'low-stock' : ''}">${fmtNum(p.qty)} ${p.unit}</td>
      <td>${fmtNum(p.minQty)}</td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="openProductModal('${p.id}')" title="تعديل">✏️</button>
        <button class="btn-icon delete" onclick="deleteProduct('${p.id}')" title="حذف">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

function updateCategoryDatalist() {
  const dl = document.getElementById('category-list');
  const cats = [...new Set(DB.products.map(p => p.category).filter(Boolean))];
  dl.innerHTML = cats.map(c => `<option value="${c}">`).join('');
}

// ============ CUSTOMERS ============
function openCustomerModal(id = null) {
  document.getElementById('customer-edit-id').value = id || '';
  if (id) {
    const c = DB.customers.find(x => x.id === id);
    if (!c) return;
    document.getElementById('customer-name').value = c.name;
    document.getElementById('customer-phone').value = c.phone || '';
    document.getElementById('customer-address').value = c.address || '';
    document.getElementById('customer-opening').value = c.opening || 0;
    document.getElementById('customer-notes').value = c.notes || '';
    document.getElementById('customerModalTitle').textContent = 'تعديل بيانات الزبون';
  } else {
    ['customer-name','customer-phone','customer-address','customer-notes'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('customer-opening').value = 0;
    document.getElementById('customerModalTitle').textContent = 'إضافة زبون جديد';
  }
  document.getElementById('customerModal').classList.add('open');
}

function closeCustomerModal() { document.getElementById('customerModal').classList.remove('open'); }

function saveCustomer() {
  const name = document.getElementById('customer-name').value.trim();
  if (!name) { showToast('يرجى إدخال اسم الزبون', 'error'); return; }
  const id = document.getElementById('customer-edit-id').value;
  const data = {
    name,
    phone: document.getElementById('customer-phone').value.trim(),
    address: document.getElementById('customer-address').value.trim(),
    opening: parseFloat(document.getElementById('customer-opening').value) || 0,
    notes: document.getElementById('customer-notes').value.trim(),
    updatedAt: new Date().toISOString()
  };

  if (id) {
    const idx = DB.customers.findIndex(x => x.id === id);
    if (idx !== -1) DB.customers[idx] = { ...DB.customers[idx], ...data };
    showToast('تم تعديل بيانات الزبون');
  } else {
    data.id = genId();
    data.createdAt = new Date().toISOString();
    DB.customers.push(data);
    showToast('تم إضافة الزبون بنجاح');
  }
  saveData();
  closeCustomerModal();
  renderCustomers();
  updateAllSelects();
}

function deleteCustomer(id) {
  showConfirm('هل أنت متأكد من حذف هذا الزبون؟ سيتم حذف جميع سجلاته.', () => {
    DB.customers = DB.customers.filter(x => x.id !== id);
    saveData(); renderCustomers(); updateAllSelects();
    showToast('تم حذف الزبون');
  });
}

function getPartyBalance(type, id) {
  const party = type === 'customer' ? DB.customers.find(x => x.id === id) : DB.suppliers.find(x => x.id === id);
  if (!party) return 0;
  let balance = party.opening || 0;
  DB.ledger.forEach(e => {
    if (e.partyType === type && e.partyId === id) {
      if (e.transType === 'debit') balance += e.amount;
      else balance -= e.amount;
    }
  });
  return balance;
}

function renderCustomers() {
  const tbody = document.getElementById('customers-table-body');
  if (!DB.customers.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">لا يوجد زبائن مسجلون</td></tr>';
    return;
  }
  tbody.innerHTML = DB.customers.map((c, i) => {
    const balance = getPartyBalance('customer', c.id);
    const totalSales = DB.sales.filter(s => s.customerId === c.id).reduce((sum, s) => sum + s.total, 0);
    const balClass = balance > 0 ? 'text-debit' : balance < 0 ? 'text-credit' : '';
    return `<tr>
      <td>${i+1}</td>
      <td><strong>${c.name}</strong></td>
      <td>${c.phone || '—'}</td>
      <td>${c.address || '—'}</td>
      <td class="${balClass}">${fmtMoney(Math.abs(balance))} ${balance > 0 ? '(مدين)' : balance < 0 ? '(دائن)' : ''}</td>
      <td>${fmtMoney(totalSales)}</td>
      <td class="actions-cell">
        <button class="btn-icon view" onclick="viewStatement('customer','${c.id}')" title="كشف حساب">📋</button>
        <button class="btn-icon edit" onclick="openCustomerModal('${c.id}')" title="تعديل">✏️</button>
        <button class="btn-icon delete" onclick="deleteCustomer('${c.id}')" title="حذف">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

// ============ SUPPLIERS ============
function openSupplierModal(id = null) {
  document.getElementById('supplier-edit-id').value = id || '';
  if (id) {
    const s = DB.suppliers.find(x => x.id === id);
    if (!s) return;
    document.getElementById('supplier-name').value = s.name;
    document.getElementById('supplier-phone').value = s.phone || '';
    document.getElementById('supplier-address').value = s.address || '';
    document.getElementById('supplier-opening').value = s.opening || 0;
    document.getElementById('supplier-notes').value = s.notes || '';
    document.getElementById('supplierModalTitle').textContent = 'تعديل بيانات المورد';
  } else {
    ['supplier-name','supplier-phone','supplier-address','supplier-notes'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('supplier-opening').value = 0;
    document.getElementById('supplierModalTitle').textContent = 'إضافة مورد جديد';
  }
  document.getElementById('supplierModal').classList.add('open');
}

function closeSupplierModal() { document.getElementById('supplierModal').classList.remove('open'); }

function saveSupplier() {
  const name = document.getElementById('supplier-name').value.trim();
  if (!name) { showToast('يرجى إدخال اسم المورد', 'error'); return; }
  const id = document.getElementById('supplier-edit-id').value;
  const data = {
    name,
    phone: document.getElementById('supplier-phone').value.trim(),
    address: document.getElementById('supplier-address').value.trim(),
    opening: parseFloat(document.getElementById('supplier-opening').value) || 0,
    notes: document.getElementById('supplier-notes').value.trim(),
    updatedAt: new Date().toISOString()
  };
  if (id) {
    const idx = DB.suppliers.findIndex(x => x.id === id);
    if (idx !== -1) DB.suppliers[idx] = { ...DB.suppliers[idx], ...data };
    showToast('تم تعديل بيانات المورد');
  } else {
    data.id = genId();
    data.createdAt = new Date().toISOString();
    DB.suppliers.push(data);
    showToast('تم إضافة المورد بنجاح');
  }
  saveData();
  closeSupplierModal();
  renderSuppliers();
  updateAllSelects();
}

function deleteSupplier(id) {
  showConfirm('هل أنت متأكد من حذف هذا المورد؟', () => {
    DB.suppliers = DB.suppliers.filter(x => x.id !== id);
    saveData(); renderSuppliers(); updateAllSelects();
    showToast('تم حذف المورد');
  });
}

function renderSuppliers() {
  const tbody = document.getElementById('suppliers-table-body');
  if (!DB.suppliers.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">لا يوجد موردون مسجلون</td></tr>';
    return;
  }
  tbody.innerHTML = DB.suppliers.map((s, i) => {
    const balance = getPartyBalance('supplier', s.id);
    const totalPurchases = DB.purchases.filter(p => p.supplierId === s.id).reduce((sum, p) => sum + p.total, 0);
    const balClass = balance > 0 ? 'text-debit' : balance < 0 ? 'text-credit' : '';
    return `<tr>
      <td>${i+1}</td>
      <td><strong>${s.name}</strong></td>
      <td>${s.phone || '—'}</td>
      <td>${s.address || '—'}</td>
      <td class="${balClass}">${fmtMoney(Math.abs(balance))} ${balance > 0 ? '(مدين)' : balance < 0 ? '(دائن)' : ''}</td>
      <td>${fmtMoney(totalPurchases)}</td>
      <td class="actions-cell">
        <button class="btn-icon view" onclick="viewStatement('supplier','${s.id}')" title="كشف حساب">📋</button>
        <button class="btn-icon edit" onclick="openSupplierModal('${s.id}')" title="تعديل">✏️</button>
        <button class="btn-icon delete" onclick="deleteSupplier('${s.id}')" title="حذف">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

// ============ SALES ============
let saleItems = [];

function openSaleModal(id = null) {
  saleItems = id ? [] : [createSaleItemRow()];
  document.getElementById('sale-invoice-no').value = 'INV-' + String(DB.settings.nextSaleNo).padStart(5, '0');
  document.getElementById('sale-date').value = today();
  document.getElementById('sale-paid').value = '';
  document.getElementById('sale-notes').value = '';
  populateCustomerSelect('sale-customer');
  document.getElementById('saleModalTitle').textContent = 'فاتورة مبيعات جديدة';
  document.getElementById('sale-customer-balance').value = '';
  renderSaleItems();
  calcSaleTotals();
  document.getElementById('saleModal').classList.add('open');
}

function closeSaleModal() { document.getElementById('saleModal').classList.remove('open'); }

function createSaleItemRow() {
  return { id: genId(), productId: '', qty: 1, unitPrice: 0, discount: 0, total: 0 };
}

function addSaleItem() {
  saleItems.push(createSaleItemRow());
  renderSaleItems();
}

function removeSaleItem(id) {
  saleItems = saleItems.filter(i => i.id !== id);
  renderSaleItems();
  calcSaleTotals();
}

function renderSaleItems() {
  const tbody = document.getElementById('sale-items-body');
  if (saleItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">أضف منتجات للفاتورة</td></tr>';
    return;
  }
  tbody.innerHTML = saleItems.map(item => {
    const productOptions = DB.products.map(p =>
      `<option value="${p.id}" ${p.id === item.productId ? 'selected' : ''}>${p.name} (${fmtNum(p.qty)} ${p.unit})</option>`
    ).join('');
    return `<tr id="item-row-${item.id}">
      <td>
        <select class="form-control item-select" onchange="onSaleProductChange('${item.id}', this.value)">
          <option value="">-- اختر المنتج --</option>
          ${productOptions}
        </select>
      </td>
      <td><input type="number" class="form-control item-number" value="${item.qty}" min="0.01" step="0.01"
        onchange="updateSaleItem('${item.id}','qty',this.value)" /></td>
      <td><input type="number" class="form-control item-number" value="${item.unitPrice}" min="0"
        onchange="updateSaleItem('${item.id}','unitPrice',this.value)" /></td>
      <td><input type="number" class="form-control item-discount" value="${item.discount}" min="0" max="100"
        onchange="updateSaleItem('${item.id}','discount',this.value)" /></td>
      <td class="item-total">${fmtNum(item.total)}</td>
      <td><button class="btn-icon delete" onclick="removeSaleItem('${item.id}')">🗑️</button></td>
    </tr>`;
  }).join('');
}

function onSaleProductChange(itemId, productId) {
  const item = saleItems.find(i => i.id === itemId);
  if (!item) return;
  item.productId = productId;
  const p = DB.products.find(x => x.id === productId);
  if (p) {
    item.unitPrice = p.sellPrice;
    item.qty = 1;
  }
  calcItemTotal(item);
  renderSaleItems();
  calcSaleTotals();
}

function updateSaleItem(itemId, field, value) {
  const item = saleItems.find(i => i.id === itemId);
  if (!item) return;
  item[field] = parseFloat(value) || 0;
  calcItemTotal(item);
  const totalCell = document.querySelector(`#item-row-${itemId} .item-total`);
  if (totalCell) totalCell.textContent = fmtNum(item.total);
  calcSaleTotals();
}

function calcItemTotal(item) {
  const gross = (item.qty || 0) * (item.unitPrice || 0);
  const disc = gross * ((item.discount || 0) / 100);
  item.total = gross - disc;
}

function calcSaleTotals() {
  const subtotal = saleItems.reduce((s, i) => s + (i.qty * i.unitPrice), 0);
  const discount = saleItems.reduce((s, i) => s + (i.qty * i.unitPrice * i.discount / 100), 0);
  const total = subtotal - discount;
  document.getElementById('sale-subtotal').textContent = fmtNum(subtotal);
  document.getElementById('sale-discount').textContent = fmtNum(discount);
  document.getElementById('sale-total').textContent = fmtNum(total);
  calcSaleRemaining();
}

function calcSaleRemaining() {
  const total = saleItems.reduce((s, i) => s + i.total, 0);
  const paid = parseFloat(document.getElementById('sale-paid').value) || 0;
  const remaining = total - paid;
  document.getElementById('sale-remaining').textContent = fmtNum(Math.max(0, remaining));
}

function updateSaleCustomerBalance() {
  const cId = document.getElementById('sale-customer').value;
  if (cId) {
    const bal = getPartyBalance('customer', cId);
    document.getElementById('sale-customer-balance').value = fmtMoney(Math.abs(bal)) + (bal > 0 ? ' (مدين)' : bal < 0 ? ' (دائن)' : '');
  } else {
    document.getElementById('sale-customer-balance').value = '';
  }
}

function saveSale(print = false) {
  const customerId = document.getElementById('sale-customer').value;
  const date = document.getElementById('sale-date').value;
  if (!customerId) { showToast('يرجى اختيار الزبون', 'error'); return; }
  if (!date) { showToast('يرجى إدخال التاريخ', 'error'); return; }
  if (saleItems.length === 0 || !saleItems.some(i => i.productId)) {
    showToast('يرجى إضافة منتج واحد على الأقل', 'error'); return;
  }

  const validItems = saleItems.filter(i => i.productId);
  // Check stock
  for (const item of validItems) {
    const p = DB.products.find(x => x.id === item.productId);
    if (p && p.qty < item.qty) {
      showToast(`المخزون غير كافٍ للمنتج: ${p.name} (المتاح: ${p.qty})`, 'error');
      return;
    }
  }

  const subtotal = validItems.reduce((s, i) => s + (i.qty * i.unitPrice), 0);
  const discount = validItems.reduce((s, i) => s + (i.qty * i.unitPrice * i.discount / 100), 0);
  const total = subtotal - discount;
  const paid = parseFloat(document.getElementById('sale-paid').value) || 0;
  const remaining = Math.max(0, total - paid);
  const invoiceNo = document.getElementById('sale-invoice-no').value;

  const sale = {
    id: genId(),
    invoiceNo,
    customerId,
    date,
    items: validItems,
    subtotal, discount, total, paid, remaining,
    notes: document.getElementById('sale-notes').value.trim(),
    createdAt: new Date().toISOString()
  };

  DB.sales.push(sale);
  DB.settings.nextSaleNo++;

  // Update product quantities
  validItems.forEach(item => {
    const idx = DB.products.findIndex(x => x.id === item.productId);
    if (idx !== -1) DB.products[idx].qty -= item.qty;
  });

  // Add ledger entries
  // Customer debt (if remaining > 0)
  if (remaining > 0) {
    addLedgerEntry('customer', customerId, 'debit', remaining, `مبيعات - فاتورة #${invoiceNo}`, date, sale.id);
  }
  // If paid, record credit for customer
  if (paid > 0) {
    addLedgerEntry('customer', customerId, 'credit', paid, `دفعة مقدمة - فاتورة #${invoiceNo}`, date, sale.id);
  }

  saveData();
  closeSaleModal();
  renderSales();
  renderProducts();
  showToast(`تم حفظ فاتورة المبيعات #${invoiceNo}`);

  if (print) printSaleInvoice(sale.id);
}

function renderSales() {
  const tbody = document.getElementById('sales-table-body');
  if (!DB.sales.length) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty-state">لا توجد مبيعات مسجلة</td></tr>';
    return;
  }
  tbody.innerHTML = [...DB.sales].reverse().map((s, i) => {
    const cust = DB.customers.find(c => c.id === s.customerId);
    const status = s.remaining <= 0 ? '<span class="badge badge-success">مسدد</span>' : s.paid > 0 ? '<span class="badge badge-warning">جزئي</span>' : '<span class="badge badge-danger">ذمة</span>';
    return `<tr>
      <td>${DB.sales.length - i}</td>
      <td><strong>${s.invoiceNo}</strong></td>
      <td>${cust ? cust.name : '—'}</td>
      <td>${s.items.length} منتج</td>
      <td class="text-credit">${fmtMoney(s.total)}</td>
      <td>${fmtMoney(s.paid)}</td>
      <td class="${s.remaining > 0 ? 'text-debit' : ''}">${fmtMoney(s.remaining)}</td>
      <td>${status}</td>
      <td>${fmtDate(s.date)}</td>
      <td class="actions-cell">
        <button class="btn-icon view" onclick="viewSaleDetails('${s.id}')" title="تفاصيل">👁️</button>
        <button class="btn-icon print" onclick="printSaleInvoice('${s.id}')" title="طباعة">🖨️</button>
        <button class="btn-icon delete" onclick="deleteSale('${s.id}')" title="حذف">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

function deleteSale(id) {
  showConfirm('هل أنت متأكد من حذف هذه الفاتورة؟ سيتم استعادة المخزون.', () => {
    const sale = DB.sales.find(s => s.id === id);
    if (sale) {
      // Restore stock
      sale.items.forEach(item => {
        const idx = DB.products.findIndex(p => p.id === item.productId);
        if (idx !== -1) DB.products[idx].qty += item.qty;
      });
      // Remove related ledger entries
      DB.ledger = DB.ledger.filter(e => e.refId !== id);
    }
    DB.sales = DB.sales.filter(s => s.id !== id);
    saveData(); renderSales(); renderProducts();
    showToast('تم حذف الفاتورة وإعادة المخزون');
  });
}

function viewSaleDetails(id) {
  const sale = DB.sales.find(s => s.id === id);
  if (!sale) return;
  printSaleInvoice(id);
}

// ============ PURCHASES ============
let purchaseItems = [];

function openPurchaseModal() {
  purchaseItems = [createPurchaseItemRow()];
  document.getElementById('purchase-invoice-no').value = 'PUR-' + String(DB.settings.nextPurchaseNo).padStart(5, '0');
  document.getElementById('purchase-date').value = today();
  document.getElementById('purchase-paid').value = '';
  document.getElementById('purchase-notes').value = '';
  populateSupplierSelect('purchase-supplier');
  document.getElementById('purchase-supplier-balance').value = '';
  renderPurchaseItems();
  calcPurchaseTotals();
  document.getElementById('purchaseModal').classList.add('open');
}

function closePurchaseModal() { document.getElementById('purchaseModal').classList.remove('open'); }

function createPurchaseItemRow() {
  return { id: genId(), productId: '', qty: 1, unitPrice: 0, discount: 0, total: 0 };
}

function addPurchaseItem() {
  purchaseItems.push(createPurchaseItemRow());
  renderPurchaseItems();
}

function removePurchaseItem(id) {
  purchaseItems = purchaseItems.filter(i => i.id !== id);
  renderPurchaseItems();
  calcPurchaseTotals();
}

function renderPurchaseItems() {
  const tbody = document.getElementById('purchase-items-body');
  if (purchaseItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">أضف منتجات للفاتورة</td></tr>';
    return;
  }
  tbody.innerHTML = purchaseItems.map(item => {
    const productOptions = DB.products.map(p =>
      `<option value="${p.id}" ${p.id === item.productId ? 'selected' : ''}>${p.name}</option>`
    ).join('');
    return `<tr id="pur-item-row-${item.id}">
      <td>
        <select class="form-control item-select" onchange="onPurchaseProductChange('${item.id}', this.value)">
          <option value="">-- اختر المنتج --</option>
          ${productOptions}
        </select>
      </td>
      <td><input type="number" class="form-control item-number" value="${item.qty}" min="0.01" step="0.01"
        onchange="updatePurchaseItem('${item.id}','qty',this.value)" /></td>
      <td><input type="number" class="form-control item-number" value="${item.unitPrice}" min="0"
        onchange="updatePurchaseItem('${item.id}','unitPrice',this.value)" /></td>
      <td><input type="number" class="form-control item-discount" value="${item.discount}" min="0" max="100"
        onchange="updatePurchaseItem('${item.id}','discount',this.value)" /></td>
      <td class="pur-item-total">${fmtNum(item.total)}</td>
      <td><button class="btn-icon delete" onclick="removePurchaseItem('${item.id}')">🗑️</button></td>
    </tr>`;
  }).join('');
}

function onPurchaseProductChange(itemId, productId) {
  const item = purchaseItems.find(i => i.id === itemId);
  if (!item) return;
  item.productId = productId;
  const p = DB.products.find(x => x.id === productId);
  if (p) { item.unitPrice = p.buyPrice; item.qty = 1; }
  calcItemTotal(item);
  renderPurchaseItems();
  calcPurchaseTotals();
}

function updatePurchaseItem(itemId, field, value) {
  const item = purchaseItems.find(i => i.id === itemId);
  if (!item) return;
  item[field] = parseFloat(value) || 0;
  calcItemTotal(item);
  const totalCell = document.querySelector(`#pur-item-row-${itemId} .pur-item-total`);
  if (totalCell) totalCell.textContent = fmtNum(item.total);
  calcPurchaseTotals();
}

function calcPurchaseTotals() {
  const subtotal = purchaseItems.reduce((s, i) => s + (i.qty * i.unitPrice), 0);
  const discount = purchaseItems.reduce((s, i) => s + (i.qty * i.unitPrice * i.discount / 100), 0);
  const total = subtotal - discount;
  document.getElementById('purchase-subtotal').textContent = fmtNum(subtotal);
  document.getElementById('purchase-discount').textContent = fmtNum(discount);
  document.getElementById('purchase-total').textContent = fmtNum(total);
  calcPurchaseRemaining();
}

function calcPurchaseRemaining() {
  const total = purchaseItems.reduce((s, i) => s + i.total, 0);
  const paid = parseFloat(document.getElementById('purchase-paid').value) || 0;
  document.getElementById('purchase-remaining').textContent = fmtNum(Math.max(0, total - paid));
}

function updatePurchaseSupplierBalance() {
  const sId = document.getElementById('purchase-supplier').value;
  if (sId) {
    const bal = getPartyBalance('supplier', sId);
    document.getElementById('purchase-supplier-balance').value = fmtMoney(Math.abs(bal)) + (bal > 0 ? ' (مدين)' : bal < 0 ? ' (دائن)' : '');
  } else {
    document.getElementById('purchase-supplier-balance').value = '';
  }
}

function savePurchase(print = false) {
  const supplierId = document.getElementById('purchase-supplier').value;
  const date = document.getElementById('purchase-date').value;
  if (!supplierId) { showToast('يرجى اختيار المورد', 'error'); return; }
  if (!date) { showToast('يرجى إدخال التاريخ', 'error'); return; }
  const validItems = purchaseItems.filter(i => i.productId);
  if (!validItems.length) { showToast('يرجى إضافة منتج واحد على الأقل', 'error'); return; }

  const subtotal = validItems.reduce((s, i) => s + (i.qty * i.unitPrice), 0);
  const discount = validItems.reduce((s, i) => s + (i.qty * i.unitPrice * i.discount / 100), 0);
  const total = subtotal - discount;
  const paid = parseFloat(document.getElementById('purchase-paid').value) || 0;
  const remaining = Math.max(0, total - paid);
  const invoiceNo = document.getElementById('purchase-invoice-no').value;

  const purchase = {
    id: genId(), invoiceNo, supplierId, date,
    items: validItems, subtotal, discount, total, paid, remaining,
    notes: document.getElementById('purchase-notes').value.trim(),
    createdAt: new Date().toISOString()
  };

  DB.purchases.push(purchase);
  DB.settings.nextPurchaseNo++;

  // Update product quantities (increase)
  validItems.forEach(item => {
    const idx = DB.products.findIndex(x => x.id === item.productId);
    if (idx !== -1) {
      DB.products[idx].qty += item.qty;
      DB.products[idx].buyPrice = item.unitPrice; // Update buy price
    }
  });

  // Add ledger entries
  if (remaining > 0) {
    addLedgerEntry('supplier', supplierId, 'debit', remaining, `مشتريات - فاتورة #${invoiceNo}`, date, purchase.id);
  }
  if (paid > 0) {
    addLedgerEntry('supplier', supplierId, 'credit', paid, `دفعة مقدمة - فاتورة #${invoiceNo}`, date, purchase.id);
  }

  saveData();
  closePurchaseModal();
  renderPurchases();
  renderProducts();
  showToast(`تم حفظ فاتورة المشتريات #${invoiceNo}`);

  if (print) printPurchaseInvoice(purchase.id);
}

function renderPurchases() {
  const tbody = document.getElementById('purchases-table-body');
  if (!DB.purchases.length) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty-state">لا توجد مشتريات مسجلة</td></tr>';
    return;
  }
  tbody.innerHTML = [...DB.purchases].reverse().map((p, i) => {
    const supp = DB.suppliers.find(s => s.id === p.supplierId);
    const status = p.remaining <= 0 ? '<span class="badge badge-success">مسدد</span>' : p.paid > 0 ? '<span class="badge badge-warning">جزئي</span>' : '<span class="badge badge-danger">ذمة</span>';
    return `<tr>
      <td>${DB.purchases.length - i}</td>
      <td><strong>${p.invoiceNo}</strong></td>
      <td>${supp ? supp.name : '—'}</td>
      <td>${p.items.length} منتج</td>
      <td class="text-debit">${fmtMoney(p.total)}</td>
      <td>${fmtMoney(p.paid)}</td>
      <td class="${p.remaining > 0 ? 'text-debit' : ''}">${fmtMoney(p.remaining)}</td>
      <td>${status}</td>
      <td>${fmtDate(p.date)}</td>
      <td class="actions-cell">
        <button class="btn-icon print" onclick="printPurchaseInvoice('${p.id}')" title="طباعة">🖨️</button>
        <button class="btn-icon delete" onclick="deletePurchase('${p.id}')" title="حذف">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

function deletePurchase(id) {
  showConfirm('هل أنت متأكد من حذف هذه الفاتورة؟ سيتم خصم الكميات من المخزون.', () => {
    const pur = DB.purchases.find(p => p.id === id);
    if (pur) {
      pur.items.forEach(item => {
        const idx = DB.products.findIndex(p => p.id === item.productId);
        if (idx !== -1) DB.products[idx].qty -= item.qty;
      });
      DB.ledger = DB.ledger.filter(e => e.refId !== id);
    }
    DB.purchases = DB.purchases.filter(p => p.id !== id);
    saveData(); renderPurchases(); renderProducts();
    showToast('تم حذف الفاتورة');
  });
}

// ============ RECEIPTS ============
function openReceiptModal() {
  document.getElementById('receipt-no').value = 'REC-' + String(DB.settings.nextReceiptNo).padStart(5, '0');
  document.getElementById('receipt-date').value = today();
  document.getElementById('receipt-amount').value = '';
  document.getElementById('receipt-desc').value = '';
  document.getElementById('receipt-type').value = 'قبض';
  updateReceiptParties();
  document.getElementById('receiptModal').classList.add('open');
}

function closeReceiptModal() { document.getElementById('receiptModal').classList.remove('open'); }

function updateReceiptParties() {
  const type = document.getElementById('receipt-type').value;
  const partyEl = document.getElementById('receipt-party');
  if (type === 'قبض') {
    partyEl.innerHTML = '<option value="">-- اختر الزبون --</option>' +
      DB.customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  } else {
    partyEl.innerHTML = '<option value="">-- اختر المورد --</option>' +
      DB.suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
  }
}

function saveReceipt(print = false) {
  const type = document.getElementById('receipt-type').value;
  const partyId = document.getElementById('receipt-party').value;
  const amount = parseFloat(document.getElementById('receipt-amount').value) || 0;
  const date = document.getElementById('receipt-date').value;
  const desc = document.getElementById('receipt-desc').value.trim();
  const receiptNo = document.getElementById('receipt-no').value;

  if (!partyId) { showToast('يرجى اختيار الجهة', 'error'); return; }
  if (amount <= 0) { showToast('يرجى إدخال مبلغ صحيح', 'error'); return; }
  if (!date) { showToast('يرجى إدخال التاريخ', 'error'); return; }

  const partyType = type === 'قبض' ? 'customer' : 'supplier';
  const party = partyType === 'customer' ? DB.customers.find(c => c.id === partyId) : DB.suppliers.find(s => s.id === partyId);

  const receipt = {
    id: genId(), receiptNo, type, partyId, partyType,
    partyName: party ? party.name : '',
    amount, date, desc: desc || type,
    createdAt: new Date().toISOString()
  };

  DB.receipts.push(receipt);
  DB.settings.nextReceiptNo++;

  // Add ledger entry (receipt = credit for customer, debit for supplier when paying)
  if (type === 'قبض') {
    addLedgerEntry('customer', partyId, 'credit', amount, `وصل قبض #${receiptNo} - ${desc}`, date, receipt.id);
  } else {
    addLedgerEntry('supplier', partyId, 'credit', amount, `وصل صرف #${receiptNo} - ${desc}`, date, receipt.id);
  }

  saveData();
  closeReceiptModal();
  renderReceipts();
  showToast(`تم حفظ وصل ${type} #${receiptNo}`);

  if (print) printReceipt(receipt.id);
}

function renderReceipts() {
  const tbody = document.getElementById('receipts-table-body');
  if (!DB.receipts.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state">لا توجد وصولات مسجلة</td></tr>';
    return;
  }
  tbody.innerHTML = [...DB.receipts].reverse().map((r, i) => {
    const badge = r.type === 'قبض' ? '<span class="badge badge-success">قبض</span>' : '<span class="badge badge-danger">صرف</span>';
    return `<tr>
      <td>${DB.receipts.length - i}</td>
      <td><strong>${r.receiptNo}</strong></td>
      <td>${badge}</td>
      <td>${r.partyName}</td>
      <td class="${r.type === 'قبض' ? 'text-credit' : 'text-debit'}">${fmtMoney(r.amount)}</td>
      <td>${r.desc}</td>
      <td>${fmtDate(r.date)}</td>
      <td class="actions-cell">
        <button class="btn-icon print" onclick="printReceipt('${r.id}')" title="طباعة">🖨️</button>
        <button class="btn-icon delete" onclick="deleteReceipt('${r.id}')" title="حذف">🗑️</button>
      </td>
    </tr>`;
  }).join('');
}

function deleteReceipt(id) {
  showConfirm('هل أنت متأكد من حذف هذا الوصل؟', () => {
    DB.ledger = DB.ledger.filter(e => e.refId !== id);
    DB.receipts = DB.receipts.filter(r => r.id !== id);
    saveData(); renderReceipts();
    showToast('تم حذف الوصل');
  });
}

// ============ LEDGER ============
function addLedgerEntry(partyType, partyId, transType, amount, desc, date, refId = null) {
  DB.ledger.push({
    id: genId(),
    partyType, partyId, transType, amount,
    desc: desc || '',
    date: date || today(),
    refId,
    createdAt: new Date().toISOString()
  });
}

function openLedgerModal() {
  document.getElementById('ledger-date').value = today();
  document.getElementById('ledger-amount').value = '';
  document.getElementById('ledger-desc').value = '';
  document.getElementById('ledger-type').value = 'debit';
  document.getElementById('ledger-party-type').value = 'customer';
  updateLedgerParties();
  document.getElementById('ledgerModal').classList.add('open');
}

function closeLedgerModal() { document.getElementById('ledgerModal').classList.remove('open'); }

function updateLedgerParties() {
  const type = document.getElementById('ledger-party-type').value;
  const sel = document.getElementById('ledger-party-select');
  const list = type === 'customer' ? DB.customers : DB.suppliers;
  sel.innerHTML = '<option value="">-- اختر --</option>' + list.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
}

function saveLedgerEntry() {
  const partyType = document.getElementById('ledger-party-type').value;
  const partyId = document.getElementById('ledger-party-select').value;
  const transType = document.getElementById('ledger-type').value;
  const amount = parseFloat(document.getElementById('ledger-amount').value) || 0;
  const date = document.getElementById('ledger-date').value;
  const desc = document.getElementById('ledger-desc').value.trim();

  if (!partyId) { showToast('يرجى اختيار الطرف', 'error'); return; }
  if (amount <= 0) { showToast('يرجى إدخال مبلغ صحيح', 'error'); return; }
  if (!date) { showToast('يرجى إدخال التاريخ', 'error'); return; }
  if (!desc) { showToast('يرجى إدخال البيان', 'error'); return; }

  addLedgerEntry(partyType, partyId, transType, amount, desc, date);
  saveData();
  closeLedgerModal();
  renderLedger();
  showToast('تم حفظ القيد المحاسبي');
}

function updateLedgerFilterParties() {
  const sel = document.getElementById('ledger-party-filter');
  const customers = DB.customers.map(c => `<option value="customer-${c.id}">${c.name} (زبون)</option>`).join('');
  const suppliers = DB.suppliers.map(s => `<option value="supplier-${s.id}">${s.name} (مورد)</option>`).join('');
  sel.innerHTML = `<option value="">كل الأطراف</option>${customers}${suppliers}`;
  renderLedger();
}

function filterLedger() {
  renderLedger();
}

function renderLedger() {
  const filterVal = document.getElementById('ledger-party-filter')?.value || '';
  let entries = [...DB.ledger].sort((a, b) => new Date(a.date) - new Date(b.date));

  if (filterVal) {
    const [type, id] = filterVal.split('-').reduce((acc, _, i, arr) => {
      if (i === 0) return [arr[0], arr.slice(1).join('-')];
      return acc;
    }, []);
    entries = entries.filter(e => e.partyType === type && e.partyId === id);
  }

  const tbody = document.getElementById('ledger-table-body');
  if (!entries.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state">لا توجد قيود محاسبية</td></tr>';
    document.getElementById('ledger-totals').style.display = 'none';
    return;
  }

  let runningBalance = 0;
  tbody.innerHTML = entries.map((e, i) => {
    const party = e.partyType === 'customer'
      ? DB.customers.find(c => c.id === e.partyId)
      : DB.suppliers.find(s => s.id === e.partyId);
    const partyName = party ? party.name : 'غير معروف';
    const partyTypeLabel = e.partyType === 'customer' ? 'زبون' : 'مورد';
    if (e.transType === 'debit') runningBalance += e.amount;
    else runningBalance -= e.amount;
    const balClass = runningBalance > 0 ? 'text-debit' : runningBalance < 0 ? 'text-credit' : '';
    return `<tr>
      <td>${i+1}</td>
      <td>${fmtDate(e.date)}</td>
      <td><strong>${partyName}</strong></td>
      <td><span class="badge badge-info">${partyTypeLabel}</span></td>
      <td>${e.desc}</td>
      <td class="${e.transType === 'debit' ? 'text-debit' : ''}">${e.transType === 'debit' ? fmtMoney(e.amount) : '—'}</td>
      <td class="${e.transType === 'credit' ? 'text-credit' : ''}">${e.transType === 'credit' ? fmtMoney(e.amount) : '—'}</td>
      <td class="${balClass}">${fmtMoney(Math.abs(runningBalance))}</td>
    </tr>`;
  }).join('');

  const totalDebit = entries.reduce((s, e) => s + (e.transType === 'debit' ? e.amount : 0), 0);
  const totalCredit = entries.reduce((s, e) => s + (e.transType === 'credit' ? e.amount : 0), 0);
  const balance = totalDebit - totalCredit;
  document.getElementById('total-debit').textContent = fmtMoney(totalDebit);
  document.getElementById('total-credit').textContent = fmtMoney(totalCredit);
  const balEl = document.getElementById('total-balance');
  balEl.textContent = fmtMoney(Math.abs(balance)) + (balance > 0 ? ' (مدين)' : balance < 0 ? ' (دائن)' : '');
  balEl.className = balance > 0 ? 'amount-debit' : balance < 0 ? 'amount-credit' : '';
  document.getElementById('ledger-totals').style.display = 'flex';
}

// ============ STATEMENT ============
function updateStatementParties() {
  const type = document.getElementById('stmt-party-type').value;
  const sel = document.getElementById('stmt-party');
  const list = type === 'customer' ? DB.customers : DB.suppliers;
  sel.innerHTML = '<option value="">-- اختر --</option>' + list.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
}

function viewStatement(type, id) {
  switchPage('statement');
  document.getElementById('stmt-party-type').value = type;
  updateStatementParties();
  setTimeout(() => {
    document.getElementById('stmt-party').value = id;
    generateStatement();
  }, 100);
}

function generateStatement() {
  const type = document.getElementById('stmt-party-type').value;
  const partyId = document.getElementById('stmt-party').value;
  const fromDate = document.getElementById('stmt-from').value;
  const toDate = document.getElementById('stmt-to').value;

  if (!partyId) { showToast('يرجى اختيار الطرف', 'error'); return; }

  const party = type === 'customer'
    ? DB.customers.find(c => c.id === partyId)
    : DB.suppliers.find(s => s.id === partyId);
  if (!party) return;

  let entries = DB.ledger.filter(e => e.partyType === type && e.partyId === partyId);

  if (fromDate) entries = entries.filter(e => e.date >= fromDate);
  if (toDate) entries = entries.filter(e => e.date <= toDate);
  entries.sort((a, b) => new Date(a.date) - new Date(b.date));

  const result = document.getElementById('statement-result');
  const stmtBody = document.getElementById('stmt-body');

  // Header info
  document.getElementById('stmt-header-info').innerHTML = `
    <strong>${type === 'customer' ? '👥 كشف حساب الزبون' : '🏭 كشف حساب المورد'}:</strong> ${party.name}
    ${party.phone ? ` | 📞 ${party.phone}` : ''}
    ${party.address ? ` | 📍 ${party.address}` : ''}
    ${fromDate || toDate ? ` | 📅 ${fromDate ? 'من: ' + fmtDate(fromDate) : ''} ${toDate ? 'إلى: ' + fmtDate(toDate) : ''}` : ''}
  `;

  if (!entries.length) {
    stmtBody.innerHTML = '<tr><td colspan="6" class="empty-state">لا توجد حركات لهذه الفترة</td></tr>';
    document.getElementById('stmt-total-debit').textContent = '0';
    document.getElementById('stmt-total-credit').textContent = '0';
    document.getElementById('stmt-total-balance').textContent = '0';
    result.style.display = 'block';
    return;
  }

  // Opening balance
  let balance = party.opening || 0;
  let totalDebit = 0, totalCredit = 0;

  let rows = '';
  if (party.opening) {
    rows += `<tr><td>—</td><td>—</td><td>رصيد افتتاحي</td><td>${party.opening > 0 ? fmtMoney(party.opening) : '—'}</td><td>${party.opening < 0 ? fmtMoney(Math.abs(party.opening)) : '—'}</td><td>${fmtMoney(Math.abs(balance))}</td></tr>`;
  }

  entries.forEach((e, i) => {
    if (e.transType === 'debit') { balance += e.amount; totalDebit += e.amount; }
    else { balance -= e.amount; totalCredit += e.amount; }
    const balClass = balance > 0 ? 'text-debit' : balance < 0 ? 'text-credit' : '';
    rows += `<tr>
      <td>${i+1}</td>
      <td>${fmtDate(e.date)}</td>
      <td>${e.desc}</td>
      <td class="${e.transType === 'debit' ? 'text-debit' : ''}">${e.transType === 'debit' ? fmtMoney(e.amount) : '—'}</td>
      <td class="${e.transType === 'credit' ? 'text-credit' : ''}">${e.transType === 'credit' ? fmtMoney(e.amount) : '—'}</td>
      <td class="${balClass}">${fmtMoney(Math.abs(balance))} ${balance > 0 ? '(مدين)' : balance < 0 ? '(دائن)' : ''}</td>
    </tr>`;
  });

  stmtBody.innerHTML = rows;
  document.getElementById('stmt-total-debit').textContent = fmtMoney(totalDebit);
  document.getElementById('stmt-total-credit').textContent = fmtMoney(totalCredit);
  const balEl = document.getElementById('stmt-total-balance');
  balEl.textContent = fmtMoney(Math.abs(balance)) + (balance > 0 ? ' (مدين)' : balance < 0 ? ' (دائن)' : ' (مسدد)');
  balEl.className = balance > 0 ? 'amount-debit' : balance < 0 ? 'amount-credit' : '';
  result.style.display = 'block';
}

function printStatement() {
  const type = document.getElementById('stmt-party-type').value;
  const partyId = document.getElementById('stmt-party').value;
  if (!partyId) { showToast('يرجى عرض كشف الحساب أولاً', 'error'); return; }
  const party = type === 'customer' ? DB.customers.find(c => c.id === partyId) : DB.suppliers.find(s => s.id === partyId);
  if (!party) return;

  const table = document.getElementById('stmt-table');
  const debit = document.getElementById('stmt-total-debit').textContent;
  const credit = document.getElementById('stmt-total-credit').textContent;
  const balance = document.getElementById('stmt-total-balance').textContent;

  const html = `
    <div class="print-invoice">
      <div class="inv-header">
        <h1>${DB.settings.companyName}</h1>
        <h2>كشف حساب ${type === 'customer' ? 'الزبون' : 'المورد'}</h2>
        <p>${DB.settings.companyAddress} | ${DB.settings.companyPhone}</p>
      </div>
      <div class="inv-meta">
        <div class="inv-meta-block">
          <h3>${type === 'customer' ? 'الزبون' : 'المورد'}</h3>
          <p><strong>${party.name}</strong></p>
          ${party.phone ? `<p>📞 ${party.phone}</p>` : ''}
          ${party.address ? `<p>📍 ${party.address}</p>` : ''}
        </div>
        <div class="inv-meta-block">
          <h3>تاريخ الطباعة</h3>
          <p>${new Date().toLocaleDateString('ar-IQ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          <p>الوقت: ${new Date().toLocaleTimeString('ar-IQ')}</p>
        </div>
      </div>
      ${table.outerHTML}
      <div class="inv-summary">
        <div class="sum-row"><span>إجمالي المدين:</span><span>${debit}</span></div>
        <div class="sum-row"><span>إجمالي الدائن:</span><span>${credit}</span></div>
        <div class="sum-row final"><span>الرصيد النهائي:</span><span>${balance}</span></div>
      </div>
      <div class="inv-footer">
        <p>شكراً لتعاملكم معنا - ${DB.settings.companyName}</p>
      </div>
    </div>`;
  doPrint(html);
}

// ============ MOVEMENT ============
function updateMovementProducts() {
  const sel = document.getElementById('mov-product');
  sel.innerHTML = '<option value="">-- كل المنتجات --</option>' +
    DB.products.map(p => `<option value="${p.id}">${p.name} (${p.code})</option>`).join('');
}

function generateMovement() {
  const productId = document.getElementById('mov-product').value;
  const fromDate = document.getElementById('mov-from').value;
  const toDate = document.getElementById('mov-to').value;

  let movements = [];

  // From sales (out)
  DB.sales.forEach(sale => {
    sale.items.forEach(item => {
      if (!productId || item.productId === productId) {
        const p = DB.products.find(x => x.id === item.productId);
        movements.push({
          date: sale.date,
          productId: item.productId,
          productName: p ? p.name : '—',
          type: 'صادر',
          party: DB.customers.find(c => c.id === sale.customerId)?.name || '—',
          ref: sale.invoiceNo,
          qtyIn: 0,
          qtyOut: item.qty
        });
      }
    });
  });

  // From purchases (in)
  DB.purchases.forEach(pur => {
    pur.items.forEach(item => {
      if (!productId || item.productId === productId) {
        const p = DB.products.find(x => x.id === item.productId);
        movements.push({
          date: pur.date,
          productId: item.productId,
          productName: p ? p.name : '—',
          type: 'وارد',
          party: DB.suppliers.find(s => s.id === pur.supplierId)?.name || '—',
          ref: pur.invoiceNo,
          qtyIn: item.qty,
          qtyOut: 0
        });
      }
    });
  });

  // Filter by date
  if (fromDate) movements = movements.filter(m => m.date >= fromDate);
  if (toDate) movements = movements.filter(m => m.date <= toDate);
  movements.sort((a, b) => new Date(a.date) - new Date(b.date));

  const tbody = document.getElementById('movement-table-body');
  if (!movements.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state">لا توجد حركات لهذه الفترة</td></tr>';
    document.getElementById('movement-totals').style.display = 'none';
    return;
  }

  let balance = productId ? (DB.products.find(p => p.id === productId)?.qty || 0) : 0;
  // Calculate opening balance
  if (productId) {
    // Approximate balance: current + sold - purchased (after filters)
    const soldAfter = movements.filter(m => m.qtyOut > 0).reduce((s, m) => s + m.qtyOut, 0);
    const purchAfter = movements.filter(m => m.qtyIn > 0).reduce((s, m) => s + m.qtyIn, 0);
    balance = balance + soldAfter - purchAfter;
  }

  let totalIn = 0, totalOut = 0;
  tbody.innerHTML = movements.map((m, i) => {
    if (m.qtyIn > 0) balance += m.qtyIn; else balance -= m.qtyOut;
    totalIn += m.qtyIn; totalOut += m.qtyOut;
    const t = m.type === 'وارد' ? '<span class="badge badge-success">وارد</span>' : '<span class="badge badge-danger">صادر</span>';
    return `<tr>
      <td>${i+1}</td>
      <td>${fmtDate(m.date)}</td>
      <td>${m.productName}</td>
      <td>${t}</td>
      <td>${m.party}</td>
      <td class="text-credit">${m.qtyIn > 0 ? fmtNum(m.qtyIn) : '—'}</td>
      <td class="text-debit">${m.qtyOut > 0 ? fmtNum(m.qtyOut) : '—'}</td>
      <td>${fmtNum(balance)}</td>
    </tr>`;
  }).join('');

  document.getElementById('total-in').textContent = fmtNum(totalIn);
  document.getElementById('total-out').textContent = fmtNum(totalOut);
  document.getElementById('mov-balance').textContent = fmtNum(balance);
  document.getElementById('movement-totals').style.display = 'flex';
}

function printMovement() {
  const table = document.querySelector('#page-movement .data-table');
  const productId = document.getElementById('mov-product').value;
  const productName = productId ? DB.products.find(p => p.id === productId)?.name || 'كل المنتجات' : 'كل المنتجات';
  const html = `
    <div class="print-invoice">
      <div class="inv-header">
        <h1>${DB.settings.companyName}</h1>
        <h2>تقرير حركة المادة</h2>
        <p>المنتج: ${productName}</p>
      </div>
      ${table.outerHTML}
      <div class="inv-footer"><p>${DB.settings.companyName} | طُبع بتاريخ: ${new Date().toLocaleDateString('ar-IQ')}</p></div>
    </div>`;
  doPrint(html);
}

// ============ PRINT INVOICES ============
function printSaleInvoice(id) {
  const sale = DB.sales.find(s => s.id === id);
  if (!sale) return;
  const cust = DB.customers.find(c => c.id === sale.customerId);
  const itemsRows = sale.items.map(item => {
    const p = DB.products.find(x => x.id === item.productId);
    return `<tr>
      <td>${p ? p.name : '—'}</td>
      <td>${p ? p.unit : '—'}</td>
      <td>${fmtNum(item.qty)}</td>
      <td>${fmtMoney(item.unitPrice)}</td>
      <td>${item.discount}%</td>
      <td>${fmtMoney(item.total)}</td>
    </tr>`;
  }).join('');
  const html = `
    <div class="print-invoice">
      <div class="inv-header">
        <h1>${DB.settings.companyName}</h1>
        <h2>فاتورة مبيعات</h2>
        <p>${DB.settings.companyAddress} | ${DB.settings.companyPhone}</p>
      </div>
      <div class="inv-meta">
        <div class="inv-meta-block">
          <h3>بيانات الزبون</h3>
          <p><strong>${cust ? cust.name : '—'}</strong></p>
          ${cust?.phone ? `<p>📞 ${cust.phone}</p>` : ''}
          ${cust?.address ? `<p>📍 ${cust.address}</p>` : ''}
        </div>
        <div class="inv-meta-block">
          <h3>بيانات الفاتورة</h3>
          <p><strong>رقم الفاتورة:</strong> ${sale.invoiceNo}</p>
          <p><strong>التاريخ:</strong> ${fmtDate(sale.date)}</p>
          ${sale.notes ? `<p><strong>ملاحظات:</strong> ${sale.notes}</p>` : ''}
        </div>
      </div>
      <table>
        <thead><tr><th>المنتج</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الخصم</th><th>الإجمالي</th></tr></thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="inv-summary">
        <div class="sum-row"><span>المجموع:</span><span>${fmtMoney(sale.subtotal)}</span></div>
        <div class="sum-row"><span>الخصم:</span><span>${fmtMoney(sale.discount)}</span></div>
        <div class="sum-row final"><span>الإجمالي:</span><span>${fmtMoney(sale.total)}</span></div>
        <div class="sum-row"><span>المدفوع:</span><span>${fmtMoney(sale.paid)}</span></div>
        <div class="sum-row"><span>المتبقي:</span><span>${fmtMoney(sale.remaining)}</span></div>
      </div>
      <div class="stamp">
        <p>توقيع المستلم: __________________</p>
      </div>
      <div class="inv-footer"><p>${DB.settings.companyName} | شكراً لتعاملكم معنا</p></div>
    </div>`;
  doPrint(html);
}

function printPurchaseInvoice(id) {
  const pur = DB.purchases.find(p => p.id === id);
  if (!pur) return;
  const supp = DB.suppliers.find(s => s.id === pur.supplierId);
  const itemsRows = pur.items.map(item => {
    const p = DB.products.find(x => x.id === item.productId);
    return `<tr>
      <td>${p ? p.name : '—'}</td>
      <td>${p ? p.unit : '—'}</td>
      <td>${fmtNum(item.qty)}</td>
      <td>${fmtMoney(item.unitPrice)}</td>
      <td>${item.discount}%</td>
      <td>${fmtMoney(item.total)}</td>
    </tr>`;
  }).join('');
  const html = `
    <div class="print-invoice">
      <div class="inv-header">
        <h1>${DB.settings.companyName}</h1>
        <h2>فاتورة مشتريات</h2>
        <p>${DB.settings.companyAddress} | ${DB.settings.companyPhone}</p>
      </div>
      <div class="inv-meta">
        <div class="inv-meta-block">
          <h3>بيانات المورد</h3>
          <p><strong>${supp ? supp.name : '—'}</strong></p>
          ${supp?.phone ? `<p>📞 ${supp.phone}</p>` : ''}
          ${supp?.address ? `<p>📍 ${supp.address}</p>` : ''}
        </div>
        <div class="inv-meta-block">
          <h3>بيانات الفاتورة</h3>
          <p><strong>رقم الفاتورة:</strong> ${pur.invoiceNo}</p>
          <p><strong>التاريخ:</strong> ${fmtDate(pur.date)}</p>
        </div>
      </div>
      <table>
        <thead><tr><th>المنتج</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الخصم</th><th>الإجمالي</th></tr></thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="inv-summary">
        <div class="sum-row"><span>المجموع:</span><span>${fmtMoney(pur.subtotal)}</span></div>
        <div class="sum-row final"><span>الإجمالي:</span><span>${fmtMoney(pur.total)}</span></div>
        <div class="sum-row"><span>المدفوع:</span><span>${fmtMoney(pur.paid)}</span></div>
        <div class="sum-row"><span>المتبقي:</span><span>${fmtMoney(pur.remaining)}</span></div>
      </div>
      <div class="inv-footer"><p>${DB.settings.companyName} | سند مشتريات</p></div>
    </div>`;
  doPrint(html);
}

function printReceipt(id) {
  const r = DB.receipts.find(x => x.id === id);
  if (!r) return;
  const html = `
    <div class="print-invoice">
      <div class="inv-header">
        <h1>${DB.settings.companyName}</h1>
        <h2>وصل ${r.type}</h2>
        <p>${DB.settings.companyAddress} | ${DB.settings.companyPhone}</p>
      </div>
      <div class="inv-meta">
        <div class="inv-meta-block">
          <h3>رقم الوصل</h3>
          <p><strong>${r.receiptNo}</strong></p>
          <p>التاريخ: ${fmtDate(r.date)}</p>
        </div>
        <div class="inv-meta-block">
          <h3>${r.type === 'قبض' ? 'استلمنا من' : 'دفعنا إلى'}</h3>
          <p><strong>${r.partyName}</strong></p>
        </div>
      </div>
      <div style="background:#f8f9fa;border-radius:8px;padding:20px;margin:20px 0;border-right:4px solid #6366f1">
        <p style="font-size:18px;margin-bottom:10px"><strong>المبلغ:</strong> ${fmtMoney(r.amount)}</p>
        <p><strong>البيان:</strong> ${r.desc}</p>
      </div>
      <div class="stamp">
        <div style="display:flex;justify-content:space-between;margin-top:40px">
          <p>توقيع المستلم: __________________</p>
          <p>توقيع الدافع: __________________</p>
        </div>
      </div>
      <div class="inv-footer"><p>${DB.settings.companyName} | ${DB.settings.companyPhone}</p></div>
    </div>`;
  doPrint(html);
}

function printTable(tbodyId, title) {
  const tbody = document.getElementById(tbodyId);
  const table = tbody.closest('table');
  const html = `
    <div class="print-invoice">
      <div class="inv-header">
        <h1>${DB.settings.companyName}</h1>
        <h2>${title}</h2>
        <p>طُبع بتاريخ: ${new Date().toLocaleDateString('ar-IQ')}</p>
      </div>
      ${table.outerHTML}
      <div class="inv-footer"><p>${DB.settings.companyName}</p></div>
    </div>`;
  doPrint(html);
}

function doPrint(html) {
  const w = window.open('', '_blank', 'width=900,height=700');
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl">
    <head><meta charset="UTF-8"/>
    <link rel="preconnect" href="https://fonts.googleapis.com"/>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet"/>
    <link rel="stylesheet" href="${window.location.href.replace('index.html','').replace(/\/$/, '')}/style.css"/>
    <style>body{background:white!important;padding:0!important;margin:0!important;}</style>
    </head><body>${html}</body></html>`);
  w.document.close();
  w.onload = () => { w.focus(); w.print(); };
}

// ============ CONFIRM MODAL ============
function showConfirm(msg, callback) {
  document.getElementById('confirm-message').textContent = msg;
  const btn = document.getElementById('confirm-btn');
  btn.onclick = () => { closeConfirmModal(); callback(); };
  document.getElementById('confirmModal').classList.add('open');
}

function closeConfirmModal() { document.getElementById('confirmModal').classList.remove('open'); }

// ============ SELECT HELPERS ============
function populateCustomerSelect(elId) {
  const el = document.getElementById(elId);
  el.innerHTML = '<option value="">-- اختر الزبون --</option>' +
    DB.customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
}

function populateSupplierSelect(elId) {
  const el = document.getElementById(elId);
  el.innerHTML = '<option value="">-- اختر المورد --</option>' +
    DB.suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
}

function updateAllSelects() {
  // Update any open modals that might need refreshing
  renderCustomers();
  renderSuppliers();
  renderSales();
  renderPurchases();
}

// ============ FILTER HELPERS ============
function filterTable(input, tbodyId) {
  const term = input.value.toLowerCase();
  const tbody = document.getElementById(tbodyId);
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    if (tr.querySelector('.empty-state')) return;
    tr.style.display = tr.textContent.toLowerCase().includes(term) ? '' : 'none';
  });
}

function filterByDate(input, tbodyId) {
  const date = input.value;
  const tbody = document.getElementById(tbodyId);
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    if (tr.querySelector('.empty-state')) return;
    tr.style.display = !date || tr.textContent.includes(new Date(date).toLocaleDateString('ar-IQ')) ? '' : 'none';
  });
}

function filterByType(select, tbodyId) {
  const term = select.value;
  const tbody = document.getElementById(tbodyId);
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    if (tr.querySelector('.empty-state')) return;
    tr.style.display = !term || tr.textContent.includes(term) ? '' : 'none';
  });
}

function filterByCategory(select) {
  const cat = select.value;
  const tbody = document.getElementById('products-table-body');
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    if (tr.querySelector('.empty-state')) return;
    tr.style.display = !cat || tr.textContent.includes(cat) ? '' : 'none';
  });
}

// ============ SIDEBAR TOGGLE ============
document.getElementById('sidebarToggle').addEventListener('click', () => {
  const sidebar = document.getElementById('sidebar');
  const main = document.getElementById('mainContent');
  sidebar.classList.toggle('collapsed');
  main.classList.toggle('expanded');
});

document.getElementById('mobileMenuBtn').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('mobile-open');
});

// Nav items
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    switchPage(item.dataset.page);
  });
});

// Close modals on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.classList.remove('open');
    }
  });
});

// Global search
document.getElementById('globalSearch').addEventListener('input', function() {
  const term = this.value.toLowerCase().trim();
  if (!term) return;
  // Simple: just show toast with guidance
});

// ============ DEMO DATA ============
function loadDemoData() {
  if (DB.customers.length > 0) return; // Already has data

  // Customers
  const customers = [
    { id: genId(), name: 'أحمد محمد علي', phone: '07801234567', address: 'بغداد - الكرادة', opening: 500000, notes: '', createdAt: new Date().toISOString() },
    { id: genId(), name: 'سمير حسين خليل', phone: '07701234568', address: 'بغداد - المنصور', opening: 0, notes: '', createdAt: new Date().toISOString() },
    { id: genId(), name: 'خالد عبدالله رضا', phone: '07901234569', address: 'بصرة - الأصمعي', opening: 250000, notes: '', createdAt: new Date().toISOString() },
  ];
  DB.customers.push(...customers);

  // Suppliers
  const suppliers = [
    { id: genId(), name: 'شركة النور للتجارة', phone: '07801112233', address: 'بغداد - الجادرية', opening: 0, notes: '', createdAt: new Date().toISOString() },
    { id: genId(), name: 'مؤسسة الفجر للاستيراد', phone: '07701112234', address: 'أربيل', opening: 0, notes: '', createdAt: new Date().toISOString() },
  ];
  DB.suppliers.push(...suppliers);

  // Products
  const products = [
    { id: genId(), code: 'P001', name: 'تلفاز سامسونج 55"', category: 'إلكترونيات', unit: 'قطعة', buyPrice: 750000, sellPrice: 900000, qty: 15, minQty: 3, desc: '', createdAt: new Date().toISOString() },
    { id: genId(), code: 'P002', name: 'ثلاجة LG 18 قدم', category: 'أجهزة منزلية', unit: 'قطعة', buyPrice: 550000, sellPrice: 680000, qty: 8, minQty: 2, desc: '', createdAt: new Date().toISOString() },
    { id: genId(), code: 'P003', name: 'مكيف يونيون اير 2 طن', category: 'تكييف', unit: 'قطعة', buyPrice: 600000, sellPrice: 750000, qty: 2, minQty: 3, desc: '', createdAt: new Date().toISOString() },
    { id: genId(), code: 'P004', name: 'غسالة ملابس اوتوماتيك', category: 'أجهزة منزلية', unit: 'قطعة', buyPrice: 350000, sellPrice: 430000, qty: 12, minQty: 2, desc: '', createdAt: new Date().toISOString() },
    { id: genId(), code: 'P005', name: 'لاب توب HP Core i7', category: 'إلكترونيات', unit: 'قطعة', buyPrice: 1200000, sellPrice: 1450000, qty: 5, minQty: 2, desc: '', createdAt: new Date().toISOString() },
  ];
  DB.products.push(...products);

  // Opening balance ledger entries
  customers.forEach(c => {
    if (c.opening > 0) {
      addLedgerEntry('customer', c.id, 'debit', c.opening, 'رصيد افتتاحي', '2026-01-01');
    }
  });

  saveData();
  showToast('تم تحميل البيانات التجريبية بنجاح', 'info');
}

// ============ INIT ============
function init() {
  loadData();
  loadDemoData();
  updateClock();
  setInterval(updateClock, 1000);

  // Render all tables
  renderProducts();
  renderCustomers();
  renderSuppliers();
  renderSales();
  renderPurchases();
  renderReceipts();
  renderLedger();
  updateCategoryDatalist();
  updateStatementParties();
  updateMovementProducts();
  updateDashboard();

  // Set current page
  switchPage('dashboard');
}

window.addEventListener('DOMContentLoaded', init);
