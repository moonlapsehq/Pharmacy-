// Product card, shared by the static build (build.mjs) and the live shelves (app.js).
import { money, memberRate, pctLabel, whatsAppUrl, hasSizes, withSize, sizePriceRange } from './order.js';
import { richTextHtml } from './rich-text.js';

/** Whether the product currently has a numeric selling price set in the dashboard. */
export const hasPrice = (p) => typeof p.price === 'number';
/** Each product has its own page; the query form is only a fallback for a product without a slug. */
export const productUrl = (p) => (p.slug ? `/product/${p.slug}/` : `/product/?sku=${encodeURIComponent(p.sku)}`);
export const askPriceUrl = (p) => whatsAppUrl(`Namaste! What is the price of ${p.name}${p.pack ? ` (${p.pack})` : ''}? Code: ${p.sku}`);

const askStockUrl = (p) => whatsAppUrl(`Namaste! ${p.name}${p.pack ? ` (${p.pack})` : ''} is out of stock on your website. When will it be back? Code: ${p.sku}`);

/**
 * All of a product's photos: a swipeable strip (native scroll snapping) with thumbnails to jump to
 * each one. app.js keeps the thumbnails and the "2 / 4" counter in step with the strip.
 */
function gallery(p, photos) {
  const n = photos.length;
  return `<div class="pdp-gallery" data-gallery>
    <div class="pdp-track" data-gallery-track tabindex="0" role="group" aria-roledescription="carousel" aria-label="${esc(p.name)}: ${n} photos">
      ${photos
        .map(
          (ph, i) =>
            `<img class="pdp-slide" src="${esc(ph.large)}" alt="${esc(p.name)}, photo ${i + 1} of ${n}" width="${ph.width || 600}" height="${ph.height || 600}"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`
        )
        .join('')}
    </div>
    <span class="pdp-count num" data-gallery-count aria-hidden="true">1 / ${n}</span>
    <div class="pdp-thumbs" role="group" aria-label="Choose a photo">
      ${photos
        .map(
          (ph, i) =>
            `<button type="button" class="pdp-thumb" data-gallery-go="${i}" aria-label="Show photo ${i + 1} of ${n}"${i === 0 ? ' aria-current="true"' : ''}><img src="${esc(ph.small)}" alt="" width="96" height="96" loading="lazy" decoding="async"></button>`
        )
        .join('')}
    </div>
  </div>`;
}

/** Photo tile, or for a product without a photo a plain tile with the pharmacy cross (no fake picture). */
export function productMedia(p, { size = 600, cls = '' } = {}) {
  if (p.img) return `<img src="${esc(size > 600 ? p.imgLarge || p.img : p.img)}" alt="" width="600" height="600" loading="lazy" decoding="async"${cls ? ` class="${cls}"` : ''}>`;
  return `<span class="no-photo${cls ? ` ${cls}` : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40"><path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></span>`;
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function productCard(product, { memberActive = false, qty = 0 } = {}) {
  // A product with sizes shows its lowest price ("From" when sizes differ) and opens its page to pick a size.
  const sized = hasSizes(product);
  const range = sized ? sizePriceRange(product) : null;
  const p = range ? { ...product, price: range.price, mrp: range.mrp } : product;
  const rate = memberRate(p);
  const eligible = rate > 0;
  const priced = hasPrice(p);
  const memberPrice = eligible && priced ? Math.round(p.price * (1 - rate)) : p.price;
  const href = productUrl(p);
  const name = esc(p.name);

  let badge = '';
  if (p.outOfStock) badge = '<span class="badge badge-out prod-tag">Out of stock</span>';
  else if (p.rxRequired) badge = '<span class="badge badge-rx prod-tag">Rx</span>';
  else if (priced && p.mrp && p.mrp > p.price) badge = `<span class="badge badge-offer prod-tag">${Math.round((1 - p.price / p.mrp) * 100)}% off</span>`;
  else if (!eligible) badge = '<span class="badge badge-excluded prod-tag">Regulated</span>';

  const member = !priced
    ? !eligible
      ? `<p class="prod-member prod-member--excl">${p.rxRequired ? 'Prescription required' : 'No member discount'}</p>`
      : memberActive
      ? `<p class="prod-member">Member ${pctLabel(rate)} on confirmed price</p>`
      : `<p class="prod-member">Member ${pctLabel(rate)} discount eligible</p>`
    : !eligible
    ? `<p class="prod-member prod-member--excl">${p.rxRequired ? 'Prescription required' : 'No member discount'}</p>`
    : memberActive
    ? `<p class="prod-member">Member ${pctLabel(rate)} applied</p>`
    : `<p class="prod-member">Members <b class="num">${money(memberPrice)}</b></p>`;

  const action = p.outOfStock
    ? ''
    : sized
    ? `<a class="btn-add-cart" href="${href}" aria-label="Choose a size of ${name}">Choose size</a>`
    : qty > 0
    ? `<div class="card-stepper" role="group" aria-label="Quantity in cart for ${name}">
        <button type="button" data-cart-step="-1" data-sku="${esc(p.sku)}" aria-label="Decrease ${name}">−</button>
        <span class="num">${qty}<span class="sr-only"> in cart</span></span>
        <button type="button" data-cart-step="1" data-sku="${esc(p.sku)}" aria-label="Increase ${name}">+</button>
      </div>`
    : `<button type="button" class="btn-add-cart" data-add-sku="${esc(p.sku)}" aria-label="Add ${name} to cart"><span aria-hidden="true">+</span>Add</button>`;

  return `<article class="prod-card${p.outOfStock ? ' prod-card--out' : ''}" data-sku="${esc(p.sku)}">
    <div class="prod-media">
      <a class="prod-img-wrap" href="${href}" tabindex="-1" aria-hidden="true">
        ${productMedia(p)}
      </a>
      ${badge}
      ${action && `<div class="card-action">${action}</div>`}
    </div>
    <div class="prod-body">
      <p class="prod-brand">${esc(p.brand)}</p>
      <h3 class="prod-title"><a href="${href}"><span>${name}</span></a></h3>
      <p class="prod-pack">${esc(p.pack)}</p>
      <p class="prod-price-row">
        ${priced
          ? `<span class="prod-price num">${range?.from ? '<small class="prod-from">From</small> ' : ''}${money(memberActive && eligible ? memberPrice : p.price)}</span>
        ${p.mrp && p.mrp > p.price ? `<s class="prod-mrp num">${money(p.mrp)}</s>` : ''}`
          : '<span class="prod-price prod-price--ask">Price on WhatsApp</span>'}
      </p>
      ${member}
    </div>
  </article>`;
}

/** The price block on the product page; app.js redraws it when a size is picked. `from`: sizes cost different amounts. */
export function pdpPriceBox(p, { memberActive = false, from = false } = {}) {
  const priced = hasPrice(p);
  const rate = memberRate(p);
  const eligible = rate > 0;
  const memberPrice = eligible && priced ? Math.round(p.price * (1 - rate)) : p.price;
  const fromLabel = from ? '<span style="font-size:15px;font-weight:600;color:var(--muted);">From</span> ' : '';
  return priced ? `<div class="summary-box" style="margin-bottom:18px;">
          <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:12px;">
            ${fromLabel}<span class="num" style="font-size:28px;font-weight:700;color:var(--blue);">${money(memberActive && eligible ? memberPrice : p.price)}</span>
            ${p.mrp && p.mrp > p.price ? `<span class="num" style="font-size:15px;color:var(--muted);text-decoration:line-through;">MRP ${money(p.mrp)}</span>` : ''}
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
          <p style="margin:0;font-size:20px;font-weight:700;">Price confirmed on WhatsApp</p>
          <p style="margin:6px 0 0;font-size:13.5px;color:var(--muted);">${p.outOfStock ? 'Ask us on WhatsApp for the price' : "Add to cart and checkout — Jaimini Pharmacy will reply with today's price on WhatsApp"}${
            eligible
              ? memberActive
                ? `, with your ${pctLabel(rate)} member discount applied.`
                : `. Sign in for ${pctLabel(rate)} member discount.`
              : '.'
          }</p>
        </div>`;
}

/** Size buttons (real radio buttons: keyboard and screen readers work as usual). */
function sizePicker(p, picked) {
  const prices = new Set(p.sizes.map((s) => s.price ?? p.price));
  const showPrice = prices.size > 1;
  return `<fieldset class="size-pick" data-size-pick>
    <legend>Size${picked ? '' : ' <span class="size-pick-hint">· choose one</span>'}</legend>
    <div class="size-pick-opts">
      ${p.sizes
        .map((s) => {
          const price = s.price ?? p.price;
          return `<label class="size-opt"><input type="radio" name="pdp-size" value="${esc(s.label)}"${s.label === picked ? ' checked' : ''}><span>${esc(s.label)}${
            showPrice ? `<small class="num">${typeof price === 'number' ? money(price) : 'Ask'}</small>` : ''
          }</span></label>`;
        })
        .join('')}
    </div>
  </fieldset>`;
}

/** The product page body, shared by the static build (one page per product) and the browser (member prices). */
/** `blogHtml`: the build's "Read on our blog" links for this product, shown under Add to Cart. */
/** `size`: the size picked so far ('' = none yet). */
export function productDetail(product, { memberActive = false, categoryName = '', blogHtml = '', size = '' } = {}) {
  const out = product.outOfStock === true;
  const sized = hasSizes(product) && !out; // nothing to pick when it can't be ordered
  const chosen = sized ? withSize(product, size) : null;
  const range = hasSizes(product) ? sizePriceRange(product) : null;
  const p = chosen ?? (range ? { ...product, price: range.price, mrp: range.mrp } : product);
  const rate = memberRate(p);
  const eligible = rate > 0;
  const meta = [['SKU', p.sku], ['Pack', p.pack], ['Brand', p.brand]].filter(([, v]) => v).map(([k, v]) => `${k}: ${esc(v)}`).join(' · ');
  const notes = [['Storage', p.storage], ['Compliance Note', p.complianceNote]].filter(([, v]) => v);
  const photos = p.images?.length ? p.images : p.img ? [{ small: p.img, large: p.imgLarge || p.img }] : [];


  return `
    <div class="split-2" style="align-items:start;">
      <div style="background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:18px;">
        ${photos.length > 1 ? gallery(p, photos) : photos.length ? `<img src="${esc(photos[0].large)}" alt="${esc(p.name)}" width="600" height="600" fetchpriority="high" style="width:100%;height:auto;border-radius:8px;">` : productMedia(p, { cls: 'pdp-no-photo' })}
      </div>
      <div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          ${out ? '<span class="badge badge-out">Out of stock</span>' : ''}
          <span class="badge ${p.rxRequired ? 'badge-rx' : 'badge-otc'}">${p.rxRequired ? 'Prescription Required (DDA)' : 'Over-the-Counter Care'}</span>
          ${p.isRealOffer ? '<span class="badge badge-offer">Verified Jaimini Offer</span>' : ''}
          ${!eligible ? '<span class="badge badge-excluded">Excluded from Auto Discount</span>' : `<span class="badge badge-offer">${pctLabel(rate)} Member Eligible</span>`}
        </div>
        <p style="font-size:13px;font-weight:600;color:var(--blue);margin-bottom:4px;">${esc(categoryName)}${p.subcategory ? ` · ${esc(p.subcategory)}` : ''}</p>
        <h1 style="font-size:clamp(24px,3.2vw,34px);font-weight:700;line-height:1.14;margin-bottom:8px;">${esc(p.name)}</h1>
        <p class="mono" style="margin-bottom:14px;font-size:12.5px;color:var(--muted);">${meta}</p>
        ${p.shortDesc ? `<div class="pdp-desc" data-readmore><div class="pdp-desc-text rich" data-readmore-text>${richTextHtml(p.shortDesc)}</div><button type="button" class="pdp-more" data-readmore-btn hidden aria-expanded="false">Read more</button></div>` : ''}

        <div data-price-box>${pdpPriceBox(p, { memberActive, from: !chosen && !!range?.from })}</div>
        ${sized ? sizePicker(product, chosen?.size ?? '') : ''}

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:20px;" data-sku="${esc(p.sku)}" data-size="${esc(chosen?.size ?? '')}">
          ${out ? `<p class="pdp-out">Out of stock right now. Message us to ask when it is back.</p>
          <a class="btn btn-wa" href="${esc(askStockUrl(p))}" target="_blank" rel="noopener"><svg class="ic" aria-hidden="true"><use href="#i-wa"/></svg><span>Ask on WhatsApp</span></a>` : `<div class="qty-step">
            <button type="button" data-card-step="-1" aria-label="Decrease quantity">−</button>
            <span data-card-qty>1</span>
            <button type="button" data-card-step="1" aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="btn btn-primary" data-add-sku="${esc(p.sku)}" data-open-drawer${sized && !chosen ? ' disabled aria-describedby="pdp-size-need"' : ''}>Add to Cart</button>`}
          ${p.rxRequired && !out ? '<a class="btn btn-line" href="/prescription/">Upload Prescription</a>' : ''}
          <button type="button" class="btn btn-line btn-share" data-share-url="${esc(productUrl(p))}" data-share-title="${esc(p.name)}"><svg class="ic" aria-hidden="true"><use href="#i-share"/></svg><span class="btn-share-label">Share</span></button>
          ${sized ? `<p class="size-need" id="pdp-size-need" data-size-need${chosen ? ' hidden' : ''}>Choose a size first.</p>` : ''}
        </div>

        ${
          p.usage
            ? `<section class="pdp-howto" aria-label="Highlights">
          <h2 class="pdp-howto-title"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>Highlights</h2>
          <div class="pdp-howto-body" data-readmore data-lines="6"><div class="pdp-howto-text rich" data-readmore-text>${richTextHtml(p.usage)}</div><button type="button" class="pdp-more" data-readmore-btn hidden aria-expanded="false">Read more</button></div>
        </section>`
            : ''
        }
        ${blogHtml}

        ${notes.length ? `<div class="policy-card" style="display:grid;gap:10px;">
          ${notes.map(([k, v]) => `<div><strong>${k}:</strong> <span style="color:var(--muted);">${esc(v)}</span></div>`).join('')}
        </div>` : ''}
      </div>
    </div>
  `;
}
