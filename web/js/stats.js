// ============================================================
//  stats.js — หน้าสถิติการใช้งาน (#stats) เฉพาะแอดมิน
//  ข้อมูลจาก statsGet_ (สรุป AuditLog รายวันในชีต UsageDaily)
//  - ภาพรวม / รายวัน / ช่วงเวลา / รายชั้น / รายห้อง (แตะห้อง = รายชื่อ) / เมนูที่เปิดดู
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox, icon } from './ui.js';
import { staffNav, staffLogout } from './staffNav.js';

(function ensureStatsCss() {
  if (typeof document === 'undefined' || document.querySelector('link[href*="css/stats.css"]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = 'css/stats.css?v=1';
  document.head.appendChild(l);
})();

const MOD = { timetable: 'ตารางเรียน', profile: 'ข้อมูลของฉัน', score: 'ผลการเรียน', attendance: 'เวลาเรียน', exam: 'การสอบ', shield: 'ความประพฤติ', papers: 'ผลตรวจข้อสอบ' };
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dLabel = ymd => { const p = String(ymd).split('-'); return p.length === 3 ? `${Number(p[2])} ${TH_MON[Number(p[1]) - 1]}` : ymd; };
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const fmt = n => Number(n || 0).toLocaleString('th-TH');
const addDays = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

let data = null, sortLow = false, query = {};

export async function viewStats() {
  setView(loading('กำลังสรุปข้อมูลการใช้งาน…'));
  await load({});
}

async function load(q, msg = '') {
  query = q;
  try { data = await call('statsGet', q); draw(msg); }
  catch (err) { setView(`${staffNav('stats')}${alertBox(err.message)}${staffLogout()}`); }
}

/* ---------------- ส่วนประกอบ ---------------- */

const bar = (p, cls = '') => `<span class="st-bar ${cls}"><i style="width:${Math.min(100, p)}%"></i></span>`;
const tone = p => (p >= 75 ? 'hi' : p >= 50 ? 'mid' : 'lo');

function kpis(t) {
  return `<div class="st-kpis">
    <div class="st-kpi"><b>${fmt(t.used)}</b><span>นักเรียนที่ใช้งานในช่วงนี้</span><small>${pct(t.used, t.students)}% ของ ${fmt(t.students)} คน</small></div>
    <div class="st-kpi"><b>${fmt(t.ever)}</b><span>เคยเข้าใช้แล้ว (ทั้งหมด)</span><small>ยังไม่เคย ${fmt(t.students - t.ever)} คน</small></div>
    <div class="st-kpi"><b>${fmt(t.logins)}</b><span>ครั้งที่เข้าสู่ระบบ</span><small>Google ${fmt(t.google)} · รหัสผ่าน ${fmt(t.password)}</small></div>
    <div class="st-kpi"><b>${fmt(t.opens)}</b><span>ครั้งที่เปิดแอป</span><small>รวมเปิดซ้ำโดยไม่ต้องเข้าสู่ระบบใหม่</small></div>
  </div>`;
}

/** กราฟแท่งรายวัน: จำนวนนักเรียนที่ใช้งาน (แท่ง) */
function dailyChart(days) {
  if (!days.length) return '<p class="muted small">ยังไม่มีข้อมูลในช่วงนี้</p>';
  const W = Math.max(320, days.length * 24), H = 170, top = 18, base = 140;
  const max = Math.max(...days.map(d => d.users), 1), bw = W / days.length;
  const bars = days.map((d, i) => {
    const h = Math.round(d.users / max * (base - top)), x = i * bw + bw * 0.15, w = bw * 0.7;
    const wd = new Date(d.date + 'T00:00:00Z').getUTCDay();
    return `<g><title>${esc(dLabel(d.date))}: ${d.users} คน · เข้าสู่ระบบ ${d.logins} ครั้ง</title>
      <rect x="${x}" y="${base - h}" width="${w}" height="${h}" rx="4" class="${wd === 0 || wd === 6 ? 'we' : ''}"/>
      <text x="${x + w / 2}" y="${base - h - 4}" class="v">${d.users}</text>
      <text x="${x + w / 2}" y="${base + 14}" class="d">${esc(dLabel(d.date).split(' ')[0])}</text>
      ${i === 0 || d.date.slice(5, 7) !== days[i - 1].date.slice(5, 7) ? `<text x="${x + w / 2}" y="${base + 27}" class="m">${esc(dLabel(d.date).split(' ')[1])}</text>` : ''}</g>`;
  }).join('');
  return `<div class="st-scroll"><svg class="st-chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bars}</svg></div>
    <div class="st-legend"><span><i></i>วันเรียน</span><span><i class="we"></i>เสาร์-อาทิตย์</span><span class="muted">ตัวเลข = จำนวนนักเรียนที่ใช้งานในวันนั้น</span></div>`;
}

function hourChart(h) {
  const max = Math.max(...h, 1);
  return `<div class="st-hours">${h.map((n, i) => `<div title="${i}:00–${i}:59 น. · ${n} ครั้ง"><i style="height:${Math.round(n / max * 100)}%"></i><small>${i % 3 === 0 ? i : ''}</small></div>`).join('')}</div>`;
}

function gradeTable(gs) {
  return `<table class="st-table"><thead><tr><th>ชั้น</th><th>นักเรียน</th><th>ใช้งาน</th><th class="w">สัดส่วน</th><th>เข้าสู่ระบบ</th></tr></thead><tbody>
    ${gs.map(g => { const p = pct(g.used, g.students); return `<tr><td><b>${esc(g.grade)}</b></td><td>${fmt(g.students)}</td><td>${fmt(g.used)}</td>
      <td class="w">${bar(p, tone(p))}<span class="p">${p}%</span></td><td>${fmt(g.logins)}</td></tr>`; }).join('')}</tbody></table>`;
}

function roomTable(rs) {
  const list = sortLow ? rs.slice().sort((a, b) => pct(a.used, a.students) - pct(b.used, b.students)) : rs;
  return `<table class="st-table rooms"><thead><tr><th>ห้อง</th><th>ใช้งาน</th><th class="w">สัดส่วน</th><th>เข้าสู่ระบบ</th></tr></thead><tbody>
    ${list.map(r => { const p = pct(r.used, r.students); return `<tr data-room="${esc(r.room)}" class="${query.room === r.room ? 'on' : ''}">
      <td><b>${esc(r.room)}</b></td><td>${r.used}/${r.students}</td><td class="w">${bar(p, tone(p))}<span class="p">${p}%</span></td><td>${fmt(r.logins)}</td></tr>`; }).join('')}</tbody></table>`;
}

function roomDetail(room) {
  if (!room) return '';
  const never = room.list.filter(s => !s.last).length, none = room.list.filter(s => !s.logins && !s.opens).length;
  return `<section class="card st-room" id="stRoom">
    <div class="st-room-h"><h3>${esc(room.room)}</h3><button class="mini" data-act="closeRoom">ปิด</button></div>
    <p class="muted small">ไม่ได้ใช้งานในช่วงนี้ ${none} คน · ยังไม่เคยเข้าใช้เลย ${never} คน</p>
    <table class="st-table"><thead><tr><th>เลขที่</th><th>ชื่อ</th><th>เข้าสู่ระบบ</th><th>ใช้ล่าสุด</th></tr></thead><tbody>
      ${room.list.map(s => `<tr class="${!s.last ? 'never' : !s.logins && !s.opens ? 'idle' : ''}"><td>${esc(s.no)}</td><td>${esc(s.name)}</td>
        <td>${s.logins || (s.opens ? '–' : 0)}</td><td>${s.last ? esc(dLabel(s.last)) : '<span class="tag-never">ยังไม่เคย</span>'}</td></tr>`).join('')}
    </tbody></table></section>`;
}

function viewsList(v) {
  const items = Object.keys(v).map(k => [MOD[k] || k, v[k]]).sort((a, b) => b[1] - a[1]);
  if (!items.length) return '<p class="muted small">ยังไม่มีข้อมูล</p>';
  const max = items[0][1];
  return items.map(([n, c]) => `<div class="st-view"><span>${esc(n)}</span>${bar(pct(c, max))}<b>${fmt(c)}</b></div>`).join('');
}

/* ---------------- หน้าจอ ---------------- */

function draw(msg = '') {
  const d = data, r = d.range;
  const chips = [['วันนี้', r.max, r.max], ['7 วัน', addDays(r.max, -6), r.max], ['30 วัน', addDays(r.max, -29), r.max], ['ทั้งหมด', r.min, r.max]];
  setView(`
    ${staffNav('stats')}
    <h2 class="page-title">${icon('chart')}สถิติการใช้งาน KJST One</h2>
    ${msg}
    <section class="card st-range">
      <div class="st-chips">${chips.map(([l, f, t]) => `<button class="mini ${r.from === (f < r.min ? r.min : f) && r.to === t ? 'on' : ''}" data-from="${f}" data-to="${t}">${l}</button>`).join('')}</div>
      <div class="st-dates"><label>ตั้งแต่ <input type="date" id="stFrom" value="${esc(r.from)}" min="${esc(r.min)}" max="${esc(r.max)}"></label>
        <label>ถึง <input type="date" id="stTo" value="${esc(r.to)}" min="${esc(r.min)}" max="${esc(r.max)}"></label>
        <button class="mini" id="stGo">ดู</button></div>
      <p class="muted small">${esc(dLabel(r.from))} – ${esc(dLabel(r.to))} · ข้อมูลถึง ${esc(d.updatedAt)} น.</p>
    </section>
    ${kpis(d.totals)}
    <div class="section-head"><span class="head">นักเรียนที่ใช้งานรายวัน</span></div>
    <section class="card">${dailyChart(d.daily)}</section>
    <div class="section-head"><span class="head">ช่วงเวลาที่เข้าสู่ระบบ</span></div>
    <section class="card">${hourChart(d.hours)}<p class="muted small center">ชั่วโมง (00–23 น.)</p></section>
    <div class="section-head"><span class="head">รายระดับชั้น</span></div>
    <section class="card">${gradeTable(d.grades)}</section>
    <div class="section-head"><span class="head">รายห้องเรียน</span>
      <button class="mini" data-act="sort">${sortLow ? 'เรียงตามห้อง' : 'เรียงจากน้อยไปมาก'}</button></div>
    <p class="muted small">แตะชื่อห้องเพื่อดูรายชื่อนักเรียนที่ยังไม่ได้ใช้งาน</p>
    ${roomDetail(d.room)}
    <section class="card">${roomTable(d.rooms)}</section>
    <div class="section-head"><span class="head">เมนูที่เปิดดู</span></div>
    <section class="card">${viewsList(d.views)}</section>
    <p class="muted small">นับเฉพาะนักเรียนที่กำลังศึกษา · "ใช้งาน" = เข้าสู่ระบบหรือเปิดแอปอย่างน้อย 1 ครั้งในช่วงที่เลือก · ไม่นับบุคลากร</p>
    <button class="btn btn-ghost" data-act="rebuild">สร้างสรุปใหม่ทั้งหมดจากบันทึก</button>
    ${staffLogout()}
  `);
  bind();
  const sc = document.querySelector('.st-scroll');
  if (sc) sc.scrollLeft = sc.scrollWidth;   // แสดงวันล่าสุดก่อน
  if (d.room && $('#stRoom')) $('#stRoom').scrollIntoView({ block: 'start' });
}

function bind() {
  document.querySelectorAll('[data-from]').forEach(b => b.addEventListener('click', () =>
    reload({ from: b.dataset.from, to: b.dataset.to })));
  $('#stGo').addEventListener('click', () => reload({ from: $('#stFrom').value, to: $('#stTo').value }));
  document.querySelectorAll('[data-room]').forEach(tr => tr.addEventListener('click', () =>
    reload({ from: data.range.from, to: data.range.to, room: tr.dataset.room })));
  const act = a => document.querySelector(`[data-act="${a}"]`);
  if (act('closeRoom')) act('closeRoom').addEventListener('click', () => { data.room = null; query.room = ''; draw(); });
  act('sort').addEventListener('click', () => { sortLow = !sortLow; draw(); });
  act('rebuild').addEventListener('click', e => {
    if (!confirm('สร้างสรุปใหม่จาก AuditLog ทั้งหมด? (ใช้เวลาประมาณ 10–30 วินาที)')) return;
    e.target.disabled = true; e.target.textContent = 'กำลังสร้างสรุปใหม่…';
    load({ from: data.range.from, to: data.range.to, rebuild: true }, alertBox('สร้างสรุปใหม่แล้ว', 'ok'));
  });
}

function reload(q) {
  const box = document.querySelector('.st-range');
  if (box) box.classList.add('busy');
  load(q);
}
