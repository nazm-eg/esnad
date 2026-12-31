/* تقرير الزيارة المطبوع — بنفس قالب التقارير المعتمد في نُظُم (عدة الطباعة nz-print-kit.js):
   هيدر بعمودين، Cairo للهيدر وAlmarai للجداول، صف إجمالي يقفل كل جدول، A4 صفحة واحدة،
   مدد بالساعات والدقايق، ومفيش أي ملاحظات أو حواشي مطبوعة. */

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const egp = p => `${fmt((p || 0) / 100)} ج.م`;
const tstr = x => `${p2(x.getHours())}:${p2(x.getMinutes())}`;
const okDate = d => { const x = new Date(d); return isNaN(x.getTime()) ? null : x; };
/* التاريخ بالمسمّى العربي «31 ديسمبر 2026» زي تقارير نُظُم (نفس دالة عدة الطباعة) */
const arDate = x => (window.NZPrintKit && window.NZPrintKit.arDate) ? window.NZPrintKit.arDate(x)
  : `${x.getDate()} ${['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][x.getMonth()]} ${x.getFullYear()}`;
const date = d => { const x = d ? okDate(d) : null; return x ? arDate(x) : '—'; };
/* كل رقم في <bdi> لوحده: من غير عزل، الأرقام في سياق RTL بتتلزق في بعضها
   («31 ديسمبر 2026 — 12:42» كانت بتطلع «3112:42 — 2026 ديسمبر») */
const dt = d => {
  const x = d ? okDate(d) : null;
  if (!x) return '—';
  const [day, ...rest] = arDate(x).split(' ');
  const year = rest.pop();
  return `<bdi>${day}</bdi> ${esc(rest.join(' '))} <bdi>${year}</bdi> — <bdi dir="ltr">${tstr(x)}</bdi>`;
};
/* تاريخ ووقت في سطر واحد بترتيب LTR ثابت (من غير عكس الأرقام في سياق RTL) */
const dtCell = d => `<span class="nw">${dt(d)}</span>`;

const TYPE_AR = { copier: 'ماكينة تصوير', printer: 'طابعة', computer: 'كمبيوتر', server: 'سيرفر', network: 'شبكة', fingerprint: 'ماكينة بصمة', other: 'أخرى' };
const WORK_TYPE_AR = { fault: 'عطل', preventive: 'صيانة دورية', installation: 'تركيب', network: 'شبكة', software: 'برمجيات' };
const PRIORITY_AR = { normal: 'عادي', urgent: 'عاجل' };
/* صياغة فصحى للتقرير — مختلفة عن لغة الشاشة */
const OUTCOME_FORMAL = { fixed: 'تم الإصلاح', needs_parts: 'يحتاج قطع غيار', not_repaired: 'لم يتم الإصلاح', no_fault_found: 'لا يوجد عيب' };

/* المدة بالساعات والدقايق (مش أيام) */
function dur(minutes) {
  const m = Number(minutes);
  if (minutes === null || minutes === undefined || isNaN(m)) return '—';
  const total = Math.max(0, Math.round(m));
  const h = Math.floor(total / 60), r = total % 60;
  if (!h) return `${r} دقيقة`;
  const hp = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  return r ? `${hp} و${r} دقيقة` : hp;
}

const infoTable = rows => `<table class="info"><tbody>${
  rows.map(([k1, v1, k2, v2]) => `<tr><th>${esc(k1)}</th><td>${v1 || '—'}</td>${
    k2 ? `<th>${esc(k2)}</th><td>${v2 || '—'}</td>` : '<td colspan="2"></td>'}</tr>`).join('')
}</tbody></table>`;

function visitPage(v, { wo, company, parts, multi, last }) {
  const vparts = parts.filter(p => p.visit_id === v.id);
  const partsTotal = vparts.reduce((s, p) => s + Number(p.charge_piastres || 0), 0);
  const fee = Number(v.visit_fee_piastres || 0);
  const labour = Number(v.labour_amount_piastres || 0);
  const total = fee + labour + partsTotal;
  const elapsed = (v.started_at && v.ended_at)
    ? Math.max(0, Math.round((new Date(v.ended_at) - new Date(v.started_at)) / 60000)) : null;

  const woRows = [
    ['رقم أمر الشغل', `<span dir="ltr">${esc(wo.wo_number)}</span>`, 'المنشأة', esc(wo.facility_name_sent)],
    ['الجهاز', esc(TYPE_AR[wo.device_type] || wo.device_type || '—'),
      'الموديل', esc([wo.device_brand, wo.device_model || wo.machine_model_sent].filter(Boolean).join(' '))],
    ['الرقم المسلسل', `<span dir="ltr">${esc(wo.device_serial || wo.machine_serial_sent)}</span>`,
      'الشركة', esc(company?.name || '—')],
    ['نوع العمل', esc(WORK_TYPE_AR[wo.work_type] || wo.work_type || '—'), 'الأهمية', esc(PRIORITY_AR[wo.priority] || wo.priority || '—')],
    ['وقت البلاغ عند نُظُم', dtCell(wo.reported_at), 'وقت الاستلام في إسناد', dtCell(wo.received_at)],
  ];

  const visitRows = [
    ['الفني', esc(v.technician_name), 'تليفون الفني', `<span dir="ltr">${esc(v.technician_phone || '—')}</span>`],
    ['وقت البدء', dtCell(v.started_at), 'وقت الانتهاء', dtCell(v.ended_at)],
    ['المدة', esc(dur(elapsed)), 'ساعات العمل', esc(dur(v.labour_minutes))],
    ['النتيجة', esc(OUTCOME_FORMAL[v.outcome] || v.outcome || '—'), 'زيارة رقم', esc(v.visit_no)],
  ];

  const partsTable = `<table>
    <thead><tr><th style="width:8%">#</th><th class="t">اسم القطعة</th><th style="width:14%">الكمية</th>
      <th style="width:20%">سعر الوحدة</th><th style="width:20%">الإجمالي</th></tr></thead>
    <tbody>${vparts.length ? vparts.map((p, i) => `<tr>
        <td>${i + 1}</td>
        <td class="t">${esc(p.name)}</td>
        <td>${esc(p.qty)}</td>
        <td>${egp(Number(p.charge_piastres || 0) / Math.max(1, Number(p.qty || 1)))}</td>
        <td>${egp(p.charge_piastres)}</td></tr>`).join('')
      : '<tr><td colspan="5">لا توجد قطع مستخدمة في هذه الزيارة</td></tr>'}</tbody>
    <tfoot><tr class="tot"><td colspan="2" class="t">الإجمالي</td><td>${vparts.reduce((s, p) => s + Number(p.qty || 0), 0)}</td>
      <td>—</td><td>${egp(partsTotal)}</td></tr></tfoot></table>`;

  const costTable = `<table class="nums">
    <tbody>
      <tr><th class="t">البيان</th><th style="width:26%">المبلغ</th></tr>
      <tr><td class="t">رسوم الزيارة</td><td>${egp(fee)}</td></tr>
      <tr><td class="t">قيمة العمل</td><td>${egp(labour)}</td></tr>
      <tr><td class="t">إجمالي القطع المستخدمة</td><td>${egp(partsTotal)}</td></tr>
      <tr class="tot"><td class="t">الإجمالي</td><td>${egp(total)}</td></tr>
    </tbody></table>`;

  const sig = `<div class="sig">
    <div>توقيع الفني<small>${esc(v.technician_name || '—')}</small></div>
    <div>اعتماد الشركة<small>${esc(company?.name || '—')}</small></div>
    <div>اعتماد المنشأة<small>${esc(wo.facility_name_sent || '—')}</small></div>
  </div>`;

  return `<div${last ? '' : ' style="page-break-after:always;break-after:page"'}>
    ${multi ? `<h2><span>زيارة رقم ${esc(v.visit_no)}${v.__of ? ` من ${esc(v.__of)}` : ''} — ${esc(date(v.started_at || v.closed_at || v.created_at))}</span></h2>
    <div class="rpt-sub">أمر الشغل ${esc(wo.wo_number)} — ${esc(wo.facility_name_sent)} — ${esc(company?.name || '')}</div>` : ''}
    <h2><span>بيانات أمر الشغل</span></h2>${infoTable(woRows)}
    <h2><span>بيانات الزيارة</span></h2>${infoTable(visitRows)}
    <h2><span>القطع المستخدمة</span></h2>${partsTable}
    <h2><span>التكلفة الإجمالية</span></h2>${costTable}
    ${sig}
  </div>`;
}

/* شعار التقرير: صورة صغيرة مدمجة في المستند نفسه (data URI) عشان التقرير يطبع صح
   حتى لو النت قطع أو الصورة اتأخرت — ونفس الشعار على شاشة الطباعة. */
let LOGO_URI;
async function logoURI() {
  if (LOGO_URI !== undefined) return LOGO_URI;
  const url = new URL('./assets/logo-eha.png', location.href).href;
  try {
    const r = await fetch(url, { cache: 'force-cache' });
    if (!r.ok) throw new Error('logo');
    const b = await r.blob();
    LOGO_URI = await new Promise(res => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result || ''));
      fr.onerror = () => res('');
      fr.readAsDataURL(b);
    });
    if (!LOGO_URI) LOGO_URI = url;
  } catch { LOGO_URI = url; }
  return LOGO_URI;
}

/* ألوان إسناد نفسها (من styles.css وinvoice.css): كحلي #0d3454/#123c5e، تركواز #1f8a8a/#136a69،
   خطوط #cbd6e2، خلفيات فاتحة #eef3f7/#eaf5f5. مفيش أي لون من برّه الموقع.
   الكحلي غامق جدًا فالتباين مقروء لو الطابعة أبيض وأسود. */
const RPT_CSS = `
  .hd{border-bottom-color:#123c5e;margin-bottom:3mm;padding-bottom:2.6mm}
  .hd img{width:18mm;height:18mm;object-fit:contain}
  .hd .l1{color:#33475b}
  .hd .l2{color:#0d3454}
  .hd .l3{color:#136a69}
  .hd .tt{color:#0d3454}
  .hd .per{white-space:pre-line;font-size:9pt;line-height:1.35;color:#6b7a8c}
  h2{color:#12202e;margin:1.4mm 0 1.2mm;font-size:11pt}
  h2 span{border-right-color:#1f8a8a}
  table{margin-bottom:2.2mm}
  th,td{padding:1.7mm 2.4mm;border-color:#cbd6e2}
  thead th{background:#123c5e;color:#fff}
  table.info th{background:#eef3f7;color:#33475b;width:21%}
  table.nums th{background:#f4f7fa;color:#33475b}
  tr.tot td,tr.tot th{background:#eaf5f5;border-top-color:#123c5e;color:#0d3454}
  .sig{margin-top:5mm;page-break-inside:avoid}
  .sig div{padding-top:2mm;border-top-color:#123c5e}
  .sig small{color:#6b7a8c}
  .rpt-sub{font-size:9pt;color:#6b7a8c;margin:-1mm 0 2.5mm;text-align:right}
  .ltr{display:inline-block;direction:ltr;unicode-bidi:isolate;white-space:nowrap}
  .nw{white-space:nowrap}
  /* ترقيم «صفحة X من Y» بتاع العدة بيتحط عند 267mm وبيعدّي حد الصفحة بنص ملّيمتر،
     فبيطلّع صفحة تانية فاضية. اتشال، ورقم الزيارة نفسه بيقول هو فين من كام. */
  .nzfoot{display:none!important}
  @media screen{body{padding-bottom:0!important}}
`;

export async function printVisitReport({ wo, company, visits, parts }, { toast } = {}) {
  if (!window.NZPrintKit) { toast?.('عدة الطباعة لم تُحمَّل — أعد تحميل الصفحة', 'err'); return; }
  const list = visits.filter(Boolean);
  if (!list.length) { toast?.('مفيش زيارة للطباعة', 'err'); return; }
  const multi = list.length > 1;
  const logo = await logoURI();
  const body = list.map((v, i) => visitPage({ ...v, __of: multi ? list.length : 0 }, { wo, company, parts, multi, last: i === list.length - 1 })).join('');
  window.NZPrintKit.open({
    title: multi ? 'تقرير زيارات صيانة' : 'تقرير زيارة صيانة',
    subtitle: `أمر الشغل ${wo.wo_number}${multi ? `\n${list.length} زيارات` : `\nزيارة رقم ${list[0].visit_no}`} • ${date(wo.reported_at)}`,
    logo,
    l1: 'الهيئة العامة للرعاية الصحية',
    l2: 'إدارة نظم المعلومات والتحول الرقمي',
    l3: 'فرع السويس',
    body,
    css: RPT_CSS,
    noSig: true,
    meta: '',
  });
}
