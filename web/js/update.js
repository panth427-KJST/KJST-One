// ============================================================
//  update.js — ตรวจว่ามีหน้าเว็บรุ่นใหม่หรือไม่ (กันหน้าเก่าที่เปิดค้างไว้เรียก API รุ่นใหม่แล้วพัง)
//  - รุ่นของหน้านี้ = ?v=<commit> ที่ stamp-version.mjs ใส่ให้ไฟล์นี้ผ่าน import map (เปิดในเครื่อง = ไม่มี → ไม่ตรวจ)
//  - รุ่นล่าสุด = ?v= ของ js/app.js ใน index.html บนเซิร์ฟเวอร์ (โหลดแบบไม่ใช้แคช)
//  - ตรวจเมื่อ: กลับมาที่แท็บ/แอป, เปลี่ยนหน้า (เว้นช่วง), และทันทีเมื่อมี error ในหน้าเว็บ
//  - รุ่นไม่ตรง → แถบด้านบน "มีเวอร์ชันใหม่ แตะเพื่อโหลดใหม่"
// ============================================================
const CURRENT = new URL(import.meta.url).searchParams.get('v');
const GAP_MS = 60 * 1000;   // ตรวจปกติไม่ถี่กว่านาทีละครั้ง
let lastCheck = 0, shown = false, busy = null;

async function latestVersion() {
  const res = await fetch('./index.html?_=' + Date.now(), { cache: 'no-store' });
  if (!res.ok) return null;
  const m = (await res.text()).match(/js\/app\.js\?v=([\w-]+)/);
  return m ? m[1] : null;
}

/** ตรวจรุ่น · force = ตรวจทันทีไม่สนช่วงเว้น · คืน true ถ้ามีรุ่นใหม่ */
export async function checkUpdate(force = false) {
  if (!CURRENT || shown) return shown;
  if (busy) return busy;
  if (!force && Date.now() - lastCheck < GAP_MS) return false;
  lastCheck = Date.now();
  busy = latestVersion()
    .then(v => { if (v && v !== CURRENT) showBanner(); return shown; })
    .catch(() => false)
    .finally(() => { busy = null; });
  return busy;
}

function showBanner() {
  if (shown) return;
  shown = true;
  const bar = document.createElement('button');
  bar.type = 'button';
  bar.id = 'updateBar';
  bar.setAttribute('role', 'alert');
  bar.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 10px);z-index:9999;'
    + 'border:0;border-radius:14px;padding:12px 16px;background:#1E3A8A;color:#fff;font:500 15px Sarabun,sans-serif;'
    + 'box-shadow:0 6px 20px rgba(30,58,138,.35);display:flex;align-items:center;gap:10px;justify-content:center;cursor:pointer';
  bar.innerHTML = '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#F59E0B;flex:none"></span>'
    + '<span>มีเวอร์ชันใหม่ของ KJST One <b style="color:#FCD34D">แตะเพื่อโหลดใหม่</b></span>';
  bar.addEventListener('click', () => location.reload());
  document.body.appendChild(bar);
}

// กลับมาที่แท็บ (Safari/LINE คืนหน้าเดิมจากหน่วยความจำโดยไม่โหลดใหม่)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
window.addEventListener('pageshow', e => { if (e.persisted) checkUpdate(true); });
// error ที่ไม่ได้ดักไว้ → อาจเป็นหน้าเก่า ตรวจทันที
window.addEventListener('error', () => checkUpdate(true));
window.addEventListener('unhandledrejection', () => checkUpdate(true));
