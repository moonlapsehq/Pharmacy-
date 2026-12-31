// Storefront client for real customer member accounts (30-day rolling HttpOnly session cookie).
// Only non-sensitive profile fields are cached in localStorage for instant paint before /api/member/me confirms.
import { API_URL } from '../catalog.js';

const CACHE_KEY = 'jp_member_cache_v1';
const LEGACY_KEY = 'jp_auth_v1';

// Clean up legacy localStorage-only auth record if present.
try {
  localStorage.removeItem(LEGACY_KEY);
} catch {
  // ignore
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.email !== 'string') return null;
    if (parsed.sessionExpiresAt && Date.parse(parsed.sessionExpiresAt) <= Date.now()) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(member) {
  try {
    if (!member) localStorage.removeItem(CACHE_KEY);
    else {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          id: member.id,
          name: member.name,
          email: member.email,
          phone: member.phone,
          address: member.address || '',
          createdAt: member.createdAt || null,
          sessionExpiresAt: member.sessionExpiresAt || null,
        })
      );
    }
  } catch {
    // ignore storage errors
  }
}

let currentMember = readCache();
let sessionReady = false;
let readyPromise = null;
let readyResolve = null;

function ensureReadyPromise() {
  if (!readyPromise) {
    readyPromise = new Promise((resolve) => {
      readyResolve = resolve;
    });
  }
  return readyPromise;
}

function setMember(member) {
  currentMember = member || null;
  writeCache(currentMember);
  return currentMember;
}

export const getMember = () => currentMember;
export const isMemberSessionReady = () => sessionReady;
export const whenSessionReady = () => (sessionReady ? Promise.resolve(currentMember) : ensureReadyPromise());

async function request(path, { method = 'GET', body } = {}) {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      // FormData (file uploads) sets its own multipart Content-Type.
      headers: body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, status: res.status, data, error: data?.error || 'Could not complete request. Please try again.' };
    }
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, error: 'No connection. Check your internet and try again.' };
  }
}

/** Confirms the live 30-day session cookie with the server and slides expiry when due. */
export async function hydrateMemberSession(onChange) {
  ensureReadyPromise();
  const res = await request('/api/member/me');
  if (res.ok) {
    const next = res.data?.member ?? null;
    const changed = JSON.stringify(next) !== JSON.stringify(currentMember);
    setMember(next);
    sessionReady = true;
    readyResolve?.(currentMember);
    if (changed || !currentMember) onChange?.(currentMember);
    return currentMember;
  }
  // On network/server error, don't mistakenly destroy a cached profile; mark ready and keep going.
  sessionReady = true;
  readyResolve?.(currentMember);
  onChange?.(currentMember);
  return currentMember;
}

export async function signupMember({ name, email, phone, password }) {
  const res = await request('/api/member/signup', { method: 'POST', body: { name, email, phone, password } });
  if (res.ok && res.data?.member) {
    setMember(res.data.member);
    sessionReady = true;
    readyResolve?.(currentMember);
  }
  return res;
}

export async function loginMember({ identifier, password }) {
  const res = await request('/api/member/login', { method: 'POST', body: { identifier, password } });
  if (res.ok && res.data?.member) {
    setMember(res.data.member);
    sessionReady = true;
    readyResolve?.(currentMember);
  }
  return res;
}

export async function logoutMember() {
  const res = await request('/api/member/logout', { method: 'POST' });
  setMember(null);
  sessionReady = true;
  return res;
}

export async function updateMemberProfile({ name, email, phone, address }) {
  const res = await request('/api/member/me', { method: 'PATCH', body: { name, email, phone, address } });
  if (res.ok && res.data?.member) setMember(res.data.member);
  return res;
}

export async function changeMemberPassword({ currentPassword, newPassword }) {
  return request('/api/member/password', { method: 'POST', body: { currentPassword, newPassword } });
}

export async function resetMemberPassword({ token, newPassword }) {
  const res = await request('/api/member/reset-password', { method: 'POST', body: { token, newPassword } });
  if (res.ok && res.data?.member) {
    setMember(res.data.member);
    sessionReady = true;
    readyResolve?.(currentMember);
  }
  return res;
}

export async function fetchMemberOrders() {
  return request('/api/member/orders');
}

export async function createMemberOrder({ orderRef, items, fulfillment, address, notes, name, email, phone, coupon }) {
  return request('/api/member/orders', {
    method: 'POST',
    body: { orderRef, items, fulfillment, address, notes, name, email, phone, coupon },
  });
}

/** The coupons shown to everyone that this member can still use. */
export async function fetchCoupons() {
  return request('/api/member/coupons');
}

/** Checks a typed coupon code. It is used up only when the order is saved. */
export async function checkCouponCode(code) {
  return request('/api/member/coupons', { method: 'POST', body: { code } });
}

/** The member's Lucky Draw: whether they can spin, when next, any reward waiting, last spins. */
export async function fetchLuckyDraw() {
  return request('/api/member/lucky-draw');
}

/** One spin. Sends nothing but the session cookie: the server draws the prize. */
export async function spinLuckyDraw() {
  return request('/api/member/lucky-draw', { method: 'POST', body: {} });
}

/** The signed-in member's prescriptions, newest first. */
export async function fetchMemberPrescriptions() {
  return request('/api/member/prescriptions');
}

/** Sends a prescription (FormData: name, phone, orderRef, notes, files) to the pharmacy's private store. */
export async function sendMemberPrescription(formData) {
  return request('/api/member/prescriptions', { method: 'POST', body: formData });
}
