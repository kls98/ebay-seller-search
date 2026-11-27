// eBay UK saved-sellers search. Zero dependencies, needs Node 18+.
// Run:  node server.js   then open http://localhost:3001
// Offline demo (no eBay keys):  MOCK=1 node server.js

const http = require('http');
const fs = require('fs');
const path = require('path');

// ---- tiny .env loader ----
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#')) process.env[m[1]] ??= m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const PORT = process.env.PORT || 3001;
const MOCK = process.env.MOCK === '1';
const SELLERS_FILE = path.join(__dirname, 'sellers.txt');
const API = 'https://api.ebay.com';
const MARKETPLACE = 'EBAY_GB';

// ---- sellers list ----
// Each line: "username  # optional note". Commas also separate names.
// Strip the comment per line first, so commas inside a note don't create fake sellers.
function parseEntries(text) {
  const out = [], seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    const hash = line.indexOf('#');
    const names = (hash < 0 ? line : line.slice(0, hash)).split(',').map(s => s.trim()).filter(Boolean);
    const note = hash < 0 ? '' : line.slice(hash + 1).trim();
    for (const name of names) {
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ name, note: names.length === 1 ? note : '' });
    }
  }
  return out;
}
const readEntries = () => {
  try { return parseEntries(fs.readFileSync(SELLERS_FILE, 'utf8')); } catch { return []; }
};
const readSellers = () => readEntries().map(e => e.name);
const writeEntries = entries => fs.writeFileSync(SELLERS_FILE,
  '# one eBay username per line, optional "# note" after it\n' +
  entries.map(e => e.note ? `${e.name}  # ${e.note}` : e.name).join('\n') + '\n');

// eBay occasionally returns HTML/empty bodies on errors; don't crash on JSON.parse.
async function readJson(r) {
  const text = await r.text();
  try { return JSON.parse(text); } catch { return { raw: text.slice(0, 300) }; }
}

// ---- OAuth app token (cached ~2h) ----
let token = null, tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp - 60_000) return token;
  const id = process.env.EBAY_CLIENT_ID, secret = process.env.EBAY_CLIENT_SECRET;
  if (!id || !secret) throw new Error('Missing EBAY_CLIENT_ID / EBAY_CLIENT_SECRET in .env');
  const r = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'),
    },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent(`${API}/oauth/api_scope`),
  });
  const j = await readJson(r);
  if (!r.ok) throw new Error(`Token error ${r.status}: ${j.error_description || JSON.stringify(j)}`);
  token = j.access_token;
  tokenExp = Date.now() + j.expires_in * 1000;
  return token;
}

// ---- search ----
function normalise(it) {
  const ship = it.shippingOptions?.[0]?.shippingCost;
  // Auction-only listings often have no `price`, just `currentBidPrice`.
  const priceObj = it.price || it.currentBidPrice;
  const price = parseFloat(priceObj?.value ?? 'NaN');
  const shipping = ship ? parseFloat(ship.value) : null; // null = unknown / calculated
  return {
    id: it.itemId,
    title: it.title,
    price,
    shipping,
    total: price + (shipping ?? 0),
    shippingKnown: shipping !== null,
    currency: priceObj?.currency || 'GBP',
    seller: it.seller?.username,
    feedback: it.seller?.feedbackPercentage,
    condition: it.condition,
    url: it.itemWebUrl,
    image: it.image?.imageUrl,
    epid: it.epid || null,
    buyingOptions: it.buyingOptions || [],
  };
}

async function searchChunk(sellers, q, opts, tok) {
  const filters = [
    `sellers:{${sellers.join('|')}}`,
    'deliveryCountry:GB',
    'buyingOptions:{FIXED_PRICE|AUCTION|BEST_OFFER}',
  ];
  if (opts.maxPrice) filters.push(`price:[..${opts.maxPrice}]`, 'priceCurrency:GBP');
  if (opts.condition === 'NEW') filters.push('conditions:{NEW}');
  if (opts.condition === 'USED') filters.push('conditions:{USED}');

  const items = [];
  const pages = Math.max(1, Math.min(5, opts.pages || 2));
  for (let p = 0; p < pages; p++) {
    const url = `${API}/buy/browse/v1/item_summary/search?q=${encodeURIComponent(q)}` +
      `&filter=${encodeURIComponent(filters.join(','))}&sort=price&limit=200&offset=${p * 200}`;
    const r = await fetch(url, {
      headers: {
        Authorization: `Bearer ${tok}`,
        'X-EBAY-C-MARKETPLACE-ID': MARKETPLACE,
        'X-EBAY-C-ENDUSERCTX': 'contextualLocation=country%3DGB',
      },
    });
    const j = await readJson(r);
    if (!r.ok) throw new Error(`Search error ${r.status}: ${j.errors?.[0]?.message || JSON.stringify(j)}`);
    items.push(...(j.itemSummaries || []));
    if (!j.next) break;
  }
  return items;
}

async function search(q, opts) {
  const sellers = readSellers();
  if (!sellers.length) throw new Error('No sellers saved yet. Add some in the Sellers box.');
  if (MOCK) return { sellers: sellers.length, items: mockItems(q, sellers) };
  const tok = await getToken();
  const all = [];
  for (let i = 0; i < sellers.length; i += 250) { // API max is 250 sellers per call
    all.push(...await searchChunk(sellers.slice(i, i + 250), q, opts, tok));
  }
  return { sellers: sellers.length, items: all.map(normalise).filter(i => Number.isFinite(i.price)) };
}

function mockItems(q, sellers) {
  const out = [];
  sellers.slice(0, 6).forEach((s, i) => {
    const base = 100 + (i % 3) * 120; // some sellers charge ~2-3x
    out.push({ id: `m${i}a`, title: `${q} RTX-3060 12GB`, price: base, shipping: i % 2 ? 4.99 : 0, total: base + (i % 2 ? 4.99 : 0), shippingKnown: true, currency: 'GBP', seller: s, feedback: '99.' + i, condition: 'Used', url: '#', epid: null, buyingOptions: ['FIXED_PRICE'] });
    out.push({ id: `m${i}b`, title: `${q} DDR4-3200 16GB kit`, price: 30 + i * 7, shipping: null, total: 30 + i * 7, shippingKnown: false, currency: 'GBP', seller: s, feedback: '98.5', condition: 'New', url: '#', epid: null, buyingOptions: ['FIXED_PRICE'] });
  });
  return out.sort((a, b) => a.total - b.total);
}

// ---- http ----
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (u.pathname === '/api/search') {
      const q = (u.searchParams.get('q') || '').trim();
      if (!q) return send(res, 400, { error: 'Enter a search term' });
      const data = await search(q, {
        maxPrice: parseFloat(u.searchParams.get('maxPrice')) || null,
        condition: u.searchParams.get('condition') || '',
        pages: parseInt(u.searchParams.get('pages')) || 2,
      });
      return send(res, 200, data);
    }
    if (u.pathname === '/api/config') {
      // Without real keys the page falls back to "open on eBay" link mode.
      const id = process.env.EBAY_CLIENT_ID || '', secret = process.env.EBAY_CLIENT_SECRET || '';
      const hasKeys = !!id && !!secret && id !== 'your-app-id';
      return send(res, 200, { apiMode: MOCK || hasKeys });
    }
    if (u.pathname === '/api/sellers' && req.method === 'GET') {
      const entries = readEntries();
      return send(res, 200, { sellers: entries.map(e => e.name), entries });
    }
    if (u.pathname === '/api/sellers' && req.method === 'POST') {
      let body = '';
      for await (const c of req) body += c;
      const entries = parseEntries(JSON.parse(body).text || '');
      writeEntries(entries);
      return send(res, 200, { sellers: entries.map(e => e.name), entries });
    }
    const file = path.join(__dirname, 'public', u.pathname === '/' ? 'index.html' : u.pathname);
    if (!file.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(file)) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, fs.readFileSync(file), 'text/html; charset=utf-8');
  } catch (e) {
    send(res, 500, { error: e.message });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Running at http://localhost:${PORT}${MOCK ? '  (MOCK MODE)' : ''}`));
