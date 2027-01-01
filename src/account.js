/* حسابي — بيانات المستخدم وتغيير كلمة السر بنفسه.
   التحقق من كلمة السر الحالية بيحصل على السيرفر جوه دالة esnad-admin،
   والتغيير بيتسجل في سجل التدقيق من غير أي كلمة سر. */

import { CONFIG } from './config.js';
import { getSession, login, rememberMe } from './api.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ROLE_AR = {
  company_admin: 'مدير شركة',
  technician: 'فني',
  accountant: 'محاسب',
  viewer: 'مشاهدة فقط',
  admin: 'مدير نظام',
  support: 'دعم',
  work_orders_officer: 'مسؤول أوامر الشغل',
};

const ERR_AR = {
  wrong_password: 'كلمة السر الحالية غلط',
  weak_password: 'كلمة السر الجديدة قصيرة — لازم 12 حرف على الأقل',
  same_password: 'كلمة السر الجديدة لازم تختلف عن الحالية',
  invalid_input: 'راجع البيانات',
  update_failed: 'تعذر تحديث كلمة السر، جرّب تاني',
  user_not_found: 'الحساب مش موجود',
};

async function adminCall(payload) {
  const token = getSession()?.access_token;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/esnad-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CONFIG.ANON_KEY, Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(ERR_AR[body.error] || body.error || `خطأ ${res.status}`);
  return body;
}

const infoField = (label, value, { ltr = false, mono = false } = {}) => `
  <div class="rounded-xl bg-slate-50/70 border border-slate-200/70 px-3.5 py-2.5">
    <p class="text-[10.5px] font-bold text-slate-500">${label}</p>
    <p class="mt-0.5 text-[12.5px] font-extrabold text-slate-800 leading-snug break-words ${mono ? 'font-mono' : ''}" ${ltr ? 'dir="ltr"' : ''}>${esc(value || '—')}</p>
  </div>`;

export async function renderAccount(main, state, { toast }) {
  const s = getSession();
  const email = s?.user?.email || state.email || '';
  const staffRole = state.staffRole || null;
  const role = staffRole || (state.userScope && state.userScope.role) || '';
  const scopeLine = staffRole ? 'إدارة إسناد' : (state.companyName || '—');

  main.innerHTML = `
  <div class="p-4 lg:p-8 space-y-4 max-w-3xl">
    <div class="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
      <div class="flex items-center gap-3">
        <span class="w-11 h-11 rounded-2xl bg-[#e9eef6] text-[#0d3454] flex items-center justify-center">
          <i data-lucide="circle-user-round" class="w-5 h-5"></i>
        </span>
        <div class="min-w-0">
          <h2 class="font-extrabold text-slate-900 text-base">حسابي</h2>
          <p class="text-[11px] text-slate-500 mt-0.5">بياناتك وكلمة السر بتاعتك</p>
        </div>
      </div>
      <div class="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        ${infoField('الإيميل', email, { ltr: true, mono: true })}
        ${infoField('الدور', ROLE_AR[role] || role || '—')}
        ${infoField(staffRole ? 'النطاق' : 'الشركة', scopeLine)}
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
      <div class="flex items-center gap-2.5 mb-4">
        <span class="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
          <i data-lucide="key-round" class="w-4 h-4"></i>
        </span>
        <div>
          <p class="font-extrabold text-slate-900 text-sm">تغيير كلمة السر</p>
          <p class="text-[11px] text-slate-500">لازم تدخل كلمة السر الحالية الأول</p>
        </div>
      </div>

      <form id="pw-form" class="space-y-3" autocomplete="off">
        <label class="block">
          <span class="block text-[11px] font-bold text-slate-600 mb-1">كلمة السر الحالية</span>
          <input name="current" type="password" required autocomplete="current-password" dir="ltr"
            class="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-left font-mono focus:outline-none focus:ring-2 focus:ring-primary-600/25" />
        </label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="block">
            <span class="block text-[11px] font-bold text-slate-600 mb-1">كلمة السر الجديدة</span>
            <input name="next" type="password" required minlength="12" autocomplete="new-password" dir="ltr"
              class="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-left font-mono focus:outline-none focus:ring-2 focus:ring-primary-600/25" />
          </label>
          <label class="block">
            <span class="block text-[11px] font-bold text-slate-600 mb-1">تأكيد كلمة السر الجديدة</span>
            <input name="confirm" type="password" required minlength="12" autocomplete="new-password" dir="ltr"
              class="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-left font-mono focus:outline-none focus:ring-2 focus:ring-primary-600/25" />
          </label>
        </div>
        <p class="text-[10.5px] text-slate-500 leading-relaxed">12 حرف على الأقل، ويستحسن يكون فيها حروف كبيرة وصغيرة وأرقام ورموز.</p>
        <div class="flex items-center gap-3 flex-wrap pt-1">
          <button type="submit" id="pw-save"
            class="text-xs font-bold text-white bg-gradient-to-l from-[#0d3454] to-[#1f8a8a] rounded-xl px-4 py-2.5">حفظ كلمة السر</button>
          <span id="pw-msg" class="text-[11px] font-bold"></span>
        </div>
      </form>
    </div>
  </div>`;

  if (window.lucide) window.lucide.createIcons();

  const form = main.querySelector('#pw-form');
  const msg = main.querySelector('#pw-msg');
  const btn = main.querySelector('#pw-save');
  const say = (text, ok) => { msg.textContent = text; msg.className = `text-[11px] font-bold ${ok ? 'text-emerald-600' : 'text-rose-600'}`; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const current = String(fd.get('current') || '');
    const next = String(fd.get('next') || '');
    const confirmPw = String(fd.get('confirm') || '');
    say('', true);

    if (next.length < 12) return say('كلمة السر الجديدة قصيرة — لازم 12 حرف على الأقل', false);
    if (next !== confirmPw) return say('التأكيد مش مطابق لكلمة السر الجديدة', false);
    if (next === current) return say('كلمة السر الجديدة لازم تختلف عن الحالية', false);

    btn.disabled = true; btn.textContent = 'بيتم الحفظ…';
    try {
      await adminCall({ action: 'change_password', current_password: current, new_password: next });
      // نجدد الجلسة بكلمة السر الجديدة عشان تفضل شغالة
      try { await login(email, next, { remember: rememberMe() }); } catch {}
      form.reset();
      say('تم تغيير كلمة السر', true);
      if (toast) toast('اتغيرت كلمة السر', 'ok');
    } catch (err) {
      say(err.message || 'تعذر تحديث كلمة السر', false);
    }
    btn.disabled = false; btn.textContent = 'حفظ كلمة السر';
  });
}
