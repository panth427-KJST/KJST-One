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

/* ==================== คำทักทายตามช่วงเวลา ==================== */
// เลือกคำตามช่วงเวลา (เวลาในเครื่องนักเรียน) และสลับคำทุกวัน แต่คงที่ทั้งวัน
const GREETS = {
  morning: ['อรุณสวัสดิ์', 'Good morning', 'เช้านี้สดใส', 'หวัดดีตอนเช้า'],   // 05:00–10:59
  noon:    ['Hi', 'หวัดดี', 'บ่ายนี้สู้ ๆ', 'สวัสดีตอนบ่าย'],                  // 11:00–15:59
  evening: ['Hey', 'เย็นแล้วนะ', 'เหนื่อยไหมวันนี้', 'สวัสดีตอนเย็น'],          // 16:00–18:59
  night:   ['ดึกแล้วนะ', 'Good night', 'พักผ่อนบ้างนะ', 'ราตรีสวัสดิ์']         // 19:00–04:59
};

export function greeting(now = new Date()) {
  const h = now.getHours();
  const slot = h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'noon' : h >= 16 && h < 19 ? 'evening' : 'night';
  const list = GREETS[slot];
  const day = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86400000);
  return list[day % list.length];
}

/* ==================== ไอคอน (เส้น SVG) ==================== */
const P = {
  home: '<path d="M3 11l9-7 9 7v9H3z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  check: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M9 15l2 2 4-4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  megaphone: '<path d="M3 10v4h3l7 5V5L6 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  food: '<path d="M3 13h18a9 9 0 0 1-18 0z"/><path d="M8 9c0-2 2-2 2-4M12 9c0-2 2-2 2-4M16 9c0-2 2-2 2-4"/>',
  school: '<path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-5h6v5"/><path d="M12 5V2l3 1.5L12 5"/>',
  exam: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3h6v3H9zM9 11h6M9 15h4"/>',
  paper: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 14l2 2 4-4"/>',
  heart: '<path d="M12 20s-7-4.4-9-8.6A5 5 0 0 1 12 6a5 5 0 0 1 9 5.4C19 15.6 12 20 12 20z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>'
};
export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.home}</svg>`;
}
