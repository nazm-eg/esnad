/* الإشعارات: جرس وعدّاد غير مقروء + شاشة الإشعارات. كل مستخدم بيشوف إشعارات شركته بس. */

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const dt = d => { if (!d) return '—'; const x = new Date(d);
  return `${p2(x.getDate())}/${p2(x.getMonth() + 1)}/${x.getFullYear()} — ${p2(x.getHours())}:${p2(x.getMinutes())}`; };

const ICON = { 'work_order.new': 'clipboard-list', 'visit.closed': 'check-circle-2' };
const TONE = { 'work_order.new': 'bg-primary-50 text-primary-700', 'visit.closed': 'bg-emerald-50 text-emerald-700' };

let pollTimer = null;

/* العدّاد في الشريط الجانبي — بيقرأ كل ٣٠ ثانية، مش مرة واحدة عند فتح الصفحة */
export function startNotifier(rest, intervalMs = 30000) {
  const paint = (n) => {
    const el = document.getElementById('notif-badge');
    if (!el) return;
    if (n > 0) { el.textContent = n > 99 ? '99+' : String(n); el.classList.remove('hidden'); }
    else { el.textContent = ''; el.classList.add('hidden'); }
  };
  const tick = async () => {
    try {
      const rows = await rest('v_notifications?select=id,is_read&limit=100');
      paint(rows.filter(r => !r.is_read).length);
    } catch { /* الشبكة وقعت: نسيب العدّاد زي ما هو */ }
  };
  if (pollTimer) clearInterval(pollTimer);
  window.removeEventListener('esnad:notif-changed', tick);
  window.addEventListener('esnad:notif-changed', tick);
  tick();
  pollTimer = setInterval(tick, intervalMs);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); }, { once: true });
  return () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
}

export function stopNotifier() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

export async function renderNotifications(main, state, { rest, toast }) {
  main.innerHTML = `<div class="p-5 lg:p-8 text-center text-slate-400 text-sm">جاري تحميل الإشعارات…</div>`;
  let rows = [];
  try {
    rows = await rest('v_notifications?select=id,kind,title,body,link,created_at,is_read&order=created_at.desc&limit=60');
  } catch (e) {
    main.innerHTML = `<div class="p-6"><div class="bg-white rounded-2xl border border-rose-200 p-6 text-center">
      <p class="font-bold text-rose-600">تعذر تحميل الإشعارات</p><p class="text-sm text-slate-500 mt-1">${esc(e.message)}</p></div></div>`;
    return;
  }
  const unread = rows.filter(r => !r.is_read).length;

  main.innerHTML = `
  <div class="p-4 lg:p-8 space-y-3 pb-16">
    <div class="flex items-center justify-between gap-2">
      <div class="text-[11px] text-slate-500">${unread ? `${unread} غير مقروء` : 'كله مقروء'}</div>
      ${unread ? `<button id="mark-all" class="text-[11px] font-bold text-primary-700 bg-primary-50 rounded-lg px-3 py-1.5">تعليم الكل كمقروء</button>` : ''}
    </div>
    ${rows.length ? rows.map(n => `
      <div class="bg-white rounded-2xl border ${n.is_read ? 'border-slate-200/70' : 'border-primary-200'} p-3.5 flex items-start gap-3" data-notif="${n.id}" data-link="${esc(n.link || '')}">
        <span class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${TONE[n.kind] || 'bg-slate-100 text-slate-600'}">
          <i data-lucide="${ICON[n.kind] || 'bell'}" class="w-4 h-4"></i></span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <div class="text-[12.5px] font-extrabold text-slate-800 truncate">${esc(n.title)}</div>
            ${n.is_read ? '' : '<span class="shrink-0 w-2 h-2 rounded-full bg-primary-600"></span>'}
          </div>
          ${n.body ? `<div class="text-[11.5px] text-slate-600 mt-0.5">${esc(n.body)}</div>` : ''}
          <div class="text-[10.5px] text-slate-400 mt-1">${dt(n.created_at)}</div>
        </div>
        ${n.link ? '<i data-lucide="chevron-left" class="w-4 h-4 text-slate-300 mt-1"></i>' : ''}
      </div>`).join('') : `
      <div class="bg-white rounded-2xl border border-slate-200/70 p-10 text-center text-slate-400 text-[12.5px]">
        مفيش إشعارات لسه.</div>`}
  </div>`;

  const markRead = async (ids) => {
    try {
      await rest('rpc/esnad_mark_notifications_read', { method: 'POST', body: { p_ids: ids } });
      window.dispatchEvent(new Event('esnad:notif-changed'));
    } catch (e) { toast(e.message, 'err'); }
  };

  main.querySelectorAll('[data-notif]').forEach(el => {
    el.addEventListener('click', async () => {
      const id = el.dataset.notif, link = el.dataset.link;
      await markRead([id]);
      if (link) location.hash = link; else await renderNotifications(main, state, { rest, toast });
    });
  });

  main.querySelector('#mark-all')?.addEventListener('click', async () => {
    await markRead(null);
    toast('اتعلم الكل كمقروء', 'ok');
    await renderNotifications(main, state, { rest, toast });
  });

  if (window.lucide) window.lucide.createIcons();
}
