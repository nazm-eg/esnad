/* أمر الشغل: التفاصيل، تنفيذ الزيارة، الإقفال، والخط الزمني. */
import { printVisitReport } from './visit-report.js';

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const egp = p => `${fmt((p || 0) / 100)} ج.م`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const dstr = x => `${p2(x.getDate())}/${p2(x.getMonth() + 1)}/${x.getFullYear()}`;
const tstr = x => `${p2(x.getHours())}:${p2(x.getMinutes())}`;
const date = d => d ? dstr(new Date(d)) : '—';
const dt = d => d ? `${dstr(new Date(d))} — ${tstr(new Date(d))}` : '—';
const inDtl = d => d ? `${dstr(new Date(d))} ${tstr(new Date(d))}` : '';
function parseDtl(v) {
  const m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]+(\d{1,2}):(\d{2}))?$/);
  if (!m) return null;
  const [_, dd, mm, yy, hh, mi] = m;
  const d = new Date(Number(yy), Number(mm) - 1, Number(dd), Number(hh || 0), Number(mi || 0));
  return isNaN(d) ? null : d;
}

const TYPE_AR = { copier: 'ماكينة تصوير', printer: 'طابعة', computer: 'كمبيوتر', server: 'سيرفر', network: 'شبكة', fingerprint: 'ماكينة بصمة', other: 'أخرى' };
const WO_AR = {
  new: ['جديد', 'bg-slate-100 text-slate-600'], assigned: ['تم التعيين', 'bg-teal-50 text-teal-700'],
  in_progress: ['جاري التنفيذ', 'bg-amber-50 text-amber-700'], completed: ['منجز', 'bg-emerald-50 text-emerald-700'],
  closed: ['مقفول', 'bg-slate-100 text-slate-500'], cancelled: ['ملغي', 'bg-rose-50 text-rose-600'],
};
const OUTCOME_AR = { fixed: 'اتصلح', needs_parts: 'محتاج قطع', not_repaired: 'مااتصلحش', no_fault_found: 'مفيش عيب' };
const WORK_TYPE_AR = { fault: 'عطل', preventive: 'صيانة دورية', installation: 'تركيب', network: 'شبكة', software: 'برمجيات' };
const PRIORITY_AR = { normal: 'عادي', urgent: 'عاجل' };

function chip(text, tone) {
  return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${tone}">${esc(text)}</span>`;
}
function card(title, sub, body, extra = '') {
  return `<div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5 ${extra}">
    <div class="flex items-start justify-between gap-2 mb-3">
      <div><h4 class="font-extrabold text-slate-900 text-sm">${title}</h4>
      ${sub ? `<p class="text-[11px] text-slate-500 mt-0.5">${sub}</p>` : ''}</div>
    </div>${body}</div>`;
}
const field = (k, v) => `<div><div class="text-[10.5px] font-bold text-slate-500">${k}</div>
  <div class="text-[12.5px] font-bold text-slate-800 mt-0.5 break-words">${v || '—'}</div></div>`;

export async function renderWorkOrder(main, state, { rest, toast }) {
  const woNumber = state.param;
  // مسؤول أوامر الشغل بيشوف الأمر والتايم لاين بس، من غير أي إجراء تنفيذ
  const canEdit = !state.staffRole || state.isStaffAdmin;
  main.innerHTML = `<div class="p-5 lg:p-8 text-center text-slate-400 text-sm">جاري تحميل أمر الشغل…</div>`;
  let wo, asg, company, visits = [], parts = [], lines = [], timeline = [], companies = [], internalTeams = [];
  try {
    [wo] = await rest(`v_work_orders?wo_number=eq.${encodeURIComponent(woNumber)}&select=*`);
    if (!wo) throw new Error('أمر الشغل غير موجود');
    [asg] = await rest(`v_assignments?wo_number=eq.${encodeURIComponent(woNumber)}&select=*&order=routed_at.desc`);
    if (asg?.company_id) {
      [company] = await rest(`v_companies?id=eq.${asg.company_id}&select=id,code,name`).catch(() => []);
    }
    visits = await rest(`v_visits?wo_number=eq.${encodeURIComponent(woNumber)}&select=*&order=visit_no`);
    if (visits.length) {
      const ids = visits.map(v => v.id).join(',');
      parts = await rest(`v_visit_parts?visit_id=in.(${ids})&select=*&order=created_at`).catch(() => []);
      lines = await rest(`v_billing_lines?source_visit_id=in.(${ids})&select=id,amount_piastres,status,invoice_id,invoice_number&order=created_at`).catch(() => []);
    }
    timeline = await rest('rpc/esnad_wo_timeline', { method: 'POST', body: { p_wo: woNumber } }).catch(() => []);
    companies = await rest('v_companies?select=id,code,name&active=eq.true&order=name').catch(() => []);
    internalTeams = await rest('v_work_orders_internal?select=wo_number&wo_number=eq.' + encodeURIComponent(woNumber)).catch(() => []);
  } catch (e) {
    main.innerHTML = `<div class="p-5 lg:p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل أمر الشغل</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p>
      <a href="#/maintenance" class="inline-block mt-4 text-xs font-bold text-primary-700">رجوع لأوامر الشغل</a></div></div>`;
    return;
  }

  const st = WO_AR[wo.status] || WO_AR.new;
  const dev = [TYPE_AR[wo.device_type] || wo.device_type, wo.device_brand, wo.device_model || wo.machine_model_sent].filter(Boolean).join(' ');
  const serial = wo.device_serial || wo.machine_serial_sent;
  const openVisit = visits.find(v => v.status !== 'closed' && v.status !== 'cancelled');
  const partsTotal = parts.reduce((s, p) => s + Number(p.charge_piastres || 0), 0);
  const costTotal = visits.reduce((s, v) => s + Number(v.visit_fee_piastres || 0) + Number(v.labour_amount_piastres || 0), 0) + partsTotal;
  const invoiceLine = lines.find(l => l.invoice_id);

  main.innerHTML = `
  <div class="p-4 lg:p-8 space-y-4 pb-16">
    <a href="#/maintenance" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
      <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i> رجوع لأوامر الشغل</a>

    ${card(`<span class="font-mono text-[13px]">${esc(wo.wo_number)}</span>`,
      wo.facility_name_sent || '', `
      <div class="flex flex-wrap items-center gap-1.5 mb-3">
        ${chip(st[0], st[1])}
        ${wo.is_internal ? chip('داخلي', 'bg-slate-800 text-white') : ''}
        ${wo.is_internal ? '' : (wo.assignment_state === 'active' ? chip('تكليف نشط', 'bg-teal-50 text-teal-700') : chip('مفيش تكليف نشط', 'bg-slate-100 text-slate-500'))}
        ${wo.priority ? chip('الأهمية: ' + (PRIORITY_AR[wo.priority] || wo.priority), 'bg-gold-50 text-gold-700') : ''}
        ${wo.work_type ? chip(WORK_TYPE_AR[wo.work_type] || wo.work_type, 'bg-slate-100 text-slate-600') : ''}
      </div>
      <div class="grid grid-cols-2 gap-3">
        ${field('المنشأة', esc(wo.facility_name_sent))}
        <div class="col-span-2"><div class="text-[10.5px] font-bold text-slate-500">الشركة المكلفة</div>
          ${canEdit ? `
          <select id="wo-company" class="block w-full min-w-0 mt-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11.5px] font-bold text-slate-800">
            <option value="" ${(!wo.is_internal && !company && !wo.company_name_sent) ? 'selected' : ''}>— بلا شركة —</option>
            <option value="__internal__" ${wo.is_internal ? 'selected' : ''}>فريق الدعم الفني الداخلي (داخلي)</option>
            ${companies.map(c => `<option value="${c.id}" ${(company ? company.id === c.id : (wo.company_name_sent === c.name)) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
          <div id="wo-company-note" class="text-[10px] text-slate-400 mt-0.5"></div>` :
          field('', esc(wo.is_internal ? 'فريق الدعم الفني الداخلي (داخلي)' : (company ? company.name : '—')))}
        </div>
        ${field('الجهاز', esc(dev))}
        ${field('الرقم المسلسل', esc(serial))}
        ${field('وقت البلاغ عند نُظُم', dt(wo.reported_at))}
        ${field('وقت الاستلام في إسناد', dt(wo.received_at))}
      </div>
      <div class="mt-3"><div class="text-[10.5px] font-bold text-slate-500">الوصف</div>
        <div class="text-[12.5px] text-slate-700 mt-0.5 leading-relaxed">${esc(wo.description || '—')}</div></div>`)}

    ${card('الزيارات', `${visits.length} زيارة`, visits.length ? `
      ${visits.length > 1 ? `<div class="flex justify-end mb-2">
        <button id="print-all-visits" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary-700 bg-primary-50 rounded-lg px-3 py-1.5">
          <i data-lucide="printer" class="w-3.5 h-3.5"></i> طباعة كل الزيارات (${visits.length} صفحات)</button>
      </div>` : ''}
      <div class="space-y-3">
      ${visits.map(v => {
        const vst = WO_AR[v.status] || WO_AR.new;
        const vparts = parts.filter(p => p.visit_id === v.id);
        const vTotal = Number(v.visit_fee_piastres || 0) + Number(v.labour_amount_piastres || 0) + vparts.reduce((s, p) => s + Number(p.charge_piastres || 0), 0);
        return `<div class="rounded-xl border border-slate-200/80 p-3">
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="text-[12px] font-extrabold text-slate-800">زيارة رقم ${v.visit_no}</div>
            ${chip(vst[0], vst[1])}
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            ${field('الفني', esc(v.technician_name))}
            ${field('تليفون الفني', esc(v.technician_phone))}
            ${field('وقت البدء', dt(v.started_at))}
            ${field('وقت الانتهاء', dt(v.ended_at))}
            ${field('النتيجة', v.outcome ? esc(OUTCOME_AR[v.outcome] || v.outcome) : '—')}
            ${field('ساعات العمل', v.labour_minutes != null ? esc(v.labour_minutes) + ' دقيقة' : '—')}
            ${field('المدة', (v.started_at && v.ended_at) ? Math.max(0, Math.round((new Date(v.ended_at) - new Date(v.started_at)) / 60000)) + ' دقيقة' : '—')}
            ${field('رسوم الزيارة', egp(v.visit_fee_piastres))}
            ${field('قيمة العمل', egp(v.labour_amount_piastres))}
          </div>
          ${v.notes ? `<div class="mt-2 text-[11.5px] text-slate-600">${esc(v.notes)}</div>` : ''}

          <div class="mt-3 border-t border-slate-100 pt-2">
            <div class="flex items-center justify-between mb-1.5">
              <div class="text-[11px] font-bold text-slate-600">القطع المستخدمة</div>
              <div class="text-[11px] font-bold text-slate-700">${egp(vparts.reduce((s, p) => s + Number(p.charge_piastres || 0), 0))}</div>
            </div>
            ${vparts.length ? `<ul class="space-y-1">${vparts.map(p => `<li class="flex items-center justify-between text-[11.5px] text-slate-700">
                <span>${esc(p.name)} × ${esc(p.qty)}</span>
                <span class="flex items-center gap-2"><span class="font-bold">${egp(p.charge_piastres)}</span>
                ${(v.status === 'closed' || !canEdit) ? '' : `<button data-del-part="${p.id}" class="text-rose-500 text-[11px] font-bold">حذف</button>`}</span></li>`).join('')}</ul>`
              : '<div class="text-[11px] text-slate-400">مفيش قطع مسجلة</div>'}
            ${(v.status === 'closed' || !canEdit) ? '' : `<form data-part-form="${v.id}" class="mt-2 space-y-2">
                <label class="block"><span class="block text-[10.5px] font-bold text-slate-600 mb-0.5">اسم القطعة</span>
                  <input name="name" required class="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px]"></label>
                <div class="grid grid-cols-3 gap-2">
                  <label class="block"><span class="block text-[10.5px] font-bold text-slate-600 mb-0.5">الكمية</span>
                    <input name="qty" type="number" min="1" value="1" required class="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[12px]"></label>
                  <label class="block"><span class="block text-[10.5px] font-bold text-slate-600 mb-0.5">المبلغ المحاسب (ج.م)</span>
                    <input name="charge" type="number" min="0" step="0.01" class="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[12px]"></label>
                  <label class="block"><span class="block text-[10.5px] font-bold text-slate-600 mb-0.5">التكلفة (ج.م)</span>
                    <input name="cost" type="number" min="0" step="0.01" class="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[12px]"></label>
                </div>
                <button type="submit" class="w-full rounded-lg bg-slate-900 text-white text-[11.5px] font-bold px-3 py-2">إضافة القطعة</button>
              </form>`}
          </div>

          <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <div class="text-[11.5px] font-bold text-slate-700">إجمالي الزيارة: <span class="text-primary-700">${egp(vTotal)}</span></div>
            <div class="flex items-center gap-2">
              <button data-print-visit="${v.id}" class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                <i data-lucide="printer" class="w-3.5 h-3.5"></i> طباعة</button>
              ${(v.status === 'closed' || !canEdit) ? '' : `<button data-edit-visit="${v.id}" class="text-[11px] font-bold text-primary-700 bg-primary-50 rounded-lg px-3 py-1.5">تسجيل الزيارة</button>
              <button data-close-visit="${v.id}" class="text-[11px] font-bold text-white bg-emerald-600 rounded-lg px-3 py-1.5">إقفال</button>`}
            </div>
          </div>
        </div>`;
      }).join('')}
      </div>` : '<div class="text-[12px] text-slate-400">مفيش زيارة مفتوحة على الأمر ده.</div>')}

    ${card('الفاتورة', invoiceLine ? `مستخلص ${esc(invoiceLine.invoice_number || '')}` : 'لسه مفيش فاتورة', invoiceLine ? `
      <div class="flex items-center justify-between gap-2">
        <div class="text-[12px] text-slate-700">دخل الأمر في مستخلص <b>${esc(invoiceLine.invoice_number || '—')}</b> بمبلغ <b>${egp(invoiceLine.amount_piastres)}</b></div>
        <a href="#/invoice/${invoiceLine.invoice_id}" class="text-[11px] font-bold text-white bg-primary-700 rounded-lg px-3 py-1.5 whitespace-nowrap">افتح المستخلص</a>
      </div>` : `
      <div class="text-[12px] text-slate-500">التكلفة الحالية للأمر: <b class="text-primary-700">${egp(costTotal)}</b> — ${visits.length && visits.every(v => v.status === 'closed') ? 'الزيارة مقفولة ومستنية الفوترة من شاشة الفوترة.' : 'الفوترة بتحصل من شاشة الفوترة بعد ما الزيارة تتقفل.'}</div>`)}

    ${card('الخط الزمني', `${timeline.length} حدث`, timeline.length ? `
      <ol class="relative pr-4 space-y-3">
        <span class="absolute top-1 bottom-1 right-[3px] w-px bg-slate-200"></span>
        ${timeline.map(e => {
          const tone = e.kind === 'invoiced' ? 'bg-primary-600' : e.kind === 'visit_closed' ? 'bg-emerald-500'
            : e.kind === 'cancelled' ? 'bg-rose-500' : e.kind === 'part' ? 'bg-gold-500' : 'bg-slate-300';
          return `<li class="relative">
            <span class="absolute -right-[15px] top-1.5 w-2 h-2 rounded-full ${tone}"></span>
            <div class="text-[12px] font-bold text-slate-800">${esc(e.title)}</div>
            <div class="text-[10.5px] text-slate-500 mt-0.5">${dt(e.at)}${e.detail ? ' • ' + esc(e.kind === 'visit_ended' ? (OUTCOME_AR[e.detail] || e.detail) : e.detail) : ''}</div>
          </li>`;
        }).join('')}
      </ol>` : '<div class="text-[12px] text-slate-400">مفيش أحداث بعد.</div>')}
  </div>`;

  /* ------- الفورم: تسجيل الزيارة ------- */
  const openVisitForm = (v) => {
    const box = document.createElement('div');
    box.className = 'fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3';
    box.innerHTML = `<div class="w-full max-w-md bg-white rounded-2xl shadow-2xl my-4">
      <div class="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <h3 class="font-black text-slate-900 text-sm">تسجيل زيارة رقم ${v.visit_no}</h3>
        <button type="button" data-close class="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500">✕</button>
      </div>
      <form id="visit-form" class="p-4 space-y-3">
        <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">الفني</span>
          <input name="technician_name" required value="${esc(v.technician_name || '')}" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"></label>
        <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">تليفون الفني</span>
          <input name="technician_phone" inputmode="tel" dir="ltr" value="${esc(v.technician_phone || '')}" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">وقت البدء</span>
            <input name="started_at" inputmode="numeric" dir="ltr" placeholder="31/12/2026 14:30" value="${inDtl(v.started_at)}" class="w-full rounded-xl border border-slate-200 px-2 py-2 text-[12.5px] text-center"></label>
          <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">وقت الانتهاء</span>
            <input name="ended_at" inputmode="numeric" dir="ltr" placeholder="31/12/2026 14:30" value="${inDtl(v.ended_at)}" class="w-full rounded-xl border border-slate-200 px-2 py-2 text-[12.5px] text-center"></label>
        </div>
        <p class="text-[10px] text-slate-400">الوقت بصيغة يوم/شهر/سنة وساعة 24 — مثال: 31/12/2026 14:30</p>
        <div class="grid grid-cols-2 gap-2">
          <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">النتيجة</span>
            <select name="outcome" class="w-full rounded-xl border border-slate-200 px-2 py-2 text-[12.5px]">
              <option value="">—</option>
              ${Object.entries(OUTCOME_AR).map(([k, t]) => `<option value="${k}" ${v.outcome === k ? 'selected' : ''}>${t}</option>`).join('')}
            </select></label>
          <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">ساعات العمل (دقيقة)</span>
            <input name="labour_minutes" type="number" min="0" step="1" value="${v.labour_minutes ?? ''}" class="w-full rounded-xl border border-slate-200 px-2 py-2 text-[12.5px]"></label>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">رسوم الزيارة (ج.م)</span>
            <input name="visit_fee" type="number" min="0" step="0.01" value="${v.visit_fee_piastres ? v.visit_fee_piastres / 100 : ''}" class="w-full rounded-xl border border-slate-200 px-2 py-2 text-[12.5px]"></label>
          <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">قيمة العمل (ج.م)</span>
            <input name="labour_amount" type="number" min="0" step="0.01" value="${v.labour_amount_piastres ? v.labour_amount_piastres / 100 : ''}" class="w-full rounded-xl border border-slate-200 px-2 py-2 text-[12.5px]"></label>
        </div>
        <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">ملاحظات</span>
          <textarea name="notes" rows="2" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">${esc(v.notes || '')}</textarea></label>
        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" data-close2 class="text-xs font-bold text-slate-500 px-3 py-2">إلغاء</button>
          <button type="submit" class="text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-4 py-2.5">حفظ</button>
        </div>
      </form></div>`;
    document.body.appendChild(box);
    const close = () => box.remove();
    box.querySelector('[data-close]').onclick = close;
    box.querySelector('[data-close2]').onclick = close;
    box.addEventListener('click', e => { if (e.target === box) close(); });
    box.querySelector('#visit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('button[type=submit]');
      const val = (n) => f.elements[n].value || null;
      const rawStart = f.elements['started_at'].value.trim();
      const rawEnd = f.elements['ended_at'].value.trim();
      const dStart = rawStart ? parseDtl(rawStart) : null;
      const dEnd = rawEnd ? parseDtl(rawEnd) : null;
      if (rawStart && !dStart) { toast('وقت البدء غير مفهوم — اكتبه زي 31/12/2026 14:30', 'err'); return; }
      if (rawEnd && !dEnd) { toast('وقت الانتهاء غير مفهوم — اكتبه زي 31/12/2026 14:30', 'err'); return; }
      if (dStart && dEnd && dEnd < dStart) { toast('وقت الانتهاء قبل وقت البدء', 'err'); return; }
      const iso = (n) => (n === 'started_at' ? dStart : dEnd)?.toISOString() || null;
      btn.disabled = true; btn.textContent = 'جاري الحفظ…';
      try {
        await rest('rpc/esnad_save_visit', { method: 'POST', body: {
          p_visit_id: v.id,
          p_technician_name: val('technician_name'),
          p_technician_phone: val('technician_phone'),
          p_started_at: iso('started_at'),
          p_ended_at: iso('ended_at'),
          p_outcome: val('outcome'),
          p_labour_minutes: val('labour_minutes') ? Number(val('labour_minutes')) : null,
          p_notes: val('notes'),
          p_visit_fee_piastres: val('visit_fee') ? Math.round(Number(val('visit_fee')) * 100) : null,
          p_labour_amount_piastres: val('labour_amount') ? Math.round(Number(val('labour_amount')) * 100) : null,
        }});
        close(); toast('اتحفظت الزيارة', 'ok');
        await renderWorkOrder(main, state, { rest, toast });
      } catch (err) {
        btn.disabled = false; btn.textContent = 'حفظ';
        toast(translate(err.message), 'err');
      }
    });
  };

  main.querySelectorAll('[data-print-visit]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const v = visits.find(x => x.id === btn.dataset.printVisit);
      if (v) await printVisitReport({ wo, company, visits: [v], parts }, { toast });
    });
  });

  main.querySelector('#print-all-visits')?.addEventListener('click', async () => {
    await printVisitReport({ wo, company, visits, parts }, { toast });
  });

  main.querySelectorAll('[data-edit-visit]').forEach(btn => {
    btn.addEventListener('click', () => {
      const v = visits.find(x => x.id === btn.dataset.editVisit);
      if (v) openVisitForm(v);
    });
  });

  main.querySelectorAll('[data-close-visit]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const v = visits.find(x => x.id === btn.dataset.closeVisit);
      if (!v) return;
      if (!confirm(`إقفال زيارة رقم ${v.visit_no}؟ بعد الإقفال مينفعش تتعدل.`)) return;
      btn.disabled = true; btn.textContent = '…';
      try {
        await rest('rpc/esnad_close_visit', { method: 'POST', body: { p_visit_id: v.id } });
        toast('الزيارة اتقفلت', 'ok');
        await renderWorkOrder(main, state, { rest, toast });
      } catch (err) {
        btn.disabled = false; btn.textContent = 'إقفال';
        toast(translate(err.message), 'err');
      }
    });
  });

  main.querySelectorAll('[data-part-form]').forEach(f => {
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const visitId = f.dataset.partForm, btn = f.querySelector('button[type=submit]');
      const g = (n) => f.elements[n].value;
      btn.disabled = true; btn.textContent = '…';
      try {
        await rest('rpc/esnad_add_part', { method: 'POST', body: {
          p_visit_id: visitId, p_name: g('name'), p_qty: Number(g('qty')) || 1,
          p_charge_piastres: g('charge') ? Math.round(Number(g('charge')) * 100) : 0,
          p_unit_cost_piastres: g('cost') ? Math.round(Number(g('cost')) * 100) : 0,
        }});
        toast('القطعة اتضافت', 'ok');
        await renderWorkOrder(main, state, { rest, toast });
      } catch (err) {
        btn.disabled = false; btn.textContent = 'إضافة القطعة';
        toast(translate(err.message), 'err');
      }
    });
  });

  main.querySelectorAll('[data-del-part]').forEach(btn => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await rest('rpc/esnad_delete_part', { method: 'POST', body: { p_part_id: btn.dataset.delPart } });
        toast('القطعة اتشالت', 'ok');
        await renderWorkOrder(main, state, { rest, toast });
      } catch (err) { btn.disabled = false; toast(translate(err.message), 'err'); }
    });
  });

  const selCompany = main.querySelector('#wo-company');
  if (selCompany) {
    selCompany.addEventListener('change', async () => {
      const note = main.querySelector('#wo-company-note');
      const isInt = selCompany.value === '__internal__';
      selCompany.disabled = true;
      if (note) note.textContent = 'بيكتب في نُظُم…';
      try {
        const res = await rest('rpc/esnad_set_wo_company', { method: 'POST', body: {
          p_wo: wo.wo_number,
          p_company_id: isInt ? null : selCompany.value,
          p_internal: isInt,
        }});
        if (note) note.textContent = res?.local_only
          ? 'اتغير محليًا (الأمر مش جاي من نُظُم — مفيش كتابة راجعة)'
          : (res?.unchanged ? 'مفيش تغيير' : 'اتبعت لنُظُم — التوجيه هيتحدث أول ما تتأكد الكتابة');
        toast(res?.unchanged ? 'الشركة هي هي' : 'التعديل اتبعت لنُظُم', 'ok');
        setTimeout(() => location.reload(), 2500);
      } catch (e) {
        selCompany.disabled = false;
        if (note) note.textContent = '';
        toast('التعديل ما اتنفذش: ' + (e?.message || 'خطأ'), 'err');
      }
    });
  }
  if (window.lucide) window.lucide.createIcons();
}

function translate(msg) {
  const map = {
    technician_required: 'لازم تسجل اسم الفني قبل الإقفال',
    start_time_required: 'لازم تسجل وقت البدء قبل الإقفال',
    end_time_required: 'لازم تسجل وقت الانتهاء قبل الإقفال',
    outcome_required: 'لازم تحدد نتيجة الزيارة قبل الإقفال',
    visit_is_closed: 'الزيارة مقفولة ومينفعش تتعدل',
    visit_is_billed: 'الزيارة دخلت الفاتورة، التصحيح بيكون بإشعار دائن من إدارة إسناد',
    end_before_start: 'وقت الانتهاء قبل وقت البدء',
    assignment_not_active: 'التكليف مش نشط، مينفعش تعدّل الزيارة',
    visit_not_yours: 'الزيارة مش بتاعة شركتك',
    part_name_required: 'اسم القطعة مطلوب',
    invalid_qty: 'الكمية غير صحيحة',
    negative_amount: 'المبلغ ماينفعش يكون سالب',
    visit_not_found: 'الزيارة مش موجودة',
    part_not_found: 'القطعة مش موجودة',
  };
  const key = String(msg || '').split(':')[0].trim();
  return map[key] || msg;
}
