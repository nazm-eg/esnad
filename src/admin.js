/* الإدارة — شركات ومستخدمون وآخر العمليات.
   كل عملية بتمر على دالة محمية في القاعدة بتتحقق إن اللي بينادي «إدارة إسناد»
   جوه القاعدة نفسها، مش في الواجهة. مفيش أي سر في الصفحة. */

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const date = d => d ? new Date(d).toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
const time = d => d ? new Date(d).toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

const ACTION_AR = {
  'company.created': 'إضافة شركة',
  'company.active_changed': 'تغيير حالة شركة',
  'user.active_changed': 'تغيير حالة مستخدم',
  'billing.credit_issued': 'إشعار دائن',
};

const cardHead = (icon, tone, title, chip) => `
  <div class="flex items-center justify-between gap-3 mb-4">
    <div class="flex items-center gap-2.5">
      <span class="w-8 h-8 rounded-xl ${tone} flex items-center justify-center">
        <i data-lucide="${icon}" class="w-4 h-4"></i>
      </span>
      <h4 class="font-extrabold text-slate-900 text-sm">${title}</h4>
    </div>
    <span class="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">${chip}</span>
  </div>`;

const actionBtn = (active, attrs) => active
  ? `<button ${attrs} class="text-[11px] font-bold text-slate-600 border border-slate-200 rounded-lg px-2.5 py-1 hover:bg-slate-50">تعطيل</button>`
  : `<button ${attrs} class="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-1 hover:bg-emerald-100">تفعيل</button>`;

async function adminCall(payload) {
  const { CONFIG } = await import('./config.js');
  const { getSession } = await import('./api.js');
  const token = getSession()?.access_token;
  const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/esnad-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CONFIG.ANON_KEY, Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `خطأ ${res.status}`);
  return body;
}

function showPassword(main, { password, email }) {
  const box = document.createElement('div');
  box.className = 'fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4';
  box.innerHTML = `
    <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
      <div class="flex items-center gap-2.5 mb-3">
        <span class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <i data-lucide="key-round" class="w-4 h-4"></i>
        </span>
        <div>
          <p class="font-extrabold text-slate-900 text-sm">كلمة المرور</p>
          <p class="text-[11px] text-slate-500" dir="ltr">${email}</p>
        </div>
      </div>
      <div class="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-center">
        <p id="pw" class="font-mono text-base text-slate-900 select-all" dir="ltr">${password}</p>
      </div>
      <p class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mt-3 leading-relaxed">
        هتظهر مرة واحدة بس. انسخها وسلّمها لصاحب الحساب، ومش هتقدر تشوفها تاني.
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

export async function renderAdmin(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <div class="bg-white rounded-2xl h-24 skeleton"></div>
    <div class="bg-white rounded-2xl h-64 skeleton"></div></div>`;

  let companies = [], users = [], audit = [], error = '';
  try {
    const [c, u, a] = await Promise.all([
      rest('v_companies?select=id,name,code,active&order=name'),
      rest('rpc/esnad_admin_users', { method: 'POST', body: {} }),
      rest('rpc/esnad_audit_recent', { method: 'POST', body: { p_limit: 6 } }).catch(() => []),
    ]);
    companies = c || []; users = u || []; audit = a || [];
  } catch (e) { error = e.message || 'تعذر التحميل'; }

  if (error) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل بيانات الإدارة</p>
      <p class="text-sm text-slate-500 mt-1">${esc(error)}</p></div></div>`;
    return;
  }

  const byCompany = {};
  users.forEach(u => { if (u.company_id) byCompany[u.company_id] = (byCompany[u.company_id] || 0) + 1; });
  const activeUsers = users.filter(u => u.active).length;

  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">

    <!-- الشركات -->
    <div class="rounded-2xl bg-white/90 border border-slate-200/50 shadow-[0_10px_30px_-24px_rgba(13,52,84,.5)] p-5">
      ${cardHead('building-2', 'bg-[#e7f5f5] text-[#14777a]', 'الشركات المتعاقدة', `${fmt(companies.length)} شركة`)}
      <div class="flex items-center justify-between mb-3">
        <p class="text-[11px] text-slate-400">التعطيل بيوقف دخول مستخدميها ويسيب التاريخ زي ما هو.</p>
        <button id="add-company" class="text-[11px] font-bold text-white bg-gradient-to-l from-[#0d3454] to-[#1f8a8a] rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-1.5">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> شركة جديدة
        </button>
      </div>

      <form id="company-form" class="hidden mb-4 p-3 rounded-xl bg-slate-50/80 border border-slate-200/60 grid sm:grid-cols-[1fr_150px_auto] gap-2 items-end">
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">اسم الشركة</label>
          <input name="name" required class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/30">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">الكود</label>
          <input name="code" required dir="ltr" pattern="[A-Za-z0-9_-]{2,20}" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/30">
        </div>
        <button type="submit" class="rounded-lg bg-slate-900 text-white text-xs font-bold px-4 py-2.5">حفظ</button>
      </form>

      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-400 border-b border-slate-100">
          <th class="text-right font-bold py-2.5 pe-3">الشركة</th>
          <th class="text-right font-bold py-2.5 pe-3">الكود</th>
          <th class="text-right font-bold py-2.5 pe-3">مستخدمون</th>
          <th class="text-right font-bold py-2.5 pe-3">الحالة</th>
          <th class="text-right font-bold py-2.5">إجراء</th>
        </tr></thead>
        <tbody>
        ${companies.length ? companies.map((c, i) => `<tr class="${i % 2 ? 'bg-slate-50/40' : ''}">
          <td class="py-3 pe-3 font-extrabold text-slate-800">${esc(c.name)}</td>
          <td class="py-3 pe-3 font-mono text-[11px] text-slate-400">${esc(c.code)}</td>
          <td class="py-3 pe-3 text-slate-500">${fmt(byCompany[c.id] || 0)}</td>
          <td class="py-3 pe-3"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${c.active ? 'نشطة' : 'موقوفة'}</span></td>
          <td class="py-3">${actionBtn(c.active, `data-company="${c.id}" data-active="${c.active ? '0' : '1'}"`)}</td>
        </tr>`).join('') : '<tr><td colspan="5" class="py-8 text-center text-slate-400">مفيش شركات</td></tr>'}
        </tbody></table></div>
    </div>

    <!-- المستخدمون -->
    <div class="rounded-2xl bg-white/90 border border-slate-200/50 shadow-[0_10px_30px_-24px_rgba(13,52,84,.5)] p-5">
      ${cardHead('users', 'bg-[#e9eef6] text-[#0d3454]', 'المستخدمون', `${fmt(activeUsers)} نشط من ${fmt(users.length)}`)}

      <div class="flex justify-end mb-3">
        <button id="add-user" class="text-[11px] font-bold text-white bg-gradient-to-l from-[#0d3454] to-[#1f8a8a] rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-1.5">
          <i data-lucide="user-plus" class="w-3.5 h-3.5"></i> مستخدم جديد
        </button>
      </div>

      <form id="user-form" class="hidden mb-4 p-3 rounded-xl bg-slate-50/80 border border-slate-200/60 grid sm:grid-cols-[1fr_1fr_170px_150px_auto] gap-2 items-end">
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">البريد الإلكتروني</label>
          <input name="email" type="email" required dir="ltr" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/30">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">الاسم</label>
          <input name="full_name" required class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/30">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">النوع</label>
          <select name="kind" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/30">
            <option value="company">حساب شركة</option>
            <option value="staff">إدارة إسناد</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">الشركة</label>
          <select name="company_id" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/30">
            ${companies.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="rounded-lg bg-slate-900 text-white text-xs font-bold px-4 py-2.5">إنشاء</button>
      </form>

      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-400 border-b border-slate-100">
          <th class="text-right font-bold py-2.5 pe-3">المستخدم</th>
          <th class="text-right font-bold py-2.5 pe-3">النوع</th>
          <th class="text-right font-bold py-2.5 pe-3">الشركة</th>
          <th class="text-right font-bold py-2.5 pe-3">آخر دخول</th>
          <th class="text-right font-bold py-2.5 pe-3">الحالة</th>
          <th class="text-right font-bold py-2.5">إجراء</th>
        </tr></thead>
        <tbody>
        ${users.length ? users.map((u, i) => `<tr class="${i % 2 ? 'bg-slate-50/40' : ''}">
          <td class="py-3 pe-3">
            <p class="font-extrabold text-slate-800">${esc(u.full_name || '—')}</p>
            <p class="text-[11px] text-slate-400" dir="ltr">${esc(u.email)}</p>
          </td>
          <td class="py-3 pe-3 text-slate-500">${u.kind === 'staff' ? 'إدارة إسناد' : 'شركة'}</td>
          <td class="py-3 pe-3 text-slate-500">${esc(u.company_name || '—')}</td>
          <td class="py-3 pe-3 text-slate-400 whitespace-nowrap">${date(u.last_sign_in)}</td>
          <td class="py-3 pe-3"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${u.active ? 'نشط' : 'موقوف'}</span></td>
          <td class="py-3">
            <div class="flex items-center gap-1.5">
              ${actionBtn(u.active, `data-user="${u.user_id}" data-kind="${u.kind}" data-active="${u.active ? '0' : '1'}"`)}
              <button data-reset="${u.user_id}" data-email="${esc(u.email)}"
                class="text-[11px] font-bold text-slate-600 border border-slate-200 rounded-lg px-2.5 py-1 hover:bg-slate-50">كلمة مرور</button>
            </div>
          </td>
        </tr>`).join('') : '<tr><td colspan="6" class="py-8 text-center text-slate-400">مفيش مستخدمين</td></tr>'}
        </tbody></table></div>
    </div>

    <!-- آخر العمليات + شريط التنبيه -->
    <div class="grid lg:grid-cols-3 gap-4 min-w-0">
      <div class="lg:col-span-2 rounded-2xl bg-white/90 border border-slate-200/50 shadow-[0_10px_30px_-24px_rgba(13,52,84,.5)] p-5">
        ${cardHead('history', 'bg-[#f0f2f7] text-slate-600', 'آخر العمليات', `${fmt(audit.length)} عملية`)}
        <div class="space-y-1">
          ${audit.length ? audit.map((a, i) => `<div class="flex items-center justify-between gap-3 py-2 ${i ? 'border-t border-slate-50' : ''}">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-1.5 h-1.5 rounded-full bg-[#1f8a8a]/60 shrink-0"></span>
              <span class="text-[11px] font-bold text-slate-700">${esc(ACTION_AR[a.action] || a.action)}</span>
              ${a.company_name ? `<span class="text-[11px] text-slate-400 truncate">${esc(a.company_name)}</span>` : ''}
            </div>
            <span class="text-[10px] text-slate-400 whitespace-nowrap">${time(a.at)}</span>
          </div>`).join('') : '<p class="text-[11px] text-slate-400 py-4 text-center">مفيش عمليات مسجلة بعد</p>'}
        </div>
      </div>

      <div class="rounded-2xl bg-white/90 border border-slate-200/50 shadow-[0_10px_30px_-24px_rgba(13,52,84,.5)] p-4 flex items-start gap-2.5">
        <span class="w-8 h-8 rounded-xl bg-[#e7f5f5] text-[#14777a] flex items-center justify-center shrink-0">
          <i data-lucide="shield-check" class="w-4 h-4"></i>
        </span>
        <div>
          <p class="text-[11px] font-extrabold text-slate-800">كلمات المرور</p>
          <p class="text-[11px] text-slate-500 mt-1 leading-relaxed">
            بتتولد على السيرفر وتظهر مرة واحدة للمسؤول اللي أنشأها، ومش بتتخزن في أي مكان نقدر نقراه.
          </p>
        </div>
      </div>
    </div>
  </div>`;

  if (window.lucide) window.lucide.createIcons();

  const form = main.querySelector('#company-form');
  main.querySelector('#add-company').addEventListener('click', () => form.classList.toggle('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await rest('rpc/esnad_create_company', {
        method: 'POST',
        body: { p_name: e.target.name.value.trim(), p_code: e.target.code.value.trim() },
      });
      toast('الشركة اتضافت', 'ok');
      renderAdmin(main, state, { rest, toast });
    } catch (err) { toast(err.message, 'err'); }
  });

  main.querySelectorAll('[data-company]').forEach(b => b.addEventListener('click', async () => {
    try {
      await rest('rpc/esnad_set_company_active', {
        method: 'POST',
        body: { p_company_id: b.dataset.company, p_active: b.dataset.active === '1' },
      });
      toast('تم التحديث', 'ok');
      renderAdmin(main, state, { rest, toast });
    } catch (err) { toast(err.message, 'err'); }
  }));

  const userForm = main.querySelector('#user-form');
  main.querySelector('#add-user').addEventListener('click', () => userForm.classList.toggle('hidden'));

  userForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const kind = fd.get('kind');
    try {
      const res = await adminCall({
        action: 'create_user',
        email: fd.get('email'), full_name: fd.get('full_name'), kind,
        company_id: kind === 'company' ? fd.get('company_id') : null,
      });
      showPassword(main, { password: res.password, email: res.email || fd.get('email') });
      renderAdmin(main, state, { rest, toast });
    } catch (err) { toast(err.message, 'err'); }
  });

  main.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('تعيين كلمة مرور جديدة للحساب ده؟')) return;
    try {
      const res = await adminCall({ action: 'reset_password', user_id: b.dataset.reset });
      showPassword(main, { password: res.password, email: b.dataset.email });
    } catch (err) { toast(err.message, 'err'); }
  }));

  main.querySelectorAll('[data-user]').forEach(b => b.addEventListener('click', async () => {
    try {
      await rest('rpc/esnad_set_user_active', {
        method: 'POST',
        body: { p_user_id: b.dataset.user, p_kind: b.dataset.kind, p_active: b.dataset.active === '1' },
      });
      toast('تم التحديث', 'ok');
      renderAdmin(main, state, { rest, toast });
    } catch (err) { toast(err.message, 'err'); }
  }));
}
