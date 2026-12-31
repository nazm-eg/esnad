import { AR, el, fmtDate, fmtDateTime, piastres } from './ui.js';
import { rest, logout, getSession } from './api.js';

const chip = (text, tone = '') => el('span', { class: `chip ${tone}` }, text);

export function renderLogin(root, { onSubmit, error }) {
  root.replaceChildren(
    el('div', { class: 'login-wrap' },
      el('div', { class: 'brand' },
        el('img', { class: 'login-logo', src: './assets/logo-mark.png', alt: 'إسناد', width: '112', height: '112' }),
        el('p', { class: 'brand-line' }, 'برنامج الشركات المتعاقدة'),
        el('p', { class: 'brand-sub' }, 'الهيئة العامة للرعاية الصحية — فرع السويس'),
      ),
      el('form', {
        class: 'card login-card',
        onsubmit: (e) => { e.preventDefault(); onSubmit(e.target.email.value.trim(), e.target.password.value); },
      },
        el('label', {}, 'البريد الإلكتروني', el('input', { name: 'email', type: 'email', required: 'true', autocomplete: 'username', dir: 'ltr' })),
        el('label', {}, 'كلمة المرور', el('input', { name: 'password', type: 'password', required: 'true', autocomplete: 'current-password', dir: 'ltr' })),
        error ? el('div', { class: 'alert' }, error) : null,
        el('button', { class: 'btn primary', type: 'submit' }, 'دخول'),
      ),
      el('p', { class: 'muted small center' }, 'الحساب بيتعمل من إدارة إسناد. لو مش عندك حساب، كلّم مسؤول الشركة.'),
    ),
  );
}

function shell({ title, subtitle, active, body, onNav, company }) {
  const tabs = [
    ['workorders', 'أوامر الشغل'],
    ['periodic', 'المرور الشهري'],
  ];
  return el('div', { class: 'shell' },
    el('header', { class: 'topbar' },
      el('div', { class: 'brand-row' },
        el('img', { class: 'logo-sm', src: './assets/icon-192.png', alt: 'إسناد', width: '40', height: '40' }),
        el('div', { class: 'company-name' }, company || 'إسناد'),
      ),
      el('button', { class: 'btn ghost', onclick: onNav.logout }, 'خروج'),
    ),
    el('nav', { class: 'tabs' },
      ...tabs.map(([key, label]) => el('button', {
        class: `tab ${active === key ? 'on' : ''}`,
        onclick: () => onNav.go(key),
      }, label)),
    ),
    el('main', { class: 'content' },
      el('div', { class: 'page-head' }, el('h2', {}, title), subtitle ? el('p', { class: 'muted' }, subtitle) : null),
      body,
    ),
  );
}

export function renderWorkOrders(root, ctx, { rows, error, loading }) {
  const body = loading ? el('div', { class: 'card muted' }, 'بجيب البيانات…')
    : error ? el('div', { class: 'card alert' }, error)
    : rows.length === 0 ? el('div', { class: 'card muted' }, 'مفيش أوامر شغل موجّهة للشركة لحد الآن.')
    : el('div', { class: 'list' }, ...rows.map(wo => el('a', {
        class: 'card row', href: `#/wo/${encodeURIComponent(wo.wo_number)}`,
      },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, wo.facility_name_sent || 'منشأة غير محددة'),
          el('div', { class: 'muted small' },
            [AR.type[wo.device_type] || wo.device_type, wo.device_brand, wo.device_model].filter(Boolean).join(' ') || 'بدون جهاز محدد',
            wo.device_serial ? ` · ${wo.device_serial}` : '',
          ),
        ),
        el('div', { class: 'row-side' },
          chip(AR.status[wo.status] || wo.status, 'st-' + wo.status),
          el('div', { class: 'muted small num' }, wo.wo_number),
          el('div', { class: 'muted small' }, fmtDate(wo.received_at)),
        ),
      )));

  root.replaceChildren(shell({
    title: 'أوامر الشغل',
    subtitle: 'الأوامر اللي نُظُم وجّهها للشركة. الأصل والحالة الرسمية في نُظُم، والتنفيذ هنا.',
    active: 'workorders',
    body,
    onNav: ctx,
    company: ctx.company,
  }));
}

export async function renderWorkOrder(root, ctx, woNumber) {
  root.replaceChildren(shell({ title: 'أمر شغل', active: 'workorders', body: el('div', { class: 'card muted' }, 'بجيب التفاصيل…'), onNav: ctx, company: ctx.company }));
  let wo, visits = [];
  try {
    const [w] = await rest(`v_work_orders?wo_number=eq.${encodeURIComponent(woNumber)}&select=*`);
    wo = w;
    if (!wo) throw new Error('أمر الشغل غير موجود');
    visits = await rest(`v_visits?wo_number=eq.${encodeURIComponent(woNumber)}&select=*&order=created_at.desc`);
  } catch (e) {
    root.replaceChildren(shell({ title: 'أمر شغل', active: 'workorders', body: el('div', { class: 'card alert' }, e.message), onNav: ctx, company: ctx.company }));
    return;
  }
  const field = (k, v) => el('div', { class: 'field' }, el('div', { class: 'muted small' }, k), el('div', {}, v || '—'));
  const body = el('div', { class: 'stack' },
    el('div', { class: 'card' },
      el('div', { class: 'row-between' },
        el('h3', {}, wo.facility_name_sent || 'منشأة غير محددة'),
        el('div', { class: 'chips' },
          wo.assignment_state === 'active' ? chip('تكليف نشط', 'ghost') : null,
          chip(AR.status[wo.status] || wo.status, 'st-' + wo.status),
        ),
      ),
      el('div', { class: 'grid' },
        field('رقم أمر الشغل', el('span', { class: 'num' }, wo.wo_number)),
        field('تاريخ البلاغ', fmtDate(wo.reported_at)),
        field('استُلم في إسناد', fmtDateTime(wo.received_at)),
        field('القسم', wo.department_name),
        field('الجهاز', [AR.type[wo.device_type] || wo.device_type, wo.device_brand, wo.device_model].filter(Boolean).join(' ')),
        field('الرقم المسلسل', wo.device_serial),
        field('الباركود', wo.device_barcode),
        field('مكان الجهاز', wo.device_location),
      ),
      el('div', { class: 'field wide' }, el('div', { class: 'muted small' }, 'وصف العطل'), el('div', {}, wo.description || wo.fault || '—')),
    ),
    el('div', { class: 'card' },
      el('h3', {}, 'الزيارات'),
      visits.length === 0 ? el('div', { class: 'muted' }, 'مفيش زيارة مسجلة بعد.')
        : el('div', { class: 'list' }, ...visits.map(v => el('div', { class: 'row' },
            el('div', { class: 'row-main' },
              el('div', { class: 'row-title' }, AR.status[v.status] || v.status),
              el('div', { class: 'muted small' }, [v.technician_name, v.started_at ? fmtDateTime(v.started_at) : null].filter(Boolean).join(' · ') || 'بدون فني'),
            ),
            el('div', { class: 'row-side' }, el('div', { class: 'num' }, piastres((v.labour_amount_piastres || 0) + (v.visit_fee_piastres || 0)))),
          ))),
      el('button', { class: 'btn', disabled: 'true' }, 'تسجيل زيارة (الخطوة الجاية)'),
    ),
  );
  root.replaceChildren(shell({ title: wo.wo_number, subtitle: 'تفاصيل الأمر والزيارات', active: 'workorders', body, onNav: ctx, company: ctx.company }));
}

export async function renderPeriodic(root, ctx) {
  root.replaceChildren(shell({ title: 'المرور الشهري', active: 'periodic', body: el('div', { class: 'card muted' }, 'بجيب الشهر…'), onNav: ctx, company: ctx.company }));
  let rows = [];
  try {
    rows = await rest('v_periodic_board?select=*&order=window_from.desc&limit=100');
  } catch (e) {
    root.replaceChildren(shell({ title: 'المرور الشهري', active: 'periodic', body: el('div', { class: 'card alert' }, e.message), onNav: ctx, company: ctx.company }));
    return;
  }
  const body = rows.length === 0
    ? el('div', { class: 'card muted' }, 'مفيش مرورات متولدة. المرور بيتولد أول كل شهر لكل أصل في نطاق العقد.')
    : el('div', { class: 'list' }, ...rows.map(r => el('div', { class: 'card row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, `${AR.type[r.device_type] || 'أصل'} · ${r.device_model || ''}`),
          el('div', { class: 'muted small num' }, [r.device_code, r.device_serial].filter(Boolean).join(' · ')),
          el('div', { class: 'muted small' }, `${fmtDate(r.window_from)} — ${fmtDate(r.window_to)}`),
        ),
        el('div', { class: 'row-side' },
          chip(AR.pstatus[r.status] || r.status, 'ps-' + r.status),
          r.asset_condition ? chip(AR.condition[r.asset_condition], r.asset_condition === 'working' ? 'ok' : 'warn') : null,
          r.billable ? el('div', { class: 'muted small' }, 'قابل للفوترة') : null,
        ),
      )));
  root.replaceChildren(shell({ title: 'المرور الشهري', active: 'periodic', subtitle: 'كل أصل له مرور كل شهر. المرور على أصل معطل مش بيتحاسب، وبيتحول أمر شغل.', body, onNav: ctx, company: ctx.company }));
}
