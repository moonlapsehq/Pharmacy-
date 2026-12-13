// Product card, shared by the static build (build.mjs) and the live shelves (app.js).
import { DISCOUNT_CONFIG } from '../data.js';
import { money, isItemDiscountEligible } from './order.js';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function productCard(p, { memberActive = false, qty = 0 } = {}) {
  const eligible = isItemDiscountEligible(p, DISCOUNT_CONFIG);
  const memberPrice = eligible ? Math.round(p.price * (1 - DISCOUNT_CONFIG.rate)) : p.price;
  const href = `/product/?sku=${encodeURIComponent(p.sku)}`;
  const name = esc(p.name);

  let badge = '';
  if (p.rxRequired) badge = '<span class="badge badge-rx prod-tag">Rx</span>';
  else if (p.mrp && p.mrp > p.price) badge = `<span class="badge badge-offer prod-tag">${Math.round((1 - p.price / p.mrp) * 100)}% off</span>`;
  else if (!eligible) badge = '<span class="badge badge-excluded prod-tag">Regulated</span>';

  const member = !eligible
    ? `<p class="prod-member prod-member--excl">${p.rxRequired ? 'Prescription required' : 'No member discount'}</p>`
    : memberActive
    ? '<p class="prod-member">Member 5% applied</p>'
    : `<p class="prod-member">Members <b class="num">${money(memberPrice)}</b></p>`;

  const action = qty > 0
    ? `<div class="card-stepper" role="group" aria-label="Quantity in cart for ${name}">
        <button type="button" data-cart-step="-1" data-sku="${esc(p.sku)}" aria-label="Decrease ${name}">−</button>
        <span class="num">${qty}<span class="sr-only"> in cart</span></span>
        <button type="button" data-cart-step="1" data-sku="${esc(p.sku)}" aria-label="Increase ${name}">+</button>
      </div>`
    : `<button type="button" class="btn-add-cart" data-add-sku="${esc(p.sku)}" aria-label="Add ${name} to cart"><span aria-hidden="true">+</span>Add</button>`;

  return `<article class="prod-card" data-sku="${esc(p.sku)}">
    <div class="prod-media">
      <a class="prod-img-wrap" href="${href}" tabindex="-1" aria-hidden="true">
        <img src="/images/${esc(p.image)}.webp" alt="" width="600" height="600" loading="lazy">
      </a>
      ${badge}
      <div class="card-action">${action}</div>
    </div>
    <div class="prod-body">
      <p class="prod-brand">${esc(p.brand)}</p>
      <h3 class="prod-title"><a href="${href}"><span>${name}</span></a></h3>
      <p class="prod-pack">${esc(p.pack)}</p>
      <p class="prod-price-row">
        <span class="prod-price num">${money(memberActive && eligible ? memberPrice : p.price)}</span>
        ${p.mrp && p.mrp > p.price ? `<s class="prod-mrp num">${money(p.mrp)}</s>` : ''}
      </p>
      ${member}
    </div>
  </article>`;
}
