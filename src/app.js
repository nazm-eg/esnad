import { login, logout, isLoggedIn, getSession, rest } from './api.js';
import { renderDashboard } from './dashboard.js';

const root = document.getElementById('app');

const state = {
  companyName: '',
  isStaff: false,
  email: '',
  view: (location.hash || '#/dashboard').replace(/^#\/?/, '') || 'dashboard',
  openWos: 0,
};

const NAV = [
  { group: 'القائمة الرئيسية' },
  { key: 'dashboard', label: 'لوحة القيادة', icon: 'layout-dashboard' },
  { key: 'facilities', label: 'المنشآت الصحية', icon: 'hospital' },
  { key: 'contracts', label: 'العقدين (تصوير + IT)', icon: 'file-signature' },
  { key: 'assets', label: 'سجل الأصول والأجهزة', icon: 'printer' },
  { group: 'العمليات والمالية' },
  { key: 'maintenance', label: 'الصيانة والبلاغات', icon: 'wrench', badge: true },
  { key: 'billing', label: 'الفوترة والمستخلصات', icon: 'receipt' },
  { key: 'backup', label: 'النسخ الاحتياطي', icon: 'database-backup', staffOnly: true },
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

/* ------------------------------------------------------------------ */
/* تسجيل الدخول                                                        */
/* ------------------------------------------------------------------ */
function renderLogin(error = '') {
  root.innerHTML = '';
  const view = el(`
    <div class="min-h-screen flex items-center justify-center px-4 bg-[#f4f7fb]">
      <div class="w-full max-w-sm">
        <div class="flex flex-col items-center text-center mb-5">
          <img src="./assets/logo-mark.png" alt="إسناد" class="w-28 h-28 rounded-2xl shadow-sm">
          <h1 class="mt-3 text-lg font-extrabold text-slate-900">برنامج الشركات المتعاقدة</h1>
          <p class="text-xs text-slate-500 mt-0.5">الهيئة العامة للرعاية الصحية — فرع السويس</p>
        </div>
        <form class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">البريد الإلكتروني</label>
            <input name="email" type="email" required autocomplete="username" dir="ltr"
              class="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">كلمة المرور</label>
            <input name="password" type="password" required autocomplete="current-password" dir="ltr"
              class="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500">
          </div>
          <p class="text-xs font-bold text-rose-600 min-h-[1rem]">${error}</p>
          <button type="submit"
            class="w-full bg-gradient-to-l from-primary-700 to-primary-600 text-white font-bold rounded-xl py-2.5 text-sm shadow-lg shadow-primary-600/20">
            دخول
          </button>
        </form>
        <p class="text-center text-[11px] text-slate-500 mt-4 leading-relaxed">
          الحساب بيتعمل من إدارة إسناد. لو مش عندك حساب، كلّم مسؤول الشركة.
        </p>
      </div>
    </div>`);
  view.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    const password = e.target.password.value;
    try {
      await login(email, password);
      await bootstrap();
      render();
    } catch (err) {
      renderLogin(err.message);
    }
  });
  root.appendChild(view);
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
    const active = state.view === item.key;
    const badge = item.badge && state.openWos ? `<span class="ms-auto text-[10px] font-black px-2 py-0.5 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-600'}">${state.openWos}</span>` : '';
    return `<a href="#/${item.key}" data-nav="${item.key}"
      class="nav-pill ${active ? 'active' : 'text-slate-600 hover:bg-slate-100'} mx-3 my-0.5 px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-bold">
      <i data-lucide="${item.icon}" class="w-[18px] h-[18px]"></i>
      <span>${item.label}</span>${badge}
    </a>`;
  }).join('');
  return `
    <aside id="sidebar" class="fixed inset-y-0 right-0 z-40 w-72 bg-white border-l border-slate-200/80 flex flex-col">
      <div class="p-5 flex items-center gap-3 border-b border-slate-100">
        <img src="./assets/logo-mark.png" alt="إسناد" class="w-11 h-11 rounded-xl">
        <div>
          <span class="text-[10px] font-bold text-primary-600 block">الهيئة العامة للرعاية الصحية</span>
          <h1 class="font-black text-base text-slate-900 leading-tight">منظومة العقود الذكية</h1>
        </div>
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
  if (!isLoggedIn()) { renderLogin(); return; }
  const titles = {
    dashboard: 'لوحة القيادة والإحصائيات',
    facilities: 'المنشآت الصحية',
    contracts: 'العقدين (تصوير + IT)',
    assets: 'سجل الأصول والأجهزة',
    maintenance: 'الصيانة والبلاغات',
    billing: 'الفوترة والمستخلصات',
    backup: 'النسخ الاحتياطي',
  };
  root.innerHTML = '';
  const shell = el(`
    <div class="min-h-screen flex">
      ${sidebar()}
      <div class="flex-1 lg:mr-72 min-w-0">
        <header class="glass-header sticky top-0 z-30 border-b border-slate-200/70">
          <div class="px-5 lg:px-8 py-4 flex items-center justify-between gap-4">
            <div class="min-w-0">
              <h2 class="text-lg lg:text-xl font-black text-slate-900 leading-tight">${titles[state.view] || 'لوحة القيادة'}</h2>
              <p class="text-[11px] lg:text-xs text-slate-500 mt-0.5">الهيئة العامة للرعاية الصحية • نظام إدارة العقود الموحد</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button data-action="soon" class="hidden sm:flex items-center gap-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50">
                <i data-lucide="bell" class="w-4 h-4"></i> بلاغ صيانة
              </button>
              <button data-action="soon" class="flex items-center gap-2 text-xs font-bold text-white bg-gradient-to-l from-primary-700 to-primary-600 rounded-xl px-3 py-2 shadow-lg shadow-primary-600/20">
                <i data-lucide="plus" class="w-4 h-4"></i> إضافة أصل / جهاز
              </button>
            </div>
          </div>
        </header>
        <main id="view"></main>
      </div>
    </div>`);
  root.appendChild(shell);

  shell.querySelector('#logout').addEventListener('click', () => { logout(); state.view = 'dashboard'; renderLogin(); });
  shell.querySelectorAll('[data-action="soon"]').forEach(b => b.addEventListener('click', () => toast('الشاشة دي لسه قيد التنفيذ')));

  const main = shell.querySelector('#view');
  if (state.view === 'dashboard') {
    await renderDashboard(main, state, { rest, toast });
  } else {
    main.innerHTML = placeholder(titles[state.view] || 'قيد التنفيذ');
  }
  if (window.lucide) window.lucide.createIcons();
}

window.addEventListener('hashchange', async () => {
  state.view = (location.hash || '#/dashboard').replace(/^#\/?/, '') || 'dashboard';
  if (isLoggedIn()) await render();
});

(async function start() {
  if (isLoggedIn()) { await bootstrap(); }
  await render();
})();
