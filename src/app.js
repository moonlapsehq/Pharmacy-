import { SITE, DISCOUNT_CONFIG } from '../data.js';
// Written by build.mjs from the dashboard's published catalog (or the sample in data.js).
import { CATEGORIES, PRODUCTS, MEMBER_PCT } from '../catalog.js';
// The standard member discount, for wording; prices use each product's own rate.
const PCT = `${MEMBER_PCT}%`;
import {
  money,
  isItemDiscountEligible,
  memberRate,
  pctLabel,
  calculateTotals,
  cartFingerprint,
  stableOrderRef,
  buildWhatsAppMessage,
  whatsAppUrl,
} from './order.js';
import { validateRxFile, formatBytes } from './rx.js';
import { productCard, productMedia, hasPrice, askPriceUrl } from './card.js';

const STORAGE = {
  cart: 'jp_cart_v1',
  auth: 'jp_auth_v1',
  orders: 'jp_orders_v1',
  rx: 'jp_rx_v1',
  orderRefSession: 'jp_active_order_ref_v1',
};

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const ic = (id) => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;

const readJson = (store, key, fallback) => {
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (store, key, val) => {
  try {
    store.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
};

function getAuth() {
  return readJson(localStorage, STORAGE.auth, { loggedIn: false, user: null, accounts: [] });
}
function setAuth(next) {
  writeJson(localStorage, STORAGE.auth, next);
  syncGlobalUI();
}
function isMember() {
  const auth = getAuth();
  return Boolean(auth.loggedIn && auth.user);
}

function getCart() {
  const saved = readJson(localStorage, STORAGE.cart, []);
  return saved
    .map((entry) => {
      const prod = PRODUCTS.find((p) => p.sku === entry.sku);
      return prod && hasPrice(prod) ? { ...prod, qty: Math.max(1, Math.floor(Number(entry.qty) || 1)) } : null;
    })
    .filter(Boolean);
}
function saveCart(items) {
  const slim = items.map((i) => ({ sku: i.sku, qty: Math.max(1, Math.floor(Number(i.qty) || 1)) }));
  writeJson(localStorage, STORAGE.cart, slim);
  syncGlobalUI();
}
function addToCart(sku, qty = 1) {
  const prod = PRODUCTS.find((p) => p.sku === sku);
  if (!prod || !hasPrice(prod)) return; // no price yet: asked about on WhatsApp instead
  const items = getCart();
  const existing = items.find((i) => i.sku === sku);
  if (existing) existing.qty += Math.max(1, qty);
  else items.push({ ...prod, qty: Math.max(1, qty) });
  saveCart(items);
  announce(`Added ${prod.name} to cart.`);
}
function updateCartQty(sku, delta) {
  const items = getCart()
    .map((i) => (i.sku === sku ? { ...i, qty: i.qty + delta } : i))
    .filter((i) => i.qty > 0);
  saveCart(items);
}
function removeFromCart(sku) {
  saveCart(getCart().filter((i) => i.sku !== sku));
}

function announce(text) {
  const live = document.getElementById('jp-live-region');
  if (live) live.textContent = text;
}
function catName(slug) {
  return CATEGORIES.find((c) => c.slug === slug)?.name || slug;
}

export function renderProductCard(p, memberActive = isMember(), cartMap = null) {
  const map = cartMap || new Map(getCart().map((i) => [i.sku, i.qty]));
  return productCard(p, { memberActive, qty: map.get(p.sku) || 0 });
}

// --- Homepage Shelves Live Sync ---
function renderHomeShelves() {
  const cartMap = new Map(getCart().map((i) => [i.sku, i.qty]));
  const memberActive = isMember();

  const mapShelf = [
    ['home-featured-grid', PRODUCTS.filter((p) => p.featured).slice(0, 8)],
    ['home-offers-grid', PRODUCTS.filter((p) => p.specialOffer).slice(0, 4)],
    ['home-bestseller-rail', PRODUCTS.filter((p) => p.bestseller)],
    ['home-new-grid', PRODUCTS.filter((p) => p.newArrival).slice(0, 4)],
    ['home-all-grid', PRODUCTS.slice(0, 8)],
  ];
  for (const [id, list] of mapShelf) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = list.map((p) => renderProductCard(p, memberActive, cartMap)).join('');
  }
}

function initHeroRxQuick() {
  const heroRxInput = document.getElementById('hero-rx-quick-input');
  const heroRxOut = document.getElementById('hero-rx-quick-out');
  if (!heroRxInput || !heroRxOut) return;
  heroRxInput.addEventListener('change', () => {
    const valid = [];
    const errors = [];
    for (const f of heroRxInput.files) {
      const r = validateRxFile(f);
      if (r.ok) valid.push(`${r.cleanName} (${formatBytes(r.size)})`);
      else errors.push(r.error);
    }
    if (errors.length) {
      heroRxOut.className = 'alert alert-err';
      heroRxOut.textContent = errors.join(' ');
      heroRxOut.hidden = false;
    } else if (valid.length) {
      heroRxOut.className = 'alert alert-ok';
      heroRxOut.innerHTML = `Ready: <strong>${esc(valid.join(', '))}</strong>. <a href="/prescription/" style="font-weight:700;color:var(--wa);">Continue upload →</a>`;
      heroRxOut.hidden = false;
    }
  });
}

// Home product shelf: Featured / On offer / Best sellers / New in
function initHomeTabs() {
  const list = document.querySelector('[data-tabs]');
  if (!list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
  };
  list.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  list.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = tabs[(tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length];
    select(next);
    next.focus();
  });
}

// Home banner slider: swipe or scroll (CSS scroll-snap), dots, arrows, and a pausable 6s auto-advance.
function initSlider() {
  const root = document.querySelector('[data-slider]');
  if (!root) return;
  const track = root.querySelector('[data-slides]');
  const slides = [...track.children];
  const dots = [...root.querySelectorAll('[data-dot]')];
  const pauseBtn = root.querySelector('[data-slide-pause]');
  let current = 0;
  let timer = null;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Slides are narrower than the track on phones (the next one peeks in), so step by slide offset.
  const step = () => (slides[1] ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth);

  const mark = (i) => {
    current = i;
    slides.forEach((s, n) => (s.inert = n !== i));
    dots.forEach((d, n) => (n === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
  };
  const go = (i) => {
    const n = (i + slides.length) % slides.length;
    track.scrollTo({ left: n * step(), behavior: 'smooth' });
    mark(n);
  };
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => { stop(); if (!paused) timer = setInterval(() => go(current + 1), 6000); };
  const setPaused = (on) => {
    paused = on;
    pauseBtn.setAttribute('aria-label', on ? 'Play the slides' : 'Pause the slides');
    pauseBtn.classList.toggle('is-paused', on);
    on ? stop() : start();
  };

  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const i = Math.round(track.scrollLeft / step());
      if (i !== current) mark(i);
    });
  });
  dots.forEach((d) => d.addEventListener('click', () => { go(Number(d.dataset.dot)); start(); }));
  root.querySelector('[data-slide-prev]').addEventListener('click', () => { go(current - 1); start(); });
  root.querySelector('[data-slide-next]').addEventListener('click', () => { go(current + 1); start(); });
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  root.addEventListener('pointerenter', stop);
  root.addEventListener('pointerleave', start);
  root.addEventListener('focusin', stop);
  root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) start(); });
  addEventListener('resize', () => track.scrollTo({ left: current * track.clientWidth }));

  mark(0);
  setPaused(paused);
}

// --- Cart Drawer & Global UI Sync ---
function renderDrawer() {
  const body = document.getElementById('cart-drawer-body');
  const foot = document.getElementById('cart-drawer-foot');
  if (!body || !foot) return;

  const items = getCart();
  const memberActive = isMember();
  const totals = calculateTotals(items, { isMember: memberActive, discountConfig: DISCOUNT_CONFIG });

  if (!items.length) {
    body.innerHTML = `<div class="alert alert-info">
      <strong>Your shopping cart is empty.</strong><br>
      Add any item from the storefront or upload your doctor's prescription to get started.
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
      <a class="btn btn-primary btn-sm" href="/shop/">Browse Products</a>
      <a class="btn btn-line btn-sm" href="/prescription/">Upload Prescription</a>
    </div>`;
    foot.innerHTML = '';
    return;
  }

  body.innerHTML = `
    <div class="alert ${memberActive ? 'alert-ok' : 'alert-info'}" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
      <span>${
        memberActive
          ? `<strong>Member ${PCT} Discount Active</strong> on eligible items.`
          : `<strong>Guest Pricing:</strong> Sign in for the ${PCT} member discount.`
      }</span>
      ${memberActive ? '' : '<a class="btn btn-line btn-sm" href="/login/">Sign In</a>'}
    </div>
    ${totals.lines
      .map(
        (l) => `<div class="drawer-item">
        ${productMedia(l, { cls: 'thumb-56' })}
        <div>
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
            <a href="/product/?sku=${encodeURIComponent(l.sku)}" style="font-weight:700;font-size:14px;text-decoration:none;">${esc(l.name)}</a>
            <button type="button" class="btn btn-line btn-sm" data-remove-sku="${esc(l.sku)}" aria-label="Remove ${esc(l.name)}" style="min-height:36px;padding:0 10px;font-size:12px;">Remove</button>
          </div>
          <div style="font-size:12.5px;color:var(--muted);margin:2px 0 6px;">${esc(l.pack)} · ${money(l.unitPrice)} each ${
            l.rxRequired
              ? '<span class="badge badge-rx">Rx</span>'
              : !l.eligible
              ? '<span class="badge badge-excluded">Excluded</span>'
              : ''
          }</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div class="qty-step">
              <button type="button" data-cart-step="-1" data-sku="${esc(l.sku)}" aria-label="Decrease ${esc(l.name)}">−</button>
              <span>${l.qty}</span>
              <button type="button" data-cart-step="1" data-sku="${esc(l.sku)}" aria-label="Increase ${esc(l.name)}">+</button>
            </div>
            <strong class="num">${money(l.finalLineTotal)}</strong>
          </div>
        </div>
      </div>`
      )
      .join('')}`;

  foot.innerHTML = `
    <div class="summary-line"><span>Subtotal</span><strong class="num">${money(totals.subtotal)}</strong></div>
    ${
      totals.discountAmount > 0
        ? `<div class="summary-line" style="color:var(--wa);"><span>Member Discount${totals.discountRate ? ` (${pctLabel(totals.discountRate)})` : ''}</span><strong class="num">-${money(totals.discountAmount)}</strong></div>`
        : ''
    }
    <div class="summary-total"><span>Total</span><span class="num">${money(totals.total)}</span></div>
    <p style="margin:0;font-size:12px;color:var(--muted);">Initial status: <strong>Pending Confirmation</strong> until verified by Jaimini Pharmacy.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <a class="btn btn-line btn-sm" style="width:100%;" href="/cart/">View Cart</a>
      <a class="btn btn-wa btn-sm" style="width:100%;" href="/checkout/">WhatsApp Checkout</a>
    </div>`;
}

function syncGlobalUI() {
  const items = getCart();
  const count = items.reduce((n, i) => n + i.qty, 0);
  const memberActive = isMember();
  const auth = getAuth();

  document.querySelectorAll('[data-cart-count]').forEach((el) => {
    el.textContent = String(count);
    el.hidden = count === 0;
  });

  document.querySelectorAll('[data-open-cart]').forEach((btn) => {
    btn.setAttribute('aria-label', `Open shopping cart, ${count} items`);
    if (btn.title) btn.title = count ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart';
  });

  document.querySelectorAll('[data-auth-link]').forEach((el) => {
    const text = memberActive ? `${auth.user.name.split(' ')[0]} · ${PCT}` : 'Sign In';
    el.href = memberActive ? '/account/' : '/login/';
    el.classList.toggle('icon-btn--member', memberActive);
    // The header shows only the icon; the drawer shows the words too.
    const iconOnly = el.hasAttribute('data-icon-only');
    if (iconOnly) el.title = memberActive ? `Your account · ${PCT} member price` : 'Sign In';
    el.innerHTML = `${ic('i-user')}<span${iconOnly ? ' class="sr-only"' : ''}>${esc(iconOnly && memberActive ? `Your account, ${text}` : text)}</span>`;
  });

  renderDrawer();
  renderHomeShelves();
  renderCurrentPage();
}

// --- Predictive Search Wiring ---
function bindSearchPair(formId, inputId, boxId) {
  const form = document.getElementById(formId);
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  if (!form || !input || !box) return;

  const update = () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const matches = PRODUCTS.filter((p) => {
      const hay = `${p.name} ${p.brand} ${catName(p.category)} ${p.subcategory} ${p.shortDesc}`.toLowerCase();
      return hay.includes(q);
    }).slice(0, 6);

    if (!matches.length) {
      box.innerHTML = `<div style="padding:12px 14px;font-size:13.5px;color:var(--muted);">No matches for "${esc(
        input.value.trim()
      )}". <a href="/prescription/" style="color:var(--blue);font-weight:600;">Upload a prescription</a> or ask on WhatsApp.</div>`;
      box.hidden = false;
      return;
    }

    box.innerHTML = matches
      .map(
        (p) => `<a class="search-hit" href="/product/?sku=${encodeURIComponent(p.sku)}">
        ${productMedia(p, { cls: 'thumb-44' })}
        <span>
          <span class="search-hit-title">${esc(p.name)}</span>
          <span class="search-hit-sub">${esc(catName(p.category))} · ${p.rxRequired ? 'Rx Required' : 'OTC Care'}</span>
        </span>
        <span class="search-hit-price num">${hasPrice(p) ? money(p.price) : 'Ask price'}</span>
      </a>`
      )
      .join('');
    box.hidden = false;
  };

  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  document.addEventListener('click', (e) => {
    if (!form.contains(e.target) && !box.contains(e.target)) box.hidden = true;
  });
  form.addEventListener('submit', (e) => {
    const q = input.value.trim();
    if (!q) {
      e.preventDefault();
      window.location.href = '/shop/';
    }
  });
}

// --- Subpage Hydrators ---
function renderShopPage() {
  const grid = document.getElementById('shop-grid');
  if (!grid) return;

  const params = new URLSearchParams(window.location.search);
  const catSel = document.getElementById('filter-cat');
  const typeSel = document.getElementById('filter-type');
  const sortSel = document.getElementById('filter-sort');
  const qInput = document.getElementById('filter-q');
  const countEl = document.getElementById('shop-count');

  if (!grid.dataset.bound) {
    grid.dataset.bound = '1';
    if (params.get('cat') && catSel) catSel.value = params.get('cat');
    if (params.get('filter') && typeSel) typeSel.value = params.get('filter');
    if (params.get('q') && qInput) qInput.value = params.get('q');
    const subParam = params.get('sub');
    if (subParam && qInput && !qInput.value) qInput.value = subParam;

    [catSel, typeSel, sortSel].forEach((el) => el?.addEventListener('change', renderShopPage));
    qInput?.addEventListener('input', renderShopPage);
  }

  const cat = catSel?.value || 'all';
  const type = typeSel?.value || 'all';
  const sort = sortSel?.value || 'featured';
  const q = (qInput?.value || '').trim().toLowerCase();

  let list = PRODUCTS.filter((p) => {
    if (cat !== 'all' && p.category !== cat) return false;
    if (type === 'featured' && !p.featured) return false;
    if (type === 'bestseller' && !p.bestseller) return false;
    if (type === 'new' && !p.newArrival) return false;
    if (type === 'offers' && !p.specialOffer) return false;
    if (type === 'member' && !isItemDiscountEligible(p, DISCOUNT_CONFIG)) return false;
    if (type === 'rx' && !p.rxRequired) return false;
    if (q) {
      const hay = `${p.name} ${p.brand} ${p.subcategory} ${catName(p.category)} ${p.shortDesc}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Products without a price go last either way.
  if (sort === 'price-asc') list = [...list].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  else if (sort === 'price-desc') list = [...list].sort((a, b) => (b.price ?? -1) - (a.price ?? -1));

  if (countEl) countEl.textContent = `${list.length} product${list.length === 1 ? '' : 's'} shown`;
  const cartMap = new Map(getCart().map((i) => [i.sku, i.qty]));
  const memberActive = isMember();
  grid.innerHTML = list.length
    ? list.map((p) => renderProductCard(p, memberActive, cartMap)).join('')
    : `<div class="alert alert-info" style="grid-column:1/-1;">No products matched your filter. <button type="button" class="btn btn-line btn-sm" id="shop-reset-btn" style="margin-left:8px;">Reset Filters</button></div>`;

  document.getElementById('shop-reset-btn')?.addEventListener('click', () => {
    if (catSel) catSel.value = 'all';
    if (typeSel) typeSel.value = 'all';
    if (qInput) qInput.value = '';
    renderShopPage();
  });
}

function renderProductPage() {
  const root = document.getElementById('product-detail-root');
  if (!root) return;
  const params = new URLSearchParams(window.location.search);
  const p = PRODUCTS.find((item) => item.sku === params.get('sku'));
  if (!p) {
    root.innerHTML = `<div class="policy-card" style="text-align:center;padding:36px 20px;">
      <h1 style="margin-top:0;font-size:26px;">This product is not listed right now</h1>
      <p style="color:var(--muted);margin-bottom:18px;">Ask us on WhatsApp, or look through the shop.</p>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
        <a class="btn btn-primary" href="/shop/">Browse products</a>
        <a class="btn btn-line" href="${esc(whatsAppUrl('Namaste! I am looking for a product.'))}" target="_blank" rel="noopener">Ask on WhatsApp</a>
      </div>
    </div>`;
    return;
  }
  const memberActive = isMember();
  const priced = hasPrice(p);
  const rate = memberRate(p);
  const eligible = rate > 0;
  const memberPrice = eligible && priced ? Math.round(p.price * (1 - rate)) : p.price;
  const meta = [['SKU', p.sku], ['Pack', p.pack], ['Brand', p.brand]].filter(([, v]) => v).map(([k, v]) => `${k}: ${esc(v)}`).join(' · ');
  const notes = [['Usage Guidance', p.usage], ['Storage', p.storage], ['Compliance Note', p.complianceNote]].filter(([, v]) => v);

  document.title = `${p.name} | ${SITE.titleCaseName}`;
  const crumbTitle = document.getElementById('pdp-crumb-title');
  if (crumbTitle) crumbTitle.textContent = p.name;

  root.innerHTML = `
    <div class="split-2" style="align-items:start;">
      <div style="background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:18px;">
        ${p.img ? `<img src="${esc(p.imgLarge || p.img)}" alt="${esc(p.name)}" width="600" height="600" style="width:100%;border-radius:8px;">` : productMedia(p, { cls: 'pdp-no-photo' })}
      </div>
      <div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <span class="badge ${p.rxRequired ? 'badge-rx' : 'badge-otc'}">${p.rxRequired ? 'Prescription Required (DDA)' : 'Over-the-Counter Care'}</span>
          ${p.isRealOffer ? '<span class="badge badge-offer">Verified Jaimini Offer</span>' : ''}
          ${!eligible ? '<span class="badge badge-excluded">Excluded from Auto Discount</span>' : `<span class="badge badge-offer">${pctLabel(rate)} Member Eligible</span>`}
        </div>
        <p style="font-size:13px;font-weight:600;color:var(--blue);margin-bottom:4px;">${esc(catName(p.category))}${p.subcategory ? ` · ${esc(p.subcategory)}` : ''}</p>
        <h1 style="font-size:clamp(24px,3.2vw,34px);font-weight:700;line-height:1.14;margin-bottom:8px;">${esc(p.name)}</h1>
        <p class="mono" style="margin-bottom:14px;font-size:12.5px;color:var(--muted);">${meta}</p>
        ${p.shortDesc ? `<p style="margin-bottom:18px;font-size:16px;color:var(--ink);">${esc(p.shortDesc)}</p>` : ''}

        ${priced ? `<div class="summary-box" style="margin-bottom:18px;">
          <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:12px;">
            <span class="num" style="font-size:28px;font-weight:700;color:var(--blue);">${money(memberActive && eligible ? memberPrice : p.price)}</span>
            ${p.mrp ? `<span class="num" style="font-size:15px;color:var(--muted);text-decoration:line-through;">MRP ${money(p.mrp)}</span>` : ''}
          </div>
          <p style="margin:6px 0 0;font-size:13.5px;color:${eligible ? 'var(--wa)' : 'var(--muted)'};font-weight:600;">
            ${
              eligible
                ? memberActive
                  ? `Member ${pctLabel(rate)} discount applied (Standard price ${money(p.price)}).`
                  : `Member Price (${pctLabel(rate)} off): ${money(memberPrice)} — sign in to apply automatically.`
                : esc(p.complianceNote || 'No member discount on this item.')
            }
          </p>
        </div>` : `<div class="summary-box" style="margin-bottom:18px;">
          <p style="margin:0;font-size:20px;font-weight:700;">Ask the price on WhatsApp</p>
          <p style="margin:6px 0 0;font-size:13.5px;color:var(--muted);">Send us a message and we reply with today's price.</p>
        </div>`}

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:20px;" data-sku="${esc(p.sku)}">
          ${priced ? `<div class="qty-step">
            <button type="button" data-card-step="-1" aria-label="Decrease quantity">−</button>
            <span data-card-qty>1</span>
            <button type="button" data-card-step="1" aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="btn btn-primary" data-add-sku="${esc(p.sku)}" data-open-drawer>Add to Cart</button>` : `<a class="btn btn-primary" href="${esc(askPriceUrl(p))}" target="_blank" rel="noopener">Ask the price on WhatsApp</a>`}
          ${p.rxRequired ? '<a class="btn btn-line" href="/prescription/">Upload Prescription</a>' : ''}
        </div>

        ${notes.length ? `<div class="policy-card" style="display:grid;gap:10px;">
          ${notes.map(([k, v]) => `<div><strong>${k}:</strong> <span style="color:var(--muted);">${esc(v)}</span></div>`).join('')}
        </div>` : ''}
      </div>
    </div>
  `;

  const rel = document.getElementById('pdp-related');
  if (rel) {
    const cartMap = new Map(getCart().map((i) => [i.sku, i.qty]));
    const others = PRODUCTS.filter((x) => x.sku !== p.sku && (x.category === p.category || x.featured)).slice(0, 4);
    rel.innerHTML = others.map((x) => renderProductCard(x, memberActive, cartMap)).join('');
  }
}

function renderCartPage() {
  const root = document.getElementById('cart-page-root');
  if (!root) return;
  const items = getCart();
  const memberActive = isMember();
  const totals = calculateTotals(items, { isMember: memberActive, discountConfig: DISCOUNT_CONFIG });

  if (!items.length) {
    root.innerHTML = `<div class="policy-card" style="text-align:center;padding:36px 20px;">
      <h2 style="margin-top:0;">Your Shopping Cart is Empty</h2>
      <p style="color:var(--muted);margin-bottom:18px;">Browse medical supplies, orthopedic supports, skincare, supplements, or upload your doctor's prescription.</p>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
        <a class="btn btn-primary" href="/shop/">Browse Products</a>
        <a class="btn btn-line" href="/prescription/">Upload Prescription</a>
      </div>
    </div>`;
    return;
  }

  root.innerHTML = `
    <div class="checkout-grid">
      <div>
        <div class="table-wrap">
          <table class="data-table cart-table">
            <thead>
              <tr><th>Product</th><th>Price</th><th>Qty</th><th>Line Total</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${totals.lines
                .map(
                  (l) => `<tr>
                  <td>
                    <a href="/product/?sku=${encodeURIComponent(l.sku)}" style="font-weight:700;text-decoration:none;">${esc(l.name)}</a>
                    <div style="font-size:12.5px;color:var(--muted);">${esc(l.pack)}</div>
                    ${l.rxRequired ? '<span class="badge badge-rx">Rx</span>' : !l.eligible ? '<span class="badge badge-excluded">Excluded</span>' : ''}
                  </td>
                  <td class="num">${money(l.unitPrice)}</td>
                  <td>
                    <div class="qty-step">
                      <button type="button" data-cart-step="-1" data-sku="${esc(l.sku)}" aria-label="Decrease ${esc(l.name)}">−</button>
                      <span>${l.qty}</span>
                      <button type="button" data-cart-step="1" data-sku="${esc(l.sku)}" aria-label="Increase ${esc(l.name)}">+</button>
                    </div>
                  </td>
                  <td class="num"><strong>${money(l.finalLineTotal)}</strong>${
                    l.lineDiscount > 0 ? `<div style="font-size:12px;color:var(--wa);">-${money(l.lineDiscount)} member off</div>` : ''
                  }</td>
                  <td><button type="button" class="btn btn-line btn-sm" data-remove-sku="${esc(l.sku)}">Remove</button></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
        ${
          !memberActive
            ? `<div class="alert alert-info" style="margin-top:16px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
                <div><strong>JOIN JAIMINI PHARMACY &amp; ENJOY EXTRA DISCOUNTS!</strong><br>Create a free account or sign in for ${PCT} off eligible items.</div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  <a class="btn btn-primary btn-sm" href="/login/">Sign In</a>
                  <a class="btn btn-line btn-sm" href="/register/">Register Free</a>
                </div>
              </div>`
            : ''
        }
      </div>
      <div class="summary-box summary-box--sticky">
        <h2 style="margin:0 0 12px;font-size:20px;">Order Summary</h2>
        <div class="summary-line"><span>Subtotal (${items.reduce((n, i) => n + i.qty, 0)} items)</span><span class="num">${money(totals.subtotal)}</span></div>
        <div class="summary-line"><span>Eligible for Member Discount</span><span class="num">${money(totals.eligibleSubtotal)}</span></div>
        ${
          totals.discountAmount > 0
            ? `<div class="summary-line" style="color:var(--wa);"><span>Member Discount${totals.discountRate ? ` (${pctLabel(totals.discountRate)})` : ''}</span><strong class="num">-${money(totals.discountAmount)}</strong></div>`
            : `<div class="summary-line" style="color:var(--muted);"><span>Member Discount</span><span>${memberActive ? 'Rs. 0 (excluded items)' : 'Guest (0%)'}</span></div>`
        }
        <div class="summary-total"><span>Total Payable</span><span class="num">${money(totals.total)}</span></div>
        <p style="font-size:13px;color:var(--muted);margin:10px 0 16px;">Initial status: <strong>Pending Confirmation</strong> until verified by Jaimini Pharmacy.</p>
        <a class="btn btn-wa btn-full" href="/checkout/">Proceed to WhatsApp Checkout</a>
      </div>
    </div>
  `;
}

// --- Checkout Page ---
let checkoutRxFiles = [];

function renderCheckoutPage() {
  const root = document.getElementById('checkout-root');
  if (!root) return;

  const items = getCart();
  const auth = getAuth();
  const memberActive = isMember();

  if (!items.length) {
    root.innerHTML = `<div class="policy-card" style="text-align:center;padding:36px 20px;">
      <h2 style="margin-top:0;">No Items Selected for Checkout</h2>
      <p style="color:var(--muted);margin-bottom:18px;">Add products to your cart first, or submit a prescription inquiry directly.</p>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
        <a class="btn btn-primary" href="/shop/">Shop Products</a>
        <a class="btn btn-line" href="/prescription/">Upload Prescription</a>
      </div>
    </div>`;
    return;
  }

  if (!root.dataset.mounted) {
    root.dataset.mounted = '1';
    root.innerHTML = `
      <div class="checkout-grid">
        <form id="checkout-form" class="rx-box form-grid" novalidate>
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
            <h2 style="margin:0;font-size:20px;">1. Customer &amp; Delivery Details</h2>
            <span class="badge badge-otc mono" id="co-ref-badge"></span>
          </div>

          <div class="alert ${memberActive ? 'alert-ok' : 'alert-info'}" id="co-member-banner" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
            <span id="co-member-text"></span>
            ${memberActive ? '' : '<a class="btn btn-line btn-sm" href="/login/">Sign In</a>'}
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="co-name">Full Name *</label>
              <input id="co-name" name="name" required autocomplete="name" placeholder="e.g. Sita Gurung" value="${esc(auth.user?.name || '')}">
            </div>
            <div class="field">
              <label for="co-mobile">Mobile Number *</label>
              <input id="co-mobile" name="mobile" type="tel" required autocomplete="tel" placeholder="98XXXXXXXX" value="${esc(auth.user?.mobile || '')}">
            </div>
          </div>

          <div class="field">
            <span style="font-size:13.5px;font-weight:600;">Fulfillment Method *</span>
            <div style="display:flex;flex-wrap:wrap;gap:16px;">
              <label class="check-label"><input type="radio" name="fulfillment" value="delivery" checked> Home / Clinic Delivery</label>
              <label class="check-label"><input type="radio" name="fulfillment" value="pickup"> Store Pickup (Birauta, Pokhara-17)</label>
            </div>
          </div>

          <div class="field" id="co-address-wrap">
            <label for="co-address">Delivery Address *</label>
            <input id="co-address" name="address" autocomplete="street-address" placeholder="Ward, tole, landmark" value="${esc(auth.user?.address || '')}">
          </div>

          <div class="field">
            <label for="co-notes">Additional Notes (optional)</label>
            <textarea id="co-notes" name="notes" rows="2" placeholder="Preferred delivery time, patient age/notes, or brand inquiries"></textarea>
          </div>

          <div style="border-top:1px solid var(--line);padding-top:14px;">
            <h3 style="margin:0 0 6px;font-size:15.5px;">2. Attach Prescription (Optional unless Rx item is in cart)</h3>
            <p style="margin:0 0 10px;font-size:13px;color:var(--muted);">JPG, JPEG, PNG, or PDF up to 10 MB per file. Stored privately — never sent as a public link in WhatsApp.</p>
            <label class="rx-dropzone" for="co-rx-input" style="padding:14px;">
              <strong>Tap to select or capture prescription file(s)</strong>
              <span style="display:block;font-size:12.5px;color:var(--muted);margin-top:4px;">Files remain private for pharmacist review in Admin Dashboard</span>
            </label>
            <input id="co-rx-input" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple class="sr-only">
            <div id="co-rx-error" class="alert alert-err" hidden style="margin-top:10px;"></div>
            <ul id="co-rx-list" class="rx-file-list"></ul>
          </div>

          <div id="co-form-err" class="alert alert-err" hidden></div>
        </form>

        <div class="summary-box summary-box--sticky" style="display:grid;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <h2 style="margin:0;font-size:20px;">3. Order Summary</h2>
            <span class="badge badge-rx">Pending Confirmation</span>
          </div>
          <div id="co-totals"></div>

          <div class="wa-card">
            <div class="wa-card-head">
              <strong style="font-size:13px;">WhatsApp Order (+${SITE.whatsapp})</strong>
              <button type="button" class="btn btn-white btn-sm" id="co-new-ref-btn" style="min-height:44px;padding:0 12px;font-size:13px;">New Ref</button>
            </div>
            <div class="wa-card-body">
              <pre id="co-wa-preview" class="wa-bubble" style="margin:0;"></pre>
            </div>
          </div>

          <button type="button" class="btn btn-wa btn-full" id="co-submit-wa">${ic('i-wa')}<span>Send Order via WhatsApp</span></button>
          <p style="margin:0;font-size:12.5px;color:var(--muted);">WhatsApp opens with this pre-filled message. You manually review and tap <strong>Send</strong>.</p>
          <div id="co-submit-status" class="alert alert-ok" hidden></div>
        </div>
      </div>
    `;

    const form = document.getElementById('checkout-form');
    const rxInput = document.getElementById('co-rx-input');
    const addrWrap = document.getElementById('co-address-wrap');

    form.addEventListener('input', refreshCheckoutSummary);
    form.addEventListener('change', () => {
      const f = form.querySelector('input[name="fulfillment"]:checked')?.value || 'delivery';
      addrWrap.style.display = f === 'pickup' ? 'none' : 'grid';
      refreshCheckoutSummary();
    });

    rxInput.addEventListener('change', () => {
      const errBox = document.getElementById('co-rx-error');
      errBox.hidden = true;
      const errors = [];
      for (const file of rxInput.files) {
        const res = validateRxFile(file);
        if (res.ok) checkoutRxFiles.push(res);
        else errors.push(res.error);
      }
      if (errors.length) {
        errBox.textContent = errors.join(' ');
        errBox.hidden = false;
      }
      rxInput.value = '';
      renderCheckoutRxList();
      refreshCheckoutSummary();
    });

    document.getElementById('co-new-ref-btn')?.addEventListener('click', () => {
      sessionStorage.removeItem(STORAGE.orderRefSession);
      refreshCheckoutSummary();
      announce('Generated fresh Order Reference.');
    });

    document.getElementById('co-submit-wa')?.addEventListener('click', handleCheckoutSubmit);
  }

  renderCheckoutRxList();
  refreshCheckoutSummary();
}

function renderCheckoutRxList() {
  const list = document.getElementById('co-rx-list');
  if (!list) return;
  list.innerHTML = checkoutRxFiles
    .map(
      (f, idx) => `<li class="rx-file-item">
        <span><strong>${esc(f.cleanName)}</strong> (${formatBytes(f.size)})</span>
        <button type="button" class="btn btn-line btn-sm" data-co-rx-del="${idx}" style="min-height:36px;padding:0 10px;">Remove</button>
      </li>`
    )
    .join('');
  list.querySelectorAll('[data-co-rx-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      checkoutRxFiles.splice(Number(btn.dataset.coRxDel), 1);
      renderCheckoutRxList();
      refreshCheckoutSummary();
    });
  });
}

function getCheckoutPayload() {
  const items = getCart();
  const memberActive = isMember();
  const totals = calculateTotals(items, { isMember: memberActive, discountConfig: DISCOUNT_CONFIG });
  const form = document.getElementById('checkout-form');
  const fulfillment = form?.querySelector('input[name="fulfillment"]:checked')?.value || 'delivery';
  const customer = {
    name: form?.querySelector('#co-name')?.value || '',
    mobile: form?.querySelector('#co-mobile')?.value || '',
    fulfillment,
    address: form?.querySelector('#co-address')?.value || '',
    notes: form?.querySelector('#co-notes')?.value || '',
  };
  const fp = cartFingerprint(items, memberActive, fulfillment);
  const existingSession = readJson(sessionStorage, STORAGE.orderRefSession, null);
  const refObj = stableOrderRef(fp, existingSession);
  writeJson(sessionStorage, STORAGE.orderRefSession, refObj);

  const rxSummary = checkoutRxFiles.length
    ? { fileCount: checkoutRxFiles.length, filenames: checkoutRxFiles.map((f) => f.cleanName) }
    : null;
  const message = buildWhatsAppMessage({
    orderRef: refObj.orderRef,
    customer,
    totals,
    isMember: memberActive,
    rxSummary,
  });

  return { items, memberActive, totals, customer, orderRef: refObj.orderRef, message, rxSummary };
}

function refreshCheckoutSummary() {
  const totalsBox = document.getElementById('co-totals');
  const preview = document.getElementById('co-wa-preview');
  const refBadge = document.getElementById('co-ref-badge');
  const memberBanner = document.getElementById('co-member-banner');
  const memberText = document.getElementById('co-member-text');
  if (!totalsBox || !preview) return;

  const { memberActive, totals, orderRef, message } = getCheckoutPayload();
  if (refBadge) refBadge.textContent = `Ref: #${orderRef}`;
  if (memberBanner && memberText) {
    memberBanner.className = `alert ${memberActive ? 'alert-ok' : 'alert-info'}`;
    memberText.innerHTML = memberActive
      ? `<strong>Member Discount (${PCT}) Active</strong> on eligible products.`
      : `<strong>Guest Checkout:</strong> Standard pricing applied. Sign in for ${PCT} off eligible items.`;
  }

  totalsBox.innerHTML = `
    <div class="summary-line"><span>Subtotal</span><span class="num">${money(totals.subtotal)}</span></div>
    ${
      totals.discountAmount > 0
        ? `<div class="summary-line" style="color:var(--wa);"><span>Member Discount${totals.discountRate ? ` (${pctLabel(totals.discountRate)})` : ''}</span><strong class="num">-${money(totals.discountAmount)}</strong></div>`
        : ''
    }
    <div class="summary-total"><span>Final Total</span><span class="num">${money(totals.total)}</span></div>
    ${
      totals.hasRxItems
        ? `<div class="alert alert-warn" style="margin-top:8px;font-size:13px;">Your order includes a prescription-only item. Please attach a clear doctor's prescription above.</div>`
        : ''
    }
  `;
  preview.textContent = message;
}

function handleCheckoutSubmit() {
  const errBox = document.getElementById('co-form-err');
  const statusBox = document.getElementById('co-submit-status');
  errBox.hidden = true;

  const { totals, customer, orderRef, message, rxSummary } = getCheckoutPayload();
  if (!customer.name.trim()) {
    errBox.textContent = 'Please enter your Full Name.';
    errBox.hidden = false;
    document.getElementById('co-name')?.focus();
    return;
  }
  if (!customer.mobile.trim() || customer.mobile.replace(/\D/g, '').length < 7) {
    errBox.textContent = 'Please enter a valid Mobile Number.';
    errBox.hidden = false;
    document.getElementById('co-mobile')?.focus();
    return;
  }
  if (customer.fulfillment === 'delivery' && !customer.address.trim()) {
    errBox.textContent = 'Please enter your Delivery Address or select Store Pickup.';
    errBox.hidden = false;
    document.getElementById('co-address')?.focus();
    return;
  }

  const orders = readJson(localStorage, STORAGE.orders, []);
  const record = {
    orderRef,
    createdAt: new Date().toISOString(),
    status: 'Pending Confirmation',
    customer,
    subtotal: totals.subtotal,
    discountAmount: totals.discountAmount,
    total: totals.total,
    items: totals.lines.map((l) => ({
      sku: l.sku,
      name: l.name,
      pack: l.pack,
      qty: l.qty,
      unitPrice: l.unitPrice,
      lineTotal: l.finalLineTotal,
    })),
    rxAttached: rxSummary ? rxSummary.filenames : [],
  };
  const existingIdx = orders.findIndex((o) => o.orderRef === orderRef);
  if (existingIdx >= 0) orders[existingIdx] = record;
  else orders.unshift(record);
  writeJson(localStorage, STORAGE.orders, orders.slice(0, 20));

  if (rxSummary) {
    const rxLogs = readJson(localStorage, STORAGE.rx, []);
    if (!rxLogs.some((r) => r.orderRef === orderRef)) {
      rxLogs.unshift({
        id: `RX-${Date.now().toString().slice(-6)}`,
        orderRef,
        name: customer.name,
        mobile: customer.mobile,
        files: rxSummary.filenames,
        status: 'Pending Review',
        createdAt: new Date().toISOString(),
      });
      writeJson(localStorage, STORAGE.rx, rxLogs.slice(0, 20));
    }
  }

  const url = whatsAppUrl(message);
  statusBox.innerHTML = `Order <strong>#${esc(orderRef)}</strong> saved with status <strong>Pending Confirmation</strong>. <a href="${esc(
    url
  )}" target="_blank" rel="noopener" style="font-weight:700;color:var(--wa);">Open WhatsApp again →</a>`;
  statusBox.hidden = false;
  window.open(url, '_blank', 'noopener');
}

// --- Auth & Account Pages ---
function renderAuthPages() {
  const loginForm = document.getElementById('login-form');
  if (loginForm && !loginForm.dataset.bound) {
    loginForm.dataset.bound = '1';
    const err = document.getElementById('login-msg');
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = loginForm.querySelector('#login-id').value.trim();
      const pw = loginForm.querySelector('#login-pw').value;
      if (!id || !pw) {
        err.className = 'alert alert-err';
        err.textContent = 'Enter your mobile number or email and password.';
        err.hidden = false;
        return;
      }
      const auth = getAuth();
      const matched = auth.accounts?.find((a) => a.mobile === id || a.email === id);
      const user = matched || {
        name: 'Member Customer',
        mobile: id,
        email: id.includes('@') ? id : '',
        address: 'Pokhara-17, Birauta',
      };
      setAuth({ ...auth, loggedIn: true, user });
      window.location.href = '/account/';
    });

    const forgotBtn = document.getElementById('forgot-btn');
    const forgotPanel = document.getElementById('forgot-panel');
    forgotBtn?.addEventListener('click', () => {
      forgotPanel.hidden = !forgotPanel.hidden;
      forgotBtn.setAttribute('aria-expanded', String(!forgotPanel.hidden));
      if (!forgotPanel.hidden) document.getElementById('reset-id').focus();
    });
    // Backend hook: send the code in requestReset, check it and save the password in confirmReset.
    const resetReq = document.getElementById('reset-request-form');
    const resetConf = document.getElementById('reset-confirm-form');
    const resetMsg = document.getElementById('reset-msg');
    const showReset = (kind, text) => {
      resetMsg.className = `alert ${kind}`;
      resetMsg.textContent = text;
      resetMsg.hidden = false;
    };
    const requestReset = () => {
      const id = document.getElementById('reset-id').value.trim();
      if (!id) return showReset('alert-err', 'Enter your registered mobile number or email.');
      resetReq.hidden = true;
      resetConf.hidden = false;
      document.getElementById('reset-sent-to').textContent = `We sent a 6-digit code to ${id}.`;
      resetMsg.hidden = true;
      document.getElementById('reset-code').focus();
    };
    resetReq?.addEventListener('submit', (e) => {
      e.preventDefault();
      requestReset();
    });
    document.getElementById('reset-resend')?.addEventListener('click', requestReset);
    resetConf?.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = document.getElementById('reset-code').value.trim();
      const pw = document.getElementById('reset-pw').value;
      if (!/^[0-9]{6}$/.test(code)) return showReset('alert-err', 'Enter the 6-digit code.');
      if (pw.length < 6 || pw !== document.getElementById('reset-pw2').value)
        return showReset('alert-err', 'Passwords must match and be at least 6 characters.');
      resetConf.hidden = true;
      showReset('alert-ok', 'Your password is changed. Sign in with your new password.');
      document.getElementById('login-pw').focus();
    });
  }

  const regForm = document.getElementById('register-form');
  if (regForm && !regForm.dataset.bound) {
    regForm.dataset.bound = '1';
    const msg = document.getElementById('reg-msg');
    regForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = regForm.querySelector('#reg-name').value.trim();
      const mobile = regForm.querySelector('#reg-mobile').value.trim();
      const email = regForm.querySelector('#reg-email').value.trim();
      const pw = regForm.querySelector('#reg-pw').value;
      const pw2 = regForm.querySelector('#reg-pw2').value;
      if (!document.getElementById('reg-terms').checked) {
        msg.className = 'alert alert-err';
        msg.textContent = 'Please agree to the Terms & Conditions and Privacy Policy.';
        msg.hidden = false;
        return;
      }
      if (!name || mobile.length < 7 || pw.length < 6 || pw !== pw2) {
        msg.className = 'alert alert-err';
        msg.textContent = 'Please check Full Name, valid Mobile Number, and matching passwords (min 6 characters).';
        msg.hidden = false;
        return;
      }
      const auth = getAuth();
      const user = { name, mobile, email, address: 'Pokhara-17, Birauta' };
      const accounts = [...(auth.accounts || []).filter((a) => a.mobile !== mobile), user];
      setAuth({ loggedIn: true, user, accounts });
      window.location.href = '/account/';
    });
  }

  const accRoot = document.getElementById('account-root');
  if (accRoot) {
    const auth = getAuth();
    if (!auth.loggedIn || !auth.user) {
      accRoot.innerHTML = `<div class="policy-card" style="max-width:620px;margin-inline:auto;text-align:center;">
        <h2 style="margin-top:0;">You are currently browsing as a Guest</h2>
        <p style="color:var(--muted);margin-bottom:18px;">Sign in or create a free account to see your profile, order history and ${PCT} Member Discount.</p>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
          <a class="btn btn-primary" href="/login/">Customer Login</a>
          <a class="btn btn-line" href="/register/">Register Free</a>
        </div>
      </div>`;
      return;
    }

    const orders = readJson(localStorage, STORAGE.orders, []);
    const rxList = readJson(localStorage, STORAGE.rx, []);
    accRoot.innerHTML = `
      <div class="checkout-grid">
        <div style="display:grid;gap:20px;">
          <div class="policy-card">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
              <div>
                <span class="badge badge-offer">Member Account · Proposed ${PCT} Off Active</span>
                <h2 style="margin:6px 0 0;">Welcome, ${esc(auth.user.name)}</h2>
              </div>
              <button type="button" class="btn btn-line btn-sm" id="acc-logout-btn">Log Out</button>
            </div>
            <form id="acc-profile-form" class="form-grid">
              <div class="form-row-2">
                <div class="field"><label for="acc-name">Full Name</label><input id="acc-name" value="${esc(auth.user.name)}"></div>
                <div class="field"><label for="acc-mobile">Mobile Number</label><input id="acc-mobile" value="${esc(auth.user.mobile)}"></div>
              </div>
              <div class="form-row-2">
                <div class="field"><label for="acc-email">Email (Optional)</label><input id="acc-email" value="${esc(auth.user.email || '')}"></div>
                <div class="field"><label for="acc-addr">Default Delivery Address</label><input id="acc-addr" value="${esc(auth.user.address || '')}"></div>
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                <button type="submit" class="btn btn-primary btn-sm">Save Profile</button>
                <span id="acc-saved" style="font-size:13px;color:var(--wa);font-weight:600;" hidden>Profile saved.</span>
              </div>
            </form>
          </div>

          <div class="policy-card">
            <h2 style="margin-top:0;">Change Password</h2>
            <form id="acc-pw-form" class="form-grid" novalidate>
              <div class="field"><label for="acc-pw-old">Current Password</label><input id="acc-pw-old" type="password" required autocomplete="current-password"></div>
              <div class="form-row-2">
                <div class="field"><label for="acc-pw-new">New Password</label><input id="acc-pw-new" type="password" required minlength="6" autocomplete="new-password" placeholder="Min 6 characters"></div>
                <div class="field"><label for="acc-pw-new2">Confirm New Password</label><input id="acc-pw-new2" type="password" required minlength="6" autocomplete="new-password"></div>
              </div>
              <div id="acc-pw-msg" role="status" hidden></div>
              <div><button type="submit" class="btn btn-primary btn-sm">Update Password</button></div>
            </form>
          </div>

          <div class="policy-card">
            <h2 style="margin-top:0;">Order History</h2>
            ${
              orders.length
                ? `<div class="table-wrap"><table class="data-table">
                    <thead><tr><th>Order Ref</th><th>Status</th><th>Items</th><th>Total</th><th>Action</th></tr></thead>
                    <tbody>
                      ${orders
                        .map(
                          (o, idx) => `<tr>
                          <td class="mono"><strong>#${esc(o.orderRef)}</strong></td>
                          <td><span class="badge badge-rx">${esc(o.status)}</span></td>
                          <td>${o.items.length} item(s)</td>
                          <td class="num"><strong>${money(o.total)}</strong></td>
                          <td><button type="button" class="btn btn-line btn-sm" data-view-order="${idx}">Details</button></td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table></div>`
                : '<p style="color:var(--muted);margin:0;">No orders submitted yet. Place a WhatsApp order from Checkout to track it here.</p>'
            }
          </div>
        </div>

        <div style="display:grid;gap:16px;">
          <div class="summary-box">
            <h3 style="margin:0 0 8px;">Member Discount Status</h3>
            <p style="margin:0 0 12px;font-size:14px;color:var(--ink);">Your account automatically unlocks the proposed <strong>${PCT} Member Discount</strong> on eligible products. Regulated infant nutrition and prescription-only items remain excluded per Nepalese regulations.</p>
            <a class="btn btn-primary btn-sm" href="/shop/">Shop Eligible Products</a>
          </div>
          <div class="policy-card">
            <h3 style="margin:0 0 10px;">Submitted Prescriptions</h3>
            ${
              rxList.length
                ? rxList
                    .map(
                      (r) => `<div style="padding:10px 0;border-bottom:1px solid var(--ice);font-size:13.5px;">
                        <div style="display:flex;justify-content:space-between;gap:8px;">
                          <strong class="mono">${esc(r.id)}</strong>
                          <span class="badge badge-rx">${esc(r.status)}</span>
                        </div>
                        <div style="color:var(--muted);margin-top:4px;">Files: ${esc((r.files || []).join(', '))}</div>
                      </div>`
                    )
                    .join('')
                : '<p style="color:var(--muted);margin:0;font-size:14px;">No prescription uploads yet.</p>'
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('acc-logout-btn')?.addEventListener('click', () => {
      setAuth({ ...getAuth(), loggedIn: false });
    });

    document.getElementById('acc-profile-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const updated = {
        ...auth.user,
        name: document.getElementById('acc-name').value.trim() || auth.user.name,
        mobile: document.getElementById('acc-mobile').value.trim() || auth.user.mobile,
        email: document.getElementById('acc-email').value.trim(),
        address: document.getElementById('acc-addr').value.trim(),
      };
      setAuth({ ...auth, user: updated });
      const saved = document.getElementById('acc-saved');
      if (saved) saved.hidden = false;
    });

    // Backend hook: check the current password and save the new one here.
    document.getElementById('acc-pw-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const box = document.getElementById('acc-pw-msg');
      const oldPw = document.getElementById('acc-pw-old').value;
      const pw = document.getElementById('acc-pw-new').value;
      const ok = oldPw && pw.length >= 6 && pw === document.getElementById('acc-pw-new2').value;
      box.className = `alert ${ok ? 'alert-ok' : 'alert-err'}`;
      box.textContent = ok ? 'Password updated.' : 'Enter your current password, and a new one of at least 6 characters typed twice.';
      box.hidden = false;
      if (ok) e.target.reset();
    });

    accRoot.querySelectorAll('[data-view-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = orders[Number(btn.dataset.viewOrder)];
        const dlg = document.getElementById('order-detail-modal');
        const body = document.getElementById('order-detail-body');
        if (!order || !dlg || !body) return;
        body.innerHTML = `
          <p class="mono" style="margin:0 0 8px;"><strong>Order Reference:</strong> #${esc(order.orderRef)}</p>
          <p style="margin:0 0 10px;"><strong>Status:</strong> <span class="badge badge-rx">${esc(order.status)}</span></p>
          <p style="margin:0 0 12px;font-size:14px;"><strong>Customer:</strong> ${esc(order.customer.name)} (${esc(order.customer.mobile)})<br><strong>Address:</strong> ${esc(order.customer.address || 'Store Pickup')}</p>
          <div class="table-wrap"><table class="data-table" style="min-width:100%;">
            <thead><tr><th>Item</th><th>Qty</th><th>Total</th></tr></thead>
            <tbody>${order.items
              .map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${money(i.lineTotal)}</td></tr>`)
              .join('')}</tbody>
          </table></div>
          <p style="margin:12px 0 0;font-weight:700;text-align:right;">Final Total: ${money(order.total)}</p>
        `;
        dlg.showModal();
      });
    });
  }
}

// --- Prescription Upload Widget ---
function bindRxWidgets() {
  document.querySelectorAll('[data-rx-widget]').forEach((widget) => {
    if (widget.dataset.bound) return;
    widget.dataset.bound = '1';

    const input = widget.querySelector('[data-rx-input]');
    const listEl = widget.querySelector('[data-rx-list]');
    const errEl = widget.querySelector('[data-rx-err]');
    const outEl = widget.querySelector('[data-rx-out]');
    const form = widget.querySelector('form');
    const selectedFiles = [];

    const drawFiles = () => {
      if (!listEl) return;
      listEl.innerHTML = selectedFiles
        .map(
          (f, idx) => `<li class="rx-file-item">
            <span><strong>${esc(f.cleanName)}</strong> · ${formatBytes(f.size)} · <span class="mono">${esc(f.ext.toUpperCase())}</span></span>
            <button type="button" class="btn btn-line btn-sm" data-rx-rm="${idx}" style="min-height:36px;padding:0 10px;">Remove</button>
          </li>`
        )
        .join('');
      listEl.querySelectorAll('[data-rx-rm]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedFiles.splice(Number(btn.dataset.rxRm), 1);
          drawFiles();
        });
      });
    };

    input?.addEventListener('change', () => {
      if (errEl) errEl.hidden = true;
      const bad = [];
      for (const file of input.files) {
        const res = validateRxFile(file);
        if (res.ok) selectedFiles.push(res);
        else bad.push(res.error);
      }
      if (bad.length && errEl) {
        errEl.textContent = bad.join(' ');
        errEl.hidden = false;
      }
      input.value = '';
      drawFiles();
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (errEl) errEl.hidden = true;
      const name = form.querySelector('[name="rxName"]')?.value.trim() || '';
      const mobile = form.querySelector('[name="rxMobile"]')?.value.trim() || '';
      const orderRef = form.querySelector('[name="rxOrderRef"]')?.value.trim() || '';
      const notes = form.querySelector('[name="rxNotes"]')?.value.trim() || '';
      const consent = form.querySelector('[name="rxConsent"]')?.checked;

      if (!name || mobile.length < 7) {
        errEl.textContent = 'Please enter your Full Name and valid Mobile Number.';
        errEl.hidden = false;
        return;
      }
      if (!selectedFiles.length) {
        errEl.textContent = 'Please attach at least one JPG, JPEG, PNG, or PDF prescription file (max 10 MB).';
        errEl.hidden = false;
        return;
      }
      if (!consent) {
        errEl.textContent = 'Please tick the prescription privacy and human pharmacist review consent box.';
        errEl.hidden = false;
        return;
      }

      const rxId = `RX-${Date.now().toString().slice(-6)}`;
      const rxLogs = readJson(localStorage, STORAGE.rx, []);
      rxLogs.unshift({
        id: rxId,
        orderRef: orderRef || 'Direct Prescription Inquiry',
        name,
        mobile,
        files: selectedFiles.map((f) => f.cleanName),
        status: 'Pending Review',
        createdAt: new Date().toISOString(),
      });
      writeJson(localStorage, STORAGE.rx, rxLogs.slice(0, 20));

      const waMsg = [
        `Namaste ${SITE.titleCaseName} (${SITE.nepaliName}),`,
        `I have submitted a private prescription inquiry (${rxId}).`,
        `Name: ${name}`,
        `Mobile: ${mobile}`,
        orderRef ? `Related Order Ref: ${orderRef}` : null,
        `Files Attached Privately: ${selectedFiles.length} file(s) — please review securely in the Pharmacy Admin Dashboard (no public link shared).`,
        notes ? `Notes: ${notes}` : null,
        'Status: Pending Review by authorized pharmacy staff.',
      ]
        .filter(Boolean)
        .join('\n');

      if (outEl) {
        outEl.innerHTML = `<strong>Prescription Received Privately (${esc(rxId)}) — Status: Pending Review</strong>
          <p style="margin:6px 0 10px;">Files (${selectedFiles.map((f) => esc(f.cleanName)).join(', ')}) are stored privately without public URLs for authorized pharmacist review only.</p>
          <a class="btn btn-wa btn-sm" href="${esc(whatsAppUrl(waMsg))}" target="_blank" rel="noopener">Notify Pharmacy on WhatsApp</a>`;
        outEl.hidden = false;
      }
      selectedFiles.length = 0;
      form.reset();
      drawFiles();
    });
  });
}

function bindContactForm() {
  const form = document.getElementById('contact-wa-form');
  if (!form || form.dataset.bound) return;
  form.dataset.bound = '1';
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = form.querySelector('#c-name').value.trim() || 'Customer';
    const mobile = form.querySelector('#c-mobile').value.trim() || 'Not provided';
    const msg = form.querySelector('#c-msg').value.trim() || 'General pharmacy inquiry';
    const payload = `Namaste ${SITE.titleCaseName},\nName: ${name}\nMobile: ${mobile}\nMessage: ${msg}`;
    window.open(whatsAppUrl(payload), '_blank', 'noopener');
  });
}

function renderCurrentPage() {
  renderShopPage();
  renderProductPage();
  renderCartPage();
  renderCheckoutPage();
  renderAuthPages();
  bindRxWidgets();
  bindContactForm();
}

function initGlobalEvents() {
  const cartDrawer = document.getElementById('cart-drawer');
  const navDrawer = document.getElementById('mobile-nav-drawer');
  const searchPanel = document.getElementById('header-search-panel');

  document.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-card-step]');
    if (stepBtn) {
      const wrap = stepBtn.closest('[data-sku]');
      const qtyEl = wrap?.querySelector('[data-card-qty]');
      if (qtyEl) {
        const next = Math.max(1, Number(qtyEl.textContent || 1) + Number(stepBtn.dataset.cardStep));
        qtyEl.textContent = String(next);
      }
      return;
    }

    const addBtn = e.target.closest('[data-add-sku]');
    if (addBtn) {
      const wrap = addBtn.closest('[data-sku]');
      const qty = Number(wrap?.querySelector('[data-card-qty]')?.textContent || 1);
      addToCart(addBtn.dataset.addSku, qty);
      if (addBtn.hasAttribute('data-open-drawer') && cartDrawer && typeof cartDrawer.showModal === 'function') {
        cartDrawer.showModal();
      }
      return;
    }

    const cartStep = e.target.closest('[data-cart-step]');
    if (cartStep) {
      updateCartQty(cartStep.dataset.sku, Number(cartStep.dataset.cartStep));
      return;
    }

    const rmBtn = e.target.closest('[data-remove-sku]');
    if (rmBtn) {
      removeFromCart(rmBtn.dataset.removeSku);
      return;
    }

    if (e.target.closest('[data-toggle-search]')) {
      if (searchPanel) {
        searchPanel.hidden = !searchPanel.hidden;
        if (!searchPanel.hidden) document.getElementById('header-search-input')?.focus();
      }
      return;
    }

    if (e.target.closest('[data-open-cart]')) {
      navDrawer?.close();
      cartDrawer?.showModal();
      return;
    }

    if (e.target.closest('[data-close-drawer]')) {
      cartDrawer?.close();
      navDrawer?.close();
      document.getElementById('order-detail-modal')?.close();
      return;
    }

    if (e.target.closest('[data-open-nav]')) {
      navDrawer?.showModal();
    }
  });

  document.querySelectorAll('dialog').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  const callbar = document.getElementById('mobile-callbar');
  const sentinel = document.querySelector('.hero') || document.querySelector('.page-head');
  if (callbar && sentinel && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting;
        callbar.classList.toggle('is-visible', !visible);
      },
      { threshold: 0 }
    );
    io.observe(sentinel);
  }
}

// Blog page: ?label=X shows only posts with that label. Without JS every post shows.
function initBlogFilter() {
  const list = document.querySelector('[data-blog-list]');
  if (!list) return;
  const label = new URLSearchParams(location.search).get('label') || '';
  let shown = 0;
  list.querySelectorAll('.post-card').forEach((card) => {
    const match = !label || JSON.parse(card.dataset.labels || '[]').includes(label);
    card.hidden = !match;
    shown += match;
  });
  document.querySelectorAll('[data-blog-filter] [data-label]').forEach((a) => {
    if (a.dataset.label === label) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const empty = document.querySelector('[data-blog-empty]');
  if (empty) empty.hidden = shown > 0;
}

document.addEventListener('DOMContentLoaded', () => {
  initGlobalEvents();
  initBlogFilter();
  initHeroRxQuick();
  initHomeTabs();
  initSlider();
  // Footer link groups stay open on wider screens; on phones they start closed.
  if (matchMedia('(max-width: 639px)').matches) document.querySelectorAll('.foot-col').forEach((d) => (d.open = false));
  bindSearchPair('header-search-form', 'header-search-input', 'header-search-results');
  bindSearchPair('hero-search-form', 'hero-search-input', 'hero-search-results');
  syncGlobalUI();
});
