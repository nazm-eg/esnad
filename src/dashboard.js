/* لوحة القيادة — كل رقم هنا من قاعدة البيانات، مفيش أي بيانات ثابتة. */

const COPIER = ['copier', 'printer'];
const IT = ['computer', 'server', 'network', 'fingerprint', 'other'];

const fmt = n => new Intl.NumberFormat('en-US').format(Math.round(n || 0));
const egp = p => `${fmt((p || 0) / 100)} ج.م`;

const STATUS = {
  new: { t: 'جديد', c: 'bg-slate-100 text-slate-600' },
  assigned: { t: 'تم التعيين', c: 'bg-teal-50 text-teal-700' },
  in_progress: { t: 'جاري التنفيذ', c: 'bg-amber-50 text-amber-700' },
  completed: { t: 'منجز', c: 'bg-emerald-50 text-emerald-700' },
  closed: { t: 'مقفول', c: 'bg-slate-100 text-slate-500' },
  cancelled: { t: 'ملغي', c: 'bg-rose-50 text-rose-600' },
};

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function kpi({ label, value, unit, sub, icon, tone }) {
  return `
    <div class="kpi-card rounded-2xl p-4">
      <div class="flex items-start justify-between">
        <div class="min-w-0">
          <p class="text-[11px] font-bold text-slate-500">${label}</p>
          <p class="mt-1.5 text-2xl font-black text-slate-900 leading-none">
            ${value}<span class="text-xs font-bold text-slate-400 ms-1">${unit || ''}</span>
          </p>
          <p class="mt-1.5 text-[11px] text-slate-500 leading-snug">${sub || ''}</p>
        </div>
        <div class="w-10 h-10 rounded-xl ${tone} flex items-center justify-center shrink-0">
          <i data-lucide="${icon}" class="w-5 h-5"></i>
        </div>
      </div>
    </div>`;
}

export async function renderDashboard(main, state, { rest }) {
  main.innerHTML = `<div class="p-5 lg:p-8 space-y-5">
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
      ${'<div class="kpi-card rounded-2xl h-24 skeleton"></div>'.repeat(4)}
    </div>
    <div class="grid lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 h-80 skeleton"></div>
      <div class="bg-white rounded-2xl border border-slate-200/80 h-80 skeleton"></div>
    </div>
  </div>`;

  let facilities = [], assets = [], wos = [], lines = [], contracts = [];
  let error = '';
  try {
    [facilities, assets, wos, lines, contracts] = await Promise.all([
      rest('v_facilities?select=id,name,city,active&order=name'),
      rest('v_assets?select=id,asset_type,status,facility_id,company_id'),
      rest('v_work_orders?select=wo_number,facility_name_sent,asset_id,description,status,reported_at,device_type,device_model,device_serial,machine_model_sent,machine_serial_sent,work_type&order=reported_at.desc&limit=200'),
      rest('v_billing_lines?select=id,status,amount_piastres,asset_id,kind,period_from,invoice_ref'),
      rest('v_contracts?select=id,code,title,starts_on,ends_on,active,pricing_model'),
    ]);
  } catch (e) {
    error = e.message || 'تعذر تحميل البيانات';
  }

  if (error) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل بيانات اللوحة</p>
      <p class="text-sm text-slate-500 mt-1">${esc(error)}</p></div></div>`;
    return;
  }

  const activeAssets = assets.filter(a => a.status === 'active');
  const copiers = assets.filter(a => COPIER.includes(a.asset_type)).length;
  const its = assets.filter(a => IT.includes(a.asset_type)).length;
  const readiness = assets.length ? Math.round((activeAssets.length / assets.length) * 100) : 0;

  const openWos = wos.filter(w => w.status !== 'closed' && w.status !== 'cancelled');
  const doneWos = wos.filter(w => w.status === 'closed' || w.status === 'completed');

  const issued = lines.filter(l => l.status === 'issued');
  const totalBilled = issued.reduce((s, l) => s + Number(l.amount_piastres || 0), 0);
  const invoices = new Set(issued.map(l => l.invoice_ref).filter(Boolean));

  const facById = Object.fromEntries(facilities.map(f => [f.id, f]));
  const assetById = Object.fromEntries(assets.map(a => [a.id, a]));

  // أسطول: يعمل / صيانة (عليه أمر شغل مفتوح) / متوقف
  const openAssetIds = new Set(openWos.map(w => w.asset_id).filter(Boolean));
  const working = activeAssets.filter(a => !openAssetIds.has(a.id)).length;
  const inMaint = activeAssets.filter(a => openAssetIds.has(a.id)).length;
  const stopped = assets.filter(a => a.status !== 'active').length;

  // المستحقات لكل منشأة
  const byFacility = new Map();
  for (const l of issued) {
    const a = l.asset_id ? assetById[l.asset_id] : null;
    const key = a?.facility_id || '__none';
    byFacility.set(key, (byFacility.get(key) || 0) + Number(l.amount_piastres || 0));
  }
  const facRows = [...byFacility.entries()]
    .map(([k, v]) => ({ name: k === '__none' ? 'غير مرتبط بأصل' : (facById[k]?.name || k), amount: v / 100 }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  const recent = wos.slice(0, 6);
  const contractTitles = contracts.filter(c => c.active).map(c => c.title);

  main.innerHTML = `
  <div class="p-5 lg:p-8 space-y-5">

    <!-- ترحيب -->
    <div class="rounded-2xl bg-gradient-to-l from-primary-900 via-primary-700 to-primary-600 text-white p-5 lg:p-6 shadow-lg shadow-primary-900/10">
      <p class="text-[11px] font-bold text-white/70">${esc(state.companyName)}</p>
      <h3 class="text-lg lg:text-2xl font-black mt-1">أهلاً بك في مركز التحكم والمتابعة</h3>
      <p class="text-xs lg:text-sm text-white/80 mt-2 leading-relaxed">
        تحكم كامل في ${contractTitles.length ? contractTitles.map(t => `<span class="font-bold text-white">${esc(t)}</span>`).join(' و ') : 'العقود المسجلة'}
        بجميع المستشفيات والمراكز الطبية.
      </p>
      <div class="flex flex-wrap gap-2 mt-4">
        <a href="#/maintenance" class="text-[11px] font-bold bg-white/15 hover:bg-white/25 rounded-xl px-3 py-2 flex items-center gap-1.5"><i data-lucide="wrench" class="w-3.5 h-3.5"></i> أوامر الشغل</a>
        <a href="#/billing" class="text-[11px] font-bold bg-white/15 hover:bg-white/25 rounded-xl px-3 py-2 flex items-center gap-1.5"><i data-lucide="receipt" class="w-3.5 h-3.5"></i> الفوترة والمستخلصات</a>
        <a href="#/assets" class="text-[11px] font-bold bg-white/15 hover:bg-white/25 rounded-xl px-3 py-2 flex items-center gap-1.5"><i data-lucide="printer" class="w-3.5 h-3.5"></i> سجل الأصول</a>
      </div>
    </div>

    <!-- KPI -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
      ${kpi({ label: 'المنشآت الصحية المتعاقدة', value: fmt(facilities.filter(f => f.active).length), sub: `${contracts.filter(c => c.active).length} عقد نشط`, icon: 'hospital', tone: 'bg-primary-50 text-primary-600' })}
      ${kpi({ label: 'الأصول (تصوير + IT وشبكات)', value: fmt(assets.length), sub: `${fmt(readiness)}% جاهزية • ${fmt(copiers)} تصوير • ${fmt(its)} كمبيوتر وشبكات`, icon: 'printer', tone: 'bg-primary-50 text-primary-700' })}
      ${kpi({ label: 'أوامر الشغل المفتوحة', value: fmt(openWos.length), sub: `${fmt(doneWos.length)} منجز`, icon: 'wrench', tone: 'bg-gold-50 text-gold-600' })}
      ${kpi({ label: 'إجمالي المستحقات المفوترة', value: egp(totalBilled).replace(' ج.م', ''), unit: 'ج.م', sub: `${fmt(invoices.size)} مستخلص صادر`, icon: 'receipt', tone: 'bg-teal-50 text-teal-700' })}
    </div>

    <!-- الرسوم -->
    <div class="grid lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
        <div class="flex items-start justify-between mb-3">
          <div>
            <h4 class="font-extrabold text-slate-900 text-sm">تحليل المستحقات المالية للمنشآت الصحية</h4>
            <p class="text-[11px] text-slate-500 mt-0.5">إجمالي الفواتير الصادرة لكل منشأة، بالجنيه المصري</p>
          </div>
          <span class="text-[10px] font-bold text-slate-400">${fmt(facRows.length)} منشأة</span>
        </div>
        <div class="h-64"><canvas id="chartBilling"></canvas></div>
        ${facRows.length === 0 ? '<p class="text-center text-xs text-slate-400 mt-2">مفيش بنود مفوترة لحد الآن</p>' : ''}
      </div>

      <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
        <h4 class="font-extrabold text-slate-900 text-sm">كفاءة وجاهزية الأسطول</h4>
        <p class="text-[11px] text-slate-500 mt-0.5 mb-2">حالة الأجهزة المسجلة</p>
        <div class="h-48"><canvas id="chartStatus"></canvas></div>
        <div class="grid grid-cols-3 gap-2 mt-3 text-center">
          <div><p class="text-lg font-black text-emerald-600">${fmt(working)}</p><p class="text-[10px] font-bold text-slate-500">تعمل</p></div>
          <div><p class="text-lg font-black text-amber-500">${fmt(inMaint)}</p><p class="text-[10px] font-bold text-slate-500">صيانة</p></div>
          <div><p class="text-lg font-black text-rose-500">${fmt(stopped)}</p><p class="text-[10px] font-bold text-slate-500">متوقفة</p></div>
        </div>
      </div>
    </div>

    <!-- العقود + أحدث أوامر الشغل -->
    <div class="grid lg:grid-cols-3 gap-4">
      <div class="bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-extrabold text-slate-900 text-sm">متابعة سريان العقود</h4>
          <a href="#/contracts" class="text-[11px] font-bold text-primary-600">عرض الكل</a>
        </div>
        <div class="space-y-2.5">
          ${contracts.length ? contracts.map(c => {
            const days = c.ends_on ? Math.ceil((new Date(c.ends_on) - new Date()) / 86400000) : null;
            const tone = !c.active ? 'bg-slate-100 text-slate-500' : (days !== null && days < 60 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700');
            return `<div class="p-3 rounded-xl border border-slate-200/70">
              <div class="flex items-start justify-between gap-2">
                <p class="text-xs font-extrabold text-slate-800 leading-snug">${esc(c.title)}</p>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${tone} shrink-0">${c.active ? (days === null ? 'سارٍ' : `${days} يوم`) : 'متوقف'}</span>
              </div>
              <p class="text-[10px] text-slate-500 mt-1">${esc(c.code)} • ${esc(c.starts_on)} ← ${c.ends_on ? esc(c.ends_on) : 'مفتوح'}</p>
            </div>`;
          }).join('') : '<p class="text-xs text-slate-400">مفيش عقود مسجلة</p>'}
        </div>
      </div>

      <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 lg:p-5 overflow-hidden">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-extrabold text-slate-900 text-sm">أحدث أوامر الشغل والزيارات</h4>
          <a href="#/maintenance" class="text-[11px] font-bold text-primary-600">سجل أوامر الشغل</a>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs min-w-[600px]">
            <thead>
              <tr class="text-slate-500 border-b border-slate-100">
                <th class="text-right font-bold py-2 pe-2">التاريخ</th>
                <th class="text-right font-bold py-2 pe-2">المنشأة</th>
                <th class="text-right font-bold py-2 pe-2">الجهاز</th>
                <th class="text-right font-bold py-2 pe-2">الوصف</th>
                <th class="text-right font-bold py-2">الحالة</th>
              </tr>
            </thead>
            <tbody>
              ${recent.length ? recent.map(w => {
                const st = STATUS[w.status] || STATUS.new;
                const dev = [w.device_type, w.device_model || w.machine_model_sent].filter(Boolean).join(' • ') || w.machine_serial_sent || '—';
                const date = w.reported_at ? new Date(w.reported_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' }) : '—';
                return `<tr class="border-b border-slate-50 last:border-0">
                  <td class="py-2.5 pe-2 text-slate-500 whitespace-nowrap">${date}</td>
                  <td class="py-2.5 pe-2 font-bold text-slate-800">${esc(w.facility_name_sent || '—')}</td>
                  <td class="py-2.5 pe-2 text-slate-600">${esc(dev)}</td>
                  <td class="py-2.5 pe-2 text-slate-600 max-w-[220px] truncate">${esc(w.description || '—')}</td>
                  <td class="py-2.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${st.c}">${st.t}</span></td>
                </tr>`;
              }).join('') : '<tr><td colspan="5" class="py-6 text-center text-slate-400">مفيش أوامر شغل مسجلة</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>`;

  if (window.lucide) window.lucide.createIcons();
  if (window.Chart) {
    const ctxB = document.getElementById('chartBilling');
    if (ctxB) {
      new Chart(ctxB, {
        type: 'bar',
        data: {
          labels: facRows.length ? facRows.map(r => r.name.length > 18 ? r.name.slice(0, 18) + '…' : r.name) : ['لا توجد بيانات'],
          datasets: [{
            label: 'المستحقات (ج.م)',
            data: facRows.length ? facRows.map(r => r.amount) : [0],
            backgroundColor: '#1f8a8a',
            borderRadius: 10,
            barThickness: 34,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { family: 'Cairo', size: 10 }, color: '#64748b' } },
            x: { grid: { display: false }, ticks: { font: { family: 'Cairo', size: 10 }, color: '#475569' } },
          },
        },
      });
    }
    const ctxS = document.getElementById('chartStatus');
    if (ctxS) {
      const total = working + inMaint + stopped;
      new Chart(ctxS, {
        type: 'doughnut',
        data: {
          labels: ['تعمل بكفاءة', 'تحتاج صيانة', 'متوقفة'],
          datasets: [{
            data: total ? [working, inMaint, stopped] : [1, 0, 0],
            backgroundColor: total ? ['#1f8a8a', '#c9a227', '#b42318'] : ['#e2e8f0', '#e2e8f0', '#e2e8f0'],
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '68%',
          plugins: { legend: { display: false } },
        },
      });
    }
  }
}
