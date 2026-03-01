/* ============================================================
   SAREE STORE – STOREFRONT (app.js)
   Loads data/products-index.json, renders grid with
   filters, search, sorting, and pagination.
   ============================================================ */

const CONFIG = {
  VPA: 'yourupi@bank',           // ← replace with your UPI ID
  PAYEE_NAME: 'Saree Store',     // ← replace with your name
  WHATSAPP: '919999999999',      // ← replace with 91XXXXXXXXXX
  INDEX_URL: 'data/products-index.json',
  PER_PAGE: 24,
};

/* ── State ─────────────────────────────────────────────────── */
const state = {
  all:      [],   // all products loaded from JSON
  filtered: [],   // after filters + search applied
  page:     1,
  sort:     'newest',
  search:   '',
  filters: {
    inStock:  false,
    priceMin: '',
    priceMax: '',
    discount: 0,
    type:     new Set(),
    fabric:   new Set(),
    color:    new Set(),
    border:   new Set(),
    length:   new Set(),
    occasion: new Set(),
    work:     new Set(),
  },
};

/* ── Bootstrap ─────────────────────────────────────────────── */
async function init() {
  try {
    const res = await fetch(CONFIG.INDEX_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.all = await res.json();
    buildDynamicFilters(state.all);
    bindEvents();
    applyAndRender();
  } catch (err) {
    document.getElementById('productGrid').innerHTML =
      `<p class="error-msg">Could not load products (${err.message}). Please try again later.</p>`;
    document.getElementById('resultCount').textContent = '';
  }
}

/* ── Build dynamic filter checkboxes from data ─────────────── */
function buildDynamicFilters(products) {
  const vals = {
    type: new Set(), fabric: new Set(), color: new Set(),
    border: new Set(), length: new Set(), occasion: new Set(), work: new Set(),
  };

  products.forEach(p => {
    if (p.type)   vals.type.add(p.type);
    if (p.fabric) vals.fabric.add(p.fabric);
    if (p.color)  vals.color.add(p.color);
    if (p.border) vals.border.add(p.border);
    if (p.length) vals.length.add(String(p.length));
    (p.occasion || []).forEach(v => vals.occasion.add(v));
    (p.work     || []).forEach(v => vals.work.add(v));
  });

  const defs = [
    { id: 'filterType',    key: 'type',    label: 'Type' },
    { id: 'filterFabric',  key: 'fabric',  label: 'Fabric' },
    { id: 'filterColor',   key: 'color',   label: 'Color' },
    { id: 'filterBorder',  key: 'border',  label: 'Border Style' },
    { id: 'filterLength',  key: 'length',  label: 'Length (m)' },
    { id: 'filterOccasion',key: 'occasion',label: 'Occasion' },
    { id: 'filterWork',    key: 'work',    label: 'Work' },
  ];

  defs.forEach(({ id, key, label }) => {
    const el = document.getElementById(id);
    const opts = [...vals[key]].sort();
    if (!opts.length) { el.hidden = true; return; }
    el.innerHTML = `
      <h3 class="filter-heading">${label}</h3>
      <div class="filter-options">
        ${opts.map(v => `
          <label class="checkbox-label">
            <input type="checkbox" data-filter="${key}" value="${escHtml(v)}" />
            ${escHtml(v)}
          </label>`).join('')}
      </div>`;
  });

  // Set price slider max
  const maxP = Math.max(0, ...products.map(p => p.price || 0));
  const slider = document.getElementById('priceRange');
  if (slider) { slider.max = Math.ceil(maxP / 1000) * 1000 + 1000; slider.value = slider.max; }
}

/* ── Filter + search + sort → render ───────────────────────── */
function applyAndRender() {
  const f = state.filters;

  state.filtered = state.all.filter(p => {
    // Text search
    if (state.search) {
      const q = state.search.toLowerCase();
      const hay = [p.name, p.type, p.fabric, p.color, p.border,
        ...(p.occasion || []), ...(p.work || []), ...(p.tags || []),
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    // In stock
    if (f.inStock && !p.inStock) return false;
    // Price
    const price = p.price || 0;
    if (f.priceMin !== '' && price < +f.priceMin) return false;
    if (f.priceMax !== '' && price > +f.priceMax) return false;
    // Discount
    if (f.discount > 0 && (p.discount || 0) < f.discount) return false;
    // Scalar filters
    for (const k of ['type', 'fabric', 'color', 'border', 'length']) {
      if (f[k].size && !f[k].has(String(p[k] || ''))) return false;
    }
    // Array filters
    for (const k of ['occasion', 'work']) {
      if (f[k].size) {
        const arr = p[k] || [];
        if (![...f[k]].some(v => arr.includes(v))) return false;
      }
    }
    return true;
  });

  sortProducts(state.filtered);
  state.page = 1;
  renderAll();
}

function sortProducts(arr) {
  switch (state.sort) {
    case 'price-asc':     arr.sort((a, b) => (a.price||0) - (b.price||0)); break;
    case 'price-desc':    arr.sort((a, b) => (b.price||0) - (a.price||0)); break;
    case 'discount-desc': arr.sort((a, b) => (b.discount||0) - (a.discount||0)); break;
    case 'name-asc':      arr.sort((a, b) => (a.name||'').localeCompare(b.name||'')); break;
    default:              arr.sort((a, b) => new Date(b.createdAt||0) - new Date(a.createdAt||0));
  }
}

/* ── Render helpers ─────────────────────────────────────────── */
function renderAll() {
  renderGrid();
  renderPagination();
  renderActiveFilters();
  updateResultCount();
}

function renderGrid() {
  const grid = document.getElementById('productGrid');
  const start = (state.page - 1) * CONFIG.PER_PAGE;
  const slice = state.filtered.slice(start, start + CONFIG.PER_PAGE);

  if (!slice.length) {
    grid.innerHTML = state.filtered.length === 0
      ? `<p class="empty-msg">No products match your filters.
           <button class="btn-text" onclick="clearAllFilters()">Clear filters</button></p>`
      : '<p class="loading-msg">No products on this page.</p>';
    return;
  }

  grid.innerHTML = slice.map(p => cardHtml(p)).join('');
}

function cardHtml(p) {
  const img  = (p.images && p.images[0]) ? p.images[0] : 'assets/images/products/placeholder.svg';
  const orig = p.originalPrice && p.originalPrice > p.price ? p.originalPrice : null;
  const disc = p.discount || (orig ? Math.round((1 - p.price / orig) * 100) : 0);

  return `
    <article class="product-card" role="listitem">
      <a href="product.html?id=${encodeURIComponent(p.id)}" class="card-image-link">
        ${!p.inStock           ? '<span class="badge badge-oos">Out of Stock</span>' : ''}
        ${disc >= 10           ? `<span class="badge badge-disc">-${disc}%</span>` : ''}
        <img src="${escHtml(img)}" alt="${escHtml(p.name)}" loading="lazy" />
      </a>
      <div class="card-body">
        <p class="card-meta">${escHtml([p.type, p.fabric].filter(Boolean).join(' · '))}</p>
        <h2 class="card-name">
          <a href="product.html?id=${encodeURIComponent(p.id)}">${escHtml(p.name)}</a>
        </h2>
        <div class="card-price">
          <span class="price-now">&#8377;${fmt(p.price)}</span>
          ${orig ? `<span class="price-was">&#8377;${fmt(orig)}</span>` : ''}
        </div>
        <a href="product.html?id=${encodeURIComponent(p.id)}" class="btn-card">View Details</a>
      </div>
    </article>`;
}

/* ── Pagination ─────────────────────────────────────────────── */
function renderPagination() {
  const total = Math.ceil(state.filtered.length / CONFIG.PER_PAGE);
  const nav   = document.getElementById('pagination');
  if (total <= 1) { nav.innerHTML = ''; return; }

  let html = '';
  if (state.page > 1) html += `<button class="page-btn" data-page="${state.page - 1}">&#8249; Prev</button>`;

  pageRange(state.page, total).forEach(p => {
    html += p === '…'
      ? '<span class="page-ellipsis">&#8230;</span>'
      : `<button class="page-btn${p === state.page ? ' active' : ''}" data-page="${p}">${p}</button>`;
  });

  if (state.page < total) html += `<button class="page-btn" data-page="${state.page + 1}">Next &#8250;</button>`;
  nav.innerHTML = html;
}

function pageRange(cur, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4)          return [1, 2, 3, 4, 5, '…', total];
  if (cur >= total - 3)  return [1, '…', total-4, total-3, total-2, total-1, total];
  return [1, '…', cur-1, cur, cur+1, '…', total];
}

/* ── Active filter chips ───────────────────────────────────── */
function renderActiveFilters() {
  const f = state.filters;
  const chips = [];

  const add = (label, action) => chips.push({ label, action });

  if (state.search)
    add(`"${state.search}"`, () => { state.search = ''; document.getElementById('searchInput').value = ''; document.getElementById('searchClear').hidden = true; applyAndRender(); });
  if (f.inStock)
    add('In Stock', () => { f.inStock = false; document.getElementById('inStockOnly').checked = false; applyAndRender(); });
  if (f.priceMin !== '')
    add(`From ₹${fmt(+f.priceMin)}`, () => { f.priceMin = ''; document.getElementById('priceMin').value = ''; applyAndRender(); });
  if (f.priceMax !== '')
    add(`Up to ₹${fmt(+f.priceMax)}`, () => { f.priceMax = ''; document.getElementById('priceMax').value = ''; applyAndRender(); });
  if (f.discount > 0)
    add(`${f.discount}%+ off`, () => { f.discount = 0; document.querySelector('input[name="discount"][value="0"]').checked = true; applyAndRender(); });

  for (const k of ['type', 'fabric', 'color', 'border', 'length', 'occasion', 'work']) {
    f[k].forEach(v => {
      add(v, () => {
        f[k].delete(v);
        const cb = document.querySelector(`input[data-filter="${k}"][value="${CSS.escape(v)}"]`);
        if (cb) cb.checked = false;
        applyAndRender();
      });
    });
  }

  const el = document.getElementById('activeFilters');
  if (!chips.length) { el.innerHTML = ''; return; }

  el.innerHTML = `<div class="chips-row">${chips.map((c, i) =>
    `<button class="chip" data-ci="${i}">${escHtml(c.label)} &#10005;</button>`).join('')}</div>`;

  el.querySelectorAll('.chip').forEach(btn =>
    btn.addEventListener('click', chips[+btn.dataset.ci].action));
}

function updateResultCount() {
  const n = state.filtered.length;
  document.getElementById('resultCount').textContent =
    n === 0 ? 'No products found'
             : `${n.toLocaleString('en-IN')} product${n !== 1 ? 's' : ''} found`;
}

/* ── Clear all ─────────────────────────────────────────────── */
function clearAllFilters() {
  const f = state.filters;
  f.inStock = false; f.priceMin = ''; f.priceMax = ''; f.discount = 0;
  for (const k of ['type','fabric','color','border','length','occasion','work']) f[k].clear();
  state.search = '';

  document.getElementById('inStockOnly').checked = false;
  document.getElementById('priceMin').value = '';
  document.getElementById('priceMax').value = '';
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').hidden = true;
  document.querySelectorAll('input[name="discount"]').forEach((r, i) => r.checked = i === 0);
  document.querySelectorAll('input[data-filter]').forEach(cb => cb.checked = false);

  applyAndRender();
}

/* ── Event binding ─────────────────────────────────────────── */
function bindEvents() {
  // Search
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  searchInput.addEventListener('input', () => {
    state.search = searchInput.value.trim();
    searchClear.hidden = !state.search;
    applyAndRender();
  });
  searchClear.addEventListener('click', () => {
    searchInput.value = ''; state.search = ''; searchClear.hidden = true; applyAndRender();
  });

  // Sort
  document.getElementById('sortSelect').addEventListener('change', e => {
    state.sort = e.target.value;
    sortProducts(state.filtered);
    state.page = 1;
    renderGrid();
    renderPagination();
  });

  // In Stock
  document.getElementById('inStockOnly').addEventListener('change', e => {
    state.filters.inStock = e.target.checked; applyAndRender();
  });

  // Price inputs
  document.getElementById('priceMin').addEventListener('change', e => {
    state.filters.priceMin = e.target.value; applyAndRender();
  });
  document.getElementById('priceMax').addEventListener('change', e => {
    state.filters.priceMax = e.target.value;
    const s = document.getElementById('priceRange');
    if (s && e.target.value) s.value = e.target.value;
    applyAndRender();
  });

  // Price slider (debounced)
  let sliderTimer;
  document.getElementById('priceRange').addEventListener('input', e => {
    document.getElementById('priceMax').value = e.target.value;
    state.filters.priceMax = e.target.value;
    clearTimeout(sliderTimer);
    sliderTimer = setTimeout(applyAndRender, 350);
  });

  // Discount radios
  document.querySelectorAll('input[name="discount"]').forEach(r =>
    r.addEventListener('change', e => { state.filters.discount = +e.target.value; applyAndRender(); }));

  // Dynamic checkboxes (event delegation on sidebar)
  document.getElementById('filterSidebar').addEventListener('change', e => {
    const el = e.target;
    if (!el.matches('input[data-filter]')) return;
    const k = el.dataset.filter;
    if (el.checked) state.filters[k].add(el.value);
    else            state.filters[k].delete(el.value);
    applyAndRender();
  });

  // Pagination (event delegation)
  document.getElementById('pagination').addEventListener('click', e => {
    const btn = e.target.closest('[data-page]');
    if (!btn) return;
    state.page = +btn.dataset.page;
    renderGrid();
    renderPagination();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Clear all button
  document.getElementById('clearAll').addEventListener('click', clearAllFilters);

  // Mobile filter drawer
  const filterToggle  = document.getElementById('filterToggle');
  const filterSidebar = document.getElementById('filterSidebar');
  const filterOverlay = document.getElementById('filterOverlay');
  const sidebarClose  = document.getElementById('sidebarClose');

  function openDrawer() {
    filterSidebar.classList.add('open');
    filterOverlay.classList.add('active');
    document.body.style.overflow = 'hidden';
    filterToggle.setAttribute('aria-expanded', 'true');
  }
  function closeDrawer() {
    filterSidebar.classList.remove('open');
    filterOverlay.classList.remove('active');
    document.body.style.overflow = '';
    filterToggle.setAttribute('aria-expanded', 'false');
  }

  filterToggle.addEventListener('click', openDrawer);
  sidebarClose.addEventListener('click', closeDrawer);
  filterOverlay.addEventListener('click', closeDrawer);
}

/* ── Utilities ─────────────────────────────────────────────── */
function fmt(n) {
  return Number(n).toLocaleString('en-IN');
}
function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ── Start ─────────────────────────────────────────────────── */
init();
