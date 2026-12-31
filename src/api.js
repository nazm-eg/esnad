import { CONFIG } from './config.js';

const SESSION_KEY = 'esnad.session';
const REMEMBER_KEY = 'esnad.remember';

// «تذكرني» بيحدد مكان تخزين الجلسة: localStorage (يفضل بعد قفل المتصفح)
// أو sessionStorage (يروح مع الجلسة). الاختيار نفسه بيتخزن في localStorage.
export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return JSON.parse(raw || 'null');
  } catch { return null; }
}
export function setSession(s, { remember } = {}) {
  const keep = remember !== undefined ? remember : localStorage.getItem(REMEMBER_KEY) === '1';
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  if (s) {
    localStorage.setItem(REMEMBER_KEY, keep ? '1' : '0');
    (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(s));
  }
}
export function rememberMe() { return localStorage.getItem(REMEMBER_KEY) === '1'; }
export function isLoggedIn() { return !!getSession()?.access_token; }

export async function login(email, password, { remember = true } = {}) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: CONFIG.ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body.error_description || body.msg || body.message || 'تعذر الدخول';
    throw new Error(msg === 'Invalid login credentials' ? 'البريد أو كلمة المرور غلط' : msg);
  }
  setSession(body, { remember });
  return body;
}

export function logout() { setSession(null); }

export async function rest(path, { method = 'GET', body, headers = {} } = {}) {
  const s = getSession();
  const token = s?.access_token || CONFIG.ANON_KEY;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: CONFIG.ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Accept-Profile': CONFIG.SCHEMA,
      'Content-Profile': CONFIG.SCHEMA,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) { setSession(null); throw new Error('انتهت الجلسة، سجّل الدخول من جديد'); }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.message || `خطأ ${res.status}`);
  return data;
}
