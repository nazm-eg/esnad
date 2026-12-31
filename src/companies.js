/* الشركات — قايمة الشركات + صفحة الشركة (بياناتها وعقودها ومستخدموها). */

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const dstr = x => `${p2(x.getDate())}/${p2(x.getMonth() + 1)}/${x.getFullYear()}`;
const tstr = x => `${p2(x.getHours())}:${p2(x.getMinutes())}`;
const date = d => d ? dstr(new Date(d)) : '—';
const KIND = { printer_service: 'صيانة تصوير وطابعات', copier_rental: 'تأجير ماكينات تصوير', it_network: 'كمبيوتر وشبكات' };
const PM = { per_visit: 'على كل مرور', flat_monthly: 'مبلغ ثابت شهري', included_then_extra: 'مشمول ثم زيادة' };

function loading(main) {
  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4"><div class="bg-white rounded-2xl h-24 skeleton"></div><div class="bg-white rounded-2xl h-64 skeleton"></div></div>`;
}
function errorBox(main, msg) {
  main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
    <p class="font-bold text-rose-600">تعذر تحميل البيانات</p><p class="text-sm text-slate-500 mt-1">${esc(msg)}</p></div></div>`;
}
const field = (label, name, { type = 'text', required = false, ltr = false, placeholder = '', value = '' } = {}) => `
  <label class="block">
    <span class="block text-[11px] font-bold text-slate-600 mb-1">${label}${required ? ' <span class="text-rose-500">*</span>' : ''}</span>
    <input name="${name}" type="${type}" ${required ? 'required' : ''} ${ltr ? 'dir="ltr" class="text-left font-mono"' : ''}
      placeholder="${placeholder}" value="${esc(value)}"
      class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600/25">
  </label>`;

function modal(title, bodyHtml) {
  const box = document.createElement('div');
  box.className = 'fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:p-6';
  box.innerHTML = `<div class="w-full max-w-3xl bg-white rounded-2xl shadow-2xl my-4">
    <div class="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
      <h3 class="font-black text-slate-900 text-sm">${title}</h3>
      <button type="button" data-close class="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center">
        <i data-lucide="x" class="w-4 h-4"></i></button>
    </div>
    <div class="p-5">${bodyHtml}</div>
  </div>`;
  document.body.appendChild(box);
  box.querySelector('[data-close]').addEventListener('click', () => box.remove());
  box.addEventListener('click', (e) => { if (e.target === box) box.remove(); });
  if (window.lucide) window.lucide.createIcons();
  return box;
}

/* ------------------------------ قايمة الشركات ------------------------------ */
export async function renderCompanies(main, state, { rest, toast }) {
  loading(main);
  let companies = [], users = [], contracts = [];
  try {
    [companies, users, contracts] = await Promise.all([
      rest('v_companies?select=id,code,name,legal_name,kind,phone,contact_name,email,address,commercial_register,tax_id,active&order=name'),
      rest('v_company_users?select=id,company_id,active'),
      rest('v_contracts?select=id,company_id,code,title,starts_on,ends_on,active'),
    ]);
  } catch (e) { return errorBox(main, e.message); }

  const usersBy = {}, contractsBy = {};
  users.forEach(u => { if (u.company_id) (usersBy[u.company_id] = usersBy[u.company_id] || []).push(u); });
  contracts.forEach(c => { (contractsBy[c.company_id] = contractsBy[c.company_id] || []).push(c); });
  const today = new Date();
  const contractState = (c) => {
    if (!c.active) return ['متوقف', 'bg-slate-100 text-slate-500'];
    if (c.ends_on && new Date(c.ends_on) < today) return ['منتهي', 'bg-rose-50 text-rose-600'];
    return ['سارٍ', 'bg-emerald-50 text-emerald-700'];
  };

  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${[
        ['الشركات المتعاقدة', fmt(companies.length), 'building-2'],
        ['شركات نشطة', fmt(companies.filter(c => c.active).length), 'badge-check'],
        ['عقود سارية', fmt(contracts.filter(c => c.active && (!c.ends_on || new Date(c.ends_on) >= today)).length), 'file-signature'],
        ['مستخدمون', fmt(users.length), 'users'],
      ].map(([l, v, ic]) => `<div class="kpi-card rounded-2xl p-4 flex items-center justify-between gap-2">
        <div><p class="text-[11px] font-bold text-slate-500">${l}</p><p class="text-2xl font-black text-slate-900 mt-1">${v}</p></div>
        <div class="w-10 h-10 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center"><i data-lucide="${ic}" class="w-5 h-5"></i></div>
      </div>`).join('')}
    </div>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
      <div class="flex items-start justify-between gap-3 mb-3">
        <div>
          <h4 class="font-extrabold text-slate-900 text-sm">الشركات المتعاقدة</h4>
          <p class="text-[11px] text-slate-500 mt-0.5">بيانات الشركة وعقودها في مكان واحد</p>
        </div>
        ${state.isStaffAdmin ? `<button id="add-company" class="shrink-0 text-[11px] font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-3.5 py-2 shadow-sm flex items-center gap-1.5">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> إضافة شركة</button>` : ''}
      </div>
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-400 border-b border-slate-100">
          <th class="text-right font-bold py-2.5 pe-3">الشركة</th>
          <th class="text-right font-bold py-2.5 pe-3">الكود</th>
          <th class="text-right font-bold py-2.5 pe-3">النوع</th>
          <th class="text-right font-bold py-2.5 pe-3">مستخدمون</th>
          <th class="text-right font-bold py-2.5 pe-3">العقد</th>
          <th class="text-right font-bold py-2.5 pe-3">الحالة</th>
          <th class="text-right font-bold py-2.5"></th>
        </tr></thead>
        <tbody>
        ${companies.length ? companies.map((c, i) => {
          const cs = contractsBy[c.id] || [];
          const main0 = cs[0];
          const st = main0 ? contractState(main0) : ['مفيش عقد', 'bg-amber-50 text-amber-700'];
          return `<tr class="${i % 2 ? 'bg-slate-50/40' : ''}">
            <td class="py-3 pe-3">
              <p class="font-extrabold text-slate-800">${esc(c.name)}</p>
              ${c.contact_name ? `<p class="text-[10.5px] text-slate-400 mt-0.5">${esc(c.contact_name)}${c.phone ? ' • ' + esc(c.phone) : ''}</p>` : ''}
            </td>
            <td class="py-3 pe-3 font-mono text-[11px] text-slate-500">${esc(c.code)}</td>
            <td class="py-3 pe-3 text-slate-600">${KIND[c.kind] || esc(c.kind || '—')}</td>
            <td class="py-3 pe-3 text-slate-500">${fmt((usersBy[c.id] || []).length)}</td>
            <td class="py-3 pe-3 text-slate-600">${main0 ? `<span class="font-mono text-[11px]">${esc(main0.code)}</span><span class="text-[10px] text-slate-400 block">${date(main0.starts_on)} ← ${main0.ends_on ? date(main0.ends_on) : 'مفتوح'}</span>` : '—'}</td>
            <td class="py-3 pe-3"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st[1]}">${st[0]}</span></td>
            <td class="py-3"><a href="#/company/${c.id}" class="inline-flex items-center gap-1 text-[11px] font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg px-2.5 py-1">
              <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i> الملف</a></td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="py-8 text-center text-slate-400">مفيش شركات لسه</td></tr>'}
        </tbody></table></div>
    </div>
  </div>`;

  main.querySelector('#add-company')?.addEventListener('click', () => {
    const box = modal('إضافة شركة جديدة', `
      <form id="c-form" class="space-y-4">
        <div>
          <p class="text-[11px] font-black text-primary-700 mb-2">بيانات الشركة</p>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${field('اسم الشركة', 'name', { required: true, placeholder: 'الاسم الرسمي' })}
            <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">النوع</span>
              <select name="kind" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="printer_service">صيانة تصوير وطابعات</option>
                <option value="copier_rental">تأجير ماكينات تصوير</option>
                <option value="it_network">كمبيوتر وشبكات</option>
              </select></label>
            ${field('جهة الاتصال', 'contact_name', { placeholder: 'اسم المسؤول' })}
            ${field('التليفون', 'phone', { ltr: true, placeholder: '01xxxxxxxxx' })}
            ${field('الإيميل', 'email', { type: 'email', ltr: true, placeholder: 'name@company.com' })}
            ${field('العنوان', 'address', { placeholder: 'المدينة / العنوان' })}
            ${field('السجل التجاري', 'commercial_register', { ltr: true })}
            ${field('الرقم الضريبي', 'tax_id', { ltr: true })}
          </div>
          <p class="mt-2 text-[10.5px] text-slate-500 flex items-center gap-1.5">
            <span class="inline-flex items-center justify-center w-4 h-4 rounded-md bg-primary-50 text-primary-700 text-[9px] font-black">#</span>
            كود الشركة بيتولّد أوتوماتيك (ESN-C-001) ومش بيتغير بعد الحفظ.
          </p>
          <div class="mt-3">${field('ملاحظات', 'notes')}</div>
        </div>
        <div class="pt-3 border-t border-slate-100">
          <p class="text-[11px] font-black text-primary-700 mb-2">العقد (اختياري — تقدر تضيفه بعدين من ملف الشركة)</p>
          <p class="text-[10.5px] text-slate-500 mb-2">كود العقد بيتولّد أوتوماتيك (ESN-K-001) كمان.</p>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${field('عنوان العقد', 'contract_title', { placeholder: 'صيانة ماكينات التصوير' })}
            <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">طريقة التسعير</span>
              <select name="pricing_model" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
                <option value="per_visit">على كل مرور</option>
                <option value="flat_monthly">مبلغ ثابت شهري</option>
                <option value="included_then_extra">مشمول ثم زيادة</option>
              </select></label>
            ${field('من تاريخ', 'starts_on', { type: 'date' })}
            ${field('إلى تاريخ', 'ends_on', { type: 'date' })}
            ${field('عدد المرورات شهريًا', 'included_visits', { type: 'number', ltr: true, value: '0' })}
          </div>
          <label class="flex items-center gap-2 mt-3 text-[11.5px] font-bold text-slate-600">
            <input type="checkbox" name="bill_work_orders" checked class="rounded border-slate-300"> أوامر الشغل بتتحاسب في المستخلص
          </label>
        </div>
        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" data-close2 class="text-xs font-bold text-slate-500 px-4 py-2">إلغاء</button>
          <button type="submit" class="text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-5 py-2.5 shadow-sm">حفظ الشركة</button>
        </div>
      </form>`);
    box.querySelector('[data-close2]').addEventListener('click', () => box.remove());
    const form = box.querySelector('#c-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'جاري الحفظ…';
      const f = form.elements;
      const val = n => (f[n]?.value || '').trim();
      try {
        const r = await rest('rpc/esnad_create_company_full', { method: 'POST', body: {
          p_code: null, p_name: val('name'), p_kind: val('kind'),
          p_contact_name: val('contact_name') || null, p_phone: val('phone') || null,
          p_email: val('email') || null, p_address: val('address') || null,
          p_commercial_register: val('commercial_register') || null, p_tax_id: val('tax_id') || null,
          p_notes: val('notes') || null,
          p_contract_code: null, p_contract_title: val('contract_title') || null,
          p_starts_on: val('starts_on') || null, p_ends_on: val('ends_on') || null,
          p_pricing_model: val('pricing_model'), p_included_visits: Number(val('included_visits') || 0),
          p_bill_work_orders: !!f.bill_work_orders.checked,
        } });
        const res = Array.isArray(r) ? r[0] : r;
        box.remove();
        toast(`اتضافت الشركة — الكود ${res?.code || ''}${res?.contract_code ? ' • العقد ' + res.contract_code : ''}`, 'ok');
        renderCompanies(main, state, { rest, toast });
      } catch (err) {
        btn.disabled = false; btn.textContent = 'حفظ الشركة';
        toast(err.message, 'err');
      }
    });
  });
}

/* ------------------------------ ملف الشركة ------------------------------ */
export async function renderCompany(main, state, { rest, toast }) {
  loading(main);
  const id = state.param;
  let company, contracts = [], users = [], rates = [];
  try {
    [company] = await rest(`v_companies?select=id,code,name,legal_name,kind,phone,contact_name,email,address,commercial_register,tax_id,active&id=eq.${encodeURIComponent(id)}`);
    if (!company) throw new Error('الشركة غير موجودة');
    [contracts, users, rates] = await Promise.all([
      rest(`v_contracts?select=id,company_id,code,title,starts_on,ends_on,pricing_model,bill_work_orders,active&company_id=eq.${id}&order=starts_on`),
      rest(`v_company_users?select=id,full_name,phone,role,active&company_id=eq.${id}`),
      rest('v_contract_rates?select=contract_id,asset_type,flat_monthly_piastres,per_visit_piastres,extra_visit_piastres'),
    ]);
  } catch (e) { return errorBox(main, e.message); }

  const today = new Date();
  const info = [
    ['الكود', company.code, true],
    ['النوع', KIND[company.kind] || company.kind || '—'],
    ['جهة الاتصال', company.contact_name || '—'],
    ['التليفون', company.phone || '—', true],
    ['الإيميل', company.email || '—', true],
    ['العنوان', company.address || '—'],
    ['السجل التجاري', company.commercial_register || '—', true],
    ['الرقم الضريبي', company.tax_id || '—', true],
  ];

  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <a href="#/companies" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-primary-700">
      <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i> رجوع للشركات</a>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-5">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-12 h-12 rounded-2xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
            <i data-lucide="building-2" class="w-6 h-6"></i></div>
          <div class="min-w-0">
            <h3 class="font-black text-slate-900 text-base leading-tight">${esc(company.name)}</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">${esc(KIND[company.kind] || '')} • كود <span class="font-mono">${esc(company.code)}</span></p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold px-2.5 py-1 rounded-md ${company.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${company.active ? 'نشطة' : 'موقوفة'}</span>
          ${state.isStaffAdmin ? `<button id="edit-company" class="text-[11px] font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg px-3 py-1.5 flex items-center gap-1">
            <i data-lucide="pencil" class="w-3.5 h-3.5"></i> تعديل البيانات</button>` : ''}
        </div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4">
        ${info.map(([l, v, ltr]) => `<div class="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
          <p class="text-[10px] font-bold text-slate-400">${l}</p>
          <p class="text-[12px] font-bold text-slate-800 mt-0.5 truncate ${ltr ? 'font-mono' : ''}" ${ltr ? 'dir="ltr"' : ''}>${esc(v)}</p>
        </div>`).join('')}
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
      <div class="flex items-start justify-between gap-3 mb-3">
        <div><h4 class="font-extrabold text-slate-900 text-sm">عقود الشركة</h4>
          <p class="text-[11px] text-slate-500 mt-0.5">${fmt(contracts.length)} عقد — التسعير والمرورات المشمولة</p></div>
        ${state.isStaffAdmin ? `<button id="add-contract" class="shrink-0 text-[11px] font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-3.5 py-2 shadow-sm flex items-center gap-1.5">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> عقد جديد</button>` : ''}
      </div>
      <div class="grid lg:grid-cols-2 gap-3">
        ${contracts.length ? contracts.map(c => {
          const rs = rates.filter(r => r.contract_id === c.id);
          const st = !c.active ? ['متوقف', 'bg-slate-100 text-slate-500'] : (c.ends_on && new Date(c.ends_on) < today ? ['منتهي', 'bg-rose-50 text-rose-600'] : ['سارٍ', 'bg-emerald-50 text-emerald-700']);
          return `<div class="rounded-xl border border-slate-200/70 p-3.5">
            <div class="flex items-start justify-between gap-2">
              <div><p class="font-extrabold text-slate-800 text-[13px]">${esc(c.title)}</p>
                <p class="text-[10.5px] text-slate-500 mt-0.5 font-mono">${esc(c.code)} • ${date(c.starts_on)} ← ${c.ends_on ? date(c.ends_on) : 'مفتوح'}</p></div>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st[1]} shrink-0">${st[0]}</span>
            </div>
            <div class="grid grid-cols-2 gap-2 mt-2.5 text-[11px]">
              <div class="rounded-lg bg-slate-50 px-2.5 py-1.5"><span class="text-slate-400">طريقة الحساب</span><p class="font-bold text-slate-800">${PM[c.pricing_model] || c.pricing_model}</p></div>
              <div class="rounded-lg bg-slate-50 px-2.5 py-1.5"><span class="text-slate-400">أوامر الشغل</span><p class="font-bold text-slate-800">${c.bill_work_orders ? 'بتتحسب' : 'لا'}</p></div>
            </div>
            ${rs.length ? `<div class="mt-2 space-y-1">${rs.map(r => `<div class="flex items-center justify-between text-[11px] py-1 border-b border-slate-50 last:border-0">
              <span class="font-bold text-slate-700">${esc(r.asset_type)}</span>
              <span class="text-slate-500">${r.per_visit_piastres ? 'مرور ' + (r.per_visit_piastres / 100).toLocaleString('en-US') + ' ج' : ''}${r.flat_monthly_piastres ? ' • شهري ' + (r.flat_monthly_piastres / 100).toLocaleString('en-US') + ' ج' : ''}</span>
            </div>`).join('')}</div>` : '<p class="text-[10.5px] text-slate-400 mt-2">مفيش أسعار مسجلة</p>'}
          </div>`;
        }).join('') : '<p class="text-xs text-slate-400 py-4">مفيش عقود للشركة دي</p>'}
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
      <h4 class="font-extrabold text-slate-900 text-sm mb-1">مستخدمو الشركة</h4>
      <p class="text-[11px] text-slate-500 mb-3">${fmt(users.length)} مستخدم — إدارتهم وكلمات المرور من قسم «الإدارة»</p>
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[520px]">
        <thead><tr class="text-slate-400 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-3">الاسم</th>
          <th class="text-right font-bold py-2 pe-3">التليفون</th>
          <th class="text-right font-bold py-2 pe-3">الدور</th>
          <th class="text-right font-bold py-2">الحالة</th>
        </tr></thead>
        <tbody>
        ${users.length ? users.map(u => `<tr class="border-b border-slate-50 last:border-0">
          <td class="py-2.5 pe-3 font-bold text-slate-800">${esc(u.full_name || '—')}</td>
          <td class="py-2.5 pe-3 text-slate-500 font-mono text-[11px]" dir="ltr">${esc(u.phone || '—')}</td>
          <td class="py-2.5 pe-3 text-slate-600">${({company_admin:'مسؤول شركة',company_user:'مستخدم شركة'})[u.role] || esc(u.role || '—')}</td>
          <td class="py-2.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${u.active ? 'نشط' : 'موقوف'}</span></td>
        </tr>`).join('') : '<tr><td colspan="4" class="py-6 text-center text-slate-400">مفيش مستخدمين على الشركة دي</td></tr>'}
        </tbody></table></div>
    </div>
  </div>`;

  if (window.lucide) window.lucide.createIcons();

  main.querySelector('#add-contract')?.addEventListener('click', () => {
    const box = modal('عقد جديد', `
      <form id="k-form" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${field('عنوان العقد', 'title', { required: true })}
        <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">طريقة التسعير</span>
          <select name="pricing_model" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="per_visit">على كل مرور</option><option value="flat_monthly">مبلغ ثابت شهري</option>
            <option value="included_then_extra">مشمول ثم زيادة</option></select></label>
        ${field('من تاريخ', 'starts_on', { type: 'date', required: true })}
        ${field('إلى تاريخ', 'ends_on', { type: 'date' })}
        ${field('عدد المرورات شهريًا', 'included_visits', { type: 'number', ltr: true, value: '0' })}
        <div class="sm:col-span-2 lg:col-span-3 flex items-center justify-between gap-3 pt-1">
          <label class="flex items-center gap-2 text-[11.5px] font-bold text-slate-600">
            <input type="checkbox" name="bill_work_orders" checked class="rounded border-slate-300"> أوامر الشغل بتتحاسب</label>
          <div class="flex items-center gap-2">
            <button type="button" data-close2 class="text-xs font-bold text-slate-500 px-3 py-2">إلغاء</button>
            <button type="submit" class="text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-4 py-2.5">حفظ العقد</button>
          </div>
        </div>
      </form>`);
    box.querySelector('[data-close2]').addEventListener('click', () => box.remove());
    const form = box.querySelector('#k-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'جاري الحفظ…';
      const f = form.elements;
      const val = n => (f[n]?.value || '').trim();
      try {
        const cr = await rest('rpc/esnad_create_contract', { method: 'POST', body: {
          p_company_id: company.id, p_code: null, p_title: val('title'),
          p_starts_on: val('starts_on'), p_ends_on: val('ends_on') || null,
          p_pricing_model: val('pricing_model'), p_included_visits: Number(val('included_visits') || 0),
          p_bill_work_orders: !!f.bill_work_orders.checked,
        } });
        const crr = Array.isArray(cr) ? cr[0] : cr;
        box.remove(); toast(`اتضاف العقد — الكود ${crr?.code || ''}`, 'ok');
        renderCompany(main, state, { rest, toast });
      } catch (err) { btn.disabled = false; btn.textContent = 'حفظ العقد'; toast(err.message, 'err'); }
    });
  });

  main.querySelector('#edit-company')?.addEventListener('click', () => {
    const box = modal('تعديل بيانات الشركة', `
      <form id="e-form" class="space-y-3">
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          ${field('اسم الشركة', 'name', { required: true, value: company.name })}
          ${field('جهة الاتصال', 'contact_name', { value: company.contact_name || '' })}
          ${field('التليفون', 'phone', { ltr: true, value: company.phone || '' })}
          ${field('الإيميل', 'email', { type: 'email', ltr: true, value: company.email || '' })}
          ${field('العنوان', 'address', { value: company.address || '' })}
          ${field('السجل التجاري', 'commercial_register', { ltr: true, value: company.commercial_register || '' })}
          ${field('الرقم الضريبي', 'tax_id', { ltr: true, value: company.tax_id || '' })}
        </div>
        ${field('ملاحظات', 'notes', { value: '' })}
        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" data-close2 class="text-xs font-bold text-slate-500 px-3 py-2">إلغاء</button>
          <button type="submit" class="text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-4 py-2.5">حفظ</button>
        </div>
      </form>`);
    box.querySelector('[data-close2]').addEventListener('click', () => box.remove());
    const form = box.querySelector('#e-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'جاري الحفظ…';
      const val = n => (form.elements[n]?.value || '').trim();
      try {
        await rest('rpc/esnad_update_company', { method: 'POST', body: {
          p_company_id: company.id, p_name: val('name'),
          p_contact_name: val('contact_name') || null, p_phone: val('phone') || null,
          p_email: val('email') || null, p_address: val('address') || null,
          p_commercial_register: val('commercial_register') || null, p_tax_id: val('tax_id') || null,
          p_notes: val('notes') || null,
        } });
        box.remove(); toast('اتحدثت البيانات', 'ok');
        renderCompany(main, state, { rest, toast });
      } catch (err) { btn.disabled = false; btn.textContent = 'حفظ'; toast(err.message, 'err'); }
    });
  });
}
