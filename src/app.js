import { login, logout, isLoggedIn, getSession, rest, rememberMe } from './api.js';
import { CONFIG } from './config.js';
import { renderDashboard } from './dashboard.js';
import { renderFacilities, renderAssets, renderMaintenance, renderBilling } from './sections.js';
import { renderAdmin } from './admin.js';
import { renderInvoicePrint, renderInvoiceDetails } from './invoice.js';
import { renderCompanies, renderCompany } from './companies.js';

const root = document.getElementById('app');

const state = {
  companyName: '',
  isStaff: false,
  email: '',
  view: parseHash().view,
  param: parseHash().param,
  sub: parseHash().sub,
  openWos: 0,
};

function parseHash() {
  const raw = (location.hash || '#/dashboard').replace(/^#\/?/, '') || 'dashboard';
  const [view, param, sub] = raw.split('/');
  return { view, param, sub };
}

const NAV = [
  { group: 'القائمة الرئيسية' },
  { key: 'dashboard', label: 'لوحة القيادة', icon: 'layout-dashboard' },
  { key: 'facilities', label: 'المنشآت الصحية', icon: 'hospital' },
  { key: 'companies', label: 'الشركات', icon: 'building-2' },
  { key: 'assets', label: 'سجل الأصول والأجهزة', icon: 'printer' },
  { group: 'العمليات والمالية' },
  { key: 'maintenance', label: 'الصيانة والبلاغات', icon: 'wrench', badge: true },
  { key: 'billing', label: 'الفوترة والمستخلصات', icon: 'receipt' },
  { key: 'backup', label: 'النسخ الاحتياطي', icon: 'database-backup', staffOnly: true },
  { group: 'الإدارة', staffOnly: true },
  { key: 'admin', label: 'الشركات والمستخدمون', icon: 'settings', staffOnly: true },
];

export function toast(msg, tone = 'info') {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const colors = { info: 'bg-slate-900', ok: 'bg-emerald-600', warn: 'bg-amber-600', err: 'bg-rose-600' };
  const el = document.createElement('div');
  el.className = `${colors[tone] || colors.info} text-white text-sm font-bold px-4 py-2.5 rounded-xl shadow-lg pointer-events-auto`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* بلاغ عطل: الشركة بتوصف العطل، والبلاغ بيروح للإدارة (مش أمر شغل — أمر الشغل أصله في نُظُم) */
async function openIssueForm() {
  let assets = [];
  try { assets = await rest('v_assets?select=id,asset_type,serial,facility_id,nazm_asset_code&order=facility_id&limit=300'); } catch { assets = []; }
  const box = document.createElement('div');
  box.className = 'fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:p-6';
  box.innerHTML = `<div class="w-full max-w-lg bg-white rounded-2xl shadow-2xl my-6">
    <div class="flex items-center justify-between px-4 py-3 border-b border-slate-100">
      <h3 class="font-black text-slate-900 text-sm">بلاغ عطل</h3>
      <button type="button" data-close class="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center">✕</button>
    </div>
    <form id="issue-form" class="p-4 space-y-3">
      <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">الجهاز (اختياري)</span>
        <select name="asset_id" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <option value="">— بدون تحديد جهاز —</option>
          ${assets.map(a => `<option value="${a.id}">${a.asset_type || ''} ${a.serial || a.nazm_asset_code || ''} — ${a.facility_id || ''}</option>`).join('')}
        </select></label>
      <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">وصف العطل <span class="text-rose-500">*</span></span>
        <textarea name="description" rows="4" required minlength="5" placeholder="اكتب المشكلة بالتفصيل…"
          class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600/25"></textarea></label>
      <label class="block"><span class="block text-[11px] font-bold text-slate-600 mb-1">الأهمية</span>
        <select name="severity" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <option value="normal">عادي</option><option value="high">عالي</option>
          <option value="critical">حرج — الجهاز واقف</option><option value="low">منخفض</option>
        </select></label>
      <p class="text-[10.5px] text-slate-400">البلاغ بيروح لفريق إسناد، وأمر الشغل الرسمي بيتعمل في نُظُم.</p>
      <div class="flex items-center justify-end gap-2 pt-1">
        <button type="button" data-close2 class="text-xs font-bold text-slate-500 px-3 py-2">إلغاء</button>
        <button type="submit" class="text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-4 py-2.5">إرسال البلاغ</button>
      </div>
    </form>
  </div>`;
  document.body.appendChild(box);
  const close = () => box.remove();
  box.querySelector('[data-close]').addEventListener('click', close);
  box.querySelector('[data-close2]').addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  const form = box.querySelector('#issue-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = 'جاري الإرسال…';
    try {
      await rest('rpc/esnad_report_issue', { method: 'POST', body: {
        p_description: form.elements.description.value.trim(),
        p_asset_id: form.elements.asset_id.value || null,
        p_severity: form.elements.severity.value,
      } });
      close(); toast('البلاغ وصل لفريق إسناد', 'ok');
    } catch (err) { btn.disabled = false; btn.textContent = 'إرسال البلاغ'; toast(err.message, 'err'); }
  });
  if (window.lucide) window.lucide.createIcons();
}

/* ------------------------------------------------------------------ */
/* تسجيل الدخول                                                        */
/* ------------------------------------------------------------------ */
function renderLogin(error = '') {
  root.innerHTML = '';
  const view = el(`
    <div class="min-h-screen flex flex-col bg-gradient-to-b from-[#f7f9fc] via-[#f3f6fa] to-[#eaeff5]">

      <div class="flex-1 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">

        <!-- جانب الهوية -->
        <aside class="relative overflow-hidden bg-gradient-to-br from-[#0d3454] via-[#11506b] to-[#1f8a8a] text-white
                      px-6 py-7 lg:px-14 lg:py-12 flex flex-col items-center lg:items-start justify-center gap-6 lg:gap-9">

          <!-- نقش هندسي خفيف -->
          <svg class="pointer-events-none absolute inset-0 w-full h-full opacity-[0.10]" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <pattern id="esnGrid" width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
                <path d="M0 0H56M0 0V56" stroke="white" stroke-width="1" fill="none"/>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#esnGrid)"/>
          </svg>
          <svg class="pointer-events-none absolute -bottom-24 -left-24 w-[26rem] h-[26rem] opacity-[0.12]" viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="96" fill="none" stroke="white" stroke-width="1.2"/>
            <circle cx="100" cy="100" r="72" fill="none" stroke="white" stroke-width="1.2"/>
            <circle cx="100" cy="100" r="48" fill="none" stroke="white" stroke-width="1.2"/>
          </svg>
          <div class="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-white/[0.06]"></div>

          <div class="relative bg-white rounded-2xl px-5 py-4 lg:px-7 lg:py-5 shadow-2xl shadow-black/25">
            <div class="lg:hidden text-center">
              <img src="./assets/logo-lockup-mobile.png" alt="إسناد" class="h-16 w-auto mx-auto">
            </div>
            <img src="./assets/logo-lockup.png" alt="إسناد — برنامج الشركات المتعاقدة" class="hidden lg:block lg:h-36 w-auto">
          </div>

          <div class="relative max-w-md text-center lg:text-right">
            <div class="hidden lg:block w-16 h-[3px] rounded-full bg-[#c9a227] mb-5"></div>
            <p class="text-xl lg:text-3xl font-black leading-snug">
              منظومة واحدة<br class="hidden lg:block"> لعقود الصيانة والمرور الدوري
            </p>
            <p class="text-xs lg:text-sm text-white/70 mt-3 leading-relaxed">
              أوامر الشغل، الزيارات، المرور الشهري، والمستخلصات في مكان واحد، ولكل شركة بياناتها وحدها.
            </p>
          </div>

          <div class="relative hidden lg:grid grid-cols-3 gap-3 w-full max-w-md">
            ${[
              ['shield-check', 'عزل بيانات كل شركة'],
              ['clipboard-check', 'متابعة الزيارات'],
              ['receipt-text', 'مستخلصات شهرية'],
            ].map(([ic, tx]) => `
              <div class="flex items-center gap-2 rounded-xl bg-white/[0.08] border border-white/10 px-3 py-2.5">
                <i data-lucide="${ic}" class="w-4 h-4 text-[#9fe3e3] shrink-0"></i>
                <span class="text-[11px] font-bold text-white/85 leading-tight">${tx}</span>
              </div>`).join('')}
          </div>

          <p class="relative hidden lg:block text-[11px] text-white/40">فرع السويس</p>
        </aside>

        <!-- جانب الفورم -->
        <section class="flex items-center justify-center px-4 py-8 lg:px-12">
          <div class="w-full max-w-md">
            <div class="bg-white rounded-3xl border border-slate-200/60 shadow-[0_24px_60px_-32px_rgba(13,52,84,.55)] p-6 lg:p-9">
              <h2 class="text-xl lg:text-2xl font-black text-slate-900">تسجيل الدخول</h2>
              <p class="text-xs lg:text-sm text-slate-500 mt-1.5 mb-7">ادخل ببيانات الحساب اللي اتعمل من إدارة إسناد.</p>

              <form class="space-y-5">
                <div>
                  <label for="email" class="block text-xs font-bold text-slate-700 mb-2">اسم المستخدم (البريد الإلكتروني)</label>
                  <div class="relative">
                    <i data-lucide="mail" class="w-[18px] h-[18px] text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                    <input id="email" name="email" type="email" required autocomplete="username" dir="ltr"
                      placeholder="name@company.com"
                      class="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-4 pe-11 py-3 text-sm text-slate-800 text-left
                             placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/25 focus:border-[#1f8a8a] transition">
                  </div>
                </div>
                <div>
                  <label for="password" class="block text-xs font-bold text-slate-700 mb-2">كلمة المرور</label>
                  <div class="relative">
                    <i data-lucide="lock" class="w-[18px] h-[18px] text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                    <input id="password" name="password" type="password" required autocomplete="current-password" dir="ltr"
                      placeholder="••••••••"
                      class="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-4 pe-11 py-3 text-sm text-slate-800 text-left
                             placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1f8a8a]/25 focus:border-[#1f8a8a] transition">
                  </div>
                </div>

                <label class="flex items-center gap-2.5 text-xs font-bold text-slate-600 select-none cursor-pointer">
                  <input type="checkbox" name="remember" class="w-[18px] h-[18px] rounded-md border-slate-300 text-[#1f8a8a] focus:ring-[#1f8a8a]/30">
                  تذكرني على هذا الجهاز
                </label>

                <p class="text-xs font-bold text-rose-600 min-h-[1rem] leading-snug">${error}</p>

                <button type="submit"
                  class="w-full bg-gradient-to-l from-[#0d3454] via-[#12556f] to-[#1f8a8a] text-white font-extrabold rounded-xl py-3.5 text-[15px]
                         shadow-lg shadow-[#0d3454]/25 hover:brightness-110 active:scale-[.995] transition">
                  دخول
                </button>
              </form>

              <p class="text-center text-[11px] text-slate-400 mt-5">الدعم الفني: مسؤول الشركة المتعاقدة</p>
            </div>
          </div>
        </section>
      </div>

      <footer class="border-t border-slate-200/70 bg-white/60">
        <div class="px-5 lg:px-10 py-3 flex items-center justify-between text-[11px] text-slate-500">
          <span class="text-slate-400">الإصدار <span dir="ltr" class="font-mono">${CONFIG.VERSION}</span></span>
          <span>الهيئة العامة للرعاية الصحية — فرع السويس</span>
        </div>
      </footer>
    </div>`);

  const rememberBox = view.querySelector('input[name="remember"]');
  rememberBox.checked = rememberMe() || !localStorage.getItem('esnad.remember');
  view.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    const password = e.target.password.value;
    const remember = e.target.remember.checked;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = 'جاري الدخول…';
    try {
      await login(email, password, { remember });
      await bootstrap();
      // لو كان جاي من لينك مباشر (QR مطالبة) نرجّعه لنفس المكان
      let next = '';
      try { next = sessionStorage.getItem('esnad.next') || ''; sessionStorage.removeItem('esnad.next'); } catch {}
      if (next) {
        const h = (next.replace(/^#\/?/, '') || 'dashboard').split('/');
        state.view = h[0]; state.param = h[1];
        location.hash = next.replace(/^#?/, '#');
      }
      render();
    } catch (err) {
      renderLogin(err.message);
    }
  });
  root.appendChild(view);
  if (window.lucide) window.lucide.createIcons();
}

/* ------------------------------------------------------------------ */
/* الهيكل                                                              */
/* ------------------------------------------------------------------ */
async function bootstrap() {
  const s = getSession();
  state.email = s?.user?.email || '';
  try {
    const rows = await rest('v_companies?select=id,name,code');
    if (!rows || rows.length === 0) { state.companyName = state.email; state.isStaff = false; }
    else if (rows.length === 1) { state.companyName = rows[0].name; state.isStaff = false; }
    else { state.companyName = 'إدارة إسناد'; state.isStaff = true; }
  } catch { state.companyName = state.email; }
  try {
    const wos = await rest('v_work_orders?select=status');
    state.openWos = (wos || []).filter(w => w.status !== 'closed' && w.status !== 'cancelled').length;
  } catch { state.openWos = 0; }
}

function sidebar() {
  const items = NAV.map(item => {
    if (item.group) {
      return `<div class="px-4 pt-4 pb-1.5 text-[10px] font-black text-slate-400 tracking-wider">${item.group}</div>`;
    }
    if (item.staffOnly && !state.isStaff) return '';
    const active = state.view === item.key || (item.key === 'companies' && state.view === 'company');
    const badge = item.badge && state.openWos ? `<span class="ms-auto text-[10px] font-black px-2 py-0.5 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-600'}">${state.openWos}</span>` : '';
    return `<a href="#/${item.key}" data-nav="${item.key}"
      class="nav-pill ${active ? 'active' : 'text-slate-600 hover:bg-slate-100'} mx-3 my-0.5 px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-bold">
      <i data-lucide="${item.icon}" class="w-[18px] h-[18px]"></i>
      <span>${item.label}</span>${badge}
    </a>`;
  }).join('');
  return `
    <aside id="sidebar" class="fixed inset-y-0 right-0 z-40 w-72 bg-white border-l border-slate-200/80 flex flex-col translate-x-full lg:translate-x-0 transition-transform duration-300 ease-out">
      <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-center">
        <img src="./assets/logo-lockup.png" alt="إسناد" class="h-12 w-auto">
      </div>
      <div class="px-5 pt-4">
        <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
          <div class="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>${state.isStaff ? 'نطاق الوصول' : 'الشركة المتعاقدة'}</span>
            <span class="flex items-center gap-1 text-emerald-600"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> متصل</span>
          </div>
          <p class="mt-1.5 text-[12px] font-extrabold text-slate-800 leading-snug">${state.isStaff ? 'كل الشركات المتعاقدة' : state.companyName}</p>
        </div>
      </div>
      <nav class="flex-1 overflow-y-auto pb-4">${items}</nav>
      <div class="p-4 border-t border-slate-100">
        <div class="flex items-center gap-2 mb-3">
          <div class="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center"><i data-lucide="user" class="w-4 h-4 text-slate-500"></i></div>
          <div class="min-w-0">
            <p class="text-[11px] font-bold text-slate-800 truncate" dir="ltr">${state.email}</p>
            <p class="text-[10px] text-slate-500">${state.isStaff ? 'إدارة إسناد' : 'حساب شركة'}</p>
          </div>
        </div>
        <button id="logout" class="w-full text-xs font-bold text-slate-600 hover:text-rose-600 border border-slate-200 rounded-xl py-2 flex items-center justify-center gap-2">
          <i data-lucide="log-out" class="w-4 h-4"></i> خروج
        </button>
        <p class="mt-2.5 text-center text-[10px] text-slate-400">الإصدار <span dir="ltr" class="font-mono">${CONFIG.VERSION}</span></p>
      </div>
    </aside>`;
}

function placeholder(title) {
  return `
    <div class="p-8">
      <div class="bg-white rounded-2xl border border-slate-200/80 p-10 text-center">
        <div class="w-14 h-14 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center mb-4">
          <i data-lucide="hammer" class="w-6 h-6 text-slate-400"></i>
        </div>
        <h2 class="text-lg font-extrabold text-slate-800">${title}</h2>
        <p class="text-sm text-slate-500 mt-2">الشاشة دي في المرحلة الجاية. لوحة القيادة هي اللي جاهزة دلوقتي.</p>
      </div>
    </div>`;
}

async function render() {
  if (!isLoggedIn()) {
    // لو جاي من لينك مباشر (زي QR المطالبة) نحفظ المسار ونروحله بعد الدخول
    const want = location.hash && !/^#\/?(dashboard)?$/.test(location.hash) ? location.hash : '';
    if (want) { try { sessionStorage.setItem('esnad.next', want); } catch {} }
    renderLogin();
    return;
  }
  if (state.view === 'invoice') { await renderInvoicePage(); return; }
  const titles = {
    dashboard: 'لوحة القيادة والإحصائيات',
    facilities: 'المنشآت الصحية',
    companies: 'الشركات المتعاقدة',
    company: 'ملف الشركة',
    assets: 'سجل الأصول والأجهزة',
    maintenance: 'الصيانة والبلاغات',
    billing: 'الفوترة والمستخلصات',
    backup: 'النسخ الاحتياطي',
    admin: 'الإدارة',
  };
  root.innerHTML = '';
  const shell = el(`
    <div class="min-h-screen flex">
      ${sidebar()}
      <div id="nav-backdrop" class="fixed inset-0 bg-slate-900/30 z-30 hidden lg:hidden"></div>
      <div class="flex-1 lg:mr-72 min-w-0 overflow-x-hidden">
        <header class="glass-header sticky top-0 z-30 border-b border-slate-200/70">
          <div class="px-5 lg:px-8 py-4 flex items-center justify-between gap-3">
            <button id="nav-toggle" class="lg:hidden shrink-0 w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600">
              <i data-lucide="menu" class="w-4 h-4"></i></button>
            <div class="min-w-0 flex-1">
              <h2 class="text-lg lg:text-xl font-black text-slate-900 leading-tight">${titles[state.view] || 'لوحة القيادة'}</h2>
              <p class="text-[11px] lg:text-xs text-slate-500 mt-0.5">الهيئة العامة للرعاية الصحية • نظام إدارة العقود الموحد</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button id="report-issue" class="flex items-center gap-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50">
                <i data-lucide="bell" class="w-4 h-4"></i> بلاغ عطل
              </button>

            </div>
          </div>
        </header>
        <main id="view" class="min-w-0 max-w-full"></main>
      </div>
    </div>`);
  root.appendChild(shell);

  shell.querySelector('#logout').addEventListener('click', () => { logout(); state.view = 'dashboard'; renderLogin(); });

  // قائمة الموبايل: درج بينفتح ويقفل (كانت بتغطي الشاشة على الموبايل)
  const aside = shell.querySelector('#sidebar');
  const backdrop = shell.querySelector('#nav-backdrop');
  const setNav = (open) => {
    aside.classList.toggle('translate-x-full', !open);
    backdrop.classList.toggle('hidden', !open);
  };
  shell.querySelector('#nav-toggle')?.addEventListener('click', () => setNav(aside.classList.contains('translate-x-full')));
  backdrop?.addEventListener('click', () => setNav(false));
  aside.querySelectorAll('a[data-nav]').forEach(a => a.addEventListener('click', () => setNav(false)));
  shell.querySelectorAll('[data-action="soon"]').forEach(b => b.addEventListener('click', () => toast('الشاشة دي لسه قيد التنفيذ')));
  shell.querySelector('#report-issue')?.addEventListener('click', () => openIssueForm());

  const main = shell.querySelector('#view');
  const ctx = { rest, toast };
  try {
    if (state.view === 'dashboard') await renderDashboard(main, state, ctx);
    else if (state.view === 'facilities') await renderFacilities(main, state, ctx);
    else if (state.view === 'companies') await renderCompanies(main, state, ctx);
    else if (state.view === 'company') await renderCompany(main, state, ctx);
    else if (state.view === 'assets') await renderAssets(main, state, ctx);
    else if (state.view === 'maintenance') await renderMaintenance(main, state, ctx);
    else if (state.view === 'billing') await renderBilling(main, state, ctx);
    else if (state.view === 'admin') await renderAdmin(main, state, ctx);
    else main.innerHTML = placeholder(titles[state.view] || 'قيد التنفيذ');
  } catch (e) {
    main.innerHTML = `<div class="p-8"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل الشاشة</p>
      <p class="text-sm text-slate-500 mt-1">${String(e.message || e)}</p></div></div>`;
  }
  if (window.lucide) window.lucide.createIcons();
}

async function renderInvoicePage() {
  root.innerHTML = '';
  const shell = el(`
    <div class="min-h-screen bg-surface-100">
      <main id="view" class="min-w-0 max-w-full"></main>
    </div>`);
  root.appendChild(shell);
  const main = shell.querySelector('#view');
  try {
    if (state.sub === 'print') await renderInvoicePrint(main, state, { rest, toast });
    else await renderInvoiceDetails(main, state, { rest, toast });
  }
  catch (e) { main.innerHTML = `<div class="p-8 text-center text-rose-600 font-bold">${String(e.message || e)}</div>`; }
}

window.addEventListener('hashchange', async () => {
  const h = parseHash();
  state.view = h.view; state.param = h.param; state.sub = h.sub;
  if (isLoggedIn()) await render();
});

(async function start() {
  if (isLoggedIn()) { await bootstrap(); }
  await render();
})();

// الـ service worker بيتسجل برقم الإصدار، فكل نشر بيعمل كاش جديد
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`./sw.js?v=${encodeURIComponent(CONFIG.VERSION)}`)
      .then(reg => reg.update().catch(() => {}))
      .catch(() => {});
  });
}
