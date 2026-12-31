/* المطالبة/المستخلص — صفحة قابلة للطباعة (A4) من بيانات الفاتورة الحقيقية. */

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const egp = p => `${fmt((p || 0) / 100)} ج.م`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const date = d => d ? new Date(d).toLocaleDateString('ar-EG', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';
const dateShort = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
const KIND = { periodic_visit: 'مرور دوري', flat_monthly: 'ثابت شهري', extra_visit: 'زيارة زيادة', work_order: 'أمر شغل', adjustment: 'إشعار دائن' };

export async function renderInvoice(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-6 text-center text-slate-400 text-sm">جاري تحضير المطالبة…</div>`;
  let inv, lines = [];
  try {
    [inv] = await rest(`v_invoices?select=id,number,status,period_from,period_to,total_piastres,issued_at,company_id,contract_id,cycle_id,company_name,contract_code,contract_title&id=eq.${encodeURIComponent(state.param)}`);
    if (!inv) throw new Error('المطالبة غير موجودة');
    lines = await rest(`v_billing_lines?select=id,kind,description,amount_piastres,period_from,period_to,qty,unit_amount_piastres,reverses_line_id&invoice_id=eq.${inv.id}&order=created_at`);
  } catch (e) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحضير المطالبة</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p></div></div>`;
    return;
  }

  const net = lines.reduce((s, l) => s + Number(l.amount_piastres || 0), 0);

  main.innerHTML = `
  <div class="inv-toolbar flex items-center justify-between gap-3 px-5 lg:px-8 py-3 no-print">
    <a href="#/billing" class="flex items-center gap-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50">
      <i data-lucide="arrow-right" class="w-4 h-4"></i> رجوع للفوترة</a>
    <div class="flex items-center gap-2">
      <span class="text-[11px] text-slate-500 hidden sm:block">مقاس A4 • بيتطبع من المتصفح أو PDF</span>
      <button id="inv-print" class="flex items-center gap-2 text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-4 py-2 shadow-lg shadow-primary-600/20">
        <i data-lucide="printer" class="w-4 h-4"></i> طباعة / PDF</button>
    </div>
  </div>

  <div class="inv-scroll px-3 lg:px-8 pb-10">
  <article id="inv-sheet" class="inv-sheet mx-auto bg-white">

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
        <p class="inv-doc">مطالبة مالية / مستخلص</p>
        <p class="inv-num num">${esc(inv.number)}</p>
        <p class="inv-state ${inv.status === 'void' ? 'is-void' : ''}">${inv.status === 'issued' ? 'صادرة' : inv.status === 'void' ? 'ملغاة' : 'مسودة'}</p>
      </div>
    </header>

    <div class="inv-meta">
      <div><span>الجهة</span><b>${esc(inv.company_name)}</b></div>
      <div><span>العقد</span><b>${esc(inv.contract_code || '—')} — ${esc(inv.contract_title || '')}</b></div>
      <div><span>فترة الاستحقاق</span><b class="num">${dateShort(inv.period_from)} — ${dateShort(inv.period_to)}</b></div>
      <div><span>تاريخ الإصدار</span><b class="num">${dateShort(inv.issued_at)}</b></div>
    </div>

    <table class="inv-table">
      <thead><tr>
        <th class="c-idx">#</th><th>البيان</th><th class="c-kind">النوع</th>
        <th class="c-num">الكمية</th><th class="c-num">السعر</th><th class="c-num">الإجمالي</th>
      </tr></thead>
      <tbody>
      ${lines.length ? lines.map((l, i) => `<tr>
        <td class="c-idx num">${i + 1}</td>
        <td>${esc(l.description)}${l.reverses_line_id ? ' <span class="inv-tag">إشعار دائن</span>' : ''}</td>
        <td class="c-kind">${KIND[l.kind] || esc(l.kind)}</td>
        <td class="c-num num">${l.qty ?? '—'}</td>
        <td class="c-num num">${l.unit_amount_piastres != null ? egp(l.unit_amount_piastres) : '—'}</td>
        <td class="c-num num ${Number(l.amount_piastres) < 0 ? 'neg' : ''}">${egp(l.amount_piastres)}</td>
      </tr>`).join('') : `<tr><td colspan="6" class="inv-empty">لا توجد بنود مرتبطة بالمطالبة</td></tr>`}
      </tbody>
      <tfoot>
        <tr><td colspan="4" class="inv-foot-note">عدد البنود: <b class="num">${lines.length}</b> — القيم بالجنيه المصري</td>
            <td class="c-num inv-total-lbl">الإجمالي</td>
            <td class="c-num inv-total num">${egp(net)}</td></tr>
      </tfoot>
    </table>

    <div class="inv-notes">
      <p><b>ملاحظات:</b> المطالبة صادرة إلكترونيًا من منظومة إسناد، والبنود محسوبة من المرورات الدورية المسجّلة فعليًا على الأجهزة.
      الجهاز المعطّل وقت المرور لا يُحتسب عليه مرور. أي إشعار دائن يظهر كبند سالب في نفس المطالبة.</p>
    </div>

    <div class="inv-sign">
      <div><span>إعداد</span><b>إسناد</b><i></i></div>
      <div><span>مراجعة</span><b class="dots">..................</b><i></i></div>
      <div><span>اعتماد الجهة</span><b class="dots">..................</b><i></i></div>
    </div>

    <footer class="inv-foot">
      <span>${esc(inv.number)} • صادرة في ${date(inv.issued_at)}</span>
      <span>منظومة إسناد — إدارة نظم المعلومات والتحول الرقمي، فرع السويس</span>
    </footer>
  </article>
  </div>`;

  main.querySelector('#inv-print')?.addEventListener('click', () => {
    try { window.print(); } catch { toast('المتصفح منع الطباعة', 'err'); }
  });
  if (window.lucide) window.lucide.createIcons();
}
