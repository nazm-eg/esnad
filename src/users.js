/* المستخدمون — شاشة واحدة: قايمة، زرار إضافة، فورم قصير.
   الإضافة وتغيير الدور والتعطيل كلهم بيمروا على دالة `esnad-admin`،
   والصلاحية بتتحقق جوه القاعدة: الستاف بيدير أي شركة، ومدير الشركة بيدير شركته بس. */

import { CONFIG } from './config.js';
import { getSession } from './api.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const date = d => d ? `${p2(new Date(d).getDate())}/${p2(new Date(d).getMonth() + 1)}/${new Date(d).getFullYear()}` : '—';

const ROLE_AR = {
  company_admin: 'مدير شركة',
  technician: 'فني',
  accountant: 'محاسب',
  viewer: 'مشاهدة فقط',
  admin: 'مدير نظام',
  support: 'دعم',
  work_orders_officer: 'مسؤول أوامر الشغل',
};
const ROLE_TONE = {
  company_admin: 'bg-[#e9eef6] text-[#0d3454]',
  technician: 'bg-teal-50 text-teal-700',
  accountant: 'bg-amber-50 text-amber-700',
  viewer: 'bg-slate-100 text-slate-600',
  admin: 'bg-[#e9eef6] text-[#0d3454]',
  support: 'bg-slate-100 text-slate-600',
  work_orders_officer: 'bg-sky-50 text-sky-700',
};
const ERR_AR = {
  staff_only: 'العملية دي للإدارة بس',
  other_company: 'مش مسموح لك تدير مستخدمين شركة تانية',
  forbidden: 'مش مسموح لك بالعملية دي',
  last_company_admin: 'ماينفعش تشيل آخر مدير شركة نشط',
  last_staff_admin: 'ماينفعش تشيل آخر مدير نظام نشط',
  cannot_disable_self: 'ماينفعش تعطّل حسابك انت',
  invalid_role: 'الدور مش من الأدوار المتاحة',
  company_required: 'اختار الشركة',
  invalid_input: 'راجع البيانات',
  user_not_found: 'المستخدم مش موجود',
  auth_create_failed: 'تعذر إنشاء حساب الدخول — يمكن الإيميل مستخدم قبل كده',
  profile_insert_failed: 'اتعمل حساب الدخول بس تعذر ربطه بالشركة',
  scope_check_failed: 'تعذر التحقق من الصلاحية',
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

function showPassword({ password, email, title = 'تمت الإضافة' }) {
  const box = document.createElement('div');
  box.className = 'fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4';
  box.innerHTML = `
    <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
      <div class="flex items-center gap-2.5 mb-3">
        <span class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <i data-lucide="key-round" class="w-4 h-4"></i>
        </span>
        <div>
          <p class="font-extrabold text-slate-900 text-sm">${esc(title)}</p>
          <p class="text-[11px] text-slate-500" dir="ltr">${esc(email)}</p>
        </div>
      </div>
      <div class="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-center">
        <p id="pw" class="font-mono text-base text-slate-900 select-all" dir="ltr">${esc(password)}</p>
      </div>
      <p class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mt-3 leading-relaxed">
        كلمة المرور هتظهر مرة واحدة بس. انسخها وسلّمها لصاحب الحساب.
      </p>
      <div class="flex gap-2 mt-4">
        <button id="copy-pw" class="flex-1 bg-gradient-to-l from-[#0d3454] to-[#1f8a8a] text-white text-xs font-bold rounded-xl py-2.5">نسخ</button>
        <button id="close-pw" class="flex-1 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl py-2.5">تم</button>
      </div>
    </div>`;
  document.body.appendChild(box);
  if (window.lucide) window.lucide.createIcons();
  box.querySelector('#copy-pw').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(password); box.querySelector('#copy-pw').textContent = 'اتنسخت'; }
    catch { box.querySelector('#pw').focus(); }
  });
  box.querySelector('#close-pw').addEventListener('click', () => box.remove());
}

const chip = (text, tone) => `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${tone}">${esc(text)}</span>`;

export async function renderUsers(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <div class="bg-white rounded-2xl h-24 skeleton"></div>
    <div class="bg-white rounded-2xl h-64 skeleton"></div></div>`;

  let data = null, companies = [], error = '';
  try {
    const [d, c] = await Promise.all([
      adminCall({ action: 'list_users' }),
      state.isStaff ? rest('v_companies?select=id,name&order=name').catch(() => []) : Promise.resolve([]),
    ]);
    data = d; companies = c || [];
  } catch (e) {
    error = e.message || 'تعذر التحميل';
  }

  if (error) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل المستخدمين</p>
      <p class="text-sm text-slate-500 mt-1">${esc(error)}</p></div></div>`;
    return;
  }

  const users = data.users || [];
  const scope = data.scope || {};
  const isStaff = scope.scope === 'staff';
  const companyRoles = (data.roles && data.roles.company) || ['company_admin', 'technician', 'accountant', 'viewer'];
  const staffRoles = (data.roles && data.roles.staff) || ['admin', 'support', 'work_orders_officer'];
  const activeCount = users.filter(u => u.active).length;
  const myCompany = state.companyName || '';

  main.innerHTML = `
  <div class="p-4 lg:p-8 space-y-4 max-w-5xl">
    <div class="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-2xl bg-[#e9eef6] text-[#0d3454] flex items-center justify-center">
            <i data-lucide="users" class="w-5 h-5"></i>
          </span>
          <div>
            <h2 class="font-extrabold text-slate-900 text-base">المستخدمون</h2>
            <p class="text-[11px] text-slate-500 mt-0.5">${isStaff ? 'كل الشركات' : esc(myCompany)} · ${users.length} حساب</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          ${chip(`${activeCount} نشط`, 'bg-emerald-50 text-emerald-700')}
          <button id="add-user" class="text-xs font-bold text-white bg-gradient-to-l from-[#0d3454] to-[#1f8a8a] rounded-xl px-3.5 py-2.5 flex items-center gap-1.5">
            <i data-lucide="user-plus" class="w-4 h-4"></i> إضافة مستخدم
          </button>
        </div>
      </div>

      <form id="user-form" class="hidden mt-4 rounded-2xl bg-slate-50/70 border border-slate-100 p-4 space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="block">
            <span class="text-[11px] font-bold text-slate-600">الاسم</span>
            <input name="full_name" required minlength="2" class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" placeholder="اسم المستخدم" />
          </label>
          <label class="block">
            <span class="text-[11px] font-bold text-slate-600">الإيميل</span>
            <input name="email" type="email" required dir="ltr" class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" placeholder="name@company.com" />
          </label>
          ${isStaff ? `<label class="block">
            <span class="text-[11px] font-bold text-slate-600">نوع المستخدم</span>
            <select name="kind" id="kind-select" class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
              <option value="company">شركة متعاقدة</option>
              <option value="staff">هيئة (إدارة إسناد)</option>
            </select>
          </label>` : `<input type="hidden" name="kind" value="company" />`}
          <label class="block">
            <span class="text-[11px] font-bold text-slate-600">الدور</span>
            <select name="role" id="role-select" class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
              ${companyRoles.map(r => `<option value="${r}">${ROLE_AR[r] || r}</option>`).join('')}
            </select>
          </label>
          ${isStaff ? `<label class="block" id="company-wrap">
            <span class="text-[11px] font-bold text-slate-600">الشركة</span>
            <select name="company_id" class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
              ${companies.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
            </select>
          </label>` : `<input type="hidden" name="company_id" value="${esc(scope.company_id || '')}" />`}
        </div>
        <div class="flex gap-2 pt-1">
          <button type="submit" class="flex-1 sm:flex-none text-xs font-bold text-white bg-gradient-to-l from-[#0d3454] to-[#1f8a8a] rounded-xl px-4 py-2.5">حفظ وإضافة</button>
          <button type="button" id="cancel-add" class="flex-1 sm:flex-none text-xs font-bold text-slate-600 border border-slate-200 rounded-xl px-4 py-2.5">إلغاء</button>
        </div>
      </form>
    </div>

    <div class="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      ${users.length === 0 ? `<div class="p-8 text-center text-sm text-slate-500">مفيش مستخدمين لسه</div>` : `
      <div class="hidden lg:block overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-[11px] text-slate-500 bg-slate-50/70">
              <th class="text-right font-bold px-4 py-3">المستخدم</th>
              ${isStaff ? `<th class="text-right font-bold px-4 py-3">الشركة</th>` : ''}
              <th class="text-right font-bold px-4 py-3">الدور</th>
              <th class="text-right font-bold px-4 py-3">الحالة</th>
              <th class="text-right font-bold px-4 py-3">آخر دخول</th>
              <th class="text-right font-bold px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            ${users.map((u, i) => `
              <tr class="${i % 2 ? 'bg-slate-50/40' : ''} border-t border-slate-50">
                <td class="px-4 py-3">
                  <p class="font-bold text-slate-800">${esc(u.full_name)}</p>
                  <p class="text-[11px] text-slate-500" dir="ltr">${esc(u.email)}</p>
                </td>
                ${isStaff ? `<td class="px-4 py-3 text-slate-600">${u.kind === 'staff' ? chip('إدارة إسناد', 'bg-[#e9eef6] text-[#0d3454]') : esc(u.company_name || '—')}</td>` : ''}
                <td class="px-4 py-3">
                  <select data-role="${u.user_id}" data-kind="${u.kind}" class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700">
                    ${(u.kind === 'staff' ? staffRoles : companyRoles).map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_AR[r] || r}</option>`).join('')}
                  </select>
                </td>
                <td class="px-4 py-3">${u.active ? chip('نشط', 'bg-emerald-50 text-emerald-700') : chip('معطّل', 'bg-rose-50 text-rose-600')}</td>
                <td class="px-4 py-3 text-[11px] text-slate-500">${date(u.last_sign_in)}</td>
                <td class="px-4 py-3 text-left">
                  <div class="flex items-center gap-1.5 justify-end">
                    <button data-reset="${u.user_id}" data-kind="${u.kind}" data-email="${esc(u.email)}"
                      class="text-[11px] font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg px-2.5 py-1 flex items-center gap-1 whitespace-nowrap">
                      <i data-lucide="key-round" class="w-3 h-3"></i> كلمة السر
                    </button>
                    <button data-toggle="${u.user_id}" data-kind="${u.kind}" data-active="${u.active ? 1 : 0}"
                      class="text-[11px] font-bold rounded-lg px-2.5 py-1 ${u.active ? 'text-slate-600 border border-slate-200 hover:bg-slate-50' : 'text-emerald-700 bg-emerald-50 border border-emerald-100 hover:bg-emerald-100'}">
                      ${u.active ? 'تعطيل' : 'تفعيل'}
                    </button>
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="lg:hidden divide-y divide-slate-100">
        ${users.map(u => `
          <div class="p-4 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="font-bold text-slate-800 text-sm">${esc(u.full_name)}</p>
                <p class="text-[11px] text-slate-500 truncate" dir="ltr">${esc(u.email)}</p>
              </div>
              ${u.active ? chip('نشط', 'bg-emerald-50 text-emerald-700') : chip('معطّل', 'bg-rose-50 text-rose-600')}
            </div>
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${isStaff ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 max-w-[150px] truncate">${esc(u.kind === 'staff' ? 'إدارة إسناد' : (u.company_name || '—'))}</span>` : ''}
                ${u.kind === 'staff'
                  ? `<select data-role="${u.user_id}" data-kind="staff" class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700">
                       ${staffRoles.map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_AR[r] || r}</option>`).join('')}
                     </select>`
                  : `<select data-role="${u.user_id}" data-kind="company" class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700">
                       ${companyRoles.map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_AR[r] || r}</option>`).join('')}
                     </select>`}
              </div>
              <div class="flex items-center gap-1.5">
                <button data-reset="${u.user_id}" data-kind="${u.kind}" data-email="${esc(u.email)}"
                  class="text-[11px] font-bold text-primary-700 bg-primary-50 rounded-lg px-2.5 py-1">كلمة السر</button>
                <button data-toggle="${u.user_id}" data-kind="${u.kind}" data-active="${u.active ? 1 : 0}"
                  class="text-[11px] font-bold rounded-lg px-2.5 py-1 ${u.active ? 'text-slate-600 border border-slate-200' : 'text-emerald-700 bg-emerald-50 border border-emerald-100'}">
                  ${u.active ? 'تعطيل' : 'تفعيل'}
                </button>
              </div>
            </div>
          </div>`).join('')}
      </div>`}
    </div>
  </div>`;

  if (window.lucide) window.lucide.createIcons();

  const form = main.querySelector('#user-form');
  main.querySelector('#add-user').addEventListener('click', () => {
    form.classList.toggle('hidden');
    if (!form.classList.contains('hidden')) form.querySelector('[name=full_name]').focus();
  });
  main.querySelector('#cancel-add').addEventListener('click', () => form.classList.add('hidden'));

  // نوع المستخدم (شركة/هيئة) بيغيّر قايمة الأدوار ويخفي حقل الشركة
  const kindSel = form.querySelector('#kind-select');
  const roleSel = form.querySelector('#role-select');
  const companyWrap = form.querySelector('#company-wrap');
  if (kindSel && roleSel) {
    const fill = list => { roleSel.innerHTML = list.map(r => `<option value="${r}">${ROLE_AR[r] || r}</option>`).join(''); };
    kindSel.addEventListener('change', () => {
      const staff = kindSel.value === 'staff';
      if (companyWrap) companyWrap.classList.toggle('hidden', staff);
      fill(staff ? staffRoles : companyRoles);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true; btn.textContent = 'بيتم الحفظ…';
    try {
      const res = await adminCall({
        action: 'create_user',
        email: fd.get('email'),
        full_name: fd.get('full_name'),
        role: fd.get('role'),
        kind: fd.get('kind') === 'staff' ? 'staff' : 'company',
        company_id: fd.get('company_id'),
      });
      showPassword({ password: res.password, email: res.email, title: 'اتضاف المستخدم' });
      toast('اتضاف المستخدم وبقى نشط', 'ok');
      renderUsers(main, state, { rest, toast });
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false; btn.textContent = 'حفظ وإضافة';
    }
  });

  main.querySelectorAll('[data-role]').forEach(sel => sel.addEventListener('change', async () => {
    try {
      await adminCall({ action: 'update_role', user_id: sel.dataset.role, role: sel.value, kind: sel.dataset.kind || 'company' });
      toast('اتغيّر الدور', 'ok');
    } catch (err) {
      toast(err.message, 'err');
      renderUsers(main, state, { rest, toast });
    }
  }));

  main.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('تعيين كلمة سر مؤقتة للحساب ده؟ كلمة السر القديمة هتبطل.')) return;
    b.disabled = true;
    try {
      const res = await adminCall({ action: 'reset_password', user_id: b.dataset.reset, kind: b.dataset.kind || 'company' });
      showPassword({ password: res.password, email: b.dataset.email || '', title: 'كلمة سر مؤقتة' });
    } catch (err) { toast(err.message, 'err'); }
    b.disabled = false;
  }));

  main.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
    const next = b.dataset.active !== '1';
    if (!next && !confirm('تعطيل الحساب ده؟ مش هيقدر يدخل بعد كده.')) return;
    try {
      await adminCall({ action: 'set_user_active', user_id: b.dataset.toggle, kind: b.dataset.kind, active: next });
      toast(next ? 'اتفعّل الحساب' : 'اتعطّل الحساب', 'ok');
      renderUsers(main, state, { rest, toast });
    } catch (err) { toast(err.message, 'err'); }
  }));
}
