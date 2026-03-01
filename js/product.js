/* ============================================================
   SAREE STORE – PRODUCT DETAIL PAGE (product.js)
   Reads ?id= from URL, finds product in index, renders
   gallery, attributes, UPI QR code, and WhatsApp link.
   ============================================================ */

const CONFIG = {
  VPA: 'yourupi@bank',           // ← replace with your UPI ID
  PAYEE_NAME: 'Saree Store',     // ← replace with your name
  WHATSAPP: '919999999999',      // ← replace with 91XXXXXXXXXX
  INDEX_URL: 'data/products-index.json',
};

/* ── Bootstrap ─────────────────────────────────────────────── */
async function init() {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) { showError('No product ID specified.'); return; }

  try {
    const res = await fetch(CONFIG.INDEX_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const products = await res.json();
    const product  = products.find(p => p.id === id);
    if (!product) { showError(`Product "${escHtml(id)}" not found.`); return; }
    renderProduct(product);
  } catch (err) {
    showError(`Could not load product (${err.message}). Please try again later.`);
  }
}

/* ── Render product ─────────────────────────────────────────── */
function renderProduct(p) {
  document.title = `${p.name} – Saree Store`;
  const bc = document.getElementById('breadcrumbName');
  if (bc) bc.textContent = p.name;

  const orig = p.originalPrice && p.originalPrice > p.price ? p.originalPrice : null;
  const disc = p.discount || (orig ? Math.round((1 - p.price / orig) * 100) : 0);

  const attrs = [
    ['Type',     p.type],
    ['Fabric',   p.fabric],
    ['Color',    p.color],
    ['Border',   p.border],
    ['Length',   p.length ? `${p.length} m` : null],
    ['Occasion', (p.occasion || []).join(', ') || null],
    ['Work',     (p.work     || []).join(', ') || null],
    ['Blouse',   p.blouseIncluded ? 'Included' : 'Not Included'],
    ['Product ID', p.id],
  ].filter(([, v]) => v);

  const mainImg = (p.images && p.images[0]) ? p.images[0] : 'assets/images/products/placeholder.svg';

  document.getElementById('productPage').innerHTML = `
    <div class="product-detail">

      <!-- Gallery -->
      <div class="product-gallery">
        <div class="gallery-main">
          <img id="mainImage" src="${escHtml(mainImg)}" alt="${escHtml(p.name)}" />
          ${!p.inStock ? '<div class="oos-overlay">Out of Stock</div>' : ''}
        </div>
        ${(p.images || []).length > 1 ? `
          <div class="gallery-thumbs">
            ${p.images.map((img, i) => `
              <button class="thumb ${i === 0 ? 'active' : ''}" data-img="${escHtml(img)}"
                      aria-label="View image ${i + 1}">
                <img src="${escHtml(img)}" alt="${escHtml(p.name)} ${i + 1}" loading="lazy" />
              </button>`).join('')}
          </div>` : ''}
      </div>

      <!-- Info -->
      <div class="product-info">
        <p class="product-meta-top">${escHtml([p.type, p.fabric].filter(Boolean).join(' · '))}</p>
        <h1 class="product-name">${escHtml(p.name)}</h1>

        <div class="product-pricing">
          <span class="price-now lg">&#8377;${fmt(p.price)}</span>
          ${orig ? `<span class="price-was">&#8377;${fmt(orig)}</span>` : ''}
          ${disc >= 5 ? `<span class="discount-pill">-${disc}% OFF</span>` : ''}
        </div>

        <ul class="product-attrs">
          ${attrs.map(([k, v]) => `
            <li>
              <span class="attr-k">${escHtml(k)}</span>
              <span class="attr-v">${escHtml(v)}</span>
            </li>`).join('')}
        </ul>

        ${(p.tags || []).length ? `
          <div class="product-tags">
            ${p.tags.map(t => `<span class="tag">${escHtml(t)}</span>`).join('')}
          </div>` : ''}

        <!-- Order section -->
        <div class="order-section">
          <h2 class="order-heading">Order This Saree</h2>

          ${p.inStock ? `
            <!-- WhatsApp -->
            <a href="${buildWaLink(p)}" target="_blank" rel="noopener noreferrer" class="btn-whatsapp">
              ${waIcon()}
              Order on WhatsApp
            </a>

            <!-- UPI QR -->
            <div class="upi-section">
              <h3>Pay via UPI</h3>
              <p class="upi-hint">Scan with any UPI app – amount &amp; note are pre-filled.</p>
              <div id="upiQR" class="upi-qr"></div>
              <div class="upi-id-row">
                <span class="upi-label">UPI ID</span>
                <span class="upi-value" id="upiVal">${escHtml(CONFIG.VPA)}</span>
                <button class="btn-copy" id="copyUpi">Copy</button>
              </div>
              <p class="upi-note">
                After payment, send screenshot + Product ID <strong>${escHtml(p.id)}</strong> on WhatsApp.
              </p>
              <a href="${buildWaLink(p, true)}" target="_blank" rel="noopener noreferrer" class="btn-link-small">
                Send screenshot via WhatsApp &#8594;
              </a>
            </div>` : `
            <p class="oos-notice">
              This product is currently out of stock.
              <a href="index.html">Browse other sarees</a>
            </p>`}
        </div>
      </div>
    </div>`;

  // Gallery thumb switcher
  document.querySelectorAll('.thumb').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('mainImage').src = btn.dataset.img;
      document.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Generate QR + copy button
  if (p.inStock) {
    generateQR(p);
    document.getElementById('copyUpi').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(CONFIG.VPA);
        const btn = document.getElementById('copyUpi');
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 2200);
      } catch {
        // Fallback for browsers that block clipboard
        prompt('Copy your UPI ID:', CONFIG.VPA);
      }
    });
  }
}

/* ── UPI QR generation ─────────────────────────────────────── */
function generateQR(p) {
  const note    = `Order ${p.id} - ${p.name}`.substring(0, 100);
  const upiLink = [
    'upi://pay',
    `?pa=${encodeURIComponent(CONFIG.VPA)}`,
    `&pn=${encodeURIComponent(CONFIG.PAYEE_NAME)}`,
    `&am=${encodeURIComponent(p.price)}`,
    `&cu=INR`,
    `&tn=${encodeURIComponent(note)}`,
  ].join('');

  const container = document.getElementById('upiQR');
  if (!container) return;

  /* QRCode is loaded via CDN in product.html */
  if (typeof QRCode === 'undefined') {
    container.innerHTML = `<p style="font-size:0.8rem;color:#888">QR library not loaded. Use UPI ID above.</p>`;
    return;
  }

  new QRCode(container, {
    text: upiLink,
    width: 200,
    height: 200,
    colorDark: '#1A1010',
    colorLight: '#FFFFFF',
    correctLevel: QRCode.CorrectLevel.M,
  });
}

/* ── WhatsApp link builder ──────────────────────────────────── */
function buildWaLink(p, afterPayment = false) {
  const msg = afterPayment
    ? `Hi! I have paid for:\n*${p.name}* (ID: ${p.id})\nPrice: ₹${fmt(p.price)}\n\nSharing payment screenshot now.`
    : `Hi! I'd like to order:\n\n*${p.name}*\nProduct ID: ${p.id}\nPrice: ₹${fmt(p.price)}\n\nPlease confirm availability.`;
  return `https://wa.me/${CONFIG.WHATSAPP}?text=${encodeURIComponent(msg)}`;
}

/* ── Error page ─────────────────────────────────────────────── */
function showError(msg) {
  document.getElementById('productPage').innerHTML = `
    <div class="error-page">
      <p class="error-msg">${msg}</p>
      <a href="index.html" class="btn-primary">&#8592; Back to store</a>
    </div>`;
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
function waIcon() {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15
      -.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475
      -.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52
      .149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207
      -.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372
      -.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2
      5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085
      1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m
      -5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374
      a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988
      2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815
      11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l
      6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821
      11.821 0 00-3.48-8.413z"/>
  </svg>`;
}

/* ── Start ─────────────────────────────────────────────────── */
init();
