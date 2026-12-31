/* المطالبة/المستخلص — صفحة قابلة للطباعة (A4) من بيانات الفاتورة الحقيقية. */

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const egp = p => `${fmt((p || 0) / 100)} ج.م`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const date = d => d ? new Date(d).toLocaleDateString('ar-EG', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const dateShort = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
import { CONFIG } from './config.js';

const KIND = { periodic_visit: 'مرور دوري', flat_monthly: 'ثابت شهري', extra_visit: 'زيارة زيادة', work_order: 'أمر شغل', adjustment: 'إشعار دائن' };

export async function renderInvoicePrint(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-6 text-center text-slate-400 text-sm">جاري تحضير المطالبة…</div>`;
  let inv, lines = [];
  try {
    [inv] = await rest(`v_invoices?select=id,number,status,period_from,period_to,total_piastres,issued_at,company_id,contract_id,cycle_id,company_name,contract_code,contract_title&id=eq.${encodeURIComponent(state.param)}`);
    if (!inv) throw new Error('المطالبة غير موجودة');
    lines = await rest(`v_billing_lines?select=id,kind,description,amount_piastres,period_from,period_to,qty,unit_amount_piastres,reverses_line_id,facility_id,facility_name&invoice_id=eq.${inv.id}&order=created_at`);
  } catch (e) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحضير المطالبة</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p></div></div>`;
    return;
  }

  const net = lines.reduce((s, l) => s + Number(l.amount_piastres || 0), 0);
  const facNames = [...new Set(lines.map(l => l.facility_name || '').filter(Boolean))];
  const singleFacility = facNames.length === 1 ? facNames[0] : '';

  main.innerHTML = `
  <div class="inv-toolbar flex items-center justify-between gap-3 px-5 lg:px-8 py-3 no-print">
    <a href="#/invoice/${state.param}" class="flex items-center gap-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50">
      <i data-lucide="arrow-right" class="w-4 h-4"></i> رجوع لتفاصيل المطالبة</a>
    <div class="flex items-center gap-2">
      <span class="text-[11px] text-slate-500 hidden sm:block">مقاس A4 • بيتطبع من المتصفح أو PDF</span>
      <button id="inv-print" class="flex items-center gap-2 text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-4 py-2 shadow-lg shadow-primary-600/20">
        <i data-lucide="printer" class="w-4 h-4"></i> طباعة / PDF</button>
    </div>
  </div>

  <div class="inv-scroll pb-10">
  <div class="inv-fit" id="inv-fit">
  <article id="inv-sheet" class="inv-sheet bg-white">

    <header class="inv-head">
      <div class="inv-brand">
        <img src="./assets/logo-lockup.png" alt="إسناد" class="inv-logo">
        <div class="inv-brand-txt">
          <p class="inv-brand-name">إسناد لإدارة وتشغيل العقود</p>
          <p class="inv-brand-sub">منظومة العقود الذكية — تصوير مستندات وتقنية معلومات</p>
          <p class="inv-brand-dept">إدارة نظم المعلومات والتحول الرقمي — فرع السويس</p>
        </div>
      </div>
      <div class="inv-title">
        <div class="inv-title-in">
          <div class="inv-qr"><div id="inv-qr"></div><span class="qr-cap-full">امسح للوصول للمطالبة</span></div>
          <div class="inv-title-txt">
            <p class="inv-doc">مطالبة مالية / مستخلص</p>
            <p class="inv-num num">${esc(inv.number)}</p>
            <p class="inv-state ${inv.status === 'void' ? 'is-void' : ''}">${inv.status === 'issued' ? 'صادرة' : inv.status === 'void' ? 'ملغاة' : 'مسودة'}</p>
          </div>
        </div>
      </div>
    </header>

    <div class="inv-meta">
      <div class="m-r"><span>الجهة</span><b>${esc(inv.company_name)}</b></div>
      <div class="m-l"><span>العقد</span><b>${esc(inv.contract_code || '—')} — ${esc(inv.contract_title || '')}</b></div>
      <div class="m-r"><span>فترة الاستحقاق</span><b class="num">${dateShort(inv.period_from)} — ${dateShort(inv.period_to)}</b></div>
      <div class="m-l"><span>تاريخ الإصدار</span><b class="num">${dateShort(inv.issued_at)}</b></div>
      <div class="m-full"><span>المنشأة</span><b>${singleFacility ? esc(singleFacility) : '<span class="inv-na">غير محددة</span>'}</b></div>
    </div>

    <table class="inv-table">
      <thead><tr>
        <th class="c-idx">#</th><th>البيان</th><th class="c-fac">المنشأة</th><th class="c-kind">النوع</th>
        <th class="c-num">الكمية</th><th class="c-num">السعر</th><th class="c-num">الإجمالي</th>
      </tr></thead>
      <tbody>
      ${lines.length ? lines.map((l, i) => `<tr>
        <td class="c-idx num">${i + 1}</td>
        <td class="c-desc">${(() => { const d = String(l.description || ''); const m = d.match(/^(.*?)\s*\(([^()]+)\)\s*$/); return m ? `<span class="d-main">${esc(m[1])}</span><span class="d-sub num">${esc(m[2])}</span>` : `<span class="d-main">${esc(d)}</span>`; })()}${l.reverses_line_id ? ' <span class="inv-tag">إشعار دائن</span>' : ''}</td>
        <td class="c-fac">${l.facility_name ? esc(l.facility_name) : '<span class="inv-na">غير محددة</span>'}</td>
        <td class="c-kind">${KIND[l.kind] || esc(l.kind)}</td>
        <td class="c-num num">${l.qty ?? '—'}</td>
        <td class="c-num num">${l.unit_amount_piastres != null ? egp(l.unit_amount_piastres) : '—'}</td>
        <td class="c-num num ${Number(l.amount_piastres) < 0 ? 'neg' : ''}">${egp(l.amount_piastres)}</td>
      </tr>`).join('') : `<tr><td colspan="7" class="inv-empty">لا توجد بنود مرتبطة بالمطالبة</td></tr>`}
      </tbody>
      <tfoot>
        <tr><td colspan="5" class="inv-foot-note">عدد البنود: <b class="num">${lines.length}</b> — القيم بالجنيه المصري</td>
            <td class="c-num inv-total-lbl">الإجمالي</td>
            <td class="c-num inv-total num">${egp(net)}</td></tr>
      </tfoot>
    </table>

    <div class="inv-notes">
      <p><b>ملاحظات:</b> المطالبة صادرة إلكترونيًا من منظومة إسناد، والبنود محسوبة من المرورات الدورية المسجّلة فعليًا على الأجهزة.
      الجهاز المعطّل وقت المرور لا يُحتسب عليه مرور. أي إشعار دائن يظهر كبند سالب في نفس المطالبة.</p>
    </div>

    <div class="inv-sign">
      <div><span>إعداد</span><b class="dots">..................</b><i></i></div>
      <div><span>مراجعة</span><b class="dots">..................</b><i></i></div>
      <div><span>اعتماد الجهة</span><b class="dots">..................</b><i></i></div>
    </div>

    <footer class="inv-foot">
      <span>${esc(inv.number)} • صادرة في ${date(inv.issued_at)}</span>
      <span>منظومة إسناد — إدارة نظم المعلومات والتحول الرقمي، فرع السويس</span>
    </footer>
  </article>
  </div>
  </div>`;

  // QR من رابط المطالبة نفسه (deep link) — بيتولد من id، مش صورة
  const qrHost = main.querySelector('#inv-qr');
  if (qrHost && typeof window.qrcode === 'function') {
    const link = `${CONFIG.APP_URL}#/invoice/${inv.id}`;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(link);
      qr.make();
      qrHost.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 1, scalable: true });
      const svg = qrHost.querySelector('svg');
      if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('class', 'inv-qr-svg'); }
    } catch (e) { qrHost.textContent = ''; }
  }

  // fit-to-width: الورقة ثابتة 210mm، وبنصغّرها نسبةً على الشاشات الأضيق فقط
  const fitEl = main.querySelector('#inv-fit');
  const sheetEl = main.querySelector('#inv-sheet');
  const applyFit = () => {
    if (!fitEl || !sheetEl) return;
    fitEl.style.transform = 'none';
    fitEl.style.height = 'auto';
    const avail = fitEl.parentElement ? fitEl.parentElement.clientWidth : window.innerWidth;
    const w = sheetEl.offsetWidth;
    const k = w > 0 ? Math.min(1, (avail - 8) / w) : 1;
    if (k < 0.999) {
      fitEl.style.transform = `scale(${k})`;
      fitEl.style.transformOrigin = 'top center';
      fitEl.style.height = `${Math.ceil(sheetEl.offsetHeight * k)}px`;
    }
  };
  applyFit();
  window.addEventListener('resize', applyFit);
  setTimeout(applyFit, 120);

  main.querySelector('#inv-print')?.addEventListener('click', () => {
    try { window.print(); } catch { toast('المتصفح منع الطباعة', 'err'); }
  });
  if (window.lucide) window.lucide.createIcons();
}

/* -------------------- تفاصيل المطالبة (سجل المطالبة) -------------------- */
export async function renderInvoiceDetails(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-6 text-center text-slate-400 text-sm">جاري تحميل المطالبة…</div>`;
  let inv, lines = [], assets = [];
  try {
    [inv] = await rest(`v_invoices?select=id,number,status,period_from,period_to,total_piastres,issued_at,issued_by,issued_by_name,company_id,contract_id,cycle_id,company_name,contract_code,contract_title&id=eq.${encodeURIComponent(state.param)}`);
    if (!inv) throw new Error('المطالبة غير موجودة');
    [lines, assets] = await Promise.all([
      rest(`v_billing_lines?select=id,kind,description,amount_piastres,period_from,period_to,qty,unit_amount_piastres,asset_id,reverses_line_id,facility_id,facility_name&invoice_id=eq.${inv.id}&order=created_at`),
      rest('v_assets?select=id,asset_type,serial,nazm_asset_code,facility_id,status').catch(() => []),
    ]);
  } catch (e) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل المطالبة</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p></div></div>`;
    return;
  }
  const assetById = Object.fromEntries(assets.map(a => [a.id, a]));
  const facNames = [...new Set(lines.map(l => l.facility_name || '').filter(Boolean))];
  const net = lines.reduce((s, l) => s + Number(l.amount_piastres || 0), 0);
  const st = { draft: ['مسودة', 'bg-amber-50 text-amber-700'], issued: ['صادرة', 'bg-emerald-50 text-emerald-700'], void: ['ملغاة', 'bg-slate-100 text-slate-500'] }[inv.status] || ['—', 'bg-slate-100'];

  main.innerHTML = `<div class="p-5 lg:p-8 space-y-4">
    <a href="#/billing" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-primary-700">
      <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i> رجوع للفوترة</a>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-5">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="min-w-0">
          <p class="text-[11px] font-bold text-primary-600">مطالبة مالية / مستخلص</p>
          <h3 class="font-black text-slate-900 text-lg mt-0.5 font-mono">${esc(inv.number)}</h3>
          <p class="text-[11px] text-slate-500 mt-1">${esc(inv.company_name)} • <span class="font-mono">${esc(inv.contract_code || '')}</span></p>
          <p class="text-[11px] font-bold text-slate-700 mt-1">المنشأة: ${facNames.length ? esc(facNames.join(' • ')) : '<span class="text-slate-400">غير محددة</span>'}</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold px-2.5 py-1 rounded-md ${st[1]}">${st[0]}</span>
          <a href="#/invoice/${inv.id}/print" class="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-3.5 py-2 shadow-sm">
            <i data-lucide="printer" class="w-3.5 h-3.5"></i> طباعة / PDF</a>
        </div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4">
        ${[
          ['الفترة', `${dateShort(inv.period_from)} — ${dateShort(inv.period_to)}`],
          ['تاريخ الإصدار', dateShort(inv.issued_at)],
          ['عدد البنود', String(lines.length)],
          ['أصدرها', inv.issued_by_name || 'إدارة إسناد'],
        ].map(([l, v]) => `<div class="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
          <p class="text-[10px] font-bold text-slate-400">${l}</p>
          <p class="text-[12.5px] font-extrabold text-slate-800 mt-0.5 num">${esc(v)}</p></div>`).join('')}
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
      <h4 class="font-extrabold text-slate-900 text-sm mb-1">بنود المطالبة والأجهزة</h4>
      <p class="text-[11px] text-slate-500 mb-3">كل بند جاي من مرور دوري على جهاز محدد — تقدر تعرف المكنة فين</p>
      <div class="overflow-x-auto"><table class="w-full text-xs min-w-[680px]">
        <thead><tr class="text-slate-400 border-b border-slate-100">
          <th class="text-right font-bold py-2 pe-3">#</th>
          <th class="text-right font-bold py-2 pe-3">البيان</th>
          <th class="text-right font-bold py-2 pe-3">الجهاز</th>
          <th class="text-right font-bold py-2 pe-3">المنشأة</th>
          <th class="text-right font-bold py-2 pe-3">الكمية</th>
          <th class="text-right font-bold py-2 pe-3">السعر</th>
          <th class="text-right font-bold py-2">الإجمالي</th>
        </tr></thead>
        <tbody>
        ${lines.length ? lines.map((l, i) => {
          const a = l.asset_id ? assetById[l.asset_id] : null;
          return `<tr class="border-b border-slate-50 last:border-0">
            <td class="py-2.5 pe-3 text-slate-400 num">${i + 1}</td>
            <td class="py-2.5 pe-3 text-slate-700">${esc(l.description)}${l.reverses_line_id ? ' <span class="text-[9px] font-bold bg-rose-50 text-rose-600 rounded px-1.5 py-0.5">إشعار دائن</span>' : ''}</td>
            <td class="py-2.5 pe-3 text-slate-600 font-mono text-[11px]" dir="ltr">${a ? esc(a.serial || a.nazm_asset_code || '—') : '—'}</td>
            <td class="py-2.5 pe-3 text-slate-600 text-[11px]">${l.facility_name ? esc(l.facility_name) : '<span class="text-slate-400">غير محددة</span>'}</td>
            <td class="py-2.5 pe-3 text-slate-600 num">${l.qty ?? '—'}</td>
            <td class="py-2.5 pe-3 text-slate-600 num">${l.unit_amount_piastres != null ? egp(l.unit_amount_piastres) : '—'}</td>
            <td class="py-2.5 font-bold ${Number(l.amount_piastres) < 0 ? 'text-rose-600' : 'text-slate-800'} num">${egp(l.amount_piastres)}</td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="py-6 text-center text-slate-400">مفيش بنود على المطالبة</td></tr>'}
        </tbody>
        <tfoot><tr><td colspan="5"></td>
          <td class="pt-2.5 text-[11px] font-bold text-slate-500">الإجمالي</td>
          <td class="pt-2.5 font-black text-slate-900 num">${egp(net)}</td></tr></tfoot>
      </table></div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5 flex items-center justify-between gap-3 flex-wrap">
      <div>
        <h4 class="font-extrabold text-slate-900 text-sm">رابط المطالبة (QR)</h4>
        <p class="text-[11px] text-slate-500 mt-0.5">نفس الرابط اللي على الورقة — بيفتح الصفحة دي بالظبط</p>
      </div>
      <div class="flex items-center gap-3">
        <code class="text-[10px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5" dir="ltr">#/invoice/${inv.id}</code>
        <div id="inv-qr-mini" class="w-16 h-16"></div>
      </div>
    </div>
  </div>`;

  const qrHost = main.querySelector('#inv-qr-mini');
  if (qrHost && typeof window.qrcode === 'function') {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(`${CONFIG.APP_URL}#/invoice/${inv.id}`);
      qr.make();
      qrHost.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 1, scalable: true });
      const svg = qrHost.querySelector('svg');
      if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('class', 'w-16 h-16'); }
    } catch {}
  }
  if (window.lucide) window.lucide.createIcons();
}
