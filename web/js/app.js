// ============================================================
//  app.js — router + หน้าจอหลัก
// ============================================================
//  เส้นทาง (location.hash):
//    #home      หน้าแรกสาธารณะ
//    #login     เข้าสู่ระบบ
//    #password  ตั้ง/เปลี่ยนรหัสผ่าน
//    #app       Dashboard (ต้องเข้าสู่ระบบ)
//    #m-<id>    หน้ารายละเอียดโมดูล เช่น #m-profile
// ============================================================
import { call, session, ApiError } from './api.js';
import { esc, $, setView, loading, alertBox, thDate, isLineBrowser, externalBrowserUrl, greeting, icon } from './ui.js';
import { MODULES } from './modules/index.js';
import { viewCouncil } from './council.js';

const state = {
  home: null,        // เนื้อหาหน้า Home
  boot: null,        // ข้อมูลหลังเข้าสู่ระบบ
  mustChange: false
};

/* ==================== Router ==================== */

const routes = {
  home: viewHome,
  login: viewLogin,
  password: viewPassword,
  app: viewDashboard,
  council: viewCouncil   // เฉพาะสภานักเรียน (server ตรวจสิทธิ์)
};

function go(route) {
  if (location.hash === '#' + route) render(); else location.hash = route;
}

async function render() {
  const route = location.hash.replace('#', '') || (session.get() ? 'app' : 'home');
  const authed = !!session.get();
  renderChrome(route, authed);

  if ((route === 'app' || route === 'council' || route.startsWith('m-')) && !authed) return go('login');
  if (authed && state.mustChange && route !== 'password') return go('password');

  try {
    if (route.startsWith('m-')) return await viewModule(route.slice(2));
    return await (routes[route] || viewHome)();
  } catch (e) {
    handleError(e);
  }
}

function handleError(e) {
  if (e instanceof ApiError && (e.code === 'AUTH')) {
    state.boot = null;
    return go('login');
  }
  if (e instanceof ApiError && e.code === 'MUST_CHANGE') {
    state.mustChange = true;
    return go('password');
  }
  setView(alertBox(e.message || 'เกิดข้อผิดพลาด') + `<button class="btn btn-ghost" data-go="home">กลับหน้าแรก</button>`);
}

/* ==================== แถบบน + แถบล่าง ==================== */

function renderChrome(route, authed) {
  const s = state.boot && state.boot.student;
  // มุมขวาบน: ยังไม่เข้าระบบ = ปุ่มเข้าสู่ระบบ / เข้าแล้ว = วงกลมอักษรแรกของชื่อ (ไปหน้าข้อมูลของฉัน)
  $('#topbar-action').innerHTML = authed
    ? (s ? `<button class="avatar-btn" data-go="m-profile" aria-label="ข้อมูลของฉัน">${esc(s.first.charAt(0))}</button>` : '')
    : (route === 'login' ? '' : `<button class="chip-btn" data-go="login">เข้าสู่ระบบ</button>`);

  const tabs = $('#tabbar');
  if (!authed || state.mustChange || !state.boot) { tabs.hidden = true; return; }
  tabs.hidden = false;
  const items = [{ route: 'app', label: 'หน้าหลัก', icon: 'home' }]
    .concat(state.boot.modules
      .filter(m => MODULES[m.id]?.tab)
      .map(m => ({ route: 'm-' + m.id, label: MODULES[m.id].tab.label, icon: MODULES[m.id].tab.icon })));
  tabs.innerHTML = items.map(t =>
    `<button class="${route === t.route ? 'on' : ''}" data-go="${esc(t.route)}">${icon(t.icon)}${esc(t.label)}</button>`).join('');
}

/** แถวคำทักทาย เช่น "อรุณสวัสดิ์, สมชาย" */
function helloBlock(name, sub) {
  return `<div class="hello">
    <h2 class="greet">${esc(greeting())}${name ? `, <span>${esc(name)}</span>` : '!'}</h2>
    <div class="sub">${esc(sub)}</div>
  </div>`;
}

/* ==================== Home (สาธารณะ) ==================== */

async function loadHome() {
  if (!state.home) state.home = await call('home');
  return state.home;
}

async function viewHome() {
  setView(loading());
  const h = await loadHome();
  renderChrome('home', !!session.get());

  const banner = (h.banners || []).map(b => `
    <div class="hero"><div><span class="pill">ประกาศเด่น</span><div class="msg">${esc(b.title)}</div>${b.detail ? `<div class="by">${esc(b.detail)}</div>` : ''}</div></div>`).join('');

  const news = (h.news || []).map(n => {
    const d = thDate(n.date);
    const inner = `<div class="date">${d ? `<b>${esc(d.d)}</b>${esc(d.m)}` : '•'}</div><div>${esc(n.title)}${n.detail ? `<div class="muted small">${esc(n.detail)}</div>` : ''}</div>`;
    return n.url ? `<a class="news" href="${esc(n.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="news">${inner}</div>`;
  }).join('');

  const events = (h.events || []).map(ev => {
    const d = thDate(ev.date);
    return `<div class="kv"><span>${esc(ev.title)}</span><span class="tag">${d ? esc(d.d + ' ' + d.m) : ''}</span></div>`;
  }).join('');

  const links = (h.links || []).map(l =>
    `<a class="link-tile" href="${esc(l.url)}" target="_blank" rel="noopener">${icon('link')}${esc(l.title)}</a>`).join('');

  setView(`
    ${helloBlock('', h.school || '')}
    ${h.maintenance ? alertBox('ระบบปิดปรับปรุงชั่วคราว ดูได้เฉพาะหน้านี้', 'warn') : ''}
    ${banner}
    ${news ? `<section class="card"><h3>ประกาศ</h3>${news}</section>` : ''}
    ${events ? `<section class="card"><h3>ปฏิทินวิชาการ ${h.term ? `<span class="muted small">ภาคเรียน ${esc(h.term)}</span>` : ''}</h3>${events}</section>` : ''}
    ${links ? `<section><div class="section-head"><span class="head">ลิงก์ด่วน</span></div><div class="tiles" style="margin-top:12px">${links}</div></section>` : ''}
    ${session.get()
      ? `<button class="btn btn-navy" data-go="app">ไปที่ข้อมูลของฉัน</button>`
      : `<button class="btn btn-gold" data-go="login">เข้าสู่ระบบ</button>`}
    ${h.privacyUrl ? `<p class="center small"><a href="${esc(h.privacyUrl)}" target="_blank" rel="noopener">ประกาศความเป็นส่วนตัว</a></p>` : ''}
  `);
}

/* ==================== Login ==================== */

async function viewLogin() {
  if (session.get()) return go('app');
  setView(loading());
  const h = await loadHome();
  const inLine = isLineBrowser();
  const googleOk = h.login.google && !inLine;

  setView(`
    <section class="card form">
      <h2>${esc(greeting())}! เข้าสู่ระบบกันเลย</h2>
      <p class="muted small">เข้าครั้งเดียว ดูได้ทุกระบบของโรงเรียน</p>
      ${inLine && h.login.google ? `<a class="alert alert-warn block" href="${esc(externalBrowserUrl())}">📱 คุณเปิดจาก LINE <b>แตะที่นี่เพื่อเปิดใน Chrome/Safari</b> ถ้าต้องการเข้าด้วยบัญชี Google</a>` : ''}
      ${googleOk ? `<div id="gbtn" class="gbtn"></div>` : ''}
      ${googleOk && h.login.password ? `<div class="or">หรือ</div>` : ''}
      ${h.login.password ? `
      <form id="pwForm" autocomplete="on" novalidate>
        <label for="nid">เลขประจำตัวประชาชน</label>
        <input id="nid" name="username" inputmode="numeric" autocomplete="username" maxlength="17" placeholder="13 หลัก" required>
        <label for="pw">รหัสผ่าน</label>
        <input id="pw" name="password" type="password" autocomplete="current-password" required>
        <p class="muted small">เข้าครั้งแรก ใช้วันเกิด 8 หลัก (ววดดปปปป พ.ศ.) เช่น 05032555</p>
        <div id="loginMsg"></div>
        <button class="btn btn-navy" type="submit">เข้าสู่ระบบ</button>
      </form>` : ''}
      <p class="muted small center">ลืมรหัสผ่าน? ติดต่อ${esc(h.contact || 'ครูที่ปรึกษา')}</p>
    </section>
    <p class="muted small center">🔒 ข้อมูลของคุณแสดงให้คุณเห็นเท่านั้น ตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล</p>
  `);

  $('#nid')?.addEventListener('input', e => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 13);
    const parts = [d.slice(0, 1), d.slice(1, 5), d.slice(5, 10), d.slice(10, 12), d.slice(12, 13)].filter(Boolean);
    e.target.value = parts.join('-');
  });

  $('#pwForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'กำลังตรวจสอบ…';
    $('#loginMsg').innerHTML = '';
    try {
      const r = await call('loginPassword', { nid: $('#nid').value, password: $('#pw').value });
      afterLogin(r);
    } catch (err) {
      $('#loginMsg').innerHTML = alertBox(err.message);
      btn.disabled = false; btn.textContent = 'เข้าสู่ระบบ';
    }
  });

  if (googleOk) initGoogle(h.login.googleClientId);
}

function initGoogle(clientId) {
  const start = () => {
    window.google.accounts.id.initialize({
      client_id: clientId,
      hd: 'kjst.ac.th',
      callback: async resp => {
        try {
          const r = await call('loginGoogle', { credential: resp.credential });
          afterLogin(r);
        } catch (err) {
          const box = $('#loginMsg') || $('#gbtn');
          box.insertAdjacentHTML('afterend', alertBox(err.message));
        }
      }
    });
    window.google.accounts.id.renderButton($('#gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', width: 280, locale: 'th' });
  };
  if (window.google?.accounts?.id) return start();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  s.onload = start;
  document.head.appendChild(s);
}

function afterLogin(r) {
  session.set(r.token);
  state.mustChange = !!r.mustChange;
  state.boot = null;
  go(state.mustChange ? 'password' : 'app');
}

/* ==================== ตั้ง / เปลี่ยนรหัสผ่าน ==================== */

async function viewPassword() {
  if (!session.get()) return go('login');
  const first = state.mustChange;
  setView(`
    <section class="card form">
      ${first
        ? `<div class="hero gold"><div><span class="pill">ครั้งแรก</span><div class="msg">ตั้งรหัสผ่านของตัวเอง</div><div class="by">เพื่อความปลอดภัย ใช้รหัสนี้แทนวันเกิดตั้งแต่ครั้งหน้า</div></div></div>`
        : `<h2>เปลี่ยนรหัสผ่าน</h2>`}
      <form id="cpForm" novalidate>
        ${first ? '' : `<label for="old">รหัสผ่านเดิม</label><input id="old" type="password" autocomplete="current-password">`}
        <label for="np">รหัสผ่านใหม่</label>
        <input id="np" type="password" autocomplete="new-password">
        <div class="meter"><i id="meter"></i></div>
        <label for="np2">ยืนยันรหัสผ่านใหม่</label>
        <input id="np2" type="password" autocomplete="new-password">
        <ul class="rules small">
          <li id="r-len">อย่างน้อย 8 ตัวอักษร</li>
          <li id="r-mix">มีทั้งตัวเลขและตัวอักษร</li>
          <li>ห้ามใช้วันเกิด เลข ปชช. หรือเลขประจำตัวนักเรียน</li>
        </ul>
        <div id="cpMsg"></div>
        <button class="btn btn-gold" type="submit">บันทึก${first ? 'และเข้าสู่ระบบ' : ''}</button>
      </form>
      ${first ? `<button class="btn btn-ghost" data-action="logout">ยกเลิก</button>` : `<button class="btn btn-ghost" data-go="app">กลับ</button>`}
    </section>`);

  $('#np').addEventListener('input', e => {
    const v = e.target.value;
    const len = v.length >= 8, mix = /\d/.test(v) && /[A-Za-z฀-๿]/.test(v);
    $('#r-len').className = len ? 'ok' : '';
    $('#r-mix').className = mix ? 'ok' : '';
    const score = (len ? 1 : 0) + (mix ? 1 : 0) + (v.length >= 12 ? 1 : 0) + (/[^A-Za-z0-9฀-๿]/.test(v) ? 1 : 0);
    $('#meter').style.width = (score * 25) + '%';
    $('#meter').className = score >= 3 ? 'good' : score === 2 ? 'mid' : 'low';
  });

  $('#cpForm').addEventListener('submit', async e => {
    e.preventDefault();
    const np = $('#np').value, np2 = $('#np2').value;
    if (np !== np2) { $('#cpMsg').innerHTML = alertBox('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน'); return; }
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      await call('changePassword', { newPassword: np, oldPassword: $('#old')?.value || '' });
      state.mustChange = false;
      if (first) return go('app');
      $('#cpMsg').innerHTML = alertBox('เปลี่ยนรหัสผ่านแล้ว', 'ok');
      e.target.reset();
    } catch (err) {
      $('#cpMsg').innerHTML = alertBox(err.message);
    } finally {
      btn.disabled = false;
    }
  });
}

/* ==================== Dashboard ==================== */

async function loadBoot(force = false) {
  if (!state.boot || force) {
    state.boot = await call('bootstrap');
    renderChrome(location.hash.replace('#', ''), true);
  }
  return state.boot;
}

// ไอคอนของแต่ละระบบ (ใช้แทนอีโมจิในชีต Modules)
const MODULE_ICON = { profile: 'user', attendance: 'check', score: 'chart', shield: 'shield', timetable: 'calendar' };

async function viewDashboard() {
  setView(loading('กำลังโหลดข้อมูลของคุณ…'));
  const b = await loadBoot(true);
  const s = b.student;
  const today = new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });

  // คำทักทายจากประธานนักเรียน/ตัวแทน (ชีต Home_Content type = greeting)
  const g = b.greeting;
  const greet = g ? `
    <section class="hero ${g.image ? 'hero-img' : ''}" aria-label="คำทักทายวันนี้">
      ${g.image ? `<img class="poster" src="${esc(g.image)}" alt="รูปทักทายจากสภานักเรียน">` : `<div class="photo" aria-hidden="true">${icon('user')}</div>`}
      <div><span class="pill">ทักทายวันนี้</span>${g.text ? `<div class="msg">${esc(g.text)}</div>` : ''}${g.by ? `<div class="by">${esc(g.by)}</div>` : ''}</div>
    </section>` : '';

  // ประกาศจากสภานักเรียน — ไม่มีประกาศ = ไม่แสดงส่วนนี้
  const anns = (b.announcements || []).map(a => `
    <div class="ann"><b>${esc(a.title)}</b>${a.body ? `<div class="small">${esc(a.body)}</div>` : ''}</div>`).join('');
  const annBlock = anns ? `
    <section class="card ann-card" aria-label="ประกาศจากสภานักเรียน">
      <h3>${icon('megaphone')}ประกาศจากสภานักเรียน</h3>${anns}
    </section>` : '';

  // ปุ่มจัดการ เฉพาะผู้มีบทบาท council
  const councilBtn = (b.roles || []).includes('council')
    ? `<button class="tile t-council" data-go="council"><span class="ico">${icon('megaphone')}</span><div class="big">รูปทักทาย<br>& ประกาศ</div><div class="n">จัดการสภานักเรียน</div></button>` : '';

  const cards = b.modules.map(m => {
    const ui = MODULES[m.id];
    const body = m.error ? `<div class="s">${esc(m.error)}</div>` : (ui ? ui.card(m.summary) : '');
    return `<button class="tile t-${esc(m.id)}" data-go="m-${esc(m.id)}">
      <span class="ico">${icon(MODULE_ICON[m.id])}</span>${body}<div class="n">${esc(m.name)}</div></button>`;
  }).join('');
  const soon = (b.upcoming || []).map(m => `
    <div class="tile soon"><span class="ico">${icon(MODULE_ICON[m.id])}</span><div class="big">${esc(m.name)}</div><div class="s">เร็ว ๆ นี้</div></div>`).join('');

  setView(`
    ${helloBlock(s.first, `${today} · ${s.classRoom} เลขที่ ${s.number}`)}
    ${greet}
    ${annBlock}
    <div class="section-head"><span class="head">ของฉันวันนี้</span>${b.term ? `<span class="muted small">ภาคเรียน ${esc(b.term)}</span>` : ''}</div>
    <div class="tiles">${cards}${councilBtn}${soon}</div>
  `);
}

/* ==================== หน้ารายละเอียดโมดูล ==================== */

async function viewModule(id) {
  const ui = MODULES[id];
  if (!ui) return go('app');
  setView(loading());
  await loadBoot();
  const meta = state.boot.modules.find(m => m.id === id);
  if (!meta) return go('app');
  const data = await call('module', { module: id });
  setView(`<h2 class="page-title">${icon(MODULE_ICON[id])}${esc(meta.name)}</h2>${ui.page(data)}`);
}

/* ==================== Events ==================== */

document.addEventListener('click', async e => {
  const goEl = e.target.closest('[data-go]');
  if (goEl) { e.preventDefault(); go(goEl.dataset.go); return; }
  const act = e.target.closest('[data-action]');
  if (act && act.dataset.action === 'logout') {
    e.preventDefault();
    try { await call('logout'); } catch { /* token อาจหมดอายุแล้ว */ }
    session.clear();
    state.boot = null; state.mustChange = false;
    go('home');
  }
});

window.addEventListener('hashchange', render);
render();
