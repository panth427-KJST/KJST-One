/**
 * ============================================================
 *  Home.js — เนื้อหาหน้า Home (สาธารณะ ไม่ต้องลงชื่อเข้าใช้)
 * ============================================================
 *  อ่านจากชีต Home_Content: type = banner / news / event / link
 *  แสดงเฉพาะแถวที่ show = TRUE เรียงตาม order แล้ววันที่
 * ============================================================
 */

function homeContent_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('home');
  if (hit) return JSON.parse(hit);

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
  return out;
}

/** อนุญาตเฉพาะลิงก์ https */
function safeUrl_(u) {
  u = String(u || '').trim();
  return /^https:\/\//i.test(u) ? u : '';
}

/** เรียกหลังแก้ชีต Home_Content / Settings / Modules ถ้าอยากให้เห็นผลทันที */
function clearCache() {
  CacheService.getScriptCache().removeAll(['home', 'settings', 'modules', 'advisors']);
}
