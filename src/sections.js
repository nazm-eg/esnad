/* الأقسام التشغيلية — كل البيانات من القاعدة عبر العروض، بدون أي بيانات ثابتة. */

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const egp = p => `${fmt((p || 0) / 100)} ج.م`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const dstr = x => `${p2(x.getDate())}/${p2(x.getMonth() + 1)}/${x.getFullYear()}`;
const tstr = x => `${p2(x.getHours())}:${p2(x.getMinutes())}`;
const date = d => d ? dstr(new Date(d)) : '—';

const TYPE_AR = { copier: 'ماكينة تصوير', printer: 'طابعة', computer: 'كمبيوتر', server: 'سيرفر', network: 'شبكة', fingerprint: 'ماكينة بصمة', other: 'أخرى' };
const STATUS_AR = { active: 'يعمل', written_off: 'مكهّن', transferred: 'منقول', unknown: 'غير معروف' };
const WO_AR = {
  new: ['جديد', 'bg-slate-100 text-slate-600'], assigned: ['تم التعيين', 'bg-teal-50 text-teal-700'],
  in_progress: ['جاري التنفيذ', 'bg-amber-50 text-amber-700'], completed: ['منجز', 'bg-emerald-50 text-emerald-700'],
  closed: ['مقفول', 'bg-slate-100 text-slate-500'], cancelled: ['ملغي', 'bg-rose-50 text-rose-600'],
};
const PV_AR = { pending: 'لسه', done: 'اتعمل', missed: 'فات', skipped: 'متخطي', not_applicable: 'لا ينطبق' };
const PV_TONE = { pending: 'bg-slate-100 text-slate-600', done: 'bg-emerald-50 text-emerald-700', missed: 'bg-rose-50 text-rose-600', skipped: 'bg-amber-50 text-amber-700', not_applicable: 'bg-slate-100 text-slate-500' };

function card(title, subtitle, body, extra = '') {
  return `<div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5 ${extra}">
    <div class="flex items-start justify-between mb-3">
      <div>
        <h4 class="font-extrabold text-slate-900 text-sm">${title}</h4>
        ${subtitle ? `<p class="text-[11px] text-slate-500 mt-0.5">${subtitle}</p>` : ''}
      </div>
    </div>${body}</div>`;
}

function loading(main) {
  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <div class="bg-white rounded-2xl h-24 skeleton"></div>
    <div class="bg-white rounded-2xl h-72 skeleton"></div></div>`;
}

function errorBox(main, msg) {
  main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
    <p class="font-bold text-rose-600">تعذر تحميل البيانات</p>
    <p class="text-sm text-slate-500 mt-1">${esc(msg)}</p></div></div>`;
}

const wrap = inner => `<div class="p-5 lg:p-8 space-y-4">${inner}</div>`;

/* ------------------------------- المنشآت ------------------------------- */
export async function renderFacilities(main, state, { rest }) {
  loading(main);
  let facilities = [], assets = [], sync = [];
  try {
    [facilities, assets, sync] = await Promise.all([
      rest('v_facilities?select=id,name,city,active&order=name'),
      rest('v_assets?select=id,facility_id,asset_type,status'),
      rest('v_sync_status?select=source,ok,finished_at,facilities,assets,error,minutes_ago').catch(() => []),
    ]);
  } catch (e) { return errorBox(main, e.message); }

  // سطر المزامنة: وقت آخر مزامنة ناجحة + تنبيه لو فشلت أو بايتة
  const nazm = (sync || []).find(x => x.source === 'nazm');
  let syncLine = '';
  if (nazm) {
    const mins = Math.round(Number(nazm.minutes_ago || 0));
    const ago = mins < 60 ? `منذ ${fmt(mins)} دقيقة` : `منذ ${fmt(Math.round(mins / 60))} ساعة`;
    const stale = !nazm.ok || mins > 120;
    const tone = stale ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-slate-50 border-slate-200 text-slate-600';
    const icon = stale ? 'alert-triangle' : 'refresh-cw';
    const label = nazm.ok
      ? `آخر مزامنة من نُظُم: ${date(nazm.finished_at)} — ${ago}`
      : `آخر محاولة مزامنة من نُظُم فشلت (${esc(nazm.error || 'خطأ غير معروف')}) — ${date(nazm.finished_at)}`;
    syncLine = `<div class="rounded-xl border ${tone} px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] font-bold">
      <span class="flex items-center gap-2"><i data-lucide="${icon}" class="w-3.5 h-3.5"></i> ${label}</span>
      ${nazm.ok ? `<span class="text-[10px] text-slate-400">${fmt(nazm.facilities)} منشأة • ${fmt(nazm.assets)} جهاز</span>` : ''}
    </div>`;
  } else {
    syncLine = `<div class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-bold text-slate-500 flex items-center gap-2">
      <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> المزامنة مع نُظُم لسه ما اشتغلتش</div>`;
  }

  const byFac = {};
  for (const a of assets) {
    byFac[a.facility_id] = byFac[a.facility_id] || { n: 0, copier: 0, it: 0 };
    byFac[a.facility_id].n++;
    if (a.asset_type === 'copier' || a.asset_type === 'printer') byFac[a.facility_id].copier++;
    else byFac[a.facility_id].it++;
  }

  main.innerHTML = wrap(`
    ${syncLine}
    ${card('المنشآت الصحية المتعاقدة', `${fmt(facilities.length)} منشأة مسجلة`, `
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">المنشأة</th>
          <th class="text-right font-bold py-2 pe-2">المدينة</th>
          <th class="text-right font-bold py-2 pe-2">أجهزة مسجلة</th>
          <th class="text-right font-bold py-2 pe-2">تصوير</th>
          <th class="text-right font-bold py-2 pe-2">IT وشبكات</th>
          <th class="text-right font-bold py-2">الحالة</th>
        </tr></thead>
        <tbody>
        ${facilities.length ? facilities.map(f => {
          const s = byFac[f.id] || { n: 0, copier: 0, it: 0 };
          return `<tr class="border-b border-slate-50 last:border-0">
            <td class="py-2.5 pe-2 font-bold text-slate-800">${esc(f.name)}</td>
            <td class="py-2.5 pe-2 text-slate-600">${esc(f.city || '—')}</td>
            <td class="py-2.5 pe-2 text-slate-700 font-bold">${fmt(s.n)}</td>
            <td class="py-2.5 pe-2 text-slate-600">${fmt(s.copier)}</td>
            <td class="py-2.5 pe-2 text-slate-600">${fmt(s.it)}</td>
            <td class="py-2.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${f.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${f.active ? 'نشطة' : 'موقوفة'}</span></td>
          </tr>`;
        }).join('') : '<tr><td colspan="6" class="py-6 text-center text-slate-400">مفيش منشآت مسجلة</td></tr>'}
        </tbody></table></div>`)}
  `);
}

/* ------------------------------- العقود ------------------------------- */
export async function renderContracts(main, state, { rest }) {
  loading(main);
  let contracts = [], rates = [], companies = [];
  try {
    [contracts, rates, companies] = await Promise.all([
      rest('v_contracts?select=id,company_id,code,title,starts_on,ends_on,pricing_model,bill_work_orders,active&order=starts_on'),
      rest('v_contract_rates?select=contract_id,asset_type,flat_monthly_piastres,per_visit_piastres,extra_visit_piastres'),
      rest('v_companies?select=id,name,code'),
    ]);
  } catch (e) { return errorBox(main, e.message); }

  const comp = Object.fromEntries(companies.map(c => [c.id, c]));
  const PM = { per_visit: 'على كل مرور', flat_monthly: 'مبلغ ثابت شهري', included_then_extra: 'مشمول ثم زيادة' };

  main.innerHTML = wrap(`
    <div class="grid lg:grid-cols-2 gap-4">
      ${contracts.map(c => {
        const rs = rates.filter(r => r.contract_id === c.id);
        return `<div class="bg-white rounded-2xl border border-slate-200/80 p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-[11px] font-bold text-primary-600">${esc(comp[c.company_id]?.name || '')}</p>
              <h4 class="font-extrabold text-slate-900 text-sm mt-0.5">${esc(c.title)}</h4>
              <p class="text-[11px] text-slate-500 mt-1">${esc(c.code)} • ${date(c.starts_on)} ← ${c.ends_on ? date(c.ends_on) : 'مفتوح'}</p>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${c.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${c.active ? 'سارٍ' : 'متوقف'}</span>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-slate-500">طريقة الحساب</span><p class="font-bold text-slate-800 mt-0.5">${PM[c.pricing_model] || c.pricing_model}</p></div>
            <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-slate-500">أوامر الشغل في الكشف</span><p class="font-bold text-slate-800 mt-0.5">${c.bill_work_orders ? 'بتتحسب' : 'لا'}</p></div>
          </div>
          <div class="mt-3">
            <p class="text-[11px] font-bold text-slate-500 mb-1.5">أسعار أنواع الأصول</p>
            <div class="space-y-1">
              ${rs.length ? rs.map(r => `<div class="flex items-center justify-between text-[11px] py-1 border-b border-slate-50 last:border-0">
                <span class="text-slate-700 font-bold">${TYPE_AR[r.asset_type] || r.asset_type}</span>
                <span class="text-slate-600">${r.per_visit_piastres ? 'مرور: ' + egp(r.per_visit_piastres) : ''} ${r.flat_monthly_piastres ? ' • شهري: ' + egp(r.flat_monthly_piastres) : ''}</span>
              </div>`).join('') : '<p class="text-[11px] text-slate-400">مفيش أسعار مسجلة</p>'}
            </div>
          </div>
        </div>`;
      }).join('') || '<p class="text-sm text-slate-400">مفيش عقود</p>'}
    </div>`);
}

/* ------------------------------ الأصول ------------------------------ */
export async function renderAssets(main, state, { rest }) {
  loading(main);
  let assets = [], facilities = [], companies = [];
  try {
    [assets, facilities, companies] = await Promise.all([
      rest('v_assets?select=id,nazm_asset_code,serial,asset_type,brand,model,facility_id,company_id,status&order=asset_type'),
      rest('v_facilities?select=id,name'),
      rest('v_companies?select=id,name'),
    ]);
  } catch (e) { return errorBox(main, e.message); }
  const fac = Object.fromEntries(facilities.map(f => [f.id, f.name]));
  const com = Object.fromEntries(companies.map(c => [c.id, c.name]));

  const counts = {};
  assets.forEach(a => counts[a.asset_type] = (counts[a.asset_type] || 0) + 1);

  main.innerHTML = wrap(`
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${Object.entries(counts).map(([t, n]) => `<div class="kpi-card rounded-2xl p-3">
        <p class="text-[11px] font-bold text-slate-500">${TYPE_AR[t] || t}</p>
        <p class="text-xl font-black text-slate-900 mt-1">${fmt(n)}</p></div>`).join('')}
    </div>
    ${card('سجل الأصول والأجهزة', `${fmt(assets.length)} أصل`, `
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">الكود</th>
          <th class="text-right font-bold py-2 pe-2">النوع</th>
          <th class="text-right font-bold py-2 pe-2">الموديل</th>
          <th class="text-right font-bold py-2 pe-2">المسلسل</th>
          <th class="text-right font-bold py-2 pe-2">المنشأة</th>
          <th class="text-right font-bold py-2 pe-2">الشركة</th>
          <th class="text-right font-bold py-2">الحالة</th>
        </tr></thead>
        <tbody>
        ${assets.length ? assets.map(a => `<tr class="border-b border-slate-50 last:border-0">
          <td class="py-2.5 pe-2 font-mono text-[11px] text-slate-700">${esc(a.nazm_asset_code || '—')}</td>
          <td class="py-2.5 pe-2 text-slate-700">${TYPE_AR[a.asset_type] || a.asset_type}</td>
          <td class="py-2.5 pe-2 text-slate-600">${esc([a.brand, a.model].filter(Boolean).join(' ') || '—')}</td>
          <td class="py-2.5 pe-2 font-mono text-[11px] text-slate-600">${esc(a.serial || '—')}</td>
          <td class="py-2.5 pe-2 text-slate-600">${esc(fac[a.facility_id] || '—')}</td>
          <td class="py-2.5 pe-2 text-slate-600">${esc(com[a.company_id] || '—')}</td>
          <td class="py-2.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${a.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${STATUS_AR[a.status] || a.status}</span></td>
        </tr>`).join('') : '<tr><td colspan="7" class="py-6 text-center text-slate-400">مفيش أصول مسجلة</td></tr>'}
        </tbody></table></div>
`)}`);
}

/* --------------------------- أوامر الشغل --------------------------- */
export async function renderMaintenance(main, state, { rest }) {
  loading(main);
  let wos = [], board = [];
  try {
    [wos, board] = await Promise.all([
      rest('v_work_orders?select=wo_number,facility_name_sent,description,status,reported_at,device_type,device_model,machine_model_sent,machine_serial_sent,work_type,assignment_id,technician_name,is_internal&order=reported_at.desc&limit=100'),
      rest('v_periodic_board?select=id,status,asset_condition,billable,window_from,window_to,device_type,device_model,device_serial,facility_id&order=window_from.desc&limit=100'),
    ]);
  } catch (e) { return errorBox(main, e.message); }

  const open = wos.filter(w => w.status !== 'closed' && w.status !== 'cancelled');
  const internalCount = wos.filter(w => w.is_internal).length;
  main.innerHTML = wrap(`
    ${card('أوامر الشغل', `${fmt(open.length)} مفتوح من ${fmt(wos.length)}${internalCount ? ' • داخلي: ' + fmt(internalCount) : ''}`, `
      <div class="hidden lg:block overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">رقم الأمر</th>
          <th class="text-right font-bold py-2 pe-2">التاريخ</th>
          <th class="text-right font-bold py-2 pe-2">المنشأة</th>
          <th class="text-right font-bold py-2 pe-2">الجهاز</th>
          <th class="text-right font-bold py-2 pe-2">الوصف</th>
          <th class="text-right font-bold py-2 pe-2">الفني</th>
          <th class="text-right font-bold py-2">الحالة</th>
        </tr></thead>
        <tbody>
        ${wos.length ? wos.map(w => {
          const st = WO_AR[w.status] || WO_AR.new;
          const dev = [TYPE_AR[w.device_type] || w.device_type, w.device_model || w.machine_model_sent].filter(Boolean).join(' • ') || w.machine_serial_sent || '—';
          return `<tr data-href="#/wo/${encodeURIComponent(w.wo_number)}" class="border-b border-slate-50 last:border-0 cursor-pointer hover:bg-slate-50/80">
            <td class="py-2.5 pe-2 font-mono text-[11px] text-primary-700 font-bold">${esc(w.wo_number)}</td>
            <td class="py-2.5 pe-2 text-slate-500 whitespace-nowrap">${date(w.reported_at)}</td>
            <td class="py-2.5 pe-2 font-bold text-slate-800">${esc(w.facility_name_sent || '—')}</td>
            <td class="py-2.5 pe-2 text-slate-600">${esc(dev)}</td>
            <td class="py-2.5 pe-2 text-slate-600 max-w-[240px] truncate">${esc(w.description || '—')}</td>
            <td class="py-2.5 pe-2 text-slate-600">${esc(w.technician_name || '—')}</td>
            <td class="py-2.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st[1]}">${st[0]}</span>${w.is_internal ? '<span class="ms-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-white">داخلي</span>' : ''}</td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="py-6 text-center text-slate-400">مفيش أوامر شغل</td></tr>'}
        </tbody></table></div>
      <div class="lg:hidden space-y-2">
        ${wos.length ? wos.map(w => {
          const st = WO_AR[w.status] || WO_AR.new;
          const dev = [TYPE_AR[w.device_type] || w.device_type, w.device_model || w.machine_model_sent].filter(Boolean).join(' ') || w.machine_serial_sent || 'بدون جهاز';
          return `<a href="#/wo/${encodeURIComponent(w.wo_number)}" class="block rounded-xl border border-slate-200/80 p-3 active:bg-slate-50">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] font-bold text-primary-700">${esc(w.wo_number)}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st[1]}">${st[0]}</span>
            </div>
            ${w.is_internal ? '<div class="mt-1"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-white">داخلي</span></div>' : ''}
            <div class="mt-1.5 text-[13px] font-extrabold text-slate-800 leading-snug">${esc(w.facility_name_sent || '—')}</div>
            <div class="mt-0.5 text-[11px] text-slate-500 leading-snug">${esc(dev)}</div>
            <div class="mt-2 flex items-center justify-between text-[10.5px] text-slate-500">
              <span>${date(w.reported_at)}</span>
              <span>${esc(w.technician_name || 'بدون فني')}</span>
            </div>
          </a>`;
        }).join('') : '<div class="text-center text-slate-400 text-[12px] py-6">مفيش أوامر شغل</div>'}
      </div>`, 'mb-4')}

    ${card('المرور الدوري الشهري', `${fmt(board.length)} صف`, `
      <div class="hidden lg:block overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">الجهاز</th>
          <th class="text-right font-bold py-2 pe-2">الفترة</th>
          <th class="text-right font-bold py-2 pe-2">الحالة</th>
          <th class="text-right font-bold py-2 pe-2">حالة الأصل</th>
          <th class="text-right font-bold py-2">قابل للفوترة</th>
        </tr></thead>
        <tbody>
        ${board.length ? board.map(p => `<tr class="border-b border-slate-50 last:border-0">
          <td class="py-2.5 pe-2 text-slate-700">${esc([TYPE_AR[p.device_type] || p.device_type, p.device_model].filter(Boolean).join(' • ') || p.device_serial || '—')}</td>
          <td class="py-2.5 pe-2 text-slate-500">${date(p.window_from)} ← ${date(p.window_to)}</td>
          <td class="py-2.5 pe-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${PV_TONE[p.status] || 'bg-slate-100'}">${PV_AR[p.status] || p.status}</span></td>
          <td class="py-2.5 pe-2 text-slate-600">${p.asset_condition === 'working' ? 'يعمل' : p.asset_condition === 'down' ? 'معطل' : '—'}</td>
          <td class="py-2.5">${p.billable ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">نعم</span>' : '<span class="text-[10px] text-slate-400">لا</span>'}</td>
        </tr>`).join('') : '<tr><td colspan="5" class="py-6 text-center text-slate-400">مفيش مرورات</td></tr>'}
        </tbody></table></div>
      <div class="lg:hidden space-y-2">
        ${board.length ? board.map(p => {
          const dev = [TYPE_AR[p.device_type] || p.device_type, p.device_model].filter(Boolean).join(' ') || p.device_serial || 'بدون جهاز';
          return `<div class="rounded-xl border border-slate-200/80 p-3">
            <div class="text-[13px] font-extrabold text-slate-800 leading-snug">${esc(dev)}</div>
            <div class="mt-1 text-[11px] text-slate-500">${date(p.window_from)} ← ${date(p.window_to)}</div>
            <div class="mt-2 flex flex-wrap items-center gap-1.5">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${PV_TONE[p.status] || 'bg-slate-100'}">${PV_AR[p.status] || p.status}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">الأصل: ${p.asset_condition === 'working' ? 'يعمل' : p.asset_condition === 'down' ? 'معطل' : '—'}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${p.billable ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}">${p.billable ? 'قابل للفوترة' : 'غير قابل للفوترة'}</span>
            </div>
          </div>`;
        }).join('') : '<div class="text-center text-slate-400 text-[12px] py-6">مفيش مرورات</div>'}
      </div>`)}`);

  // الضغط على صف أمر شغل يفتح شاشة الأمر
  main.querySelectorAll('tr[data-href]').forEach(tr => {
    tr.addEventListener('click', () => { location.hash = tr.dataset.href; });
  });
}

/* --------------------------- الفوترة والمستخلصات --------------------------- */
const ST_INV = { draft: ['مسودة', 'bg-amber-50 text-amber-700'], issued: ['صادرة', 'bg-emerald-50 text-emerald-700'], void: ['ملغاة', 'bg-slate-100 text-slate-500'] };

export async function renderBilling(main, state, { rest, toast }) {
  loading(main);
  let lines = [], cycles = [], contracts = [], invoices = [];
  try {
    [lines, cycles, contracts, invoices] = await Promise.all([
      rest('v_billing_lines?select=id,cycle_id,contract_id,kind,description,amount_piastres,status,invoice_ref,invoice_number,invoice_id,period_from,period_to,reverses_line_id&order=created_at.desc&limit=300'),
      rest('v_maintenance_cycles?select=id,contract_id,period_start,period_end,status&order=period_start.desc'),
      rest('v_contracts?select=id,code,title'),
      rest('v_invoices?select=id,number,status,total_piastres,period_from,period_to,issued_at,company_name,contract_code&order=issued_at.desc&limit=50'),
    ]);
  } catch (e) { return errorBox(main, e.message); }
  const con = Object.fromEntries(contracts.map(c => [c.id, c]));

  const KIND = { periodic_visit: 'مرور دوري', flat_monthly: 'ثابت شهري', extra_visit: 'زيارة زيادة', work_order: 'أمر شغل', adjustment: 'إشعار دائن' };

  const issuedTotal = invoices.filter(i => i.status === 'issued').reduce((s, i) => s + Number(i.total_piastres || 0), 0);
  const draftTotal = lines.filter(l => l.status === 'draft').reduce((s, l) => s + Number(l.amount_piastres || 0), 0);

  // الدورات اللي فيها بنود مسودة ومفيش عليها مستخلص بعد
  const draftByCycle = {};
  for (const l of lines) if (l.status === 'draft' && l.cycle_id) {
    const d = draftByCycle[l.cycle_id] || (draftByCycle[l.cycle_id] = { n: 0, sum: 0 });
    d.n++; d.sum += Number(l.amount_piastres || 0);
  }
  const ready = cycles.filter(c => draftByCycle[c.id]);

  main.innerHTML = wrap(`
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="kpi-card rounded-2xl p-4"><p class="text-[11px] font-bold text-slate-500">إجمالي المستخلصات الصادرة</p><p class="text-2xl font-black text-slate-900 mt-1">${egp(issuedTotal)}</p></div>
      <div class="kpi-card rounded-2xl p-4"><p class="text-[11px] font-bold text-slate-500">مسودات غير مصدرة</p><p class="text-2xl font-black text-slate-900 mt-1">${egp(draftTotal)}</p></div>
      <div class="kpi-card rounded-2xl p-4"><p class="text-[11px] font-bold text-slate-500">عدد المستخلصات</p><p class="text-2xl font-black text-slate-900 mt-1">${fmt(invoices.length)}</p></div>
      <div class="kpi-card rounded-2xl p-4"><p class="text-[11px] font-bold text-slate-500">دورات جاهزة للإصدار</p><p class="text-2xl font-black text-slate-900 mt-1">${fmt(ready.length)}</p></div>
    </div>

    ${card('المستخلصات والمطالبات', 'كل مستخلص ليه رقم وفترة وإجمالي، وبيتطبع على A4', `
      ${invoices.length ? `<div class="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <p class="text-[11px] text-slate-500">اضغط «طباعة» في أي صف، أو اختار مستخلص من الزرار ده.</p>
        <button id="print-pick" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-3.5 py-2 shadow-sm">
          <i data-lucide="printer" class="w-3.5 h-3.5"></i> طباعة مستخلص</button>
      </div>` : ''}
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">رقم المستخلص</th>
          <th class="text-right font-bold py-2 pe-2">الجهة</th>
          <th class="text-right font-bold py-2 pe-2">العقد</th>
          <th class="text-right font-bold py-2 pe-2">الفترة</th>
          <th class="text-right font-bold py-2 pe-2">الإجمالي</th>
          <th class="text-right font-bold py-2 pe-2">الحالة</th>
          <th class="text-right font-bold py-2"></th>
        </tr></thead>
        <tbody>
        ${invoices.length ? invoices.map(i => {
          const st = ST_INV[i.status] || ST_INV.draft;
          return `<tr class="border-b border-slate-50 last:border-0">
            <td class="py-2.5 pe-2 font-mono text-[11px] font-bold text-slate-700">${esc(i.number)}</td>
            <td class="py-2.5 pe-2 text-slate-700 max-w-[180px] truncate">${esc(i.company_name || '—')}</td>
            <td class="py-2.5 pe-2 font-mono text-[11px] text-slate-500">${esc(i.contract_code || '—')}</td>
            <td class="py-2.5 pe-2 text-slate-500 whitespace-nowrap">${date(i.period_from)} ← ${date(i.period_to)}</td>
            <td class="py-2.5 pe-2 font-bold text-slate-800">${egp(i.total_piastres)}</td>
            <td class="py-2.5 pe-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st[1]}">${st[0]}</span></td>
            <td class="py-2.5"><div class="flex items-center gap-1.5">
              <a href="#/invoice/${i.id}" class="inline-flex items-center gap-1 text-[11px] font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg px-2.5 py-1.5 whitespace-nowrap">
                <i data-lucide="file-text" class="w-3.5 h-3.5"></i> التفاصيل</a>
              <a href="#/invoice/${i.id}/print" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-primary-700 hover:bg-primary-800 rounded-lg px-3 py-1.5 shadow-sm whitespace-nowrap">
                <i data-lucide="printer" class="w-3.5 h-3.5"></i> طباعة</a></div></td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="py-6 text-center text-slate-400">مفيش مستخلصات صادرة لسه</td></tr>'}
        </tbody></table></div>`)}

    ${state.isStaffAdmin ? card('دورات جاهزة للإصدار', 'الدورات اللي فيها بنود مسودة ومستنية مستخلص', `
      <div class="space-y-2">
      ${ready.length ? ready.map(c => `<div class="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
        <div class="min-w-0">
          <p class="text-xs font-bold text-slate-800">${esc(con[c.contract_id]?.code || '—')} • ${date(c.period_start)} ← ${date(c.period_end)}</p>
          <p class="text-[11px] text-slate-500">${fmt(draftByCycle[c.id].n)} بند • ${egp(draftByCycle[c.id].sum)}</p>
        </div>
        <button data-cycle="${c.id}" class="issue-btn shrink-0 text-[11px] font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-lg px-3 py-1.5 shadow-sm">
          إصدار مستخلص</button>
      </div>`).join('') : '<p class="text-xs text-slate-400 py-3 text-center">كل الدورات صدرت مستخلصاتها</p>'}
      </div>`) : ''}

    ${card('بنود الفوترة', `${fmt(lines.length)} بند — البنود بتيجي من المرورات الدورية المسجّلة فقط`, `
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[600px]">
        <thead><tr class="text-slate-500 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-2">العقد</th>
          <th class="text-right font-bold py-2 pe-2">النوع</th>
          <th class="text-right font-bold py-2 pe-2">البيان</th>
          <th class="text-right font-bold py-2 pe-2">الفترة</th>
          <th class="text-right font-bold py-2 pe-2">المبلغ</th>
          <th class="text-right font-bold py-2 pe-2">المستخلص</th>
          <th class="text-right font-bold py-2">الحالة</th>
        </tr></thead>
        <tbody>
        ${lines.length ? lines.map(l => {
          const st = ST_INV[l.status] || ST_INV.draft;
          return `<tr class="border-b border-slate-50 last:border-0">
            <td class="py-2.5 pe-2 font-mono text-[11px] text-slate-600">${esc(con[l.contract_id]?.code || '—')}</td>
            <td class="py-2.5 pe-2 text-slate-700">${KIND[l.kind] || l.kind}</td>
            <td class="py-2.5 pe-2 text-slate-600 max-w-[260px] truncate">${esc(l.description)}</td>
            <td class="py-2.5 pe-2 text-slate-500 whitespace-nowrap">${l.period_from ? date(l.period_from) : '—'}</td>
            <td class="py-2.5 pe-2 font-bold ${Number(l.amount_piastres) < 0 ? 'text-rose-600' : 'text-slate-800'}">${egp(l.amount_piastres)}</td>
            <td class="py-2.5 pe-2 text-slate-500 font-mono text-[11px]">${esc(l.invoice_number || l.invoice_ref || '—')}</td>
            <td class="py-2.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st[1]}">${st[0]}</span>${w.is_internal ? '<span class="ms-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-white">داخلي</span>' : ''}</td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="py-6 text-center text-slate-400">مفيش بنود فوترة</td></tr>'}
        </tbody></table></div>`)}`);

  main.querySelector('#print-pick')?.addEventListener('click', () => {
    const box = document.createElement('div');
    box.className = 'fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:p-6';
    box.innerHTML = `<div class="w-full max-w-lg bg-white rounded-2xl shadow-2xl my-6">
      <div class="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <h3 class="font-black text-slate-900 text-sm">اختار المستخلص اللي تطبعه</h3>
        <button type="button" data-close class="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center">✕</button>
      </div>
      <div class="p-2">
        ${invoices.map(i => `<a href="#/invoice/${i.id}" class="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 hover:bg-slate-50">
          <span class="min-w-0"><span class="block text-[12px] font-bold text-slate-800 font-mono">${esc(i.number)}</span>
            <span class="block text-[10.5px] text-slate-500 truncate">${esc(i.company_name || '')}</span></span>
          <span class="flex items-center gap-2 shrink-0"><span class="text-[11px] font-bold text-slate-700">${egp(i.total_piastres)}</span>
            <span class="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-primary-700 rounded-lg px-2.5 py-1">
              <i data-lucide="printer" class="w-3.5 h-3.5"></i> طباعة</span></span>
        </a>`).join('')}
      </div>
    </div>`;
    document.body.appendChild(box);
    box.querySelector('[data-close]').addEventListener('click', () => box.remove());
    box.addEventListener('click', (e) => { if (e.target === box) box.remove(); });
    box.querySelectorAll('a').forEach(a => a.addEventListener('click', () => box.remove()));
    if (window.lucide) window.lucide.createIcons();
  });

  main.querySelectorAll('.issue-btn').forEach(btn => btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'جاري الإصدار…';
    try {
      const r = await rest('rpc/esnad_issue_invoice', { method: 'POST', body: { p_cycle_id: btn.dataset.cycle } });
      const res = Array.isArray(r) ? r[0] : r;
      toast(`اتعمل المستخلص ${res?.number || ''} بإجمالي ${egp(res?.total_piastres)}`, 'ok');
      renderBilling(main, state, { rest, toast });
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'إصدار مستخلص';
      toast(e.message, 'err');
    }
  }));
}
