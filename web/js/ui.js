// ============================================================
//  ui.js — ตัวช่วยสร้างหน้าจอ (escape ข้อความทุกครั้งกัน XSS)
// ============================================================

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sel, root = document) => root.querySelector(sel);

export function setView(html) {
  const main = $('#view');
  main.innerHTML = html;
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

export function loading(text = 'กำลังโหลด…') {
  return `<div class="loading"><div class="spinner"></div><p>${esc(text)}</p></div>`;
}

export function alertBox(message, kind = 'error') {
  return `<div class="alert alert-${kind}" role="alert">${esc(message)}</div>`;
}

/** วันที่ yyyy-mm-dd → { d: '25', m: 'พ.ย.' } */
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export function thDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  return { d: String(Number(m[3])), m: TH_MONTH[Number(m[2]) - 1] || '' };
}

export function isLineBrowser() {
  return /\bLine\//i.test(navigator.userAgent);
}

export function externalBrowserUrl() {
  const u = new URL(location.href);
  u.searchParams.set('openExternalBrowser', '1');
  return u.toString();
}
