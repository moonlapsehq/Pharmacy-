// Product card, shared by the static build (build.mjs) and the live shelves (app.js).
import { DISCOUNT_CONFIG } from '../data.js';
import { money, isItemDiscountEligible, whatsAppUrl } from './order.js';

/** A product without a price is asked about on WhatsApp instead of added to the cart. */
export const hasPrice = (p) => typeof p.price === 'number';
export const askPriceUrl = (p) => whatsAppUrl(`Namaste! What is the price of ${p.name}${p.pack ? ` (${p.pack})` : ''}? Code: ${p.sku}`);

/** Photo tile, or for a product without a photo a plain tile with the pharmacy cross (no fake picture). */
export function productMedia(p, { size = 600, cls = '' } = {}) {
  if (p.img) return `<img src="${esc(size > 600 ? p.imgLarge || p.img : p.img)}" alt="" width="600" height="600" loading="lazy"${cls ? ` class="${cls}"` : ''}>`;
  return `<span class="no-photo${cls ? ` ${cls}` : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40"><path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></span>`;
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function productCard(p, { memberActive = false, qty = 0 } = {}) {
  const eligible = isItemDiscountEligible(p, DISCOUNT_CONFIG);
  const priced = hasPrice(p);
  const memberPrice = eligible && priced ? Math.round(p.price * (1 - DISCOUNT_CONFIG.rate)) : p.price;
  const href = `/product/?sku=${encodeURIComponent(p.sku)}`;
  const name = esc(p.name);

  let badge = '';
  if (p.rxRequired) badge = '<span class="badge badge-rx prod-tag">Rx</span>';
  else if (priced && p.mrp && p.mrp > p.price) badge = `<span class="badge badge-offer prod-tag">${Math.round((1 - p.price / p.mrp) * 100)}% off</span>`;
  else if (!eligible) badge = '<span class="badge badge-excluded prod-tag">Regulated</span>';

  const member = !priced
    ? `<p class="prod-member">Price on WhatsApp</p>`
    : !eligible
    ? `<p class="prod-member prod-member--excl">${p.rxRequired ? 'Prescription required' : 'No member discount'}</p>`
    : memberActive
    ? '<p class="prod-member">Member 5% applied</p>'
    : `<p class="prod-member">Members <b class="num">${money(memberPrice)}</b></p>`;

  const action = !priced
    ? `<a class="btn-add-cart" href="${esc(askPriceUrl(p))}" target="_blank" rel="noopener" aria-label="Ask the price of ${name} on WhatsApp"><span aria-hidden="true">?</span>Ask</a>`
    : qty > 0
    ? `<div class="card-stepper" role="group" aria-label="Quantity in cart for ${name}">
        <button type="button" data-cart-step="-1" data-sku="${esc(p.sku)}" aria-label="Decrease ${name}">−</button>
        <span class="num">${qty}<span class="sr-only"> in cart</span></span>
        <button type="button" data-cart-step="1" data-sku="${esc(p.sku)}" aria-label="Increase ${name}">+</button>
      </div>`
    : `<button type="button" class="btn-add-cart" data-add-sku="${esc(p.sku)}" aria-label="Add ${name} to cart"><span aria-hidden="true">+</span>Add</button>`;

  return `<article class="prod-card" data-sku="${esc(p.sku)}">
    <div class="prod-media">
      <a class="prod-img-wrap" href="${href}" tabindex="-1" aria-hidden="true">
        ${productMedia(p)}
      </a>
      ${badge}
      <div class="card-action">${action}</div>
    </div>
    <div class="prod-body">
      <p class="prod-brand">${esc(p.brand)}</p>
      <h3 class="prod-title"><a href="${href}"><span>${name}</span></a></h3>
      <p class="prod-pack">${esc(p.pack)}</p>
      <p class="prod-price-row">
        ${priced
          ? `<span class="prod-price num">${money(memberActive && eligible ? memberPrice : p.price)}</span>
        ${p.mrp && p.mrp > p.price ? `<s class="prod-mrp num">${money(p.mrp)}</s>` : ''}`
          : '<span class="prod-price prod-price--ask">Ask the price</span>'}
      </p>
      ${member}
    </div>
  </article>`;
}
