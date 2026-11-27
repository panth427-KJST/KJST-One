/**
 * ============================================================
 *  Home.js — เนื้อหาหน้า Home (สาธารณะ ไม่ต้องลงชื่อเข้าใช้)
 * ============================================================
 *  อ่านจากชีต Home_Content: type = banner / news / event / link (greeting แสดงหลังเข้าสู่ระบบ)
 *  แสดงเฉพาะแถวที่ show = TRUE เรียงตาม order แล้ววันที่
 * ============================================================
 */

function homeContent_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('home');
  if (hit) return withLunch_(JSON.parse(hit));

  const st = settings_();
  const v = portalDb_().getSheetByName('Home_Content').getDataRange().getDisplayValues();
  const h = v[0];
  const items = v.slice(1).map(r => {
    const o = {};
    h.forEach((k, i) => { o[k] = r[i]; });
    return o;
  }).filter(o => o.type && o.show === 'TRUE');

  const pick = type => items.filter(o => o.type === type)
    .sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99) || String(b.date).localeCompare(String(a.date)))
    .map(o => ({ title: o.title, detail: o.detail, date: o.date, url: safeUrl_(o.url) }));

  const out = {
    school: st.school_name || '',
    term: st.term || '',
    contact: st.contact || '',
    privacyUrl: safeUrl_(st.privacy_url),
    banners: pick('banner'),
    news: pick('news'),
    events: pick('event'),
    links: pick('link'),
    login: {
      google: st.google_login !== 'FALSE' && !!prop_('GOOGLE_CLIENT_ID'),
      password: st.password_login !== 'FALSE',
      googleClientId: prop_('GOOGLE_CLIENT_ID') || ''
    },
    maintenance: st.maintenance === 'TRUE'
  };
  cache.put('home', JSON.stringify(out), CONFIG.CACHE_SECONDS);
  return withLunch_(out);
}

/**
 * คำทักทายประจำวัน (type = greeting ในชีต Home_Content)
 *   title = ข้อความ, detail = ผู้ทักทาย เช่น "พี่ต้นข้าว · ประธานนักเรียน",
 *   url = รูป (https เช่น https://lh3.googleusercontent.com/d/<FILE_ID>), date = วันที่ต้องการให้แสดง (ว่าง = วนตามลำดับ)
 * แสดงเฉพาะหลังเข้าสู่ระบบ เพราะเป็นรูปนักเรียน (ต้องมีหนังสือยินยอม)
 */
function todayGreeting_() {
  const cache = CacheService.getScriptCache();
  const today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  const key = 'greet:' + today;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  const v = portalDb_().getSheetByName('Home_Content').getDataRange().getDisplayValues();
  const h = v[0];
  const rows = v.slice(1).map(r => {
    const o = {};
    h.forEach((k, i) => { o[k] = r[i]; });
    return o;
  }).filter(o => o.type === 'greeting' && o.show === 'TRUE' && o.title);

  let pick = rows.filter(o => o.date === today)[0];
  const undated = rows.filter(o => !o.date).sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
  if (!pick && undated.length) {
    const day = Math.floor(new Date(today + 'T00:00:00Z').getTime() / 86400000);
    pick = undated[day % undated.length];
  }
  const out = pick ? { text: pick.title, by: pick.detail, image: safeUrl_(pick.url) } : null;
  cache.put(key, JSON.stringify(out), CONFIG.CACHE_SECONDS);
  return out;
}

/** อนุญาตเฉพาะลิงก์ https */
function safeUrl_(u) {
  u = String(u || '').trim();
  return /^https:\/\//i.test(u) ? u : '';
}

/** เรียกหลังแก้ชีต Home_Content / Settings / Modules ถ้าอยากให้เห็นผลทันที */
function clearCache() {
  CacheService.getScriptCache().removeAll(['home', 'settings', 'modules', 'advisors', 'roles', 'ann', 'ann_school', 'staff', 'lunch:' + todayTh_()]);
}

/** เมนูอาหารกลางวันวันนี้ (ข้อมูลสาธารณะ แคชแยก 5 นาที) */
function withLunch_(out) {
  try { out.lunch = lunchToday_(); } catch (e) { out.lunch = null; console.error('lunch: ' + e.message); }
  return out;
}
