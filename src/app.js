import { login, logout, isLoggedIn, getSession, rest } from './api.js';
import { renderLogin, renderWorkOrders, renderWorkOrder, renderPeriodic } from './screens.js';
import { CONFIG } from './config.js';

const root = document.getElementById('app');
let companyName = '';

const ctx = {
  get company() { return companyName; },
  go(hash) { location.hash = '#/' + hash; },
  logout() { logout(); render(); },
};

async function loadCompany() {
  if (!isLoggedIn()) return;
  try {
    const rows = await rest('v_companies?select=name,code');
    if (!rows || rows.length === 0) companyName = '';
    else if (rows.length === 1) companyName = rows[0].name;
    else companyName = 'إدارة إسناد';
  } catch { companyName = ''; }
}

function showLogin(error) {
  renderLogin(root, {
    error,
    onSubmit: async (email, password) => {
      try {
        await login(email, password);
        await loadCompany();
        await render();
      } catch (e) {
        showLogin(e.message);
      }
    },
  });
}

async function render() {
  if (!isLoggedIn()) {
    showLogin();
    return;
  }
  const s = getSession();
  if (!companyName) {
    try {
      const rows = await rest('v_companies?select=name');
      companyName = rows?.length > 1 ? 'إدارة إسناد' : (rows?.[0]?.name || s?.user?.email || '');
    } catch {}
  }
  const route = (location.hash || '#/workorders').replace(/^#\/?/, '');
  if (route.startsWith('wo/')) {
    await renderWorkOrder(root, ctx, decodeURIComponent(route.slice(3)));
  } else if (route === 'periodic') {
    await renderPeriodic(root, ctx);
  } else {
    try {
      const rows = await rest('v_work_orders?select=*&order=received_at.desc&limit=50');
      renderWorkOrders(root, ctx, { rows });
    } catch (e) {
      renderWorkOrders(root, ctx, { rows: [], error: e.message });
    }
  }
}

window.addEventListener('hashchange', render);
if (navigator.serviceWorker && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
render();
