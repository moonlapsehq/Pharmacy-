// The /lucky-draw/ page. The browser only shows what the server says: it asks for a spin with
// nothing but the session cookie, then turns the wheel to the prize the server drew.
import { LUCKY_PRIZES } from '../catalog.js';
import { SLOTS, landingAngle, prizeLine, readPrizes, wheelSvg } from './lucky-wheel.js';
import { fetchLuckyDraw, getMember, spinLuckyDraw, whenSessionReady } from './member.js';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const ic = (id) => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const NEXT = '/lucky-draw/';

let status = null;
let clockOffset = 0; // server time minus this device's time, so a wrong phone clock can't mislead
let rotation = 0;
let spinning = false;
let ticker = 0;
let message = '';
let wheelPrizes = LUCKY_PRIZES; // what the wheel on the page shows now (built in at the last Publish)

/** Redraws the wheel when the owner has changed the prizes since the page was built. */
function syncWheel(list) {
  const prizes = readPrizes(list);
  const old = document.querySelector('.ld-wheel');
  if (!prizes || !old || JSON.stringify(prizes) === JSON.stringify(wheelPrizes)) return;
  old.outerHTML = wheelSvg(prizes);
  wheelPrizes = prizes;
  const win = document.querySelector('[data-ld-win]');
  if (win) win.textContent = prizeLine(prizes) ? `Win ${prizeLine(prizes)} on your next order.` : 'Try your luck every day.';
  rotation = 0;
  document.querySelector('.ld-wheel')?.getBoundingClientRect(); // so the next turn animates from 0
}

const serverNow = () => Date.now() + clockOffset;
const when = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kathmandu' });

function countdown(iso) {
  const left = Math.max(0, Math.ceil((Date.parse(iso) - serverNow()) / 1000));
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

const count = (iso) => `<span class="num" data-ld-count="${esc(iso)}">${countdown(iso)}</span>`;

function rewardCard(r) {
  const note = r.prize === 'free_delivery' ? 'No delivery charge on your next home-delivery order' : 'Comes off your next order automatically';
  return `<div class="ld-reward">
      <span class="ld-reward-ic">${ic(r.prize === 'free_delivery' ? 'i-truck' : 'i-gift')}</span>
      <div>
        <p class="ld-reward-k">Your reward</p>
        <p class="ld-reward-v">${esc(r.label)}</p>
        <p class="ld-reward-note">${note}</p>
      </div>
    </div>
    <p class="ld-timer">Use within ${count(r.expiresAt)}</p>`;
}

function panelHtml() {
  if (!getMember()) {
    return `<span class="ld-badge">Members only</span>
      <h2 id="ld-panel-title">Sign in to spin</h2>
      <p>The Lucky Draw is for members. Membership is free and also gives you the member price.</p>
      <div class="ld-actions">
        <a class="btn btn-primary" href="/register/?next=${NEXT}">Register Free</a>
        <a class="btn btn-line" href="/login/?next=${NEXT}">Sign In</a>
      </div>`;
  }
  if (!status) {
    return `<span class="ld-badge ld-badge--muted">Not available</span>
      <h2 id="ld-panel-title">Could not load the Lucky Draw</h2>
      <p>${esc(message || 'Please check your connection and try again.')}</p>
      <div class="ld-actions"><button type="button" class="btn btn-line" data-ld-reload>Try again</button></div>`;
  }
  const note = message ? `<p class="ld-msg" role="alert">${esc(message)}</p>` : '';
  const next = status.nextSpinAt ? `<p class="ld-small">Next free spin in ${count(status.nextSpinAt)}</p>` : '';
  if (status.reward) {
    return `${note}${rewardCard(status.reward)}
      <div class="ld-actions"><a class="btn btn-primary" href="/shop/">${ic('i-bag')}<span>Shop now</span></a></div>
      ${status.enabled ? next : '<p class="ld-small">The Lucky Draw is paused, but your reward still works.</p>'}`;
  }
  if (!status.enabled) {
    return `<span class="ld-badge ld-badge--muted">Paused</span>
      <h2 id="ld-panel-title">The Lucky Draw is paused</h2>
      <p>Please check back soon for your next free spin.</p>`;
  }
  if (status.canSpin) {
    const line = prizeLine(readPrizes(status.prizes) ?? wheelPrizes);
    return `${note}<span class="ld-badge ld-badge--go">Free spin ready</span>
      <h2 id="ld-panel-title">Spin the wheel</h2>
      <p>${line ? `Tap <strong>SPIN</strong> for a chance to win ${esc(line)} on your next order.` : 'Tap <strong>SPIN</strong> to try your luck.'}</p>
      <div class="ld-actions"><button type="button" class="btn btn-primary ld-go" data-ld-spin>Spin now</button></div>
      <p class="ld-small">One spin every 24 hours. A reward lasts 24 hours.</p>`;
  }
  return `${note}<span class="ld-badge ld-badge--muted">Come back soon</span>
    <h2 id="ld-panel-title">Next free spin in</h2>
    <p class="ld-big">${count(status.nextSpinAt)}</p>
    <p>Spins open again 24 hours after your last one.</p>`;
}

const STATE_TEXT = { waiting: 'Not used yet', used: 'Used', expired: 'Expired', try_again: 'No prize' };

function render() {
  const panel = document.getElementById('ld-panel');
  if (!panel) return;
  panel.innerHTML = panelHtml();
  panel.removeAttribute('aria-busy');
  const hub = document.querySelector('[data-ld-hub]');
  if (hub) {
    const ready = Boolean(getMember() && status?.canSpin && !spinning);
    hub.disabled = !ready && Boolean(getMember());
    hub.classList.toggle('is-ready', ready);
    // A guest's tap on the hub goes to sign in.
    hub.dataset.guest = getMember() ? '' : '1';
  }
  const box = document.querySelector('[data-ld-history]');
  if (box) {
    const list = status?.history ?? [];
    box.hidden = !getMember() || !list.length;
    box.querySelector('ul').innerHTML = list
      .map(
        (h) => `<li>
          <span class="ld-h-prize">${esc(h.label)}</span>
          <span class="ld-h-date">${esc(day.format(new Date(h.spunAt)))}</span>
          <span class="ld-chip ld-chip--${esc(h.state)}">${STATE_TEXT[h.state] ?? ''}</span>
        </li>`
      )
      .join('');
  }
  clearInterval(ticker);
  if (document.querySelector('[data-ld-count]')) ticker = setInterval(tick, 1000);
}

function tick() {
  let due = false;
  document.querySelectorAll('[data-ld-count]').forEach((el) => {
    el.textContent = countdown(el.dataset.ldCount);
    if (Date.parse(el.dataset.ldCount) <= serverNow()) due = true;
  });
  if (due) {
    clearInterval(ticker);
    load();
  }
}

function apply(next) {
  status = next;
  clockOffset = Date.parse(next.now) - Date.now();
  if (!spinning) syncWheel(next.prizes);
  render();
}

async function load() {
  await whenSessionReady();
  if (!getMember()) {
    status = null;
    render();
    return;
  }
  const res = await fetchLuckyDraw();
  if (res.ok) {
    message = '';
    apply(res.data);
  } else {
    status = null;
    message = res.error;
    render();
  }
}

function showResult(spin) {
  const dlg = document.getElementById('ld-result');
  if (!dlg) return;
  const won = spin.prize !== 'try_again';
  const by = spin.expiresAt ? when.format(new Date(spin.expiresAt)) : '';
  const text = {
    try_again: 'No prize this time. Your next free spin opens in 24 hours.',
    free_delivery: `Your next home-delivery order has no delivery charge. Use it within 24 hours, by ${by}.`,
  }[spin.prize] ?? `It comes off your next order automatically at checkout. Use it within 24 hours, by ${by}.`;
  dlg.querySelector('[data-ld-result-ic]').innerHTML = ic(won ? (spin.prize === 'free_delivery' ? 'i-truck' : 'i-gift') : 'i-refresh');
  dlg.querySelector('[data-ld-result-ic]').className = `ld-result-ic${won ? '' : ' ld-result-ic--muted'}`;
  dlg.querySelector('[data-ld-result-eyebrow]').textContent = won ? 'You won!' : 'So close!';
  dlg.querySelector('[data-ld-result-title]').textContent = won ? spin.label : 'Try again tomorrow';
  dlg.querySelector('[data-ld-result-text]').textContent = text;
  dlg.querySelector('[data-ld-result-shop]').hidden = !won;
  dlg.querySelector('[data-ld-result-close]').textContent = won ? 'Close' : 'OK';
  dlg.showModal();
}

async function spin() {
  if (spinning) return;
  if (!getMember()) {
    window.location.href = `/login/?next=${NEXT}`;
    return;
  }
  if (!status?.canSpin) return;
  spinning = true;
  message = '';
  document.querySelectorAll('[data-ld-spin]').forEach((b) => (b.disabled = true));
  const hub = document.querySelector('[data-ld-hub]');
  if (hub) {
    hub.disabled = true;
    hub.classList.remove('is-ready');
  }
  const res = await spinLuckyDraw();
  if (!res.ok) {
    spinning = false;
    message = res.error;
    await load();
    return;
  }
  const { spin: won, status: next } = res.data;
  syncWheel(next.prizes);
  const wheel = document.querySelector('.ld-wheel');
  // A little off-centre so it looks natural, but always well inside the slice (slices are 60° or more).
  // If the wheel can't show this prize (changed mid-spin), skip the turn: the result still shows.
  let turn = true;
  try {
    rotation = landingAngle(won.prize, rotation, (Math.random() * 2 - 1) * 12, wheelPrizes);
  } catch {
    turn = false;
  }
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    spinning = false;
    apply(next);
    document.getElementById('ld-live').textContent = won.prize === 'try_again' ? 'No prize this time. Try again tomorrow.' : `You won ${won.label}.`;
    // A moment on the wheel (with paper for a win) before the result card opens over it.
    const winning = won.prize !== 'try_again';
    if (winning && !reduceMotion()) confetti();
    setTimeout(() => showResult(won), reduceMotion() ? 0 : winning ? 900 : 450);
  };
  if (!wheel || !turn || reduceMotion()) {
    if (wheel && turn) {
      wheel.style.transition = 'none';
      wheel.style.transform = `rotate(${rotation}deg)`;
    }
    done();
    return;
  }
  wheel.style.transition = '';
  wheel.style.transform = `rotate(${rotation}deg)`;
  wheel.addEventListener('transitionend', done, { once: true });
  setTimeout(done, 6000); // in case the tab was hidden and the transition never reported back
}

/** A short burst of paper in the wheel's colours, drawn by hand (no library). */
function confetti() {
  const canvas = document.querySelector('.ld-confetti');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const w = (canvas.width = canvas.offsetWidth * devicePixelRatio);
  const h = (canvas.height = canvas.offsetHeight * devicePixelRatio);
  const colors = SLOTS.map((s) => s.fill).filter((c) => c !== '#F0F5FC').concat('#F5B400', '#FFFFFF');
  const bits = Array.from({ length: 140 }, () => ({
    x: w / 2,
    y: h * 0.42,
    vx: (Math.random() - 0.5) * w * 0.022,
    vy: -Math.random() * h * 0.028 - h * 0.006,
    r: (Math.random() * 5 + 4) * devicePixelRatio,
    a: Math.random() * Math.PI,
    va: (Math.random() - 0.5) * 0.3,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  const frame = (t) => {
    const age = t - start;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0, 1 - age / 2400);
    for (const b of bits) {
      b.vy += h * 0.0009;
      b.vx *= 0.99;
      b.x += b.vx;
      b.y += b.vy;
      b.a += b.va;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.fillStyle = b.c;
      ctx.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2);
      ctx.restore();
    }
    if (age < 2400) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(frame);
}

/** Wires the page once; called again whenever the member signs in or out. */
export function bindLuckyDraw() {
  const panel = document.getElementById('ld-panel');
  if (!panel) return;
  if (!panel.dataset.bound) {
    panel.dataset.bound = '1';
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-ld-spin], [data-ld-hub]')) spin();
      else if (e.target.closest('[data-ld-reload]')) load();
      else if (e.target.closest('[data-ld-result-close]')) document.getElementById('ld-result')?.close();
    });
    const dlg = document.getElementById('ld-result');
    dlg?.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }
  if (!spinning) load();
}
