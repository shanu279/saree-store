/**
 * build-index.js
 *
 * Reads every JSON file in content/products/ and produces:
 *   data/products-index.json  – full product array (newest first)
 *   data/search-index.json    – lightweight { id, q } pairs for client-side search
 *
 * Run: node scripts/build-index.js
 * Called by: .github/workflows/build-index.yml
 */

const fs   = require('fs');
const path = require('path');

const PRODUCTS_DIR = path.resolve(__dirname, '../content/products');
const DATA_DIR     = path.resolve(__dirname, '../data');

// Ensure output directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Read and parse all product JSON files
const files    = fs.readdirSync(PRODUCTS_DIR).filter(f => f.endsWith('.json'));
const products = [];

for (const file of files) {
  try {
    const raw     = fs.readFileSync(path.join(PRODUCTS_DIR, file), 'utf-8');
    const product = JSON.parse(raw);
    products.push(product);
  } catch (err) {
    console.warn(`⚠  Skipping ${file}: ${err.message}`);
  }
}

// Sort newest first (by createdAt, then by file name as fallback)
products.sort((a, b) => {
  const da = a.createdAt ? new Date(a.createdAt) : new Date(0);
  const db = b.createdAt ? new Date(b.createdAt) : new Date(0);
  if (db - da !== 0) return db - da;
  return (a.id || '').localeCompare(b.id || '');
});

// ── Write full index ─────────────────────────────────────────
fs.writeFileSync(
  path.join(DATA_DIR, 'products-index.json'),
  JSON.stringify(products, null, 2),
  'utf-8',
);

// ── Write lightweight search index ──────────────────────────
const searchIndex = products.map(p => ({
  id: p.id,
  q: [
    p.name, p.type, p.fabric, p.color, p.border,
    ...(p.occasion || []),
    ...(p.work     || []),
    ...(p.tags     || []),
  ].filter(Boolean).join(' ').toLowerCase(),
}));

fs.writeFileSync(
  path.join(DATA_DIR, 'search-index.json'),
  JSON.stringify(searchIndex, null, 2),
  'utf-8',
);

console.log(`✓  Built index with ${products.length} product(s).`);
if (products.length > 0) {
  const ids = products.slice(0, 5).map(p => p.id).join(', ');
  console.log(`   First products: ${ids}${products.length > 5 ? ', …' : ''}`);
}
