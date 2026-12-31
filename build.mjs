// Static generator for Jaimini Pharmacy (17 required pages + SEO files).
// Run: node build.mjs
import { mkdirSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { SITE, DISCOUNT_CONFIG, SERVICES, FAQ, POLICIES } from './data.js';
// The address this build is served at: canonical links, the sitemap and structured data all use it.
// Set SITE_URL on the server that builds the site (e.g. https://www.example.com.np); on Vercel its own address is used.
{
  const fromEnv = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  if (fromEnv) {
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(fromEnv)) throw new Error(`SITE_URL must look like https://www.example.com, got ${fromEnv}`);
    SITE.url = fromEnv.replace(/\/$/, '');
  }
}
// Backend origin for member auth API calls (derived from CATALOG_URL, or overridden by API_URL).
const API_URL = (() => {
  const fromEnv = process.env.API_URL || (process.env.CATALOG_URL ? new URL(process.env.CATALOG_URL).origin : 'https://admin.jaiminipharmacy.com');
  if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(fromEnv)) throw new Error(`API_URL must look like https://admin.example.com, got ${fromEnv}`);
  return fromEnv.replace(/\/$/, '');
})();
import { DEFAULT_PRIZES, prizeLine, wheelSvg } from './src/lucky-wheel.js';
import { loadCatalog, BANNER_SLOTS } from './catalog.mjs';
import { money, couponLabel, whatsAppUrl, isItemDiscountEligible, memberRate, pctLabel } from './src/order.js';
import { productCard, productMedia, hasPrice, productDetail, productUrl } from './src/card.js';
import { renderPost, postText, readingMinutes } from './src/blog-render.js';
import { richTextPlain } from './src/rich-text.js';

const { CATEGORIES, PRODUCTS, POSTS, BANNER = {}, MEMBER_PCT, LUCKY_DRAW = false, LUCKY_PRIZES = DEFAULT_PRIZES, COUPONS = [], source: CATALOG_SOURCE } = await loadCatalog();
// "Win up to Rs. 100 off or Free Delivery on your next order." from the owner's prizes.
const LD_WIN = prizeLine(LUCKY_PRIZES) ? `Win ${prizeLine(LUCKY_PRIZES)} on your next order.` : 'Try your luck every day.';
// The standard member discount: set in the dashboard, else the sample rate in data.js.
const STD_PCT = MEMBER_PCT ?? +(DISCOUNT_CONFIG.rate * 100).toFixed(2);
const PCT = `${STD_PCT}%`;
// FAQ and policy text in data.js is written with the sample 5%; show the real rate instead.
const withPct = (s) => s.replace(/(?<!\d)5%/g, PCT);
console.log(`catalog: ${PRODUCTS.length} products, ${CATEGORIES.length} categories, ${POSTS.length} blog posts from ${CATALOG_SOURCE}`);

const OUT = 'dist';
// The pharmacy's Google Tag Manager container (sent by the owner, 2026-12-29). Loaded on every page.
const GTM_ID = 'GTM-MBRFWWX3';
const logoImg = (size) => `<img src="/images/logo.webp" alt="" width="${size}" height="${size}">`;

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const ic = (id) => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;
/** Category picture: the photo uploaded in the dashboard, else site artwork, else its first product photo, else the plain pharmacy-cross tile. */
const catPic = (c, attrs, cls) => {
  const src = c.photo || (c.image ? `/images/${c.image}.webp` : c.img);
  return src ? `<img src="${esc(src)}" ${attrs}>` : productMedia({}, { cls });
};
// --- Blog helpers ---
const blogDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'long', year: 'numeric' });
const postDate = (iso) => `<time datetime="${esc(iso)}">${blogDay.format(new Date(iso))}</time>`;
const postSummary = (post) => post.excerpt || (postText(post.body).length > 155 ? `${postText(post.body).slice(0, 152).trimEnd()}…` : postText(post.body));
const postCard = (post, headingTag = 'h3') => `<article class="post-card" data-labels="${esc(JSON.stringify(post.labels))}">
  <a class="post-card-link" href="/blog/${post.slug}/">
    <span class="post-card-media">${post.cover ? `<img src="${esc(post.cover.small)}" alt="" width="600" height="314" loading="lazy" decoding="async">` : productMedia({})}</span>
    <span class="post-card-text">
      ${post.labels.length ? `<span class="post-labels">${post.labels.map(esc).join(' · ')}</span>` : ''}
      <${headingTag} class="post-card-title">${esc(post.title)}</${headingTag}>
      <span class="post-card-sum">${esc(postSummary(post))}</span>
      <span class="post-meta">${postDate(post.publishedAt)} · ${readingMinutes(post.body)} min read</span>
    </span>
  </a>
</article>`;

const catName = (slug) => CATEGORIES.find((c) => c.slug === slug)?.name || slug;

const crumbsNav = (items) =>
  `<nav class="crumbs" aria-label="Breadcrumb">${items
    .map(([name, path], i) =>
      i < items.length - 1
        ? `<a href="${path}">${esc(name)}</a><span aria-hidden="true">/</span>`
        : `<span aria-current="page">${esc(name)}</span>`
    )
    .join('')}</nav>`;

// Placeholders shaped like the real content, shown for the moment before the browser code fills a page in.
const line = (w, cls = '') => `<span class="skel skel-line${cls}" style="width:${w}"></span>`;
const SKELETONS = {
  productDetail: `<div class="split-2 skel-wrap" style="align-items:start;" aria-hidden="true">
      <div class="skel skel-media"></div>
      <div style="display:grid;gap:12px;">
        <div style="display:flex;gap:8px;">${line('130px', ' skel-pill')}${line('150px', ' skel-pill')}</div>
        ${line('40%')}${line('85%', ' skel-h1')}${line('55%')}${line('95%')}${line('75%')}
        <div class="skel skel-box"></div>
        <div style="display:flex;gap:10px;"><span class="skel skel-btn" style="width:120px"></span><span class="skel skel-btn" style="width:150px"></span></div>
      </div>
    </div>`,
  cart: `<div class="checkout-grid skel-wrap" aria-hidden="true">
      <div class="policy-card" style="display:grid;gap:18px;">
        ${[0, 1, 2].map(() => `<div style="display:grid;grid-template-columns:56px 1fr 90px;gap:14px;align-items:center;"><span class="skel skel-thumb"></span><span style="display:grid;gap:8px;">${line('70%')}${line('40%')}</span><span class="skel skel-btn"></span></div>`).join('')}
      </div>
      <div class="summary-box" style="display:grid;gap:12px;">${line('50%', ' skel-h2')}${line('100%')}${line('100%')}${line('80%')}<span class="skel skel-btn" style="width:100%"></span></div>
    </div>`,
  account: `<div class="policy-card skel-wrap" style="max-width:620px;margin-inline:auto;display:grid;justify-items:center;gap:12px;" aria-hidden="true">
      ${line('60%', ' skel-h2')}${line('85%')}${line('70%')}
      <div style="display:flex;gap:10px;margin-top:6px;"><span class="skel skel-btn" style="width:140px"></span><span class="skel skel-btn" style="width:130px"></span></div>
    </div>`,
  drawerItem: `<div class="skel-wrap" style="display:grid;gap:16px;padding:4px 0;" aria-hidden="true">${[0, 1].map(() => `<div style="display:grid;grid-template-columns:56px 1fr;gap:12px;align-items:center;"><span class="skel skel-thumb"></span><span style="display:grid;gap:8px;">${line('80%')}${line('45%')}</span></div>`).join('')}</div>`,
};

const SVG_SPRITE = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">
  <symbol id="i-gift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></symbol>
  <symbol id="i-truck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></symbol>
  <symbol id="i-refresh" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></symbol>
  <symbol id="i-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></symbol>
  <symbol id="i-link" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></symbol>
  <symbol id="i-mail" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></symbol>
  <symbol id="i-fb" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.6 1.6-1.6h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.4 0-4.1 1.5-4.1 4.2v2.3H7.5V14h2.7v8h3.3Z"/></symbol>
  <symbol id="i-steps" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 7 2 2 4-4"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></symbol>
  <symbol id="i-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
  <symbol id="i-bag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></symbol>
  <symbol id="i-upload" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></symbol>
  <symbol id="i-wa" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.25-.12-1.47-.72-1.7-.8-.22-.09-.39-.13-.55.12-.17.25-.64.8-.78.97-.15.16-.29.18-.54.06a6.7 6.7 0 0 1-3.34-2.92c-.25-.43.25-.4.72-1.33.08-.16.04-.3-.02-.42l-.75-1.82c-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.66.31 2.8 2.8 0 0 0-.86 2.07 4.8 4.8 0 0 0 1 2.56 11 11 0 0 0 4.2 3.7c1.56.68 2.17.73 2.95.62.48-.07 1.47-.6 1.68-1.18.2-.58.2-1.08.15-1.18-.07-.1-.23-.16-.48-.28Z"/></symbol>
  <symbol id="i-phone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3h3.6l1.9 4.7-2.6 1.7a11.5 11.5 0 0 0 6.2 6.2l1.7-2.6 4.7 1.9v3.6a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 3.5 5.2 2 2 0 0 1 5.5 3Z"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
  <symbol id="i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></symbol>
  <symbol id="i-chevron-l" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></symbol>
  <symbol id="i-chevron-r" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></symbol>
  <symbol id="i-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></symbol>
</svg>`;

function layout({ title, description, path, bodyClass = '', content, ogImage = `${SITE.url}/images/og.jpg`, ogType = 'website', pageLd = null, noindex = false }) {
  const canonical = `${SITE.url}${path}`;
  // [label, href, dropdown items?]. Prescription lives on the upload icon; Contact and FAQ sit under About.
  const navLinks = [
    ['Shop', '/shop/'],
    ['Categories', '/categories/', CATEGORIES.map((c) => [c.name, `/shop/?cat=${encodeURIComponent(c.slug)}`])],
    ...(POSTS.length ? [['Blog', '/blog/']] : []),
    ...(LUCKY_DRAW ? [['Lucky Draw', '/lucky-draw/']] : []),
    ['About', '/about/', [['About us', '/about/'], ['Contact & location', '/contact/'], ['FAQ', '/faq/'], ['Privacy Policy', '/privacy-policy/']]],
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Pharmacy',
    name: SITE.titleCaseName,
    alternateName: SITE.nepaliName,
    url: SITE.url,
    telephone: `+977-${SITE.phones[0]}`,
    email: SITE.email,
    image: `${SITE.url}/images/og.jpg`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Pokhara Metropolitan City-17, Birauta (Urban Health Centre Chowk)',
      addressLocality: 'Pokhara',
      addressRegion: 'Gandaki Province',
      addressCountry: 'NP',
    },
    sameAs: [SITE.facebook, SITE.instagram],
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script src="/src/gtm.js"></script>
  <script async src="https://www.googletagmanager.com/gtm.js?id=${GTM_ID}"></script>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  ${noindex ? '<meta name="robots" content="noindex, follow">' : ''}
  <meta name="theme-color" content="#0047AB">
  <meta property="og:site_name" content="${esc(SITE.name)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:type" content="${ogType}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(ogImage)}">
  <link rel="icon" href="/images/favicon.png" type="image/png">
  <link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wdth,wght@75..100,400..700&family=Noto+Sans+Devanagari:wght@500..800&display=swap">
  <link rel="stylesheet" href="/src/styles.css">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  ${pageLd ? `<script type="application/ld+json">${JSON.stringify(pageLd).replace(/</g, '\\u003c')}</script>` : ''}
  ${POSTS.length ? `<link rel="alternate" type="application/rss+xml" title="${esc(SITE.titleCaseName)} blog" href="/blog/feed.xml">` : ''}
  <script type="module" src="/src/app.js"></script>
</head>
<body class="${esc(bodyClass)}">
  <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${GTM_ID}" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>
  ${SVG_SPRITE}
  <a class="skip" href="#main">Skip to content</a>
  <div id="jp-live-region" class="sr-only" aria-live="polite"></div>

  <header class="top">
    <div class="wrap top-row">
      <a class="brand" href="/" aria-label="${esc(SITE.titleCaseName)} home">
        <span class="brand-logo" aria-hidden="true">${logoImg(40)}</span>
        <span class="brand-text">
          <span class="brand-en">${esc(SITE.titleCaseName)}</span>
          <span class="brand-ne" lang="ne">${esc(SITE.nepaliName)}</span>
        </span>
      </a>

      <nav class="top-nav" aria-label="Primary navigation">
        ${navLinks
          .map(([label, href, items]) => {
            const current = path === href || items?.some(([, h]) => h === path);
            const link = `<a class="nav-link${items ? ' nav-link--drop' : ''}" href="${href}" ${current ? 'aria-current="page"' : ''}>${esc(label)}</a>`;
            if (!items) return link;
            return `<div class="nav-dropdown">
                ${link}
                <div class="nav-menu">
                  ${items.map(([l, h]) => `<a href="${h}"><span>${esc(l)}</span></a>`).join('')}
                </div>
              </div>`;
          })
          .join('')}
      </nav>

      <div class="top-actions">
        <div id="header-search-panel" class="search-wrap top-search" hidden>
          <form id="header-search-form" class="search-form" action="/shop/" method="get" role="search">
            <label for="header-search-input" class="sr-only">Search medicines, surgical supplies, or medical devices</label>
            ${ic('i-search')}
            <input id="header-search-input" class="search-input" name="q" type="search" placeholder="Search products" autocomplete="off">
          </form>
          <div id="header-search-results" class="search-results" hidden></div>
        </div>
        <button type="button" class="icon-btn icon-btn--sq search-toggle" data-toggle-search aria-label="Search products">${ic('i-search')}</button>
        <a class="icon-btn icon-btn--sq icon-btn--rx" href="/prescription/" aria-label="Upload prescription" title="Upload prescription">${ic('i-upload')}</a>
        <a class="icon-btn hide-sm" href="/login/" data-auth-link data-header-auth>Sign In</a>
        <button type="button" class="icon-btn icon-btn--sq icon-btn--cart" data-open-cart aria-label="Open shopping cart" title="Cart">
          ${ic('i-bag')}
          <span class="cart-badge num" data-cart-count hidden>0</span>
        </button>
        <button type="button" class="icon-btn icon-btn--sq menu-btn" data-open-nav aria-label="Open navigation menu">${ic('i-menu')}</button>
      </div>
    </div>
  </header>

  <main id="main">
    ${content}
  </main>

  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div>
          <div class="foot-brand">
            <span class="brand-logo" aria-hidden="true">${logoImg(40)}</span>
            <span class="brand-text">
              <span class="brand-en">${esc(SITE.titleCaseName)}</span>
              <span class="brand-ne" lang="ne">${esc(SITE.nepaliName)}</span>
            </span>
          </div>
          <p class="foot-tag"><span lang="ne">${esc(SITE.taglineNe)}</span>${esc(SITE.taglineEn)}</p>
          <ul class="foot-addr">
            <li><a href="${SITE.mapsUrl}" target="_blank" rel="noopener">${ic('i-pin')}<span>${esc(SITE.address)}</span></a></li>
            <li><span class="foot-ic">${ic('i-phone')}</span><span><a href="tel:+977${SITE.phones[0]}">${SITE.phones[0]}</a>, <a href="tel:+977${SITE.phones[1]}">${SITE.phones[1]}</a></span></li>
            <li class="m-only"><a href="${whatsAppUrl(`Namaste ${SITE.titleCaseName},`)}" target="_blank" rel="noopener">${ic('i-wa')}<span>WhatsApp ${SITE.whatsappDisplay}</span></a></li>
            <li><a href="mailto:${SITE.email}"><span class="foot-ic foot-ic--mail" aria-hidden="true">@</span><span>${esc(SITE.email)}</span></a></li>
          </ul>
          <p class="foot-reg"><span>PAN ${SITE.pan}</span> <span>DDA ${SITE.dda}</span> <span>Reg <span lang="ne">${SITE.industryReg}</span></span></p>
        </div>

        <details class="foot-col" open>
          <summary><h3>Categories</h3></summary>
          <ul class="foot-links">
            ${CATEGORIES.map((c) => `<li><a href="/shop/?cat=${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`).join('')}
          </ul>
        </details>

        <details class="foot-col" open>
          <summary><h3>Customer &amp; Account</h3></summary>
          <ul class="foot-links">
            <li><a href="/shop/">Shop All Products</a></li>
            <li><a href="/prescription/">Prescription Upload</a></li>
            ${LUCKY_DRAW ? '<li><a href="/lucky-draw/">Lucky Draw</a></li>' : ''}
            <li><a href="/cart/">Shopping Cart</a></li>
            <li><a href="/checkout/">WhatsApp Checkout</a></li>
            <li><a href="/login/">Customer Login</a></li>
            <li><a href="/register/">Customer Registration</a></li>
            <li><a href="/account/">My Account</a></li>
          </ul>
        </details>

        <details class="foot-col" open>
          <summary><h3>Pharmacy &amp; Policies</h3></summary>
          <ul class="foot-links">
            <li><a href="/about/">About Us</a></li>
            <li><a href="/contact/">Contact Us</a></li>
            <li><a href="/faq/">FAQ</a></li>
            ${POSTS.length ? '<li><a href="/blog/">Blog</a></li>' : ''}
            <li><a href="/privacy-policy/">Privacy Policy</a></li>
            <li><a href="/terms/">Terms &amp; Conditions</a></li>
            <li><a href="/shipping-policy/">Shipping &amp; Delivery</a></li>
            <li><a href="/return-policy/">Return &amp; Refund Policy</a></li>
          </ul>
        </details>
      </div>

      <div class="foot-bottom">
        <span>© ${new Date().getFullYear()} ${esc(SITE.titleCaseName)}, Pokhara-17. Regulated dispensing subject to valid prescription &amp; DDA compliance.</span>
        <span class="foot-bottom-r">
          <a href="${SITE.facebook}" target="_blank" rel="noopener">Facebook</a>
          <a href="${SITE.instagram}" target="_blank" rel="noopener">Instagram</a>
          <span class="credit">Made with <svg class="ic-heart" viewBox="0 0 24 24" width="15" height="15" role="img" aria-label="love"><path fill="currentColor" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg> by <a href="https://www.moonlapse.tech/" target="_blank" rel="noopener">Moonlapse</a></span>
        </span>
      </div>
    </div>
  </footer>

  <a class="wa-float" href="${whatsAppUrl(`Namaste ${SITE.titleCaseName},`)}" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp" title="Chat with us on WhatsApp">${ic('i-wa')}</a>

  <dialog id="share-dialog" class="modal share-modal" aria-labelledby="share-title">
    <div class="share-head">
      <h2 id="share-title">Share this product</h2>
      <button type="button" class="icon-btn icon-btn--sq" data-close-drawer aria-label="Close">${ic('i-close')}</button>
    </div>
    <p class="share-name" data-share-name></p>
    <div class="share-grid">
      <a class="share-opt" data-share-wa target="_blank" rel="noopener"><span class="share-ic share-ic--wa">${ic('i-wa')}</span>WhatsApp</a>
      <a class="share-opt" data-share-fb target="_blank" rel="noopener"><span class="share-ic share-ic--fb">${ic('i-fb')}</span>Facebook</a>
      <a class="share-opt" data-share-mail><span class="share-ic">${ic('i-mail')}</span>Email</a>
      <button type="button" class="share-opt" data-share-copy><span class="share-ic">${ic('i-link')}</span><span data-share-copy-label>Copy link</span></button>
    </div>
  </dialog>
  <dialog id="cart-drawer" class="drawer" aria-labelledby="cart-drawer-title">
    <div class="drawer-head">
      <h2 id="cart-drawer-title">Shopping Cart</h2>
      <button type="button" class="icon-btn icon-btn--sq" data-close-drawer aria-label="Close shopping cart">${ic('i-close')}</button>
    </div>
    <div id="cart-drawer-body" class="drawer-body">${SKELETONS.drawerItem}</div>
    <div id="cart-drawer-foot" class="drawer-foot"></div>
  </dialog>

  <dialog id="mobile-nav-drawer" class="drawer nav-drawer" aria-labelledby="mobile-nav-title">
    <div class="drawer-head">
      <a class="brand" href="/">
        <span class="brand-logo" aria-hidden="true">${logoImg(40)}</span>
        <span class="brand-text">
          <span class="brand-en" id="mobile-nav-title">${esc(SITE.titleCaseName)}</span>
          <span class="brand-ne" lang="ne">${esc(SITE.nepaliName)}</span>
        </span>
      </a>
      <button type="button" class="icon-btn icon-btn--sq" data-close-drawer aria-label="Close navigation menu">${ic('i-close')}</button>
    </div>
    <div class="drawer-body">
      <form class="search-form nav-search" action="/shop/" method="get" role="search">
        <label for="nav-search-input" class="sr-only">Search products</label>
        ${ic('i-search')}
        <input id="nav-search-input" class="search-input" name="q" type="search" placeholder="Search products" autocomplete="off">
      </form>

      <div class="nav-tiles">
        <a href="/prescription/">${ic('i-upload')}<span>Upload prescription</span></a>
        <button type="button" data-open-cart>${ic('i-bag')}<span>Cart</span><span class="cart-badge num" data-cart-count hidden>0</span></button>
        <a class="nav-tile-wa" href="/checkout/">${ic('i-wa')}<span>Order on WhatsApp</span></a>
        <a href="/login/" data-auth-link>${ic('i-user')}<span>Sign In</span></a>
      </div>

      ${LUCKY_DRAW ? `<a class="nav-promo" href="/lucky-draw/">${ic('i-gift')}<span><strong>Lucky Draw</strong><small>Members spin free every day</small></span>${ic('i-chevron-r')}</a>` : ''}

      <section aria-labelledby="nav-cats-title">
        <div class="nav-h"><h3 id="nav-cats-title">Shop by category</h3><a href="/shop/">See all</a></div>
        <ul class="nav-cats">
          ${CATEGORIES.map((c) => `<li><a href="/shop/?cat=${encodeURIComponent(c.slug)}">${catPic(c, 'alt="" width="600" height="600" loading="lazy"', 'thumb-44')}<span>${esc(c.name)}</span></a></li>`).join('')}
        </ul>
      </section>

      <section aria-labelledby="nav-help-title">
        <div class="nav-h"><h3 id="nav-help-title">Help</h3></div>
        <ul class="nav-help">
          <li><a href="/about/">About us</a></li>
          <li><a href="/contact/">Contact</a></li>
          <li><a href="/faq/">FAQ</a></li>
          ${POSTS.length ? '<li><a href="/blog/">Blog</a></li>' : ''}
          <li><a href="/shipping-policy/">Delivery</a></li>
        </ul>
      </section>
    </div>
    <div class="drawer-foot nav-foot">
      <div class="nav-calls">
        <a class="btn btn-line" href="tel:+977${SITE.phones[0]}">${ic('i-phone')}<span>Call</span></a>
        <a class="btn btn-wa" href="${whatsAppUrl(`Namaste ${SITE.titleCaseName},`)}" target="_blank" rel="noopener">${ic('i-wa')}<span>WhatsApp</span></a>
      </div>
      <p>${ic('i-pin')}<span>Urban Health Centre Chowk, Birauta, Pokhara-17</span></p>
    </div>
  </dialog>
</body>
</html>`;
}

// --- 1. HOME PAGE ---
// The hero is their shop signboard: royal blue with the Nepali name in large white letters,
// next to the one offer they have posted themselves (the nebulizer, Facebook reel of 9 Dec).
// With the dashboard catalog: the first product marked "On offer" that has a price below MRP and a photo.
// No such product = no offer slide (never an invented offer).
const isOffer = (p) => p.specialOffer && !p.outOfStock && hasPrice(p) && p.mrp > p.price && p.img;
const OFFER = PRODUCTS.find(isOffer) || null;
const OFFER_TITLE = OFFER?.name;
const OFFER_POINTS = [OFFER?.pack, 'Order here, we confirm on WhatsApp'].filter(Boolean);
const SURGICAL = PRODUCTS.filter((p) => p.category === 'surgical-products' && p.img).slice(0, 3);
// The member slide's example bill uses a real product and its real price.
const BILL = (OFFER && isItemDiscountEligible(OFFER, DISCOUNT_CONFIG) ? OFFER : null) || PRODUCTS.find((p) => hasPrice(p) && p.price > 0 && isItemDiscountEligible(p, DISCOUNT_CONFIG)) || null;
const MEMBER_PRICE = BILL ? Math.round(BILL.price * (1 - memberRate(BILL))) : 0;
const SHELVES = [
  ['featured', 'Featured', 'home-featured-grid', PRODUCTS.filter((p) => p.featured).slice(0, 8)],
  ['offers', 'On offer', 'home-offers-grid', PRODUCTS.filter((p) => p.specialOffer).slice(0, 4)],
  ['best', 'Best sellers', 'home-bestseller-rail', PRODUCTS.filter((p) => p.bestseller)],
  ['new', 'New in', 'home-new-grid', PRODUCTS.filter((p) => p.newArrival).slice(0, 4)],
].filter(([, , , list]) => list.length);
// Nothing marked featured/offer/best/new yet: one plain tab with the first products.
if (!SHELVES.length) SHELVES.push(['all', 'Products', 'home-all-grid', PRODUCTS.slice(0, 8)]);

// The home banner's own design, one per screen, in BANNER_SLOTS order (a screen may be empty: no offer yet).
const DESIGN_SLIDES = [
  OFFER && ((n, N) => `            <article class="slide slide--blue" role="group" aria-roledescription="slide" aria-label="${n} of ${N}">
              <div class="slide-text">
                <p class="slide-pill">Offer on our counter</p>
                <h2 class="slide-title">${esc(OFFER_TITLE)}, now ${money(OFFER.price)}</h2>
                <ul class="slide-list">
                  ${OFFER_POINTS.map((t) => `<li>${ic('i-check')}${esc(t)}</li>`).join('')}
                </ul>
                <div class="slide-price">
                  <strong class="num">${money(OFFER.price)}</strong>
                  <span><s class="num">MRP ${money(OFFER.mrp)}</s><b class="num">You save ${money(OFFER.mrp - OFFER.price)}</b></span>
                </div>
                <div class="slide-actions">
                  <button type="button" class="btn btn-white" data-add-sku="${esc(OFFER.sku)}">${ic('i-bag')}<span>Add to cart</span></button>
                  <a class="btn btn-ghost-light" href="${productUrl(OFFER)}">View details</a>
                </div>
              </div>
              <div class="slide-art">
                <figure class="stage">
                  <img src="${esc(OFFER.imgLarge || OFFER.img)}" alt="${esc(OFFER.name)}" width="600" height="600" fetchpriority="high">
                  <figcaption><span>${esc(OFFER.name)}</span><span class="stage-cat">${esc(catName(OFFER.category))}</span></figcaption>
                </figure>
                <p class="price-tag"><span>Now</span><strong class="num">${money(OFFER.price)}</strong><s class="num">${money(OFFER.mrp)}</s></p>
              </div>
            </article>

`),
  (n, N) => `            <article class="slide slide--ink" role="group" aria-roledescription="slide" aria-label="${n} of ${N}">
              <div class="slide-text">
                <p class="slide-pill">Prescriptions</p>
                <h2 class="slide-title">Send your prescription. We confirm on WhatsApp.</h2>
                <ol class="slide-steps">
                  <li><b>1</b>Upload a photo</li>
                  <li><b>2</b>Pharmacist checks it</li>
                  <li><b>3</b>We confirm on WhatsApp</li>
                </ol>
                <p class="slide-note">JPG, PNG or PDF, up to 10 MB. Private: only our pharmacist sees it.</p>
                <div class="slide-actions">
                  <a class="btn btn-white" href="/prescription/">${ic('i-upload')}<span>Upload prescription</span></a>
                  <a class="btn btn-ghost-light" href="/faq/">How it works</a>
                </div>
              </div>
              <div class="slide-art slide-art--rx" aria-hidden="true">
                <div class="rx-paper">
                  <span class="rx-head"><span class="rx-line rx-line--m"></span><span class="rx-line rx-line--s"></span></span>
                  <span class="rx-mark">℞</span>
                  <span class="rx-line"></span><span class="rx-line rx-line--m"></span><span class="rx-line"></span><span class="rx-line rx-line--s"></span>
                  <span class="rx-seal">${logoImg(64)}</span>
                </div>
                <div class="chat">
                  <p class="chat-head">${ic('i-wa')}<span>${esc(SITE.titleCaseName)}</span></p>
                  <p class="chat-bubble">Namaste! We have your prescription. Our pharmacist is checking it and will send the price here.<span>✓✓</span></p>
                </div>
              </div>
            </article>

`,
  (n, N) => `            <article class="slide slide--ice" role="group" aria-roledescription="slide" aria-label="${n} of ${N}">
              <div class="slide-text">
                <p class="slide-pill">Surgical products</p>
                <h2 class="slide-title">Surgical supplies, online or at the counter</h2>
                <p class="slide-sub">Bandages, gauze, gloves and dressings from our counter in Birauta, Pokhara-17.</p>
                <div class="slide-actions">
                  <a class="btn btn-primary" href="/shop/?cat=surgical-products">Shop surgical products</a>
                </div>
              </div>
              <div class="slide-art slide-art--list">
                ${SURGICAL.length ? `<ul class="mini-list">
                  ${SURGICAL.map(
                    (p) => `<li><a href="${productUrl(p)}">
                      ${productMedia(p)}
                      <span><b>${esc(p.name)}</b><small>${esc(p.pack)}</small></span>
                      ${ic('i-chevron-r')}
                    </a></li>`
                  ).join('')}
                </ul>` : `<figure class="stage"><img src="/images/prod-surgical.webp" alt="" width="600" height="600" loading="lazy"></figure>`}
              </div>
            </article>

`,
  (n, N) => `            <article class="slide slide--deep" role="group" aria-roledescription="slide" aria-label="${n} of ${N}">
              <div class="slide-text">
                <p class="slide-pill" lang="ne">${esc(SITE.taglineNe)}</p>
                <h2 class="slide-title">Members save ${PCT} on eligible items</h2>
                <ul class="slide-list">
                  <li>${ic('i-check')}Free to join</li>
                  <li>${ic('i-check')}Discount comes off by itself in the cart</li>
                  <li>${ic('i-check')}Not on prescription items or infant formula</li>
                </ul>
                <div class="slide-actions">
                  <a class="btn btn-white" href="/register/">Create a free account</a>
                  <a class="btn btn-ghost-light" href="/login/">Sign in</a>
                </div>
              </div>
${BILL ? `              <div class="slide-art" aria-hidden="true">
                <div class="receipt">
                  <p class="receipt-title">Example bill</p>
                  <p class="receipt-row"><span>${esc(BILL.name)}</span><span class="num">${money(BILL.price)}</span></p>
                  <p class="receipt-row receipt-off"><span>Member ${pctLabel(memberRate(BILL))}</span><span class="num">− ${money(BILL.price - MEMBER_PRICE)}</span></p>
                  <p class="receipt-row receipt-total"><span>You pay</span><span class="num">${money(MEMBER_PRICE)}</span></p>
                  <p class="receipt-foot">Proposed rate, waiting for the owner's approval.</p>
                </div>
              </div>
` : ''}
            </article>
`
];

// Where a banner photo leads: a page of this site, a product's page or a WhatsApp chat (catalog.mjs checked the link).
const bannerHref = (link) => {
  if (link === 'whatsapp') return whatsAppUrl(`Namaste ${SITE.titleCaseName},`);
  if (link.startsWith('product:')) {
    const p = PRODUCTS.find((x) => x.sku === link.slice('product:'.length));
    return p ? productUrl(p) : '/shop/';
  }
  return link;
};

// A screen the pharmacy gave its own photo in the dashboard (Home banner). The first screen's photo is the
// page's main image, so it loads first; the others load when the banner gets to them.
const photoSlide = (b) => (n, N) => {
  const href = bannerHref(b.link);
  const picture = `<picture>
                ${b.phone ? `<source media="(max-width: 600px)" srcset="${esc(b.phone.src)}" width="${b.phone.width}" height="${b.phone.height}">` : ''}
                <img src="${esc(b.wide.src)}" srcset="${esc(b.wide.src)} 1x, ${esc(b.wide.src2x)} 2x" alt="${esc(b.alt)}" width="${b.wide.width}" height="${b.wide.height}" decoding="async" ${n === 1 ? 'fetchpriority="high"' : 'loading="lazy"'}>
              </picture>`;
  const inner = href
    ? `<a class="slide-photo" href="${esc(href)}"${href.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${picture}</a>`
    : `<div class="slide-photo">${picture}</div>`;
  return `            <article class="slide slide--photo" role="group" aria-roledescription="slide" aria-label="${n} of ${N}">
              ${inner}
            </article>
`;
};

const SLIDES = BANNER_SLOTS.map((slot, i) => (BANNER[slot] ? photoSlide(BANNER[slot]) : DESIGN_SLIDES[i])).filter(Boolean);

// Coupons shown to everyone: a welcome banner for the newest first-order coupon, a ticket for up to
// three others. app.js hides one that has ended, hasn't started, or this member can't use.
const couponDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', year: 'numeric' });
const couponTerms = (c) =>
  [
    ...(c.minOrder ? [`Orders of ${money(c.minOrder)} or more`] : []),
    ...(c.maxDiscount ? [`Up to ${money(c.maxDiscount)} off`] : []),
    ...(c.endsAt ? [`Until ${couponDay.format(new Date(c.endsAt))}`] : []),
    'Once per customer',
    'Not for prescription medicines',
  ].join(' · ');
const couponAttrs = (c) =>
  `data-coupon="${esc(c.code)}"${c.startsAt ? ` data-starts="${esc(c.startsAt)}"` : ''}${c.endsAt ? ` data-ends="${esc(c.endsAt)}"` : ''}${c.startsAt && new Date(c.startsAt) > new Date() ? ' hidden' : ''}`;
const couponCopy = (c) =>
  `<button type="button" class="cpn-code" data-copy-coupon="${esc(c.code)}" aria-label="Copy coupon code ${esc(c.code)}"><span class="cpn-code-text">${esc(c.code)}</span><span class="cpn-code-do" data-copy-label>Copy</span></button>`;
const WELCOME = COUPONS.find((c) => c.firstOrderOnly);
const OPEN_COUPONS = COUPONS.filter((c) => !c.firstOrderOnly).slice(0, 3);
const couponsHtml = !WELCOME && !OPEN_COUPONS.length ? '' : `<section class="shelf cpn-shelf" data-coupons aria-label="Coupons">
      <div class="wrap cpn-stack">
        ${WELCOME ? `<div class="cpn-welcome" ${couponAttrs(WELCOME)}>
          <div class="cpn-welcome-text">
            <h2>${esc(couponLabel(WELCOME))} your first order</h2>
            <p class="cpn-lead">${esc(WELCOME.name)}. Create a free account and enter this code at checkout.</p>
            <p class="cpn-terms">${esc(couponTerms(WELCOME))}</p>
          </div>
          <div class="cpn-welcome-side">
            ${couponCopy(WELCOME)}
            <a class="btn btn-primary" href="/register/?next=/shop/" data-guest-only>Sign up free</a>
          </div>
        </div>` : ''}
        ${OPEN_COUPONS.length ? `<ul class="cpn-list">
          ${OPEN_COUPONS.map((c) => `<li class="cpn-ticket" ${couponAttrs(c)}>
            <div class="cpn-ticket-text">
              <strong>${esc(couponLabel(c))}</strong>
              <span>${esc(c.name)}</span>
              <span class="cpn-terms">${esc(couponTerms(c))}</span>
            </div>
            ${couponCopy(c)}
          </li>`).join('')}
        </ul>` : ''}
      </div>
    </section>

    `;

const homeHtml = layout({
  title: `${SITE.titleCaseName} (${SITE.nepaliName}) | Pharmacy in Pokhara`,
  description: `Medicines, surgical supplies, orthopedic supports, baby care and medical devices at ${SITE.titleCaseName}, Birauta, Pokhara-17. Order online, confirm on WhatsApp.`,
  path: '/',
  bodyClass: 'is-home',
  content: `
    <section class="hero" aria-label="Offers and services">
      <div class="wrap">
        <h1 class="sr-only">${esc(SITE.titleCaseName)} (${esc(SITE.nepaliName)}), online pharmacy and surgical store in Birauta, Pokhara</h1>
        <div class="slider" data-slider aria-roledescription="carousel" aria-label="Offers">
          <div class="slides" data-slides>
${SLIDES.map((slide, i) => slide(i + 1, SLIDES.length)).join('')}
          </div>

          <div class="slider-bar">
            <div class="dots" role="group" aria-label="Choose a slide">
              ${SLIDES.map((_, i) => `<button type="button" data-dot="${i}" aria-label="Show slide ${i + 1} of ${SLIDES.length}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('')}
            </div>
            <div class="slider-ctl">
              <button type="button" data-slide-pause aria-label="Pause the slides"><svg class="ic ic-pause" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg><svg class="ic ic-play" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></button>
              <button type="button" data-slide-prev aria-label="Previous slide">${ic('i-chevron-l')}</button>
              <button type="button" data-slide-next aria-label="Next slide">${ic('i-chevron-r')}</button>
            </div>
          </div>
        </div>

        <nav class="cat-row" aria-label="Shop by category">
          ${CATEGORIES.map(
            (c) => `<a href="/shop/?cat=${encodeURIComponent(c.slug)}">
              ${catPic(c, 'alt="" width="240" height="240" loading="lazy"', 'cat-tile')}
              <span>${esc(c.name)}</span>
            </a>`
          ).join('')}
        </nav>
      </div>
    </section>

    <section class="facts" aria-label="About the pharmacy">
      <dl class="wrap facts-row">
        <div><dt>Registered with DDA</dt><dd class="num">${SITE.dda}</dd></div>
        <div><dt>Orders confirmed on WhatsApp</dt><dd><a href="${whatsAppUrl(`Namaste ${SITE.titleCaseName},`)}" target="_blank" rel="noopener">${SITE.whatsappDisplay}</a></dd></div>
        <div><dt>Prescriptions checked by</dt><dd>Our pharmacist, never automatically</dd></div>
        <div><dt>Counter</dt><dd>Birauta, Pokhara-17</dd></div>
      </dl>
    </section>

    ${couponsHtml}${LUCKY_DRAW ? `<section class="shelf" id="lucky-draw" aria-labelledby="home-ld-title">
      <div class="wrap">
        <a class="ld-band" href="/lucky-draw/">
          <span class="ld-band-wheel" aria-hidden="true">${wheelSvg(LUCKY_PRIZES)}</span>
          <span class="ld-band-text">
            <span class="ld-band-k">Lucky Draw · Members only</span>
            <strong id="home-ld-title">Spin free every day</strong>
            <span>${esc(LD_WIN)}</span>
          </span>
          <span class="btn btn-white ld-band-go">Spin now ${ic('i-chevron-r')}</span>
        </a>
      </div>
    </section>

    ` : ''}<section class="shelf shelf-tint" id="featured-products">
      <div class="wrap">
        <div class="shelf-head">
          <h2 class="shelf-title">In the shop</h2>
          <a class="shelf-link" href="/shop/">See all ${PRODUCTS.length} products</a>
        </div>
        <div class="tabs" role="tablist" aria-label="Product lists" data-tabs>
          ${SHELVES.map(
            ([key, label], i) => `<button type="button" role="tab" id="tab-${key}" aria-controls="panel-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`
          ).join('')}
        </div>
        ${SHELVES.map(
          ([key, , id, list], i) => `<div role="tabpanel" id="panel-${key}" aria-labelledby="tab-${key}" ${i === 0 ? '' : 'hidden'}>
            <div id="${id}" class="prod-grid">${list.map((p) => productCard(p)).join('')}</div>
          </div>`
        ).join('')}
      </div>
    </section>

    <section class="shelf rx-band" id="prescription">
      <div class="wrap rx-band-grid">
        <div>
          <h2 class="shelf-title">Have a prescription? Send a photo.</h2>
          <p class="rx-band-sub">Your prescription stays private. Only our pharmacist sees it, and nothing is approved automatically.</p>
          <ol class="steps">
            <li><strong>Upload it</strong><span>A clear photo or PDF, up to 10 MB.</span></li>
            <li><strong>Our pharmacist checks it</strong><span>We look at every line before anything is packed.</span></li>
            <li><strong>We confirm on WhatsApp</strong><span>Price and pickup or delivery, before you pay.</span></li>
          </ol>
        </div>
        <div class="rx-drop-card">
          <label class="rx-dropzone rx-dropzone--lg" for="hero-rx-quick-input">
            ${ic('i-upload')}
            <strong>Choose a photo or PDF</strong>
            <span>JPG, PNG or PDF, up to 10 MB each</span>
          </label>
          <input id="hero-rx-quick-input" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple class="sr-only">
          <div id="hero-rx-quick-out" hidden></div>
          <a class="btn btn-primary btn-block" href="/prescription/">Open the upload form</a>
        </div>
      </div>
    </section>

    <section class="shelf" id="services">
      <div class="wrap care-grid">
        <div>
          <h2 class="shelf-title">At the counter, too</h2>
          <p class="rx-band-sub">Walk in at Urban Health Centre Chowk for checkups and advice, not only shopping.</p>
        </div>
        <ul class="care-list">
          <li><h3>BP and blood sugar checkups</h3></li>
          <li><h3>Flu vaccination</h3></li>
          <li><h3>Lab sample collection</h3></li>
          <li><h3>Autoclave sterilization</h3></li>
          <li><h3>Advice from the pharmacist on your medicines</h3></li>
        </ul>
      </div>
    </section>

    ${
      POSTS.length
        ? `<section class="shelf shelf-tint" id="blog" aria-labelledby="home-blog-title">
      <div class="wrap">
        <div class="shelf-head">
          <h2 class="shelf-title" id="home-blog-title">From our blog</h2>
          <a class="shelf-link" href="/blog/">See all ${POSTS.length === 1 ? 'posts' : `${POSTS.length} posts`}</a>
        </div>
        <div class="post-grid">${POSTS.slice(0, 3).map((p) => postCard(p)).join('')}</div>
      </div>
    </section>`
        : ''
    }

    <section class="visit" id="visit">
      <iframe class="gmap-box" title="Map to Jaimini Pharmacy, Birauta, Pokhara" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=Birauta+Pokhara+17+Nepal&amp;output=embed"></iframe>
      <div class="wrap">
        <div class="store-card">
          <h2>Visit the pharmacy</h2>
          <p class="ne" lang="ne">${esc(SITE.addressNe)}</p>
          <dl class="store-facts">
            <div><dt>Address</dt><dd>${esc(SITE.address)}</dd></div>
            <div><dt>Phone</dt><dd><a href="tel:+977${SITE.phones[0]}">${SITE.phones[0]}</a> <a href="tel:+977${SITE.phones[1]}">${SITE.phones[1]}</a></dd></div>
            <div><dt>Email</dt><dd><a href="mailto:${SITE.email}">${SITE.email}</a></dd></div>
          </dl>
          <div class="store-actions">
            <a class="btn btn-primary" href="${SITE.mapsUrl}" target="_blank" rel="noopener">${ic('i-pin')}<span>Get directions</span></a>
            <a class="btn btn-wa" href="${whatsAppUrl(`Namaste ${SITE.titleCaseName}, I have a question.`)}" target="_blank" rel="noopener">${ic('i-wa')}<span>WhatsApp us</span></a>
          </div>
        </div>
      </div>
    </section>
  `,
});

// --- 2. SHOP PAGE ---
const shopHtml = layout({
  title: `Shop All Products | ${SITE.titleCaseName}`,
  description: 'Browse all 8 pharmacy and healthcare categories at Jaimini Pharmacy Pokhara-17. Filter by category, special offers, best sellers, or member-eligible items.',
  path: '/shop/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Shop / All Products', '/shop/']])}
        <h1 class="sec-title">Shop All Products</h1>
        <p class="sec-sub">Filter by category, special offers, or member-discount eligibility.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap">
        <div class="filter-bar">
          <label class="sr-only" for="filter-q">Search within shop</label>
          <input id="filter-q" type="search" placeholder="Search product, brand, or use…" style="flex:1;min-width:200px;">
          <label class="sr-only" for="filter-cat">Filter by category</label>
          <select id="filter-cat">
            <option value="all">All 8 Categories</option>
            ${CATEGORIES.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('')}
          </select>
          <label class="sr-only" for="filter-type">Filter by badge</label>
          <select id="filter-type">
            <option value="all">All Products</option>
            <option value="offers">Special Offers</option>
            <option value="bestseller">Best Sellers</option>
            <option value="new">New Arrivals</option>
            <option value="member">${PCT} Member Eligible</option>
            <option value="rx">Prescription Required</option>
          </select>
          <label class="sr-only" for="filter-sort">Sort products</label>
          <select id="filter-sort">
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
          <span id="shop-count" style="font-size:13.5px;font-weight:700;color:var(--muted);">${PRODUCTS.length} product${PRODUCTS.length === 1 ? "" : "s"} shown</span>
        </div>
        <div id="shop-grid" class="prod-grid">
          ${PRODUCTS.map((p) => productCard(p)).join('')}
        </div>
      </div>
    </section>
  `,
});

// --- 3. PRODUCT PAGES ---
// Each product has its own page, built with its content, price and structured data so search engines can read it.
// /product/?sku=... is kept only so old links still work: it forwards to the product's own page.
const breadcrumbLd = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE.url}${path}` })),
});
const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text);
// "Read on our blog" under Add to Cart: up to 3 live posts about this product, newest first.
const productPosts = (p) => POSTS.filter((x) => x.productSku === p.sku).slice(0, 3);
const productBlogHtml = (posts) =>
  posts.length
    ? `<aside class="pdp-blog" data-pdp-blog aria-label="From our blog">
        <p class="pdp-blog-kicker">From our blog</p>
        ${posts.map((x) => `<a class="pdp-blog-link" href="/blog/${x.slug}/">${ic('i-book')}<span>${esc(x.title)}</span><span class="pdp-blog-go" aria-hidden="true">→</span></a>`).join('')}
      </aside>`
    : '';
const relatedTo = (p) => PRODUCTS.filter((x) => x.sku !== p.sku && (x.category === p.category || x.featured)).slice(0, 4);

const productPage = (p) => {
  const url = `/product/${p.slug}/`;
  const cat = CATEGORIES.find((c) => c.slug === p.category);
  const crumbs = [['Home', '/'], ['Shop', '/shop/'], ...(cat ? [[cat.name, `/shop/?cat=${encodeURIComponent(cat.slug)}`]] : []), [p.name, url]];
  // Name and price first, so they survive when search results cut the description short.
  const lead = hasPrice(p) ? `${p.name}, Rs. ${p.price.toLocaleString('en-IN')} at ${SITE.titleCaseName}, Pokhara.` : `${p.name} at ${SITE.titleCaseName}, Pokhara. Add to cart and confirm the price on WhatsApp.`;
  const description = clip(`${lead} ${richTextPlain(p.shortDesc) || (p.pack ? `Pack: ${p.pack}.` : 'Order online and confirm on WhatsApp.')}`.replace(/\s+/g, ' '), 158);
  const related = relatedTo(p);
  const productLd = {
    '@type': 'Product',
    name: p.name,
    sku: p.sku,
    url: `${SITE.url}${url}`,
    ...(p.images?.length ? { image: p.images.map((i) => i.large) } : p.imgLarge || p.img ? { image: [p.imgLarge || p.img] } : {}),
    ...(p.shortDesc ? { description: richTextPlain(p.shortDesc) } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(cat ? { category: [cat.name, p.subcategory].filter(Boolean).join(' > ') } : {}),
    ...offersLd(p, `${SITE.url}${url}`),
  };
  return layout({
    title: clip(`${p.name}${p.pack && `${p.name} (${p.pack})`.length <= 42 ? ` (${p.pack})` : ''} | ${SITE.titleCaseName}`, 70),
    description,
    path: url,
    ogType: 'product',
    ...(p.imgLarge || p.img ? { ogImage: p.imgLarge || p.img } : {}),
    pageLd: { '@context': 'https://schema.org', '@graph': [productLd, breadcrumbLd(crumbs)] },
    content: `
    <section class="page-head page-head--slim">
      <div class="wrap">${crumbsNav(crumbs)}</div>
    </section>
    <section class="sec">
      <div class="wrap" id="product-detail-root" data-sku="${esc(p.sku)}">
        ${productDetail(p, { categoryName: cat?.name || '', blogHtml: productBlogHtml(productPosts(p)) })}
      </div>
    </section>
    ${related.length ? `<section class="sec sec-ice">
      <div class="wrap">
        <div class="sec-head">
          <div><h2 class="sec-title">You may also need</h2></div>
          <a class="btn btn-line btn-sm" href="/shop/">Back to shop</a>
        </div>
        <div id="pdp-related" class="prod-grid">${related.map((x) => productCard(x)).join('')}</div>
      </div>
    </section>` : ''}
  `,
  });
};

// Shape of the product page while an old /product/?sku= link forwards to the real page.
const productHtml = layout({
  title: `Product | ${SITE.titleCaseName}`,
  description: `Product details at ${SITE.titleCaseName}.`,
  path: '/product/',
  noindex: true,
  content: `
    <section class="page-head page-head--slim"><div class="wrap"><span class="skel skel-line" style="width:220px"></span></div></section>
    <section class="sec">
      <div class="wrap" id="product-detail-root" aria-busy="true">${SKELETONS.productDetail}</div>
    </section>
  `,
});

// --- 4. CATEGORIES PAGE ---
const categoriesHtml = layout({
  title: `Product Categories & Subcategories | ${SITE.titleCaseName}`,
  description: clip(`All ${CATEGORIES.length} product categories at ${SITE.titleCaseName}, Pokhara: ${CATEGORIES.map((c) => c.name.toLowerCase()).join(', ')}.`, 158),
  path: '/categories/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Product Categories', '/categories/']])}
        <h1 class="sec-title">Product Categories &amp; Subcategories</h1>
        <p class="sec-sub">Pick a category, or jump straight to a subcategory.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap">
        <div class="cat-grid">
        ${CATEGORIES.map((c) => {
          const shop = `/shop/?cat=${encodeURIComponent(c.slug)}`;
          const count = PRODUCTS.filter((p) => p.category === c.slug).length;
          return `<article class="cat-card">
            <a class="cat-card-main" href="${shop}">
              <span class="cat-card-media">${catPic(c, 'alt="" width="600" height="600" loading="lazy"', 'cat-card-ph')}</span>
              <span class="cat-card-body">
                <h2 class="cat-card-title">${esc(c.name)}</h2>
                ${count ? `<span class="cat-card-count">${count} product${count === 1 ? '' : 's'}</span>` : ''}
                ${c.shortDesc ? `<span class="cat-card-desc">${esc(c.shortDesc)}</span>` : ''}
              </span>
            </a>
            ${c.subcategories.length ? `<ul class="cat-card-subs" aria-label="${esc(c.name)} subcategories">
              ${c.subcategories.map((sub) => `<li><a href="${shop}&amp;sub=${encodeURIComponent(sub)}">${esc(sub)}</a></li>`).join('')}
            </ul>` : ''}
            <a class="cat-card-cta" href="${shop}">Shop all <span aria-hidden="true">→</span><span class="sr-only"> ${esc(c.name)}</span></a>
          </article>`;
        }).join('')}
        </div>
      </div>
    </section>
  `,
});

// --- 5. SHOPPING CART PAGE ---
const cartHtml = layout({
  title: `Shopping Cart | ${SITE.titleCaseName}`,
  description: `Review your selected pharmacy items, update quantities, preview ${PCT} Member Discounts, and proceed to WhatsApp Checkout.`,
  path: '/cart/',
  noindex: true,
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Shopping Cart', '/cart/']])}
        <h1 class="sec-title">Shopping Cart</h1>
        <p class="sec-sub">Adjust quantities or preview Guest vs. ${PCT} Member pricing before preparing your WhatsApp order.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap" id="cart-page-root" aria-busy="true">${SKELETONS.cart}</div>
    </section>
  `,
});

// --- 6. CHECKOUT PAGE ---
const checkoutHtml = layout({
  title: `Checkout & WhatsApp Order | ${SITE.titleCaseName}`,
  description: 'Enter delivery or store pickup details and submit your Pending Confirmation order directly via WhatsApp (+9779867887979).',
  path: '/checkout/',
  noindex: true,
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Cart', '/cart/'], ['WhatsApp Checkout', '/checkout/']])}
        <h1 class="sec-title">Checkout &amp; WhatsApp Order Submission</h1>
        <p class="sec-sub">Generates one duplicate-safe Order Reference per cart and opens WhatsApp (+9779867887979) with your complete order details.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap" id="checkout-root"></div>
    </section>
  `,
});

// --- 7. LOGIN PAGE ---
const loginHtml = layout({
  title: `Customer Login | ${SITE.titleCaseName}`,
  description: `Log in to your Jaimini Pharmacy customer account to view order history and apply the proposed ${PCT} Member Discount on eligible products.`,
  path: '/login/',
  noindex: true,
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Customer Login', '/login/']])}
        <h1 class="sec-title">Customer Login</h1>
      </div>
    </section>
    <section class="sec">
      <div class="wrap bento-2" style="align-items:start;">
        <div class="rx-box">
          <form id="login-form" class="form-grid" novalidate data-async-form>
            <h2 style="margin:0;font-size:22px;">Sign In to Your Account</h2>
            <div class="field"><label for="login-id">Mobile Number or Email *</label><input id="login-id" required autocomplete="username" placeholder="98XXXXXXXX or email"></div>
            <div class="field"><label for="login-pw">Password *</label><input id="login-pw" type="password" required autocomplete="current-password" placeholder="Enter your password"></div>
            <div id="login-msg" hidden></div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
              <button type="submit" class="btn btn-primary">Log In</button>
              <button type="button" class="btn btn-line" id="forgot-btn" aria-expanded="false" aria-controls="forgot-panel">Forgot Password?</button>
            </div>
            <p style="margin:6px 0 0;font-size:14px;color:var(--muted);">Stay signed in for 30 days on this device. Prefer to shop without an account? <a href="/shop/" style="display:inline-flex;align-items:center;min-height:44px;color:var(--blue);font-weight:700;">Continue as Guest →</a></p>
          </form>
          <div id="forgot-panel" class="form-grid" style="margin-top:20px;padding-top:20px;border-top:1px solid var(--ice);" hidden>
            <h2 style="margin:0;font-size:20px;">Reset Your Password</h2>
            <p style="margin:0;font-size:14px;color:var(--muted);">Message us on WhatsApp with your registered name, email, or mobile number and our pharmacy team will send you a one-time password reset link.</p>
            <div>
              <a class="btn btn-wa" href="${esc(whatsAppUrl(`Namaste ${SITE.titleCaseName}, I forgot my member account password and would like a password reset link.`))}" target="_blank" rel="noopener">${ic('i-wa')}<span>Request Reset Link on WhatsApp</span></a>
            </div>
          </div>
          <div id="reset-token-panel" class="form-grid" style="margin-top:20px;padding-top:20px;border-top:1px solid var(--ice);" hidden>
            <h2 style="margin:0;font-size:20px;">Set a New Password</h2>
            <p style="margin:0;font-size:14px;color:var(--muted);">Choose a new password (at least 8 characters) to sign in to your member account.</p>
            <form id="reset-token-form" class="form-grid" novalidate data-async-form>
              <div class="form-row-2">
                <div class="field"><label for="reset-new-pw">New Password *</label><input id="reset-new-pw" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 characters"></div>
                <div class="field"><label for="reset-new-pw2">Confirm New Password *</label><input id="reset-new-pw2" type="password" required minlength="8" autocomplete="new-password" placeholder="Re-enter password"></div>
              </div>
              <div id="reset-msg" role="status" hidden></div>
              <div>
                <button type="submit" class="btn btn-primary">Save New Password &amp; Sign In</button>
              </div>
            </form>
          </div>
        </div>

        <div class="panel-blue">
          <div>
            <span class="badge" style="background:rgb(255 255 255 / 0.16);color:#fff;margin-bottom:12px;">Exclusive Member Discount</span>
            <h2 class="sec-title" style="font-size:24px;">JOIN JAIMINI PHARMACY &amp; ENJOY EXTRA DISCOUNTS!</h2>
            <p style="margin:10px 0 14px;color:#E2ECFC;">Create your FREE account and receive an additional discount on eligible products.</p>
            <ul style="margin:0;padding-left:18px;color:#DCE8FC;display:grid;gap:6px;font-size:14px;">
              <li>Proposed ${PCT} automatic discount on eligible healthcare &amp; surgical items.</li>
              <li>Faster repeat checkout and saved Order History.</li>
              <li>Restricted &amp; prescription items remain excluded per Nepalese regulations.</li>
            </ul>
          </div>
          <div><a class="btn btn-white" href="/register/">Create Free Account</a></div>
        </div>
      </div>
    </section>
  `,
});

// --- 8. REGISTER PAGE ---
const registerHtml = layout({
  title: `Customer Registration | ${SITE.titleCaseName}`,
  description: 'Create your free Jaimini Pharmacy customer account and enjoy extra discounts on eligible products.',
  path: '/register/',
  noindex: true,
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Customer Registration', '/register/']])}
        <h1 class="sec-title">Create Your Free Customer Account</h1>
      </div>
    </section>
    <section class="sec">
      <div class="wrap bento-2" style="align-items:start;">
        <div class="rx-box">
          <form id="register-form" class="form-grid" novalidate data-async-form>
            <h2 style="margin:0;font-size:22px;">Customer Registration</h2>
            <div class="field"><label for="reg-name">Full Name *</label><input id="reg-name" required autocomplete="name" placeholder="e.g. Sita Gurung"></div>
            <div class="form-row-2">
              <div class="field"><label for="reg-mobile">Mobile Number *</label><input id="reg-mobile" type="tel" required autocomplete="tel" placeholder="98XXXXXXXX"></div>
              <div class="field"><label for="reg-email">Email Address *</label><input id="reg-email" type="email" required autocomplete="email" placeholder="name@example.com"></div>
            </div>
            <div class="form-row-2">
              <div class="field"><label for="reg-pw">Password *</label><input id="reg-pw" type="password" required minlength="8" autocomplete="new-password" placeholder="Min 8 characters"></div>
              <div class="field"><label for="reg-pw2">Confirm Password *</label><input id="reg-pw2" type="password" required minlength="8" autocomplete="new-password" placeholder="Re-enter password"></div>
            </div>
            <label style="display:flex;gap:10px;align-items:flex-start;font-size:14px;"><input id="reg-terms" type="checkbox" required style="margin-top:3px;width:18px;height:18px;flex:none;"><span>I agree to the <a href="/terms/" style="color:var(--blue);font-weight:600;">Terms &amp; Conditions</a> and <a href="/privacy-policy/" style="color:var(--blue);font-weight:600;">Privacy Policy</a>.</span></label>
            <div id="reg-msg" hidden></div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
              <button type="submit" class="btn btn-primary">Register &amp; Activate Account</button>
              <a class="btn btn-line" href="/login/">Already Registered? Log In</a>
            </div>
          </form>
        </div>

        <div class="panel-blue">
          <div>
            <span class="badge" style="background:rgb(255 255 255 / 0.16);color:#fff;margin-bottom:12px;">Member Benefit</span>
            <h2 class="sec-title" style="font-size:24px;">JOIN JAIMINI PHARMACY &amp; ENJOY EXTRA DISCOUNTS!</h2>
            <p style="margin:10px 0 0;color:#E2ECFC;">Create your FREE account and receive an additional discount on eligible products.</p>
          </div>
          <p style="margin:0;font-size:13.5px;color:#CFE1FF;">Note: The proposed ${PCT} member discount applies once per eligible item and excludes prescription-only medicines and regulated infant nutrition. Subject to final owner approval and Nepalese DDA compliance.</p>
        </div>
      </div>
    </section>
  `,
});

// --- 9. MY ACCOUNT PAGE ---
const accountHtml = layout({
  title: `My Account & Order History | ${SITE.titleCaseName}`,
  description: 'Manage your Jaimini Pharmacy member profile, track approved and pending orders, update delivery details, and review prescriptions.',
  path: '/account/',
  noindex: true,
  content: `
    <section class="page-head page-head--slim">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['My Account', '/account/']])}
        <h1 class="sec-title">Member Account</h1>
      </div>
    </section>
    <section class="sec">
      <div class="wrap" id="account-root" aria-busy="true">${SKELETONS.account}</div>
    </section>
    <dialog id="order-detail-modal" class="modal" aria-labelledby="od-title">
      <div class="drawer-head">
        <h2 id="od-title">Order Details</h2>
        <button type="button" class="icon-btn icon-btn--sq" data-close-drawer aria-label="Close order details">${ic('i-close')}</button>
      </div>
      <div id="order-detail-body" style="padding:20px;"></div>
    </dialog>
  `,
});

// --- 10. PRESCRIPTION UPLOAD PAGE ---
const prescriptionHtml = layout({
  title: `Prescription Upload | ${SITE.titleCaseName}`,
  description: 'Securely upload your doctor prescription (JPG, JPEG, PNG, PDF up to 10 MB) for pharmacist-only review at Jaimini Pharmacy.',
  path: '/prescription/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Prescription Upload', '/prescription/']])}
        <h1 class="sec-title">Secure Doctor Prescription Upload</h1>
        <p class="sec-sub">Private handling for JPG, JPEG, PNG, and PDF files (up to 10 MB per file). Reviewed strictly by authorized Jaimini Pharmacy personnel.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap checkout-grid">
        <div class="rx-box" data-rx-widget>
          <div data-rx-gate hidden>
            <h2 style="margin:0 0 8px;font-size:20px;">Sign in to send your prescription</h2>
            <p style="margin:0 0 16px;color:var(--muted);">Prescriptions are for members, so they stay private in your own account. Membership is free and also gives you the member price.</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;">
              <a class="btn btn-primary" href="/register/?next=/prescription/">Register Free</a>
              <a class="btn btn-line" href="/login/?next=/prescription/">Sign In</a>
            </div>
          </div>
          <form class="form-grid" novalidate data-async-form hidden>
            <h2 style="margin:0;font-size:20px;">Upload Prescription Files</h2>
            <div class="form-row-2">
              <div class="field"><label for="rx-name">Patient Name *</label><input id="rx-name" name="rxName" required autocomplete="name" placeholder="Patient or customer full name"></div>
              <div class="field"><label for="rx-mobile">Mobile Number *</label><input id="rx-mobile" name="rxMobile" type="tel" required autocomplete="tel" placeholder="98XXXXXXXX"></div>
            </div>
            <div class="field"><label for="rx-order-ref">Related Order Reference (if applicable)</label><input id="rx-order-ref" name="rxOrderRef" maxlength="40" placeholder="e.g. JP-20261213-4821"></div>
            <label class="rx-dropzone" for="rx-file-main">
              <strong>Choose or Capture Prescription File(s)</strong>
              <span style="display:block;font-size:13px;color:var(--muted);margin-top:4px;">Accepted: JPG, JPEG, PNG, PDF · Max 10 MB per file · Up to 5 files</span>
            </label>
            <input id="rx-file-main" data-rx-input type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple class="sr-only">
            <ul data-rx-list class="rx-file-list"></ul>
            <div class="field"><label for="rx-notes">Additional Notes</label><textarea id="rx-notes" name="rxNotes" rows="3" maxlength="500" placeholder="Dosage duration, pickup vs delivery, or questions for our pharmacist"></textarea></div>
            <label class="check-label"><input type="checkbox" name="rxConsent"> I consent to Jaimini Pharmacy storing and reviewing my prescription privately for healthcare dispensing only.</label>
            <div data-rx-err class="alert alert-err" hidden role="alert"></div>
            <div data-rx-out class="alert alert-ok" hidden role="status"></div>
            <button type="submit" class="btn btn-wa">${ic('i-wa')}<span>Send Prescription on WhatsApp</span></button>
            <p style="margin:0;font-size:13px;color:var(--muted);">One tap saves your files privately to your account and opens WhatsApp with your prescription reference.</p>
          </form>
        </div>

        <div style="display:grid;gap:16px;">
          <div class="policy-card">
            <h3 style="margin-top:0;color:var(--blue);font-size:17px;">File Security &amp; Privacy Standards</h3>
            <ul style="margin:10px 0 0;padding-left:18px;color:var(--muted);display:grid;gap:6px;font-size:14px;">
              <li>Extension &amp; actual MIME type verified before acceptance.</li>
              <li>Up to 5 files of 10 MB each; remove or replace files freely before sending.</li>
              <li>Stored privately — <strong>never</strong> exposed via public media URLs or WhatsApp links.</li>
              <li>WhatsApp receives only your prescription reference (RX-…), never the files.</li>
            </ul>
          </div>
          <div class="policy-card">
            <h3 style="margin-top:0;color:var(--blue);font-size:17px;">Pharmacist Verification Workflow</h3>
            <p style="margin:8px 0 12px;font-size:14px;color:var(--muted);">No automated AI prescription approval, diagnosis, or medicine substitution is performed. Every submission moves cleanly through authorized statuses:</p>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <span class="badge badge-rx">1. Pending Review</span>
              <span class="badge badge-offer">2. Verified</span>
              <span class="badge badge-otc">3. Requires Clarification</span>
              <span class="badge badge-excluded">4. Rejected</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
});

// --- LUCKY DRAW PAGE ---
// Built always, linked only when the owner has it on.
const luckyDrawHtml = layout({
  title: `Lucky Draw | ${SITE.titleCaseName}`,
  description: 'Jaimini Pharmacy members spin the Lucky Draw once every 24 hours to win a discount or free delivery on their next order.',
  path: '/lucky-draw/',
  noindex: true,
  content: `
    <section class="page-head page-head--slim ld-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Lucky Draw', '/lucky-draw/']])}
        <h1 class="sec-title">Lucky Draw</h1>
        <p class="sec-sub">Members get one free spin every 24 hours. <span data-ld-win>${esc(LD_WIN)}</span></p>
      </div>
    </section>
    <section class="sec ld-sec">
      <div class="wrap ld-grid">
        <div class="ld-stage">
          <div class="ld-wheel-box">
            ${wheelSvg(LUCKY_PRIZES)}
            <svg class="ld-pointer" viewBox="0 0 40 50" aria-hidden="true" focusable="false"><path d="M20 48 4.5 19A16 16 0 1 1 35.5 19Z" fill="#F5B400" stroke="#172033" stroke-width="2.5" stroke-linejoin="round"/><circle cx="20" cy="16" r="5.5" fill="#FFFFFF" stroke="#172033" stroke-width="2"/></svg>
            <button type="button" class="ld-hub" data-ld-hub aria-label="Spin the wheel">SPIN</button>
          </div>
          <canvas class="ld-confetti" aria-hidden="true"></canvas>
        </div>
        <div class="ld-panel" id="ld-panel" aria-busy="true">
          <div class="skel-wrap" style="display:grid;gap:14px;" aria-hidden="true">${line('35%')}${line('75%', ' skel-h2')}${line('95%')}${line('80%')}<span class="skel skel-btn" style="width:160px;margin-top:6px"></span></div>
        </div>
        <p id="ld-live" class="sr-only" aria-live="polite"></p>
      </div>
    </section>
    <section class="sec sec-ice" data-ld-history hidden>
      <div class="wrap">
        <div class="policy-card ld-history-card">
          <h2 class="ld-info-h">Your last spins</h2>
          <ul class="ld-history"></ul>
        </div>
      </div>
    </section>
    <dialog id="ld-result" class="modal ld-result" aria-labelledby="ld-result-title">
      <div class="ld-result-body">
        <span class="ld-result-ic" data-ld-result-ic></span>
        <p class="ld-result-eyebrow" data-ld-result-eyebrow></p>
        <h2 id="ld-result-title" data-ld-result-title></h2>
        <p class="ld-result-text" data-ld-result-text></p>
        <div class="ld-actions ld-actions--center">
          <a class="btn btn-primary" href="/shop/" data-ld-result-shop>${ic('i-bag')}<span>Shop now</span></a>
          <button type="button" class="btn btn-line" data-ld-result-close>Close</button>
        </div>
      </div>
    </dialog>
  `,
});

// --- 11. ABOUT US PAGE ---
const aboutHtml = layout({
  title: `About Us | ${SITE.titleCaseName} (${SITE.nepaliName})`,
  description: 'Learn about Jaimini Pharmacy in Pokhara-17, Birauta — DDA registered retail pharmacy, surgical supplies center, and community healthcare.',
  path: '/about/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['About Us', '/about/']])}
        <h1 class="sec-title">About ${esc(SITE.titleCaseName)} (<span class="ne" lang="ne">${esc(SITE.nepaliName)}</span>)</h1>
        <p class="sec-sub"><span class="ne" lang="ne" style="color:var(--blue);font-weight:700;">${esc(SITE.taglineNe)}</span> — ${esc(SITE.taglineEn)}</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap split-2">
        <div>
          <h2 class="sec-title" style="font-size:26px;margin-bottom:12px;">Community Pharmacy &amp; Surgical Supply Center in Birauta</h2>
          <p style="color:var(--muted);margin-bottom:12px;">Located at <strong>${esc(SITE.address)}</strong>, Jaimini Pharmacy serves families across Pokhara with authentic allopathic medicines, surgical supplies, orthopedic supports, home diagnostic devices, and qualified pharmacist counseling led by <strong>${esc(SITE.contactPerson)}</strong>.</p>
          <p style="color:var(--muted);">Beyond retail dispensing, our Birauta counter conducts blood pressure and blood sugar screenings, seasonal flu vaccinations, and public health education on safe medication practices and antimicrobial stewardship.</p>
          <div class="policy-card" style="margin-top:16px;">
            <strong>Official Registration &amp; Compliance</strong>
            <p class="mono" style="margin:6px 0 0;font-size:13px;color:var(--muted);">
              DDA Registration No.: ${SITE.dda}<br>
              PAN Number: ${SITE.pan}<br>
              Kaski Industry Reg.: ${SITE.industryReg}
            </p>
          </div>
        </div>
        <div class="care-photo" style="margin:0;">
          <img src="/images/about-care-600.webp" srcset="/images/about-care-600.webp 600w, /images/about-care-1000.webp 1000w" sizes="(min-width: 900px) 46vw, 100vw" width="1000" height="750" alt="Pharmacist verifying healthcare product and blood pressure monitor">
        </div>
      </div>
    </section>
    <section class="sec sec-ice">
      <div class="wrap">
        <h2 class="sec-title" style="margin-bottom:8px;">Pharmacy Services &amp; Future-Ready Architecture</h2>
        <p class="sec-sub" style="margin-bottom:18px;">Built lightweight for Babal.Host compatibility, ready for future online payments, delivery tracking, and Medipro inventory sync when approved.</p>
        <ul class="care-list" style="max-width:860px;">
          ${SERVICES.map(
            (s) => `<li>
              <h3>${esc(s.title)}</h3>
              <span class="ne" lang="ne">${esc(s.titleNe)}</span>
              <p>${esc(s.desc)}</p>
            </li>`
          ).join('')}
        </ul>
      </div>
    </section>
  `,
});

// --- 12. CONTACT US PAGE ---
const contactHtml = layout({
  title: `Contact Us & Location | ${SITE.titleCaseName}`,
  description: 'Contact Jaimini Pharmacy at Pokhara-17, Birauta (Urban Health Centre Chowk). Call 9867887979 / 9846936831 or message on WhatsApp.',
  path: '/contact/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Contact Us', '/contact/']])}
        <h1 class="sec-title">Contact Jaimini Pharmacy</h1>
        <p class="sec-sub">${esc(SITE.address)} · Grievance &amp; Pharmacist Desk: ${esc(SITE.contactPerson)}</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap split-2" style="align-items:start;">
        <div class="policy-card contact-card" style="display:grid;gap:12px;">
          <h2 style="margin:0;color:var(--blue);font-size:20px;">Direct Contact &amp; Store Location</h2>
          <p style="margin:0;"><strong>Address:</strong> ${esc(SITE.address)}<br><span class="ne" lang="ne" style="color:var(--muted);">${esc(SITE.addressNe)}</span></p>
          <p style="margin:0;"><strong>Phone Numbers:</strong> <a href="tel:+977${SITE.phones[0]}">${SITE.phones[0]}</a>, <a href="tel:+977${SITE.phones[1]}">${SITE.phones[1]}</a></p>
          <p style="margin:0;"><strong>WhatsApp Orders:</strong> <a href="${whatsAppUrl(`Namaste ${SITE.titleCaseName},`)}" target="_blank" rel="noopener">${SITE.whatsappDisplay}</a></p>
          <p style="margin:0;"><strong>Emails:</strong> <a href="mailto:${SITE.email}">${SITE.email}</a> · <a href="mailto:${SITE.supportEmail}">${SITE.supportEmail}</a></p>
          <p class="mono" style="margin:0;font-size:13px;color:var(--muted);">PAN: ${SITE.pan} · DDA Reg: ${SITE.dda}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:6px;">
            <a class="btn btn-primary btn-sm" href="${SITE.mapsUrl}" target="_blank" rel="noopener">${ic('i-pin')}<span>Get Directions</span></a>
            <a class="btn btn-wa btn-sm" href="${whatsAppUrl(`Namaste ${SITE.titleCaseName}, I'd like to ask about product availability.`)}" target="_blank" rel="noopener">${ic('i-wa')}<span>Message on WhatsApp</span></a>
          </div>
        </div>

        <form id="contact-wa-form" class="rx-box form-grid">
          <h2 style="margin:0;font-size:20px;">Send a Quick WhatsApp Inquiry</h2>
          <div class="field"><label for="c-name">Your Name *</label><input id="c-name" required placeholder="Full name"></div>
          <div class="field"><label for="c-mobile">Mobile Number *</label><input id="c-mobile" type="tel" required placeholder="98XXXXXXXX"></div>
          <div class="field"><label for="c-msg">Your Question *</label><textarea id="c-msg" rows="3" required placeholder="Ask about stock, store pickup, or surgical supplies…"></textarea></div>
          <button type="submit" class="btn btn-wa">${ic('i-wa')}<span>Send Inquiry on WhatsApp</span></button>
        </form>
      </div>
    </section>
  `,
});

// --- 13. FAQ PAGE ---
const faqHtml = layout({
  title: `Frequently Asked Questions | ${SITE.titleCaseName}`,
  description: `Answers about WhatsApp orders, Pending Confirmation status, Member ${PCT} discounts, private prescription uploads, and delivery/pickup.`,
  path: '/faq/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['FAQ', '/faq/']])}
        <h1 class="sec-title">Frequently Asked Questions</h1>
        <p class="sec-sub">Clear answers on WhatsApp ordering, member discounts, prescription safety, and Birauta store pickup.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap">
        <div class="faq-list">
          ${FAQ.map(
            (item, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
              <summary><span>${esc(withPct(item.q))}</span><span aria-hidden="true">+</span></summary>
              <p>${esc(withPct(item.a))}</p>
            </details>`
          ).join('')}
        </div>
      </div>
    </section>
  `,
});

// --- 14-17. POLICY PAGES ---
/** Google's offer data: one price, or a price range when the sizes cost different amounts. */
function offersLd(p, url) {
  const prices = p.sizes?.length ? p.sizes.map((s) => s.price ?? p.price).filter((x) => typeof x === 'number') : hasPrice(p) ? [p.price] : [];
  if (!prices.length) return {};
  const seller = { '@type': 'Pharmacy', name: SITE.titleCaseName };
  // Only "out of stock" is stated: the pharmacy confirms everything else on each order.
  const stock = p.outOfStock ? { availability: 'https://schema.org/OutOfStock' } : {};
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high
    ? { offers: { '@type': 'Offer', price: String(low), priceCurrency: 'NPR', url, seller, ...stock } }
    : { offers: { '@type': 'AggregateOffer', lowPrice: String(low), highPrice: String(high), offerCount: prices.length, priceCurrency: 'NPR', url, seller, ...stock } };
}

function renderPolicyPage(policy, path) {
  return layout({
    title: `${policy.title} | ${SITE.titleCaseName}`,
    description: clip(`${policy.title} of ${SITE.titleCaseName}, Pokhara-17: ${policy.summary ?? policy.sections[0]?.body ?? ''}`, 158),
    path,
    content: `
      <section class="page-head">
        <div class="wrap">
          ${crumbsNav([['Home', '/'], [policy.title, path]])}
          <h1 class="sec-title">${esc(policy.title)}</h1>
          <p class="sec-sub">${esc(SITE.name)} · Updated ${esc(policy.updated || '2026')} · DDA Reg: <span class="mono">${SITE.dda}</span> · PAN: <span class="mono">${SITE.pan}</span></p>
        </div>
      </section>
      <section class="sec">
        <div class="wrap">
          <div class="policy-doc">
            ${
              policy.summary
                ? `<div class="policy-summary">
                    <p style="margin:0;color:var(--ink);font-size:15.5px;line-height:1.6;">${esc(withPct(policy.summary))}</p>
                    <div class="policy-meta">
                      <span><strong>Grievance Officer:</strong> ${esc(SITE.contactPerson)}</span>
                      <span><a href="tel:+977${SITE.phones[0]}">+977 ${SITE.phones[0]}</a></span>
                      <span><a href="mailto:${SITE.email}">${esc(SITE.email)}</a></span>
                    </div>
                  </div>`
                : ''
            }
            ${policy.sections
              .map(
                (s) => `<article class="policy-card">
                  <h2>${esc(s.heading)}</h2>
                  <p>${esc(withPct(s.body))}</p>
                </article>`
              )
              .join('')}
            <div class="policy-card policy-card--cta">
              <div>
                <h2 style="margin-bottom:4px;">Questions about your privacy or orders?</h2>
                <p style="margin:0;">Reach our pharmacy team directly at Urban Health Centre Chowk, Birauta, Pokhara-17.</p>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <a class="btn btn-wa btn-sm" href="${whatsAppUrl(`Namaste ${SITE.titleCaseName}, I have a question about your ${policy.title}.`)}" target="_blank" rel="noopener">${ic('i-wa')}<span>WhatsApp Us</span></a>
                <a class="btn btn-line btn-sm" href="/contact/">Contact Page</a>
              </div>
            </div>
          </div>
        </div>
      </section>
    `,
  });
}

// --- 18. BLOG (only when the dashboard has published posts) ---
const LABELS = [...new Set(POSTS.flatMap((p) => p.labels))].sort((a, b) => a.localeCompare(b));
const blogIndexHtml = layout({
  title: `Health Blog | ${SITE.titleCaseName}, Pokhara`,
  description: `Health articles from ${SITE.titleCaseName} in Pokhara: using medical devices at home, everyday care, and practical advice on medicines and first aid.`,
  path: '/blog/',
  content: `
    <section class="page-head">
      <div class="wrap">
        ${crumbsNav([['Home', '/'], ['Blog', '/blog/']])}
        <h1 class="sec-title">Blog</h1>
        <p class="sec-sub">Articles from our pharmacy on medicines, health and everyday care.</p>
      </div>
    </section>
    <section class="sec">
      <div class="wrap">
        ${
          LABELS.length
            ? `<nav class="post-filter" aria-label="Filter by label" data-blog-filter>
          <a class="chip" href="/blog/" aria-current="page" data-label="">All</a>
          ${LABELS.map((l) => `<a class="chip" href="/blog/?label=${encodeURIComponent(l)}" data-label="${esc(l)}">${esc(l)}</a>`).join('')}
        </nav>`
            : ''
        }
        <div class="post-grid" data-blog-list>${POSTS.map((p) => postCard(p, 'h2')).join('')}</div>
        <p class="post-empty" data-blog-empty hidden>No posts with this label yet.</p>
      </div>
    </section>
  `,
});

function postPage(post) {
  const url = `${SITE.url}/blog/${post.slug}/`;
  const related = POSTS.filter((o) => o.slug !== post.slug && o.labels.some((l) => post.labels.includes(l))).slice(0, 3);
  const postProduct = post.productSku ? PRODUCTS.find((p) => p.sku === post.productSku) : null;
  return layout({
    title: `${post.title} | ${SITE.titleCaseName}`,
    description: postSummary(post),
    path: `/blog/${post.slug}/`,
    ogImage: post.cover?.large ?? `${SITE.url}/images/og.jpg`,
    ogType: 'article',
    pageLd: {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: postSummary(post),
      datePublished: post.publishedAt,
      dateModified: post.updatedAt,
      mainEntityOfPage: url,
      ...(post.cover ? { image: post.cover.large } : {}),
      author: { '@type': 'Organization', name: SITE.titleCaseName, url: SITE.url },
      publisher: { '@type': 'Organization', name: SITE.titleCaseName, logo: { '@type': 'ImageObject', url: `${SITE.url}/images/logo.webp` } },
      ...(post.labels.length ? { keywords: post.labels.join(', ') } : {}),
    },
    content: `
    <article class="post">
      <header class="page-head post-head">
        <div class="wrap post-wrap">
          ${crumbsNav([['Home', '/'], ['Blog', '/blog/'], [post.title, `/blog/${post.slug}/`]])}
          ${post.labels.length ? `<p class="post-labels">${post.labels.map((l) => `<a href="/blog/?label=${encodeURIComponent(l)}">${esc(l)}</a>`).join(' · ')}</p>` : ''}
          <h1 class="sec-title post-title">${esc(post.title)}</h1>
          <p class="post-meta">${postDate(post.publishedAt)} · ${readingMinutes(post.body)} min read${post.reviewerName ? ` · Reviewed by ${esc(post.reviewerName)}, pharmacist` : ''}</p>
          <button type="button" class="btn btn-line btn-sm post-share" data-share-url="/blog/${post.slug}/" data-share-title="${esc(post.title)}" data-share-heading="Share this article">${ic('i-share')}<span>Share</span></button>
        </div>
      </header>
      <div class="wrap post-wrap sec">
        ${post.cover ? `<figure class="post-cover"><img src="${esc(post.cover.large)}" alt="${esc(post.cover.alt)}" width="1200" height="628" fetchpriority="high"></figure>` : ''}
        <div class="post-body">${renderPost(post.body)}</div>
        ${postProduct ? `<a class="post-product" href="${productUrl(postProduct)}">
          ${postProduct.img ? `<img src="${esc(postProduct.img)}" alt="" width="72" height="72" loading="lazy">` : ''}
          <span><span class="post-product-kicker">The product in this post</span><strong>${esc(postProduct.name)}</strong></span>
          <span class="post-product-go">View product →</span>
        </a>` : ''}
        <p class="post-note">General information, not a replacement for advice from your doctor or pharmacist.</p>
        <a class="btn btn-wa post-ask" href="${whatsAppUrl(`Namaste ${SITE.titleCaseName}, I read "${post.title}" on your website and have a question.`)}" target="_blank" rel="noopener">${ic('i-wa')}<span>Ask our pharmacist about this</span></a>
      </div>
    </article>
    ${
      related.length
        ? `<section class="sec sec-ice" aria-labelledby="related-posts">
      <div class="wrap">
        <h2 class="shelf-title" id="related-posts">Related posts</h2>
        <div class="post-grid">${related.map((p) => postCard(p)).join('')}</div>
      </div>
    </section>`
        : ''
    }
  `,
  });
}

const xml = (s) => esc(s).replace(/'/g, '&apos;');
const rssFeed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${xml(SITE.titleCaseName)} blog</title>
<link>${SITE.url}/blog/</link>
<description>Health articles from ${xml(SITE.titleCaseName)}.</description>
<language>en</language>
${POSTS.slice(0, 20)
  .map(
    (p) => `<item><title>${xml(p.title)}</title><link>${SITE.url}/blog/${p.slug}/</link><guid>${SITE.url}/blog/${p.slug}/</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate><description>${xml(postSummary(p))}</description></item>`
  )
  .join('\n')}
</channel></rss>
`;

// --- Write All Files to dist/ ---
const PAGES = [
  ['index.html', homeHtml],
  ['shop/index.html', shopHtml],
  ['product/index.html', productHtml, null, true],
  ...PRODUCTS.map((p) => [`product/${p.slug}/index.html`, productPage(p), p.updatedAt]),
  ['categories/index.html', categoriesHtml],
  ['cart/index.html', cartHtml, null, true],
  ['checkout/index.html', checkoutHtml, null, true],
  ['login/index.html', loginHtml, null, true],
  ['register/index.html', registerHtml, null, true],
  ['account/index.html', accountHtml, null, true],
  ['prescription/index.html', prescriptionHtml],
  ['lucky-draw/index.html', luckyDrawHtml, null, true],
  ['about/index.html', aboutHtml],
  ['contact/index.html', contactHtml],
  ['faq/index.html', faqHtml],
  ['privacy-policy/index.html', renderPolicyPage(POLICIES.privacy, '/privacy-policy/')],
  ['terms/index.html', renderPolicyPage(POLICIES.terms, '/terms/')],
  ['shipping-policy/index.html', renderPolicyPage(POLICIES.shipping, '/shipping-policy/')],
  ['return-policy/index.html', renderPolicyPage(POLICIES.returns, '/return-policy/')],
  ...(POSTS.length ? [['blog/index.html', blogIndexHtml, POSTS[0].updatedAt], ...POSTS.map((p) => [`blog/${p.slug}/index.html`, postPage(p), p.updatedAt])] : []),
];

// Start empty, so a deleted product or post does not leave its old page behind.
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('images', `${OUT}/images`, {
  recursive: true,
  filter: (src) => !src.includes('/raw') && !src.endsWith('/raw'),
});
cpSync('src', `${OUT}/src`, {
  recursive: true,
  filter: (src) => !src.endsWith('.test.mjs'),
});
cpSync('data.js', `${OUT}/data.js`);
// Files that must sit at the top of the site exactly as given (site ownership checks).
cpSync('site-root', OUT, { recursive: true });
// The browser code reads the catalog from here (same data the pages were built from).
writeFileSync(`${OUT}/catalog.js`, `// Generated by build.mjs from ${CATALOG_SOURCE}. Do not edit.\nexport const CATEGORIES = ${JSON.stringify(CATEGORIES)};\nexport const PRODUCTS = ${JSON.stringify(PRODUCTS)};\nexport const MEMBER_PCT = ${JSON.stringify(STD_PCT)};\nexport const API_URL = ${JSON.stringify(API_URL)};\nexport const LUCKY_DRAW = ${JSON.stringify(LUCKY_DRAW)};\nexport const LUCKY_PRIZES = ${JSON.stringify(LUCKY_PRIZES)};\n`);

for (const [rel, html] of PAGES) {
  const full = `${OUT}/${rel}`;
  mkdirSync(full.slice(0, full.lastIndexOf('/')), { recursive: true });
  writeFileSync(full, html);
}

// Only public pages: cart, checkout, sign-in, account and the old product link are noindex.
const urls = PAGES.filter(([, , , hidden]) => !hidden).map(([rel, , lastmod]) => [`${SITE.url}/${rel.replace(/index\.html$/, '')}`, lastmod]);
writeFileSync(
  `${OUT}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(([u, lastmod]) => `  <url><loc>${u}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`
);
if (POSTS.length) writeFileSync(`${OUT}/blog/feed.xml`, rssFeed);
writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${SITE.url}/sitemap.xml\n`);
writeFileSync(
  `${OUT}/llms.txt`,
  `# ${SITE.titleCaseName} (${SITE.nepaliName})\n${SITE.taglineEn}\nAddress: ${SITE.address}\nPhones: ${SITE.phones.join(', ')}\nWhatsApp: +${SITE.whatsapp}\nDDA Reg: ${SITE.dda}\nPAN: ${SITE.pan}\n`
);

console.log(`Built ${PAGES.length} pages + sitemap.xml + robots.txt into ${OUT}/`);
