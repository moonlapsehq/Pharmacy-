import { SITE, DISCOUNT_CONFIG } from '../data.js';
// Written by build.mjs from the dashboard's published catalog (or the sample in data.js).
import { CATEGORIES, PRODUCTS, MEMBER_PCT, LUCKY_DRAW, LUCKY_PRIZES } from '../catalog.js';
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
  withSize,
  cartKey,
  nameWithSize,
  rewardPreview,
  couponLabel,
  couponPreview,
} from './order.js';
import { bindLuckyDraw } from './lucky-draw.js';
import { prizeLine } from './lucky-wheel.js';
import { validateRxFile, formatBytes } from './rx.js';
import { productCard, productMedia, hasPrice, productDetail, productUrl, pdpPriceBox } from './card.js';
import { richTextPlain } from './rich-text.js';
import {
  getMember,
  isMemberSessionReady,
  whenSessionReady,
  hydrateMemberSession,
  signupMember,
  loginMember,
  logoutMember,
  updateMemberProfile,
  changeMemberPassword,
  resetMemberPassword,
  fetchMemberOrders,
  createMemberOrder,
  fetchMemberPrescriptions,
  sendMemberPrescription,
  fetchLuckyDraw,
  fetchCoupons,
  checkCouponCode,
} from './member.js';

const STORAGE = {
  cart: 'jp_cart_v1',
  orders: 'jp_orders_v1',
  orderRefSession: 'jp_active_order_ref_v1',
  coupon: 'jp_coupon_v1',
  couponTyped: 'jp_coupon_typed_v1',
  couponsGone: 'jp_coupons_gone_v1',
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

function isMember() {
  return Boolean(getMember());
}

// The member's waiting Lucky Draw reward (from the server), shown as a preview in the totals.
// The server applies it itself when the order is saved.
let luckyReward = null;
let luckyRewardAsked = false;
function ensureLuckyReward() {
  if (luckyRewardAsked || !getCart().length) return;
  luckyRewardAsked = true;
  // Waits for the session check: the page isn't redrawn after it when the saved member is unchanged.
  whenSessionReady()
    .then((member) => (member ? fetchLuckyDraw() : null))
    .then((res) => {
      if (res?.ok && res.data?.reward) {
        luckyReward = res.data.reward;
        syncGlobalUI();
      }
    });
}
// Not together with a coupon: the reward then waits for another order.
const cartReward = (totals, fulfillment = 'whatsapp') => (isMember() && !cartCoupon(totals) ? rewardPreview(luckyReward, totals, fulfillment) : null);
const rewardRow = (r) =>
  r
    ? `<div class="summary-line ld-line"><span>${ic('i-gift')}Lucky Draw (${esc(r.label)})</span><strong class="num">${r.prize === 'free_delivery' ? 'No delivery charge' : `-${money(r.discount)}`}</strong></div>`
    : '';
const afterReward = (totals, r) => totals.total - (r?.discount || 0) - (cartCoupon(totals)?.discount || 0);

// --- Coupons: the code the member applied (its rules come from the server; the server checks it
// again and works out the discount when the order is saved). ---
let coupon = readJson(sessionStorage, STORAGE.coupon, null);
let couponError = '';
let couponBusy = false;
let couponTyped = readJson(sessionStorage, STORAGE.couponTyped, '');
let openCoupons = null; // shown coupons this member can use; null = not asked yet
let couponsAsked = false;

function setCoupon(next, error = '') {
  coupon = next;
  couponError = error;
  if (next) couponTyped = '';
  writeJson(sessionStorage, STORAGE.coupon, next);
  writeJson(sessionStorage, STORAGE.couponTyped, couponTyped);
  syncGlobalUI();
}
/** The applied coupon's discount on this cart, or null (none, signed out, or the cart no longer qualifies). */
function cartCoupon(totals) {
  if (!coupon || !isMember()) return null;
  const p = couponPreview(coupon, totals);
  return p.ok ? p : null;
}
const couponRow = (totals) => {
  const c = cartCoupon(totals);
  return c
    ? `<div class="summary-line ld-line"><span>Coupon ${esc(c.code)} (${esc(c.label)})</span><strong class="num">-${money(c.discount)}</strong></div>${
        c.rest ? '<p class="cpn-note">It also comes off items priced on WhatsApp.</p>' : ''
      }`
    : '';
};

/** "Have a coupon code?" in the cart and at checkout. */
function couponBox(totals) {
  if (!isMember()) {
    const next = encodeURIComponent(window.location.pathname);
    return `<p class="cpn-signin">Have a coupon code? <a href="/login/?next=${next}">Sign in</a> to use it.</p>`;
  }
  const alert = (text) => (text ? `<p class="alert alert-err cpn-alert" role="alert">${esc(text)}</p>` : '');
  if (coupon) {
    const p = couponPreview(coupon, totals);
    return `<div class="cpn-applied${p.ok ? '' : ' is-paused'}">
        <span class="cpn-applied-text"><strong>${esc(coupon.code)}</strong><span>${esc(couponLabel(coupon))}${p.ok ? '' : ', not applied yet'}</span></span>
        <button type="button" class="btn btn-line btn-sm" data-coupon-remove aria-label="Remove coupon ${esc(coupon.code)}">Remove</button>
      </div>
      ${alert(couponError || (p.ok ? '' : p.error))}
      ${p.ok && luckyReward ? '<p class="cpn-note">Your Lucky Draw prize is kept for another order. It can be used until its 24 hours end.</p>' : ''}`;
  }
  return `<form class="cpn-form" data-coupon-form novalidate>
      <label for="coupon-code">Have a coupon code?</label>
      <div class="cpn-form-row">
        <input id="coupon-code" name="code" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter code"${couponBusy ? ' disabled' : ''}>
        <button type="submit" class="btn btn-line${couponBusy ? ' is-loading' : ''}"${couponBusy ? ' disabled aria-busy="true"' : ''}>Apply</button>
      </div>
      ${alert(couponError)}
    </form>
    ${
      openCoupons?.length
        ? `<ul class="cpn-picks" aria-label="Coupons you can use">${openCoupons
            .map((c) => `<li><button type="button" data-coupon-pick="${esc(c.code)}"${couponBusy ? ' disabled' : ''}><strong>${esc(c.code)}</strong><span>${esc(couponLabel(c))}${c.minOrder ? ` from ${money(c.minOrder)}` : ''}</span></button></li>`)
            .join('')}</ul>`
        : ''
    }`;
}
/** Draws the box only when something in it changed, so typing in it is never lost. */
function drawCouponBox(totals) {
  document.querySelectorAll('[data-coupon-box]').forEach((box) => {
    const html = couponBox(totals);
    if (box.couponHtml === html) return;
    box.couponHtml = html;
    box.innerHTML = html;
    const input = box.querySelector('#coupon-code');
    if (input) input.value = couponTyped;
  });
}

async function applyCoupon(raw) {
  const code = String(raw || '').replace(/\s+/g, '').toUpperCase();
  if (couponBusy) return;
  if (!code) return setCoupon(null, 'Enter a coupon code.');
  couponTyped = code;
  couponError = '';
  couponBusy = true;
  syncGlobalUI();
  const res = await checkCouponCode(code);
  couponBusy = false;
  if (!res.ok || !res.data?.coupon) return setCoupon(null, res.error || 'Could not check the code. Please try again.');
  const totals = calculateTotals(getCart(), { isMember: true, discountConfig: DISCOUNT_CONFIG });
  const p = couponPreview(res.data.coupon, totals);
  if (!p.ok) return setCoupon(null, p.error);
  setCoupon(res.data.coupon);
  announce(`Coupon ${p.code} applied: ${p.label}.`);
}

/** Asks once which shown coupons this member can use: for the cart, and to hide home banners they can't use. */
function ensureCoupons() {
  if (couponsAsked || !(getCart().length || document.querySelector('[data-coupons]'))) return;
  couponsAsked = true;
  whenSessionReady()
    .then((member) => (member ? fetchCoupons() : null))
    .then((res) => {
      if (!res?.ok) return;
      openCoupons = res.data?.coupons || [];
      syncGlobalUI();
    });
}
function drawCouponBanners() {
  const shelf = document.querySelector('[data-coupons]');
  if (!shelf) return;
  const now = Date.now();
  const cards = [...shelf.querySelectorAll('[data-coupon]')];
  // Remembered, so a banner a member has already used doesn't flash on the next visit.
  if (isMember() && openCoupons) writeJson(localStorage, STORAGE.couponsGone, cards.map((c) => c.dataset.coupon).filter((code) => !openCoupons.some((o) => o.code === code)));
  const gone = isMember() ? readJson(localStorage, STORAGE.couponsGone, []) : [];
  for (const card of cards) {
    const { coupon: code, starts, ends } = card.dataset;
    const early = starts && Date.parse(starts) > now;
    // A coupon that starts later isn't in the member's list yet: only its dates count.
    card.hidden = Boolean(early || (ends && Date.parse(ends) <= now) || gone.includes(code));
  }
  shelf.hidden = cards.every((c) => c.hidden);
  shelf.querySelectorAll('[data-guest-only]').forEach((el) => (el.hidden = isMember()));
}
async function copyCoupon(btn) {
  couponTyped = btn.dataset.copyCoupon;
  writeJson(sessionStorage, STORAGE.couponTyped, couponTyped); // already filled in at checkout
  const label = btn.querySelector('[data-copy-label]');
  try {
    await navigator.clipboard.writeText(couponTyped);
    label.textContent = 'Copied';
  } catch {
    label.textContent = 'Saved'; // no clipboard: the code still waits at checkout
  }
  announce(`Coupon code ${couponTyped} ${label.textContent.toLowerCase()}. It is filled in for you at checkout.`);
  setTimeout(() => (label.textContent = 'Copy'), 2500);
}

/** Only allows relative paths on this site (e.g. "/checkout/", "/cart/"). */
function safeNextUrl(fallback = '/account/') {
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && /^\/(?![/\\])[A-Za-z0-9/?=&._-]{0,200}$/.test(next)) return next;
  return fallback;
}

function authHrefWithNext(path) {
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && /^\/(?![/\\])[A-Za-z0-9/?=&._-]{0,200}$/.test(next)) {
    return `${path}?next=${encodeURIComponent(next)}`;
  }
  return path;
}

const sessionDayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', year: 'numeric' });

function setBtnLoading(btn, loading) {
  if (!btn) return;
  btn.disabled = loading;
  btn.classList.toggle('is-loading', loading);
  if (loading) btn.setAttribute('aria-busy', 'true');
  else btn.removeAttribute('aria-busy');
}

function getCart() {
  const saved = readJson(localStorage, STORAGE.cart, []);
  return saved
    .map((entry) => {
      const prod = PRODUCTS.find((p) => p.sku === entry.sku);
      // A size removed from the product since (or a sized product saved without one) drops out quietly.
      // So does a product marked out of stock: it can't be ordered.
      const item = prod && !prod.outOfStock && withSize(prod, entry.size);
      return item ? { ...item, qty: Math.max(1, Math.floor(Number(entry.qty) || 1)) } : null;
    })
    .filter(Boolean);
}
function saveCart(items) {
  const slim = items.map((i) => ({ sku: i.sku, ...(i.size ? { size: i.size } : {}), qty: Math.max(1, Math.floor(Number(i.qty) || 1)) }));
  writeJson(localStorage, STORAGE.cart, slim);
  syncGlobalUI();
}
/** `size`: required for a product with sizes (one cart line per size). Returns false when nothing was added. */
function addToCart(sku, qty = 1, size = '') {
  const prod = PRODUCTS.find((p) => p.sku === sku);
  const item = prod && !prod.outOfStock && withSize(prod, size);
  if (!item) return false;
  const items = getCart();
  const existing = items.find((i) => cartKey(i) === cartKey(item));
  if (existing) existing.qty += Math.max(1, qty);
  else items.push({ ...item, qty: Math.max(1, qty) });
  saveCart(items);
  announce(`Added ${nameWithSize(item)} to cart.`);
  return true;
}
/** `key`: cartKey() of the line (the SKU for a product without sizes). */
function updateCartQty(key, delta) {
  const items = getCart()
    .map((i) => (cartKey(i) === key ? { ...i, qty: i.qty + delta } : i))
    .filter((i) => i.qty > 0);
  saveCart(items);
}
function removeFromCart(key) {
  saveCart(getCart().filter((i) => cartKey(i) !== key));
}

// --- Share a product: the phone's own share sheet where there is one, else our small pop-up. ---
async function shareProduct(name, url, heading = 'Share this product') {
  const text = `${name} – ${SITE.titleCaseName}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: text, text, url });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return; // closed without sharing
    }
  }
  const dlg = document.getElementById('share-dialog');
  if (!dlg || typeof dlg.showModal !== 'function') return void window.open(whatsAppShareUrl(text, url), '_blank', 'noopener');
  dlg.dataset.url = url;
  dlg.querySelector('#share-title').textContent = heading;
  dlg.querySelector('[data-share-name]').textContent = name;
  dlg.querySelector('[data-share-wa]').href = whatsAppShareUrl(text, url);
  dlg.querySelector('[data-share-fb]').href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  dlg.querySelector('[data-share-mail]').href = `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(`${text}\n${url}`)}`;
  dlg.querySelector('[data-share-copy-label]').textContent = 'Copy link';
  dlg.showModal();
}
const whatsAppShareUrl = (text, url) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
async function copyShareLink(btn) {
  const url = btn.closest('dialog')?.dataset.url || location.href;
  const label = btn.querySelector('[data-share-copy-label]');
  try {
    await navigator.clipboard.writeText(url);
    label.textContent = 'Link copied ✓';
  } catch {
    label.textContent = 'Copy failed: hold the address bar to copy';
  }
  announce(label.textContent);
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
  // Prescriptions are for members: a signed-out visitor goes to Register first, then to the upload form.
  document.querySelector('label[for="hero-rx-quick-input"]')?.addEventListener('click', (e) => {
    if (isMember()) return;
    e.preventDefault();
    window.location.href = '/register/?next=/prescription/';
  });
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
            <a href="${esc(productUrl(l))}" style="font-weight:700;font-size:14px;text-decoration:none;">${esc(l.name)}</a>
            <button type="button" class="btn btn-line btn-sm" data-remove-sku="${esc(cartKey(l))}" aria-label="Remove ${esc(nameWithSize(l))}" style="min-height:36px;padding:0 10px;font-size:12px;">Remove</button>
          </div>
          <div style="font-size:12.5px;color:var(--muted);margin:2px 0 6px;">${l.size ? `<span class="size-tag">Size ${esc(l.size)}</span> ` : ''}${esc(l.pack)} · ${l.priced ? `${money(l.unitPrice)} each` : 'Price on WhatsApp'} ${
            l.rxRequired
              ? '<span class="badge badge-rx">Rx</span>'
              : !l.eligible
              ? '<span class="badge badge-excluded">Excluded</span>'
              : ''
          }</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div class="qty-step">
              <button type="button" data-cart-step="-1" data-sku="${esc(cartKey(l))}" aria-label="Decrease ${esc(nameWithSize(l))}">−</button>
              <span>${l.qty}</span>
              <button type="button" data-cart-step="1" data-sku="${esc(cartKey(l))}" aria-label="Increase ${esc(nameWithSize(l))}">+</button>
            </div>
            <strong class="num">${l.priced ? money(l.finalLineTotal) : 'Price TBC'}</strong>
          </div>
        </div>
      </div>`
      )
      .join('')}`;

  const reward = cartReward(totals);
  const footerTotals = totals.hasUnpricedItems && !totals.hasPricedItems
    ? `${couponRow(totals)}${rewardRow(reward)}<div class="summary-total"><span>Total</span><span>Price on WhatsApp</span></div>
    <p style="margin:0;font-size:12px;color:var(--muted);">Unpriced item(s) will be priced by Jaimini Pharmacy on WhatsApp.</p>`
    : `<div class="summary-line"><span>${totals.hasUnpricedItems ? 'Subtotal (priced)' : 'Subtotal'}</span><strong class="num">${money(totals.subtotal)}</strong></div>
    ${
      totals.discountAmount > 0
        ? `<div class="summary-line" style="color:var(--wa);"><span>Member Discount${totals.discountRate ? ` (${pctLabel(totals.discountRate)})` : ''}</span><strong class="num">-${money(totals.discountAmount)}</strong></div>`
        : ''
    }
    ${couponRow(totals)}
    ${rewardRow(reward)}
    <div class="summary-total"><span>Total</span><span class="num">${totals.hasUnpricedItems ? `${money(afterReward(totals, reward))} + TBC` : money(afterReward(totals, reward))}</span></div>
    <p style="margin:0;font-size:12px;color:var(--muted);">${
      totals.hasUnpricedItems
        ? 'Unpriced item(s) will be priced by Jaimini Pharmacy on WhatsApp.'
        : 'Initial status: <strong>Pending Confirmation</strong> until verified by Jaimini Pharmacy.'
    }</p>`;

  foot.innerHTML = `${footerTotals}${couponError && !coupon ? `<p class="alert alert-err cpn-alert" role="alert">${esc(couponError)}</p>` : ''}
    <div style="display:grid;gap:8px;">
      <button type="button" class="btn btn-wa btn-full btn-sm" data-wa-checkout>${ic('i-wa')}<span>WhatsApp Checkout</span></button>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <a class="btn btn-line btn-sm" style="width:100%;" href="/cart/">View Cart</a>
        <a class="btn btn-line btn-sm" style="width:100%;" href="/checkout/">Review details</a>
      </div>
    </div>`;
}

function syncGlobalUI() {
  ensureLuckyReward();
  ensureCoupons();
  drawCouponBanners();
  const items = getCart();
  const count = items.reduce((n, i) => n + i.qty, 0);
  const member = getMember();
  const memberActive = Boolean(member);

  document.querySelectorAll('[data-cart-count]').forEach((el) => {
    el.textContent = String(count);
    el.hidden = count === 0;
  });

  document.querySelectorAll('[data-open-cart]').forEach((btn) => {
    btn.setAttribute('aria-label', `Open shopping cart, ${count} items`);
    if (btn.title) btn.title = count ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart';
  });

  document.querySelectorAll('[data-auth-link]').forEach((el) => {
    const first = member?.name ? member.name.split(' ')[0] : 'Member';
    const text = memberActive ? `${first} · ${PCT}` : 'Sign In';
    el.href = memberActive ? '/account/' : '/login/';
    el.classList.toggle('icon-btn--member', memberActive);
    // Header: a "Sign In" button, or once signed in just the profile icon. The phone menu shows icon and words.
    if (el.hasAttribute('data-header-auth')) {
      el.classList.toggle('icon-btn--sq', memberActive);
      if (memberActive) el.title = `Your account · ${PCT} member price`;
      else el.removeAttribute('title');
      el.innerHTML = memberActive ? `${ic('i-user')}<span class="sr-only">${esc(`Your account, ${text}`)}</span>` : 'Sign In';
      return;
    }
    el.innerHTML = `${ic('i-user')}<span>${esc(text)}</span>`;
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
      const hay = `${p.name} ${p.brand} ${catName(p.category)} ${p.subcategory} ${richTextPlain(p.shortDesc)}`.toLowerCase();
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
        (p) => `<a class="search-hit" href="${esc(productUrl(p))}">
        ${productMedia(p, { cls: 'thumb-44' })}
        <span>
          <span class="search-hit-title">${esc(p.name)}</span>
          <span class="search-hit-sub">${esc(catName(p.category))} · ${p.rxRequired ? 'Rx Required' : 'OTC Care'}</span>
        </span>
        <span class="search-hit-price num">${hasPrice(p) ? money(p.price) : 'Price on WhatsApp'}</span>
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
      const hay = `${p.name} ${p.brand} ${p.subcategory} ${catName(p.category)} ${richTextPlain(p.shortDesc)}`.toLowerCase();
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

/**
 * Long text (description, highlights) shows its first lines with "Read more". The button appears
 * only when the text is really cut; without JavaScript the full text simply shows.
 */
function applyReadMore(scope) {
  scope.querySelectorAll('[data-readmore]').forEach((box) => {
    const text = box.querySelector('[data-readmore-text]');
    const btn = box.querySelector('[data-readmore-btn]');
    if (!text || !btn) return;
    box.style.setProperty('--lines', box.dataset.lines || '4');
    box.classList.add('is-clamped');
    if (text.scrollHeight <= text.clientHeight + 2) {
      box.classList.remove('is-clamped');
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    btn.onclick = () => {
      const open = box.classList.toggle('is-clamped') === false;
      btn.textContent = open ? 'Show less' : 'Read more';
      btn.setAttribute('aria-expanded', String(open));
    };
  });
}

/** Product photo gallery: thumbnails jump to a photo; swiping updates the counter and the current thumbnail. */
function initGallery() {
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-gallery-go]');
    if (!go) return;
    const track = go.closest('[data-gallery]')?.querySelector('[data-gallery-track]');
    if (!track) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: Number(go.dataset.galleryGo) * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  });
  let queued = false;
  // Scroll events don't bubble, so listen in the capture phase: this also covers galleries drawn later.
  document.addEventListener(
    'scroll',
    (e) => {
      const track = e.target instanceof Element && e.target.matches('[data-gallery-track]') ? e.target : null;
      if (!track || queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const g = track.closest('[data-gallery]');
        const thumbs = g.querySelectorAll('[data-gallery-go]');
        const i = Math.min(thumbs.length - 1, Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
        const count = g.querySelector('[data-gallery-count]');
        if (count) count.textContent = `${i + 1} / ${thumbs.length}`;
        thumbs.forEach((t, k) => (k === i ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
      });
    },
    true
  );
}

// The size picked on the product page, kept when the page redraws (sign-in, cart changes).
let pickedSize = { sku: '', size: '' };

function renderProductPage() {
  const root = document.getElementById('product-detail-root');
  if (!root) return;
  const sku = root.dataset.sku || new URLSearchParams(window.location.search).get('sku');
  const p = PRODUCTS.find((item) => item.sku === sku);
  // Old links (/product/?sku=...) move to the product's own page.
  if (p?.slug && !root.dataset.sku) return void window.location.replace(`/product/${p.slug}/`);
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
  // The blog links come with the built page (the browser has no post list): keep them on re-render.
  const blogHtml = root.querySelector('[data-pdp-blog]')?.outerHTML || '';
  root.innerHTML = productDetail(p, { memberActive, categoryName: catName(p.category), blogHtml, size: pickedSize.sku === p.sku ? pickedSize.size : '' });
  applyReadMore(root);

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
                    <a href="${esc(productUrl(l))}" style="font-weight:700;text-decoration:none;">${esc(l.name)}</a>
                    <div style="font-size:12.5px;color:var(--muted);">${l.size ? `<span class="size-tag">Size ${esc(l.size)}</span> ` : ''}${esc(l.pack)}</div>
                    ${l.rxRequired ? '<span class="badge badge-rx">Rx</span>' : !l.eligible ? '<span class="badge badge-excluded">Excluded</span>' : ''}
                  </td>
                  <td class="num">${l.priced ? money(l.unitPrice) : 'On WhatsApp'}</td>
                  <td>
                    <div class="qty-step">
                      <button type="button" data-cart-step="-1" data-sku="${esc(cartKey(l))}" aria-label="Decrease ${esc(nameWithSize(l))}">−</button>
                      <span>${l.qty}</span>
                      <button type="button" data-cart-step="1" data-sku="${esc(cartKey(l))}" aria-label="Increase ${esc(nameWithSize(l))}">+</button>
                    </div>
                  </td>
                  <td class="num"><strong>${l.priced ? money(l.finalLineTotal) : 'To be confirmed'}</strong>${
                    l.lineDiscount > 0 ? `<div style="font-size:12px;color:var(--wa);">-${money(l.lineDiscount)} member off</div>` : ''
                  }</td>
                  <td><button type="button" class="btn btn-line btn-sm" data-remove-sku="${esc(cartKey(l))}" aria-label="Remove ${esc(nameWithSize(l))}">Remove</button></td>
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
        ${
          totals.hasUnpricedItems && !totals.hasPricedItems
            ? `${couponRow(totals)}${rewardRow(cartReward(totals))}<div class="summary-total"><span>Total Payable</span><span>Price on WhatsApp</span></div>`
            : `<div class="summary-line"><span>${totals.hasUnpricedItems ? 'Subtotal (priced items)' : `Subtotal (${items.reduce((n, i) => n + i.qty, 0)} items)`}</span><span class="num">${money(totals.subtotal)}</span></div>
        <div class="summary-line"><span>Eligible for Member Discount</span><span class="num">${money(totals.eligibleSubtotal)}</span></div>
        ${
          totals.discountAmount > 0
            ? `<div class="summary-line" style="color:var(--wa);"><span>Member Discount${totals.discountRate ? ` (${pctLabel(totals.discountRate)})` : ''}</span><strong class="num">-${money(totals.discountAmount)}</strong></div>`
            : `<div class="summary-line" style="color:var(--muted);"><span>Member Discount</span><span>${memberActive ? 'Rs. 0 (excluded items)' : 'Guest (0%)'}</span></div>`
        }
        ${couponRow(totals)}
        ${rewardRow(cartReward(totals))}
        <div class="summary-total"><span>Total Payable</span><span class="num">${totals.hasUnpricedItems ? `${money(afterReward(totals, cartReward(totals)))} + TBC` : money(afterReward(totals, cartReward(totals)))}</span></div>`
        }
        <p style="font-size:13px;color:var(--muted);margin:10px 0 16px;">${
          totals.hasUnpricedItems
            ? 'Unpriced item(s) will be priced by Jaimini Pharmacy on WhatsApp.'
            : 'Initial status: <strong>Pending Confirmation</strong> until verified by Jaimini Pharmacy.'
        }</p>
        <div class="cpn-box" data-coupon-box></div>
        <div style="display:grid;gap:8px;">
          <button type="button" class="btn btn-wa btn-full" data-wa-checkout>${ic('i-wa')}<span>WhatsApp Checkout</span></button>
          <a class="btn btn-line btn-full btn-sm" href="/checkout/">Review order &amp; delivery details</a>
        </div>
      </div>
    </div>
  `;
  drawCouponBox(totals);
}

// --- Checkout Page & Direct WhatsApp Checkout ---
let checkoutRxFiles = [];

function recordLocalOrder({ orderRef, member, customer, totals, rxSummary }) {
  if (!member) return;
  const orders = readJson(localStorage, STORAGE.orders, []);
  const record = {
    orderRef,
    createdAt: new Date().toISOString(),
    status: 'Pending Confirmation',
    customer: {
      name: customer?.name || member.name,
      email: customer?.email || member.email,
      mobile: customer?.mobile || member.phone,
      fulfillment: customer?.fulfillment || '',
      address: customer?.address || member.address || '',
      notes: customer?.notes || '',
    },
    subtotal: totals.subtotal,
    discountAmount: totals.discountAmount,
    total: totals.total,
    hasPricedItems: totals.hasPricedItems,
    hasUnpricedItems: totals.hasUnpricedItems,
    items: totals.lines.map((l) => ({
      sku: l.sku,
      name: l.name,
      pack: l.pack,
      size: l.size || '',
      qty: l.qty,
      priced: l.priced,
      unitPrice: l.unitPrice,
      lineTotal: l.finalLineTotal,
    })),
    rxAttached: rxSummary ? rxSummary.filenames : [],
  };
  const existingIdx = orders.findIndex((o) => o.orderRef === orderRef);
  if (existingIdx >= 0) orders[existingIdx] = record;
  else orders.unshift(record);
  writeJson(localStorage, STORAGE.orders, orders.slice(0, 20));
}

function openWhatsApp(url) {
  const w = window.open(url, '_blank', 'noopener');
  if (!w) window.location.href = url;
}

const orderTimeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kathmandu',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const STATUS_CLASS = {
  pending: 'badge-pending',
  approved: 'badge-approved',
  completed: 'badge-completed',
  cancelled: 'badge-cancelled',
};

const formatOrderTotal = (o) =>
  o.hasUnpricedItems && o.hasPricedItems === false
    ? 'Price TBC'
    : o.hasUnpricedItems
    ? `${money(o.total)} + TBC`
    : money(o.total);

/**
 * The server refused the order because something in it is out of stock (this page may be older than
 * that) or its coupon can't be used: says so and stops. An order with a coupon also stops when it
 * couldn't be saved, because the coupon counts only on a saved order. Any other failure still goes
 * to WhatsApp, as before.
 */
function stoppedOrder(res, btn, sentCoupon) {
  btn?.parentElement?.querySelector('[data-stock-err]')?.remove();
  if (res.ok) return false;
  if (res.data?.couponProblem) {
    setCoupon(null, `${res.error} It was taken off: check the new total, then send again.`);
    document.querySelector('[data-coupon-box]')?.scrollIntoView({ block: 'nearest' });
    return true;
  }
  if (sentCoupon && res.status !== 409) {
    res = { ...res, error: `${res.error} Your order was not sent, because the coupon needs a saved order. Try again, or remove the coupon.` };
  } else if (res.status !== 409) return false;
  btn?.insertAdjacentHTML('beforebegin', `<p class="alert alert-err" role="alert" style="margin:0;" data-stock-err>${esc(res.error)}</p>`);
  return true;
}

async function triggerDirectWhatsAppCheckout(btn) {
  const items = getCart();
  if (!items.length) {
    window.location.href = '/shop/';
    return;
  }
  const send = async () => {
    const member = getMember();
    const memberActive = Boolean(member);
    const totals = calculateTotals(items, { isMember: memberActive, discountConfig: DISCOUNT_CONFIG });
    const sentCoupon = cartCoupon(totals)?.code;
    const fp = cartFingerprint(items, memberActive, 'quick', sentCoupon);
    const existingSession = readJson(sessionStorage, STORAGE.orderRefSession, null);
    const refObj = stableOrderRef(fp, existingSession);
    writeJson(sessionStorage, STORAGE.orderRefSession, refObj);

    const customer = memberActive
      ? { name: member.name, email: member.email, mobile: member.phone, address: member.address || '' }
      : null;

    let finalOrderRef = refObj.orderRef;
    let savedReward = null;
    let savedCoupon = null;
    // Save to DB strictly for signed-in members so Admin can verify and approve inside /members/[id].
    if (memberActive) {
      setBtnLoading(btn, true);
      try {
        const res = await createMemberOrder({
          orderRef: refObj.orderRef,
          items: items.map((i) => ({ sku: i.sku, qty: i.qty, ...(i.size ? { size: i.size } : {}) })),
          fulfillment: 'whatsapp',
          address: member.address || undefined,
          name: member.name,
          email: member.email,
          phone: member.phone,
          coupon: sentCoupon,
        });
        if (stoppedOrder(res, btn, sentCoupon)) return;
        if (res.ok && res.data?.order?.orderRef) {
          finalOrderRef = res.data.order.orderRef;
          savedReward = res.data.order.reward ?? null;
          savedCoupon = res.data.order.coupon ?? null;
          if (savedReward) luckyReward = null;
          writeJson(sessionStorage, STORAGE.orderRefSession, { ...refObj, orderRef: finalOrderRef });
        }
      } finally {
        setBtnLoading(btn, false);
      }
      recordLocalOrder({ orderRef: finalOrderRef, member, customer, totals, rxSummary: null });
    }

    const message = buildWhatsAppMessage({
      orderRef: finalOrderRef,
      customer,
      totals,
      isMember: memberActive,
      rxSummary: null,
      reward: savedReward,
      coupon: savedCoupon,
    });
    openWhatsApp(whatsAppUrl(message));
  };

  if (isMemberSessionReady()) {
    await send();
    return;
  }
  setBtnLoading(btn, true);
  try {
    await whenSessionReady();
  } finally {
    setBtnLoading(btn, false);
  }
  await send();
}

function renderCheckoutPage() {
  const root = document.getElementById('checkout-root');
  if (!root) return;

  const items = getCart();
  const member = getMember();
  const memberActive = Boolean(member);
  const mode = memberActive ? 'member' : 'guest';

  if (!items.length) {
    delete root.dataset.mode;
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

  if (root.dataset.mode !== mode) {
    root.dataset.mode = mode;

    if (!memberActive) {
      root.innerHTML = `
        <div class="checkout-grid">
          <div style="display:grid;gap:16px;">
            <div class="alert alert-info" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <strong>Guest Checkout (Products &amp; Price Only)</strong><br>
                Sign in or create a free member account to get ${PCT} off eligible items and include your saved details automatically.
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <a class="btn btn-primary btn-sm" href="/login/?next=/checkout/">Sign In</a>
                <a class="btn btn-line btn-sm" href="/register/?next=/checkout/">Register Free</a>
              </div>
            </div>
            <div class="policy-card">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
                <h2 style="margin:0;font-size:20px;">Your Selected Items</h2>
                <span class="badge badge-otc mono" id="co-ref-badge"></span>
              </div>
              <div id="co-guest-items"></div>
            </div>
          </div>

          <div class="summary-box summary-box--sticky" style="display:grid;gap:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <h2 style="margin:0;font-size:20px;">Order Summary</h2>
              <span class="badge badge-rx">Pending Confirmation</span>
            </div>
            <div id="co-totals"></div>
            <div class="cpn-box" data-coupon-box></div>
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
            <p style="margin:0;font-size:12.5px;color:var(--muted);">No form required. WhatsApp opens with only your products and price.</p>
            <div id="co-submit-status" class="alert alert-ok" hidden></div>
          </div>
        </div>
      `;
    } else {
      root.innerHTML = `
        <div class="checkout-grid">
          <form id="checkout-form" class="rx-box form-grid" novalidate>
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
              <h2 style="margin:0;font-size:20px;">1. Member &amp; Delivery Details</h2>
              <span class="badge badge-otc mono" id="co-ref-badge"></span>
            </div>

            <div class="alert alert-ok" id="co-member-banner" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
              <span id="co-member-text"></span>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="co-name">Full Name *</label>
                <input id="co-name" name="name" required autocomplete="name" value="${esc(member.name || '')}">
              </div>
              <div class="field">
                <label for="co-mobile">Mobile Number *</label>
                <input id="co-mobile" name="mobile" type="tel" required autocomplete="tel" value="${esc(member.phone || '')}">
              </div>
            </div>

            <div class="field">
              <label for="co-email">Email Address</label>
              <input id="co-email" name="email" type="email" autocomplete="email" value="${esc(member.email || '')}">
            </div>

            <div class="field">
              <span style="font-size:13.5px;font-weight:600;">Fulfillment Method</span>
              <div style="display:flex;flex-wrap:wrap;gap:16px;">
                <label class="check-label"><input type="radio" name="fulfillment" value="delivery" checked> Home / Clinic Delivery</label>
                <label class="check-label"><input type="radio" name="fulfillment" value="pickup"> Store Pickup (Birauta, Pokhara-17)</label>
              </div>
            </div>

            <div class="field" id="co-address-wrap">
              <label for="co-address">Delivery Address (optional)</label>
              <input id="co-address" name="address" autocomplete="street-address" placeholder="Ward, tole, landmark" value="${esc(member.address || '')}">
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
            <div class="cpn-box" data-coupon-box></div>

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
    }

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
  const member = getMember();
  const memberActive = Boolean(member);
  const totals = calculateTotals(items, { isMember: memberActive, discountConfig: DISCOUNT_CONFIG });
  const form = document.getElementById('checkout-form');
  const fulfillment = memberActive ? form?.querySelector('input[name="fulfillment"]:checked')?.value || 'delivery' : 'quick';
  const customer = memberActive
    ? {
        name: form?.querySelector('#co-name')?.value || member.name || '',
        email: form?.querySelector('#co-email')?.value || member.email || '',
        mobile: form?.querySelector('#co-mobile')?.value || member.phone || '',
        fulfillment,
        address: form?.querySelector('#co-address')?.value || member.address || '',
        notes: form?.querySelector('#co-notes')?.value || '',
      }
    : null;
  const applied = cartCoupon(totals);
  const sentCoupon = applied?.code;
  const fp = cartFingerprint(items, memberActive, fulfillment, sentCoupon);
  const existingSession = readJson(sessionStorage, STORAGE.orderRefSession, null);
  const refObj = stableOrderRef(fp, existingSession);
  writeJson(sessionStorage, STORAGE.orderRefSession, refObj);

  const rxSummary =
    memberActive && checkoutRxFiles.length
      ? { fileCount: checkoutRxFiles.length, filenames: checkoutRxFiles.map((f) => f.cleanName) }
      : null;
  const message = buildWhatsAppMessage({
    orderRef: refObj.orderRef,
    customer,
    totals,
    isMember: memberActive,
    rxSummary,
    coupon: applied,
  });

  return { items, member, memberActive, totals, customer, orderRef: refObj.orderRef, message, rxSummary, sentCoupon };
}

function refreshCheckoutSummary() {
  const totalsBox = document.getElementById('co-totals');
  const preview = document.getElementById('co-wa-preview');
  const refBadge = document.getElementById('co-ref-badge');
  const memberBanner = document.getElementById('co-member-banner');
  const memberText = document.getElementById('co-member-text');
  const guestItemsBox = document.getElementById('co-guest-items');
  if (!totalsBox || !preview) return;

  const { memberActive, totals, orderRef, message, customer } = getCheckoutPayload();
  const reward = cartReward(totals, customer?.fulfillment);
  if (refBadge) refBadge.textContent = `Ref: #${orderRef}`;
  if (memberBanner && memberText && memberActive) {
    memberBanner.className = 'alert alert-ok';
    memberText.innerHTML = `<strong>Member Discount (${PCT}) Active</strong> on eligible products. Your member details are included automatically.`;
  }
  if (guestItemsBox) {
    guestItemsBox.innerHTML = `<ul style="list-style:none;margin:0;padding:0;display:grid;gap:10px;">
      ${totals.lines
        .map(
          (l) => `<li style="display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid var(--ice);padding-bottom:10px;font-size:14px;">
            <span><strong>${esc(nameWithSize(l))}</strong> <span style="color:var(--muted);">(${esc(l.pack)}) × ${l.qty}</span></span>
            <strong class="num">${l.priced ? money(l.lineTotal) : 'Price on WhatsApp'}</strong>
          </li>`
        )
        .join('')}
    </ul>`;
  }

  totalsBox.innerHTML = `
    ${
      totals.hasUnpricedItems && !totals.hasPricedItems
        ? `${couponRow(totals)}${rewardRow(reward)}<div class="summary-total"><span>${memberActive ? 'Final Total' : 'Total'}</span><span>Price on WhatsApp</span></div>`
        : `<div class="summary-line"><span>${totals.hasUnpricedItems ? 'Subtotal (priced)' : 'Subtotal'}</span><span class="num">${money(totals.subtotal)}</span></div>
    ${
      memberActive && totals.discountAmount > 0
        ? `<div class="summary-line" style="color:var(--wa);"><span>Member Discount${totals.discountRate ? ` (${pctLabel(totals.discountRate)})` : ''}</span><strong class="num">-${money(totals.discountAmount)}</strong></div>`
        : ''
    }
    ${couponRow(totals)}
    ${rewardRow(reward)}
    <div class="summary-total"><span>${memberActive ? 'Final Total' : 'Total'}</span><span class="num">${totals.hasUnpricedItems ? `${money(afterReward(totals, reward))} + TBC` : money(afterReward(totals, reward))}</span></div>`
    }
    ${
      totals.hasUnpricedItems
        ? `<div class="alert alert-info" style="margin-top:8px;font-size:13px;">Unpriced item(s) will be priced by Jaimini Pharmacy on WhatsApp.</div>`
        : ''
    }
    ${
      totals.hasRxItems
        ? `<div class="alert alert-warn" style="margin-top:8px;font-size:13px;">Your order includes a prescription-only item. Please provide a valid doctor's prescription for verification.</div>`
        : ''
    }
  `;
  preview.textContent = message;
  drawCouponBox(totals);
}

async function handleCheckoutSubmit() {
  const errBox = document.getElementById('co-form-err');
  const statusBox = document.getElementById('co-submit-status');
  const submitBtn = document.getElementById('co-submit-wa');
  if (errBox) errBox.hidden = true;

  const { items, member, memberActive, totals, customer, orderRef, rxSummary, sentCoupon } = getCheckoutPayload();
  if (memberActive && errBox) {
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
  }

  let finalOrderRef = orderRef;
  let savedReward = null;
  let savedCoupon = null;
  if (memberActive) {
    setBtnLoading(submitBtn, true);
    try {
      const res = await createMemberOrder({
        orderRef,
        items: items.map((i) => ({ sku: i.sku, qty: i.qty, ...(i.size ? { size: i.size } : {}) })),
        fulfillment: customer.fulfillment === 'pickup' ? 'pickup' : customer.fulfillment === 'delivery' ? 'delivery' : 'whatsapp',
        address: customer.address || undefined,
        notes: customer.notes || undefined,
        name: customer.name,
        email: customer.email || undefined,
        phone: customer.mobile,
        coupon: sentCoupon,
      });
      if (stoppedOrder(res, submitBtn, sentCoupon)) return;
      if (res.ok && res.data?.order?.orderRef) {
        finalOrderRef = res.data.order.orderRef;
        savedReward = res.data.order.reward ?? null;
        savedCoupon = res.data.order.coupon ?? null;
        if (savedReward) luckyReward = null;
        const fp = cartFingerprint(items, true, customer.fulfillment, sentCoupon);
        writeJson(sessionStorage, STORAGE.orderRefSession, { orderRef: finalOrderRef, fingerprint: fp, reused: true });
      }
    } finally {
      setBtnLoading(submitBtn, false);
    }
    recordLocalOrder({ orderRef: finalOrderRef, member, customer, totals, rxSummary });
  }

  const finalMessage = buildWhatsAppMessage({
    orderRef: finalOrderRef,
    customer,
    totals,
    isMember: memberActive,
    rxSummary,
    reward: savedReward,
    coupon: savedCoupon,
  });

  const url = whatsAppUrl(finalMessage);
  if (statusBox) {
    statusBox.innerHTML = `Order <strong>#${esc(finalOrderRef)}</strong> ready with status <strong>Pending Confirmation</strong>. <a href="${esc(
      url
    )}" target="_blank" rel="noopener" style="font-weight:700;color:var(--wa);">Open WhatsApp again →</a>`;
    statusBox.hidden = false;
  }
  openWhatsApp(url);
}

// --- Auth & Account Pages ---
function renderAuthPages() {
  const loginForm = document.getElementById('login-form');
  if (loginForm && !loginForm.dataset.bound) {
    loginForm.dataset.bound = '1';
    const err = document.getElementById('login-msg');
    const regLink = document.querySelector('a[href="/register/"]');
    if (regLink) regLink.href = authHrefWithNext('/register/');

    const resetToken = new URLSearchParams(window.location.search).get('reset');
    const resetPanel = document.getElementById('reset-token-panel');
    const resetForm = document.getElementById('reset-token-form');
    const resetMsg = document.getElementById('reset-msg');
    if (resetToken && resetPanel && resetForm) {
      resetPanel.hidden = false;
      loginForm.hidden = true;
      resetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pw = document.getElementById('reset-new-pw').value;
        const pw2 = document.getElementById('reset-new-pw2').value;
        if (pw.length < 8 || pw !== pw2) {
          resetMsg.className = 'alert alert-err';
          resetMsg.textContent = 'Passwords must match and be at least 8 characters.';
          resetMsg.hidden = false;
          return;
        }
        const btn = resetForm.querySelector('[type="submit"]');
        setBtnLoading(btn, true);
        resetMsg.hidden = true;
        const res = await resetMemberPassword({ token: resetToken, newPassword: pw });
        setBtnLoading(btn, false);
        if (!res.ok) {
          resetMsg.className = 'alert alert-err';
          resetMsg.textContent = res.error;
          resetMsg.hidden = false;
          return;
        }
        syncGlobalUI();
        window.location.href = '/account/';
      });
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = loginForm.querySelector('#login-id').value.trim();
      const pw = loginForm.querySelector('#login-pw').value;
      if (!id || !pw) {
        err.className = 'alert alert-err';
        err.textContent = 'Enter your mobile number or email and password.';
        err.hidden = false;
        return;
      }
      const btn = loginForm.querySelector('[type="submit"]');
      setBtnLoading(btn, true);
      err.hidden = true;
      const res = await loginMember({ identifier: id, password: pw });
      setBtnLoading(btn, false);
      if (!res.ok) {
        err.className = 'alert alert-err';
        err.textContent = res.error;
        err.hidden = false;
        return;
      }
      syncGlobalUI();
      window.location.href = safeNextUrl('/account/');
    });

    const forgotBtn = document.getElementById('forgot-btn');
    const forgotPanel = document.getElementById('forgot-panel');
    forgotBtn?.addEventListener('click', () => {
      forgotPanel.hidden = !forgotPanel.hidden;
      forgotBtn.setAttribute('aria-expanded', String(!forgotPanel.hidden));
    });
  }

  const regForm = document.getElementById('register-form');
  if (regForm && !regForm.dataset.bound) {
    regForm.dataset.bound = '1';
    const msg = document.getElementById('reg-msg');
    const loginLink = regForm.querySelector('a[href="/login/"]');
    if (loginLink) loginLink.href = authHrefWithNext('/login/');

    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = regForm.querySelector('#reg-name').value.trim();
      const mobile = regForm.querySelector('#reg-mobile').value.trim();
      const email = regForm.querySelector('#reg-email').value.trim().toLowerCase();
      const pw = regForm.querySelector('#reg-pw').value;
      const pw2 = regForm.querySelector('#reg-pw2').value;
      if (!document.getElementById('reg-terms').checked) {
        msg.className = 'alert alert-err';
        msg.textContent = 'Please agree to the Terms & Conditions and Privacy Policy.';
        msg.hidden = false;
        return;
      }
      if (!name || mobile.replace(/\D/g, '').length < 7 || !email || !email.includes('@')) {
        msg.className = 'alert alert-err';
        msg.textContent = 'Please enter your Full Name, valid Mobile Number, and Email Address.';
        msg.hidden = false;
        return;
      }
      if (pw.length < 8 || pw !== pw2) {
        msg.className = 'alert alert-err';
        msg.textContent = 'Passwords must match and be at least 8 characters.';
        msg.hidden = false;
        return;
      }
      const btn = regForm.querySelector('[type="submit"]');
      setBtnLoading(btn, true);
      msg.hidden = true;
      const res = await signupMember({ name, email, phone: mobile, password: pw });
      setBtnLoading(btn, false);
      if (!res.ok) {
        msg.className = 'alert alert-err';
        msg.textContent = res.error;
        msg.hidden = false;
        return;
      }
      syncGlobalUI();
      window.location.href = safeNextUrl('/account/');
    });
  }

  const accRoot = document.getElementById('account-root');
  if (accRoot) {
    const member = getMember();
    if (!member && !isMemberSessionReady()) {
      return; // Keep skeleton while checking the 30-day session cookie.
    }
    const accKey = member ? `${member.id}|${member.name}|${member.phone}|${member.email}|${member.address || ''}` : 'guest';
    if (accRoot.dataset.rendered === accKey) {
      return; // Don't wipe form inputs or status alerts when background session check matches.
    }
    accRoot.dataset.rendered = accKey;
    if (!member) {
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

    // ?tab=rx opens a tab directly (the prescription page links there after sending).
    const urlTab = new URLSearchParams(window.location.search).get('tab');
    const activeTab = accRoot.dataset.tab || (['orders', 'profile', 'security', 'rx'].includes(urlTab) ? urlTab : 'orders');
    const initials = member.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s.charAt(0).toUpperCase())
      .join('') || 'M';
    const joinedLine = member.createdAt ? `Member since ${sessionDayFmt.format(new Date(member.createdAt))}` : 'Verified Member';
    const sessionLine = member.sessionExpiresAt
      ? `Signed in until ${sessionDayFmt.format(new Date(member.sessionExpiresAt))}`
      : '30-day rolling session active';

    accRoot.innerHTML = `
      <div class="acct-hub">
        <section class="acct-hero">
          <div class="acct-hero-top">
            <div class="acct-id">
              <span class="acct-avatar" aria-hidden="true">${esc(initials)}</span>
              <div>
                <span class="acct-hero-badge">Verified Member · ${PCT} Off Eligible Items</span>
                <h2>Welcome back, ${esc(member.name)}</h2>
                <div class="acct-meta-chips">
                  <span>${esc(member.email)}</span>
                  <span aria-hidden="true">·</span>
                  <span class="num">${esc(member.phone)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${esc(joinedLine)}</span>
                </div>
              </div>
            </div>
            <div class="acct-hero-actions">
              <a class="btn btn-white btn-sm" href="/shop/">Shop Products</a>
              <button type="button" class="btn acct-btn-ghost btn-sm" id="acc-logout-btn">Log Out</button>
            </div>
          </div>

          <div class="acct-stats" id="acc-stats">
            <div class="acct-stat"><span class="acct-stat-label">Total orders</span><span class="acct-stat-val num" data-stat="total">—</span></div>
            <div class="acct-stat"><span class="acct-stat-label">Pending approval</span><span class="acct-stat-val num" data-stat="pending">—</span></div>
            <div class="acct-stat"><span class="acct-stat-label">Approved</span><span class="acct-stat-val num" data-stat="approved">—</span></div>
            <div class="acct-stat"><span class="acct-stat-label">Member savings</span><span class="acct-stat-val num" data-stat="savings">—</span></div>
          </div>
        </section>

        <div class="acct-tabs" role="tablist" aria-label="Account sections">
          <button type="button" class="acct-tab" role="tab" id="tab-orders" aria-controls="panel-orders" aria-selected="${activeTab === 'orders'}" data-acct-tab="orders">
            My Orders <span class="acct-tab-count num" id="acc-orders-count" hidden>0</span>
          </button>
          <button type="button" class="acct-tab" role="tab" id="tab-profile" aria-controls="panel-profile" aria-selected="${activeTab === 'profile'}" data-acct-tab="profile">
            Profile &amp; Delivery
          </button>
          <button type="button" class="acct-tab" role="tab" id="tab-security" aria-controls="panel-security" aria-selected="${activeTab === 'security'}" data-acct-tab="security">
            Security
          </button>
          <button type="button" class="acct-tab" role="tab" id="tab-rx" aria-controls="panel-rx" aria-selected="${activeTab === 'rx'}" data-acct-tab="rx">
            Prescriptions <span class="acct-tab-count num" id="acc-rx-count" hidden></span>
          </button>
        </div>

        <section id="panel-orders" class="acct-panel" role="tabpanel" aria-labelledby="tab-orders" ${activeTab === 'orders' ? '' : 'hidden'}>
          <div id="acc-orders-list" aria-busy="true">
            <div class="policy-card" style="display:grid;gap:10px;">
              <span class="skel skel-line" style="width:40%;"></span>
              <span class="skel skel-line" style="width:75%;"></span>
              <span class="skel skel-line" style="width:55%;"></span>
            </div>
          </div>
        </section>

        <section id="panel-profile" class="acct-panel" role="tabpanel" aria-labelledby="tab-profile" ${activeTab === 'profile' ? '' : 'hidden'}>
          <div class="acct-grid-2">
            <div class="policy-card">
              <h2 style="margin-top:0;">Profile &amp; Delivery Details</h2>
              <p style="margin:0 0 16px;font-size:14px;color:var(--muted);">These details are sent automatically when you place a Member WhatsApp order.</p>
              <form id="acc-profile-form" class="form-grid" novalidate data-async-form>
                <div class="form-row-2">
                  <div class="field"><label for="acc-name">Full Name *</label><input id="acc-name" required value="${esc(member.name)}"></div>
                  <div class="field"><label for="acc-mobile">Mobile Number *</label><input id="acc-mobile" type="tel" required value="${esc(member.phone)}"></div>
                </div>
                <div class="form-row-2">
                  <div class="field"><label for="acc-email">Email Address *</label><input id="acc-email" type="email" required value="${esc(member.email || '')}"></div>
                  <div class="field"><label for="acc-addr">Default Delivery Address</label><input id="acc-addr" value="${esc(member.address || '')}" placeholder="Ward, tole, landmark"></div>
                </div>
                <div id="acc-profile-msg" role="status" hidden></div>
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                  <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
                </div>
              </form>
            </div>
            <div class="summary-box" style="display:grid;gap:10px;">
              <h3 style="margin:0;">Member Discount Active</h3>
              <p style="margin:0;font-size:14px;color:var(--ink);">Your account automatically unlocks the <strong>${PCT} Member Discount</strong> on eligible products. Prescription-only medicines and regulated infant nutrition remain excluded per Nepalese regulations.</p>
              <p style="margin:0;font-size:13px;color:var(--muted);">Read our <a href="/privacy-policy/" style="color:var(--blue);font-weight:600;">Privacy Policy</a> for how we keep your account and prescriptions safe.</p>
              <div><a class="btn btn-primary btn-sm" href="/shop/">Shop Eligible Products</a></div>
            </div>
            ${
              LUCKY_DRAW
                ? `<a class="ld-acct" href="/lucky-draw/">${ic('i-gift')}<span><strong>Lucky Draw</strong><small>Your free daily spin${prizeLine(LUCKY_PRIZES) ? `: win ${prizeLine(LUCKY_PRIZES)}` : ''}</small></span>${ic('i-chevron-r')}</a>`
                : ''
            }
          </div>
        </section>

        <section id="panel-security" class="acct-panel" role="tabpanel" aria-labelledby="tab-security" ${activeTab === 'security' ? '' : 'hidden'}>
          <div class="acct-grid-2">
            <div class="policy-card">
              <h2 style="margin-top:0;">Change Password</h2>
              <form id="acc-pw-form" class="form-grid" novalidate data-async-form>
                <div class="field"><label for="acc-pw-old">Current Password</label><input id="acc-pw-old" type="password" required autocomplete="current-password"></div>
                <div class="form-row-2">
                  <div class="field"><label for="acc-pw-new">New Password</label><input id="acc-pw-new" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 characters"></div>
                  <div class="field"><label for="acc-pw-new2">Confirm New Password</label><input id="acc-pw-new2" type="password" required minlength="8" autocomplete="new-password"></div>
                </div>
                <div id="acc-pw-msg" role="status" hidden></div>
                <div><button type="submit" class="btn btn-primary btn-sm">Update Password</button></div>
              </form>
            </div>
            <div class="policy-card" style="display:grid;gap:10px;">
              <h3 style="margin:0;">30-Day Rolling Session</h3>
              <p style="margin:0;font-size:14px;color:var(--muted);">${esc(sessionLine)}. Each time you visit within 30 days, your session stays signed in automatically.</p>
              <p style="margin:0;font-size:13.5px;color:var(--muted);">Updating your password signs out all other devices immediately.</p>
            </div>
          </div>
        </section>

        <section id="panel-rx" class="acct-panel" role="tabpanel" aria-labelledby="tab-rx" ${activeTab === 'rx' ? '' : 'hidden'}>
          <div class="policy-card" style="display:grid;gap:14px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <h2 style="margin:0;">Submitted Prescriptions</h2>
                <p style="margin:4px 0 0;font-size:14px;color:var(--muted);">Stored privately for pharmacist-only review — never sent as public links in WhatsApp.</p>
              </div>
              <a class="btn btn-primary btn-sm" href="/prescription/">Upload Prescription</a>
            </div>
            <div id="acc-rx-list" style="display:grid;gap:10px;"><p style="color:var(--muted);margin:0;font-size:14px;">Loading your prescriptions…</p></div>
          </div>
        </section>
      </div>
    `;

    // Tab switching
    const switchTab = (name) => {
      accRoot.dataset.tab = name;
      accRoot.querySelectorAll('[data-acct-tab]').forEach((t) => {
        const on = t.dataset.acctTab === name;
        t.setAttribute('aria-selected', String(on));
        const panel = document.getElementById(`panel-${t.dataset.acctTab}`);
        if (panel) panel.hidden = !on;
      });
    };
    accRoot.querySelectorAll('[data-acct-tab]').forEach((t) => {
      t.addEventListener('click', () => switchTab(t.dataset.acctTab));
    });

    // Live member order history from Postgres (approved / pending / completed / cancelled)
    let liveOrders = [];
    const renderOrdersPanel = (orders, stats, errMsg = '') => {
      liveOrders = orders || [];
      const listEl = document.getElementById('acc-orders-list');
      const countEl = document.getElementById('acc-orders-count');
      if (listEl) listEl.removeAttribute('aria-busy');
      if (countEl) {
        countEl.textContent = String(stats?.total ?? liveOrders.length);
        countEl.hidden = (stats?.total ?? liveOrders.length) === 0;
      }
      const statsWrap = document.getElementById('acc-stats');
      if (statsWrap && stats) {
        const set = (k, v) => {
          const el = statsWrap.querySelector(`[data-stat="${k}"]`);
          if (el) el.textContent = v;
        };
        set('total', String(stats.total ?? 0));
        set('pending', String(stats.pending ?? 0));
        set('approved', String((stats.approved ?? 0) + (stats.completed ?? 0)));
        set('savings', money(stats.savings ?? 0));
      }
      if (!listEl) return;

      if (errMsg && !liveOrders.length) {
        listEl.innerHTML = `<div class="alert alert-err">${esc(errMsg)}</div>`;
        return;
      }
      if (!liveOrders.length) {
        listEl.innerHTML = `<div class="acct-empty">
          <h3 style="margin:0 0 6px;">No orders yet</h3>
          <p style="margin:0 0 16px;color:var(--muted);font-size:14.5px;">Add products to your cart and tap <strong>WhatsApp Checkout</strong>. Every member order appears here so you can track approval status.</p>
          <a class="btn btn-primary btn-sm" href="/shop/">Browse Products</a>
        </div>`;
        return;
      }

      listEl.innerHTML = `<div class="order-list">${liveOrders
        .map((o, idx) => {
          const badgeCls = STATUS_CLASS[o.status] || 'badge-pending';
          const waHelp = whatsAppUrl(`Namaste ${SITE.titleCaseName}, I am checking on my member order #${o.orderRef}.`);
          return `<article class="order-card">
            <div class="order-card-head">
              <div>
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                  <strong class="mono">#${esc(o.orderRef)}</strong>
                  <span class="badge ${badgeCls}">${esc(o.statusLabel)}</span>
                </div>
                <div style="font-size:12.5px;color:var(--muted);margin-top:3px;">${esc(orderTimeFmt.format(new Date(o.createdAt)))} · ${o.items.length} item${o.items.length === 1 ? '' : 's'}</div>
              </div>
              <strong class="num" style="font-size:16px;color:var(--blue);">${formatOrderTotal(o)}</strong>
            </div>
            <ul class="order-card-items">
              ${o.items
                .slice(0, 4)
                .map(
                  (i) => `<li>
                    <span>${esc(nameWithSize(i))}${i.pack ? ` <span style="color:var(--muted);">(${esc(i.pack)})</span>` : ''} × ${i.qty}</span>
                    <span class="num" style="font-weight:600;">${i.priced === false || i.lineTotal == null ? 'Price TBC' : money(i.lineTotal)}</span>
                  </li>`
                )
                .join('')}
              ${o.items.length > 4 ? `<li style="color:var(--muted);font-size:13px;">+ ${o.items.length - 4} more item(s)</li>` : ''}
            </ul>
            ${o.staffNote ? `<div class="order-staff-note"><strong>Pharmacist note:</strong> ${esc(o.staffNote)}</div>` : ''}
            <div class="order-card-foot">
              <span style="font-size:12.5px;color:var(--muted);">
                ${
                  o.status === 'approved'
                    ? 'Verified &amp; approved by Jaimini Pharmacy.'
                    : o.status === 'completed'
                    ? 'Order completed. Thank you!'
                    : o.status === 'cancelled'
                    ? 'This order was cancelled.'
                    : 'Waiting for pharmacy team to verify and approve.'
                }
              </span>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <a class="btn btn-line btn-sm" href="${esc(waHelp)}" target="_blank" rel="noopener">WhatsApp</a>
                <button type="button" class="btn btn-primary btn-sm" data-view-order="${idx}">Order Details</button>
              </div>
            </div>
          </article>`;
        })
        .join('')}</div>`;

      listEl.querySelectorAll('[data-view-order]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const order = liveOrders[Number(btn.dataset.viewOrder)];
          const dlg = document.getElementById('order-detail-modal');
          const body = document.getElementById('order-detail-body');
          if (!order || !dlg || !body) return;
          const badgeCls = STATUS_CLASS[order.status] || 'badge-pending';
          body.innerHTML = `
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
              <p class="mono" style="margin:0;"><strong>Order #${esc(order.orderRef)}</strong></p>
              <span class="badge ${badgeCls}">${esc(order.statusLabel)}</span>
            </div>
            <p style="margin:0 0 12px;font-size:13.5px;color:var(--muted);">
              Placed ${esc(orderTimeFmt.format(new Date(order.createdAt)))}<br>
              <strong>Member:</strong> ${esc(order.customerName)} · ${esc(order.customerPhone)}<br>
              <strong>Email:</strong> ${esc(order.customerEmail)}
              ${order.deliveryAddress ? `<br><strong>Address:</strong> ${esc(order.deliveryAddress)}` : ''}
            </p>
            ${order.staffNote ? `<div class="order-staff-note" style="margin:0 0 12px;"><strong>Pharmacist note:</strong> ${esc(order.staffNote)}</div>` : ''}
            <div class="table-wrap"><table class="data-table" style="min-width:100%;">
              <thead><tr><th>Item</th><th>Qty</th><th>Discount</th><th>Total</th></tr></thead>
              <tbody>${order.items
                .map(
                  (i) => `<tr>
                    <td>${esc(nameWithSize(i))}${i.pack ? `<div style="font-size:12px;color:var(--muted);">${esc(i.pack)}</div>` : ''}</td>
                    <td class="num">${i.qty}</td>
                    <td class="num">${i.discountPct > 0 ? `${i.discountPct}%` : '—'}</td>
                    <td class="num">${i.priced === false || i.lineTotal == null ? 'Price TBC' : money(i.lineTotal)}</td>
                  </tr>`
                )
                .join('')}</tbody>
            </table></div>
            <div style="margin-top:12px;display:grid;gap:4px;font-size:14px;text-align:right;">
              ${order.hasPricedItems ? `<div>Subtotal: <strong class="num">${money(order.subtotal)}</strong></div>` : ''}
              ${order.discountAmount > 0 ? `<div style="color:var(--wa);">Member Discount: <strong class="num">-${money(order.discountAmount)}</strong></div>` : ''}
              ${order.coupon ? `<div style="color:var(--wa);">Coupon ${esc(order.coupon.code)} (${esc(order.coupon.label)}): <strong class="num">-${money(order.coupon.discount)}</strong></div>` : ''}
              ${order.reward ? `<div style="color:var(--wa);">Lucky Draw (${esc(order.reward.label)}): <strong class="num">${order.reward.prize === 'free_delivery' ? 'No delivery charge' : `-${money(order.reward.discount)}`}</strong></div>` : ''}
              <div style="font-size:16px;font-weight:700;color:var(--blue);">Total: <span class="num">${formatOrderTotal(order)}</span></div>
            </div>
          `;
          dlg.showModal();
        });
      });
    };

    // Prescriptions come from the pharmacy's private store, with the pharmacist's status and note.
    const RX_BADGE = { pending: 'badge-pending', clarify: 'badge-pending', verified: 'badge-otc', rejected: 'badge-excluded' };
    fetchMemberPrescriptions().then((res) => {
      const box = document.getElementById('acc-rx-list');
      const countEl = document.getElementById('acc-rx-count');
      if (!box) return;
      if (!res.ok) {
        box.innerHTML = `<p class="alert alert-err" style="margin:0;">${esc(res.error || 'Could not load your prescriptions right now.')}</p>`;
        return;
      }
      const list = res.data?.prescriptions || [];
      if (countEl) {
        countEl.textContent = String(list.length);
        countEl.hidden = !list.length;
      }
      box.innerHTML = list.length
        ? list
            .map(
              (r) => `<div style="padding:12px 14px;border:1px solid var(--line);border-radius:12px;font-size:13.5px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;">
                <div style="min-width:0;">
                  <strong class="mono">${esc(r.rxRef)}</strong>
                  <span style="color:var(--muted);"> · ${esc(orderTimeFmt.format(new Date(r.createdAt)))}</span>
                  <div style="color:var(--muted);margin-top:4px;">For ${esc(r.name)} · Files: ${esc(r.files.map((f) => f.name).join(', '))}</div>
                  ${r.staffNote ? `<div style="margin-top:6px;"><strong>Pharmacist note:</strong> ${esc(r.staffNote)}</div>` : ''}
                </div>
                <span class="badge ${RX_BADGE[r.status] || 'badge-pending'}" style="align-self:flex-start;">${esc(r.statusLabel)}</span>
              </div>`
            )
            .join('')
        : '<p style="color:var(--muted);margin:0;font-size:14px;">No prescriptions sent yet.</p>';
    });

    fetchMemberOrders().then((res) => {
      if (res.ok && res.data) {
        renderOrdersPanel(res.data.orders || [], res.data.stats || { total: 0, pending: 0, approved: 0, completed: 0, savings: 0 });
      } else {
        renderOrdersPanel([], null, res.error || 'Could not load your orders right now.');
      }
    });

    document.getElementById('acc-logout-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      setBtnLoading(btn, true);
      await logoutMember();
      setBtnLoading(btn, false);
      syncGlobalUI();
    });

    document.getElementById('acc-profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const box = document.getElementById('acc-profile-msg');
      const btn = form.querySelector('[type="submit"]');
      const name = document.getElementById('acc-name').value.trim();
      const phone = document.getElementById('acc-mobile').value.trim();
      const email = document.getElementById('acc-email').value.trim().toLowerCase();
      const address = document.getElementById('acc-addr').value.trim();
      setBtnLoading(btn, true);
      box.hidden = true;
      const res = await updateMemberProfile({ name, email, phone, address });
      setBtnLoading(btn, false);
      box.className = `alert ${res.ok ? 'alert-ok' : 'alert-err'}`;
      box.textContent = res.ok ? 'Profile saved.' : res.error;
      box.hidden = false;
      if (res.ok) syncGlobalUI();
    });

    document.getElementById('acc-pw-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const box = document.getElementById('acc-pw-msg');
      const btn = form.querySelector('[type="submit"]');
      const oldPw = document.getElementById('acc-pw-old').value;
      const pw = document.getElementById('acc-pw-new').value;
      const pw2 = document.getElementById('acc-pw-new2').value;
      if (!oldPw || pw.length < 8 || pw !== pw2) {
        box.className = 'alert alert-err';
        box.textContent = 'Enter your current password, and a new one of at least 8 characters typed twice.';
        box.hidden = false;
        return;
      }
      setBtnLoading(btn, true);
      box.hidden = true;
      const res = await changeMemberPassword({ currentPassword: oldPw, newPassword: pw });
      setBtnLoading(btn, false);
      box.className = `alert ${res.ok ? 'alert-ok' : 'alert-err'}`;
      box.textContent = res.ok ? 'Password updated. Other devices have been signed out.' : res.error;
      box.hidden = false;
      if (res.ok) form.reset();
    });
  }
}

// --- Prescription Upload Widget ---
// Members only. One tap saves the files to the pharmacy's private store (shown in the member's
// dashboard profile) and opens WhatsApp with the RX reference. Signed-out visitors see Register / Sign In.
const RX_MAX_FILES = 5;
function bindRxWidgets() {
  document.querySelectorAll('[data-rx-widget]').forEach((widget) => {
    const gate = widget.querySelector('[data-rx-gate]');
    const form = widget.querySelector('form');
    const member = getMember();
    if (gate) gate.hidden = Boolean(member);
    if (form) form.hidden = !member;
    if (member && form) {
      // Fill in the member's own details once; the patient may be someone else, so they stay editable.
      const nameEl = form.querySelector('[name="rxName"]');
      const mobileEl = form.querySelector('[name="rxMobile"]');
      if (nameEl && !nameEl.value) nameEl.value = member.name || '';
      if (mobileEl && !mobileEl.value) mobileEl.value = member.phone || '';
    }
    if (widget.dataset.bound) return;
    widget.dataset.bound = '1';

    const input = widget.querySelector('[data-rx-input]');
    const listEl = widget.querySelector('[data-rx-list]');
    const errEl = widget.querySelector('[data-rx-err]');
    const outEl = widget.querySelector('[data-rx-out]');
    const selectedFiles = [];
    const showErr = (msg) => {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.hidden = false;
    };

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
        if (!res.ok) bad.push(res.error);
        else if (selectedFiles.length >= RX_MAX_FILES) bad.push(`Up to ${RX_MAX_FILES} files at a time: "${res.cleanName}" was left out.`);
        else selectedFiles.push({ ...res, file });
      }
      if (bad.length) showErr(bad.join(' '));
      input.value = '';
      drawFiles();
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn?.disabled) return; // already sending
      if (errEl) errEl.hidden = true;
      if (outEl) outEl.hidden = true;
      const name = form.querySelector('[name="rxName"]')?.value.trim() || '';
      const mobile = form.querySelector('[name="rxMobile"]')?.value.trim() || '';
      const orderRef = form.querySelector('[name="rxOrderRef"]')?.value.trim() || '';
      const notes = form.querySelector('[name="rxNotes"]')?.value.trim() || '';
      const consent = form.querySelector('[name="rxConsent"]')?.checked;

      if (!isMember()) return void (window.location.href = '/login/?next=/prescription/');
      if (!name || mobile.replace(/\D/g, '').length < 7) return showErr('Please enter the Patient Name and a valid Mobile Number.');
      if (!selectedFiles.length) return showErr('Please attach at least one JPG, JPEG, PNG, or PDF prescription file (max 10 MB).');
      if (!consent) return showErr('Please tick the prescription privacy and pharmacist review consent box.');

      const data = new FormData();
      data.append('name', name);
      data.append('phone', mobile);
      if (orderRef) data.append('orderRef', orderRef);
      if (notes) data.append('notes', notes);
      for (const f of selectedFiles) data.append('files', f.file, f.cleanName);

      setBtnLoading(submitBtn, true);
      let res;
      try {
        res = await sendMemberPrescription(data);
      } finally {
        setBtnLoading(submitBtn, false);
      }
      if (!res.ok) {
        if (res.status === 401) return void (window.location.href = '/login/?next=/prescription/');
        return showErr(`${res.error} Nothing was sent.`);
      }

      const rx = res.data.prescription;
      const waMsg = [
        `Namaste ${SITE.titleCaseName} (${SITE.nepaliName}),`,
        `I have sent my prescription ${rx.rxRef} from your website.`,
        `Patient: ${rx.name}`,
        `Mobile: ${rx.phone}`,
        rx.orderRef ? `Order Ref: ${rx.orderRef}` : null,
        `Files: ${rx.files.length} (saved privately in my member account)`,
        rx.notes ? `Notes: ${rx.notes}` : null,
        'Please check it and reply here.',
      ]
        .filter(Boolean)
        .join('\n');

      if (outEl) {
        outEl.innerHTML = `<strong>Prescription ${esc(rx.rxRef)} sent: Pending Review</strong>
          <p style="margin:6px 0 0;">It is saved privately in your account and our pharmacist will check it. See it any time under <a href="/account/?tab=rx" style="font-weight:700;color:var(--blue);">Your account › Prescriptions</a>.</p>`;
        outEl.hidden = false;
      }
      selectedFiles.length = 0;
      form.querySelector('[name="rxOrderRef"]').value = '';
      form.querySelector('[name="rxNotes"]').value = '';
      form.querySelector('[name="rxConsent"]').checked = false;
      drawFiles();
      openWhatsApp(whatsAppUrl(waMsg));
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
  bindLuckyDraw();
  // The skeletons are replaced now.
  document.querySelectorAll('[aria-busy="true"]').forEach((el) => el.removeAttribute('aria-busy'));
}

const recentAdds = new Map();
/** A short bounce on every cart button, so an add is visible even when the drawer stays closed. */
function pulseCart() {
  document.querySelectorAll('.icon-btn--cart').forEach((btn) => {
    btn.classList.remove('is-bumped');
    void btn.offsetWidth; // restart the animation
    btn.classList.add('is-bumped');
  });
}

/** Photos show a shimmer until they have loaded. */
function initImageShimmer() {
  const done = (img) => img.classList.add('is-loaded');
  document.addEventListener('load', (e) => e.target.tagName === 'IMG' && done(e.target), true);
  document.addEventListener('error', (e) => e.target.tagName === 'IMG' && done(e.target), true);
  document.querySelectorAll('img').forEach((img) => img.complete && done(img));
}

/** Forms send once: a second click while the first submit is still being handled is ignored. */
function initSubmitGuard() {
  document.addEventListener(
    'submit',
    (e) => {
      const form = e.target;
      // Async auth/profile forms manage their own loading & double-submit state.
      if (form.hasAttribute('data-async-form')) return;
      if (form.dataset.sending) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      form.dataset.sending = '1';
      const btn = e.submitter || form.querySelector('[type="submit"]');
      btn?.classList.add('is-loading');
      btn?.setAttribute('aria-busy', 'true');
      // The handlers here finish at once (or open WhatsApp), so the form is ready again a moment later.
      setTimeout(() => {
        delete form.dataset.sending;
        btn?.classList.remove('is-loading');
        btn?.removeAttribute('aria-busy');
      }, 1200);
    },
    true
  );
}

function initGlobalEvents() {
  const cartDrawer = document.getElementById('cart-drawer');
  const navDrawer = document.getElementById('mobile-nav-drawer');
  const searchPanel = document.getElementById('header-search-panel');

  // Product page size buttons: redraw only the price and unlock Add to Cart (the gallery and text stay as they are).
  document.addEventListener('change', (e) => {
    const radio = e.target.closest('[data-size-pick] input[type="radio"]');
    if (!radio) return;
    const root = document.getElementById('product-detail-root');
    const row = root?.querySelector('[data-sku][data-size]');
    const p = row && PRODUCTS.find((x) => x.sku === row.dataset.sku);
    const item = p && withSize(p, radio.value);
    if (!item) return;
    pickedSize = { sku: p.sku, size: item.size };
    row.dataset.size = item.size;
    const box = root.querySelector('[data-price-box]');
    if (box) box.innerHTML = pdpPriceBox(item, { memberActive: isMember() });
    const add = row.querySelector('[data-add-sku]');
    if (add) {
      add.disabled = false;
      add.removeAttribute('aria-describedby');
    }
    row.querySelector('[data-size-need]')?.setAttribute('hidden', '');
    root.querySelector('.size-pick-hint')?.remove();
  });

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
      // A double click adds once; a second add after a short pause (or of another size) is a real second add.
      const wrap = addBtn.closest('[data-sku]');
      const size = wrap?.dataset.size || '';
      const addKey = cartKey({ sku: addBtn.dataset.addSku, size });
      if (Date.now() - (recentAdds.get(addKey) || 0) < 700) return;
      const qty = Number(wrap?.querySelector('[data-card-qty]')?.textContent || 1);
      if (!addToCart(addBtn.dataset.addSku, qty, size)) return; // a size is still needed
      recentAdds.set(addKey, Date.now());
      pulseCart();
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

    const shareBtn = e.target.closest('[data-share-url]');
    if (shareBtn) {
      shareProduct(shareBtn.dataset.shareTitle || document.title, new URL(shareBtn.dataset.shareUrl, location.origin).href, shareBtn.dataset.shareHeading);
      return;
    }
    const copyBtn = e.target.closest('[data-share-copy]');
    if (copyBtn) {
      copyShareLink(copyBtn);
      return;
    }

    if (e.target.closest('[data-close-drawer]')) {
      document.getElementById('share-dialog')?.close();
      cartDrawer?.close();
      navDrawer?.close();
      document.getElementById('order-detail-modal')?.close();
      return;
    }

    const copyCouponBtn = e.target.closest('[data-copy-coupon]');
    if (copyCouponBtn) {
      copyCoupon(copyCouponBtn);
      return;
    }
    const couponPick = e.target.closest('[data-coupon-pick]');
    if (couponPick) {
      applyCoupon(couponPick.dataset.couponPick);
      return;
    }
    if (e.target.closest('[data-coupon-remove]')) {
      setCoupon(null);
      announce('Coupon removed.');
      return;
    }

    const waCheckoutBtn = e.target.closest('[data-wa-checkout]');
    if (waCheckoutBtn) {
      triggerDirectWhatsAppCheckout(waCheckoutBtn);
      return;
    }

    if (e.target.closest('[data-open-nav]')) {
      navDrawer?.showModal();
    }
  });

  document.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-coupon-form]')) return;
    e.preventDefault();
    applyCoupon(e.target.elements.code.value);
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'coupon-code') couponTyped = e.target.value;
  });

  document.querySelectorAll('dialog').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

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
  initImageShimmer();
  initSubmitGuard();
  initGlobalEvents();
  initBlogFilter();
  initHeroRxQuick();
  initGallery();
  initHomeTabs();
  initSlider();
  // Footer link groups stay open on wider screens; on phones they start closed.
  if (matchMedia('(max-width: 639px)').matches) document.querySelectorAll('.foot-col').forEach((d) => (d.open = false));
  bindSearchPair('header-search-form', 'header-search-input', 'header-search-results');
  bindSearchPair('hero-search-form', 'hero-search-input', 'hero-search-results');
  syncGlobalUI();
  hydrateMemberSession(() => syncGlobalUI());
});
