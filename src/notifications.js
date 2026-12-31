/* الإشعارات: جرس وعدّاد غير مقروء + شاشة الإشعارات. كل مستخدم بيشوف إشعارات شركته بس. */

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const dt = d => { if (!d) return '—'; const x = new Date(d);
  return `${p2(x.getDate())}/${p2(x.getMonth() + 1)}/${x.getFullYear()} — ${p2(x.getHours())}:${p2(x.getMinutes())}`; };

const ICON = { 'work_order.new': 'clipboard-list', 'visit.closed': 'check-circle-2' };
const TONE = { 'work_order.new': 'bg-primary-50 text-primary-700', 'visit.closed': 'bg-emerald-50 text-emerald-700' };

let pollTimer = null;

/* مفتاح VAPID العام — ده مفتاح عام، الخاص موجود في أسرار الـEdge Function بس */
const VAPID_PUBLIC = 'BBhiiePkRVbukTrHxSEcmx8cpVmrwUrPLGz2Kxm_RFqnQJ2rWey9zS4_83-6CJMrxU3ktV_BWguYNnt_8iGap-M';

function b64ToU8(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) return 'on';
  } catch { /* لسه مش جاهز */ }
  return Notification.permission === 'denied' ? 'denied' : 'off';
}

export async function enablePush(rest) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('المتصفح ده مش بيدعم إشعارات البوش');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('الإذن مرفوض — فعّل الإشعارات من إعدادات المتصفح للبرنامج');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC) });
  }
  const j = sub.toJSON();
  await rest('rpc/esnad_save_push_subscription', { method: 'POST', body: {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
    p_user_agent: (navigator.userAgent || '').slice(0, 200),
  }});
  return true;
}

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
  const pstate = await pushState().catch(() => 'unsupported');

  main.innerHTML = `
  <div class="p-4 lg:p-8 space-y-3 pb-16">
    ${pstate === 'on' ? `
      <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between gap-2">
        <div class="text-[11.5px] font-bold text-emerald-800">إشعارات الموبايل مفعّلة على الجهاز ده</div>
        <button id="push-off" class="text-[11px] font-bold text-emerald-700 bg-white rounded-lg px-2.5 py-1">إيقاف</button>
      </div>` : pstate === 'off' ? `
      <div class="bg-white border border-slate-200/80 rounded-2xl p-3 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[12px] font-extrabold text-slate-800">فعّل إشعارات الموبايل</div>
          <div class="text-[10.5px] text-slate-500 mt-0.5">توصلك على الموبايل حتى لو البرنامج مقفول</div>
        </div>
        <button id="push-on" class="shrink-0 text-[11px] font-bold text-white bg-primary-700 rounded-lg px-3 py-1.5">فعّل</button>
      </div>` : pstate === 'denied' ? `
      <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-[11px] text-amber-800">
        الإشعارات مرفوضة من المتصفح. فعّلها من إعدادات الموقع في المتصفح، وبعدها ارجع للشاشة دي.
      </div>` : `
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-[11px] text-slate-600">
        المتصفح ده مش بيدعم إشعارات البوش. على الآيفون: ضيف البرنامج للشاشة الرئيسية الأول (مشاركة → إضافة إلى الشاشة الرئيسية) وافتحه من الأيقونة، وبعدها الإشعارات هتشتغل.
      </div>`}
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

  main.querySelector('#push-on')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = '…';
    try {
      await enablePush(rest);
      toast('إشعارات الموبايل اتفعّلت', 'ok');
    } catch (err) { toast(err.message || String(err), 'err'); }
    await renderNotifications(main, state, { rest, toast });
  });

  main.querySelector('#push-off')?.addEventListener('click', async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await rest('rpc/esnad_delete_push_subscription', { method: 'POST', body: { p_endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      toast('اتوقفت إشعارات الموبايل على الجهاز ده', 'ok');
    } catch (err) { toast(err.message || String(err), 'err'); }
    await renderNotifications(main, state, { rest, toast });
  });

  main.querySelector('#mark-all')?.addEventListener('click', async () => {
    await markRead(null);
    toast('اتعلم الكل كمقروء', 'ok');
    await renderNotifications(main, state, { rest, toast });
  });

  if (window.lucide) window.lucide.createIcons();
}
