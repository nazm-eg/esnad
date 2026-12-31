/* الإدارة — شركات ومستخدمون. كل عملية بتمر على دالة محمية في القاعدة
   بتتحقق إن اللي بينادي «إدارة إسناد» جوه القاعدة نفسها، مش في الواجهة. */

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const date = d => d ? new Date(d).toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export async function renderAdmin(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <div class="bg-white rounded-2xl h-24 skeleton"></div>
    <div class="bg-white rounded-2xl h-64 skeleton"></div></div>`;

  let companies = [], users = [], error = '';
  try {
    const [c, u] = await Promise.all([
      rest('v_companies?select=id,name,code,active&order=name'),
      rest('rpc/esnad_admin_users', { method: 'POST', body: {} }),
    ]);
    companies = c || []; users = u || [];
  } catch (e) { error = e.message || 'تعذر التحميل'; }

  if (error) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل بيانات الإدارة</p>
      <p class="text-sm text-slate-500 mt-1">${esc(error)}</p></div></div>`;
    return;
  }

  const byCompany = {};
  users.forEach(u => { if (u.company_id) byCompany[u.company_id] = (byCompany[u.company_id] || 0) + 1; });

  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">

    <div class="rounded-2xl bg-white border border-slate-200/80 p-4 lg:p-5">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div>
          <h4 class="font-extrabold text-slate-900 text-sm">الشركات المتعاقدة</h4>
          <p class="text-[11px] text-slate-500 mt-0.5">${fmt(companies.length)} شركة. التعطيل بيوقف دخول مستخدميها وبيسيب التاريخ زي ما هو.</p>
        </div>
        <button id="add-company" class="text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-3 py-2 shadow-sm flex items-center gap-1.5">
          <i data-lucide="plus" class="w-4 h-4"></i> شركة جديدة
        </button>
      </div>

      <form id="company-form" class="hidden mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200/70 grid sm:grid-cols-[1fr_160px_auto] gap-2 items-end">
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">اسم الشركة</label>
          <input name="name" required class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30">
        </div>
        <div>
          <label class="block text-[11px] font-bold text-slate-600 mb-1">الكود (حروف إنجليزي)</label>
          <input name="code" required dir="ltr" pattern="[A-Za-z0-9_-]{2,20}" class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-left focus:outline-none focus:ring-2 focus:ring-primary-500/30">
        </div>
        <button type="submit" class="rounded-lg bg-slate-900 text-white text-xs font-bold px-4 py-2.5">حفظ</button>
      </form>

      <div class="overflow-x-auto"><table class="w-full text-xs">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">الشركة</th>
          <th class="text-right font-bold py-2 pe-2">الكود</th>
          <th class="text-right font-bold py-2 pe-2">مستخدمون</th>
          <th class="text-right font-bold py-2 pe-2">الحالة</th>
          <th class="text-right font-bold py-2">إجراء</th>
        </tr></thead>
        <tbody>
        ${companies.length ? companies.map(c => `<tr class="border-b border-slate-50 last:border-0">
          <td class="py-2.5 pe-2 font-bold text-slate-800">${esc(c.name)}</td>
          <td class="py-2.5 pe-2 font-mono text-[11px] text-slate-600">${esc(c.code)}</td>
          <td class="py-2.5 pe-2 text-slate-600">${fmt(byCompany[c.id] || 0)}</td>
          <td class="py-2.5 pe-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${c.active ? 'نشطة' : 'موقوفة'}</span></td>
          <td class="py-2.5"><button data-company="${c.id}" data-active="${c.active ? '0' : '1'}"
            class="text-[11px] font-bold ${c.active ? 'text-rose-600' : 'text-emerald-600'}">${c.active ? 'تعطيل' : 'تفعيل'}</button></td>
        </tr>`).join('') : '<tr><td colspan="5" class="py-6 text-center text-slate-400">مفيش شركات</td></tr>'}
        </tbody></table></div>
    </div>

    <div class="rounded-2xl bg-white border border-slate-200/80 p-4 lg:p-5">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div>
          <h4 class="font-extrabold text-slate-900 text-sm">المستخدمون</h4>
          <p class="text-[11px] text-slate-500 mt-0.5">${fmt(users.length)} حساب. التعطيل بيقفل الدخول فورًا.</p>
        </div>
      </div>
      <div class="overflow-x-auto"><table class="w-full text-xs">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">البريد</th>
          <th class="text-right font-bold py-2 pe-2">الاسم</th>
          <th class="text-right font-bold py-2 pe-2">النوع</th>
          <th class="text-right font-bold py-2 pe-2">الشركة</th>
          <th class="text-right font-bold py-2 pe-2">آخر دخول</th>
          <th class="text-right font-bold py-2 pe-2">الحالة</th>
          <th class="text-right font-bold py-2">إجراء</th>
        </tr></thead>
        <tbody>
        ${users.length ? users.map(u => `<tr class="border-b border-slate-50 last:border-0">
          <td class="py-2.5 pe-2 text-slate-700" dir="ltr">${esc(u.email)}</td>
          <td class="py-2.5 pe-2 font-bold text-slate-800">${esc(u.full_name || '—')}</td>
          <td class="py-2.5 pe-2 text-slate-600">${u.kind === 'staff' ? 'إدارة إسناد' : 'شركة'}</td>
          <td class="py-2.5 pe-2 text-slate-600">${esc(u.company_name || '—')}</td>
          <td class="py-2.5 pe-2 text-slate-500 whitespace-nowrap">${date(u.last_sign_in)}</td>
          <td class="py-2.5 pe-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${u.active ? 'نشط' : 'موقوف'}</span></td>
          <td class="py-2.5"><button data-user="${u.user_id}" data-kind="${u.kind}" data-active="${u.active ? '0' : '1'}"
            class="text-[11px] font-bold ${u.active ? 'text-rose-600' : 'text-emerald-600'}">${u.active ? 'تعطيل' : 'تفعيل'}</button></td>
        </tr>`).join('') : '<tr><td colspan="7" class="py-6 text-center text-slate-400">مفيش مستخدمين</td></tr>'}
        </tbody></table></div>
    </div>

    <div class="rounded-2xl bg-amber-50 border border-amber-200/70 p-4">
      <p class="text-xs font-bold text-amber-800">إنشاء حساب جديد وإعادة تعيين كلمة المرور</p>
      <p class="text-[11px] text-amber-700 mt-1 leading-relaxed">
        العمليتين دول لازم يعدّوا على خدمة المصادقة بمفتاح الخدمة على السيرفر، ومش ينفعوا من الصفحة.
        الدالة جاهزة ومرفوعة بس مش بتقوم (خطأ تشغيل عند سوبابيز)، فمفيش زرار بيدّي وهم إنه شغال.
        لحد ما تتصلح: الحسابات وكلمات المرور بتتعمل من لوحة سوبابيز.
      </p>
    </div>
  </div>`;

  if (window.lucide) window.lucide.createIcons();

  const form = main.querySelector('#company-form');
  main.querySelector('#add-company').addEventListener('click', () => form.classList.toggle('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim();
    const code = e.target.code.value.trim();
    try {
      await rest('rpc/esnad_create_company', { method: 'POST', body: { p_name: name, p_code: code } });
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
