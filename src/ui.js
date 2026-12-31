export const AR = {
  status: { new: 'جديد', assigned: 'تم التعيين', in_progress: 'جاري التنفيذ', waiting_parts: 'بانتظار قطعة', done: 'منجَز', cancelled: 'ملغي' },
  nazm: { 'جديد': 'جديد', 'مُستلَم': 'مستلَم', 'مُنجَز': 'منجَز', 'مُلغى': 'ملغي', 'مسودة': 'مسودة' },
  condition: { working: 'شغال', down: 'معطل', unknown: 'غير محدد' },
  pstatus: { pending: 'لم يتم', done: 'تم', missed: 'فات', skipped: 'متخطى', not_applicable: 'غير منطبق' },
  type: { copier: 'ماكينة تصوير', printer: 'طابعة', computer: 'كمبيوتر', server: 'سيرفر', network: 'شبكة', fingerprint: 'بصمة', other: 'أخرى' },
};

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('ar-EG', { day: '2-digit', month: 'short', year: 'numeric' });
}
export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return d.toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
export function piastres(n) {
  if (n === null || n === undefined) return '—';
  return (Number(n) / 100).toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ج';
}
