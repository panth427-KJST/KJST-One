// ============================================================
//  modules/timetable.js — หน้า "ตารางเรียน" แบบรายสัปดาห์ 5 วัน × 9 คาบ
//  - มือถือแนวตั้ง: เลื่อนซ้าย-ขวาได้ (คอลัมน์วันค้างไว้) · แตะคาบเพื่อดูรายละเอียด
//  - ปุ่ม "เต็มจอ": เปิดเต็มจอ + หมุนแนวนอน (ถ้าเครื่องไม่รองรับ จะหมุนด้วย CSS แทน)
//  - การสอนแทนแสดงทันทีที่จัด: รอครูรับทราบ = เส้นประ, รอจัดสอนแทน = สีแดง
//  ข้อมูลมาจากระบบสอนแทน (อ่านอย่างเดียว) ผ่าน gas/modules/Timetable.js
// ============================================================
import { esc, alertBox } from '../ui.js';
import { call } from '../api.js';

const DAY_S = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.'];
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dLabel = ymd => { const d = new Date(ymd + 'T00:00:00Z'); return `${d.getUTCDate()} ${TH_MON[d.getUTCMonth()]}`; };
const nick = t => String(t || '').split(',')[0].replace(/^ครู/, '');   // ชื่อสั้นในช่องตาราง

let st = { data: null, pick: null, busy: false };

export default {
  id: 'timetable',
  tab: { label: 'ตาราง', icon: 'calendar' },

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.alert ? `<div class="s warn">${esc(summary.alert)}</div>` : ''}`;
  },

  page(data) {
    st = { data, pick: null, busy: false };
    setTimeout(bind, 0);
    return `<div id="ttWrap">${render()}</div>`;
  }
};

/* ---------------- ตาราง ---------------- */

function weekLabel(d) {
  const a = d.dates[0], b = d.dates[4], y = String(Number(b.slice(0, 4)) + 543).slice(2);
  return `${dLabel(a)} – ${dLabel(b)} ${y}`;
}

function cellHtml(c, di, isNow) {
  const ch = c.ch;
  let cls = 'tt-c', top = '', main = '', sub = '';
  if (ch) {
    cls += ` x-${ch.type}${ch.state === 'pending' ? ' pend' : ''}`;
    top = `<b class="tag">${esc(ch.label)}</b>`;
    if (ch.type === 'out') { main = 'ว่าง'; sub = ''; }
    else if (ch.type === 'away') { main = 'ไม่อยู่'; }
    else { main = ch.code || ch.subject; sub = nick(ch.teacher); }
  } else if (c.kind === 'lunch') { cls += ' k-lunch'; main = 'พัก'; }
  else if (c.kind === 'free') { cls += ' k-free'; main = ''; }
  else if (c.kind === 'elective') { main = 'วิชาเลือก'; sub = c.subject; }
  else if (c.kind === 'meet') { cls += ' k-meet'; main = c.subject || c.code; }
  else { main = c.code || c.subject; sub = nick(c.teacher); }
  if (isNow) cls += ' now';
  if (st.pick && st.pick[0] === di && st.pick[1] === c.p) cls += ' on';
  return `<button class="${cls}" data-cell="${di}-${c.p}">${top}<span class="m">${esc(main)}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ''}${ch && ch.state === 'pending' ? '<i class="pdot">รอยืนยัน</i>' : ''}</button>`;
}

function gridHtml() {
  const d = st.data;
  const head = `<div class="tt-h corner"></div>` + d.periods.map((p, i) =>
    `<div class="tt-h"><b>${p}</b><small>${esc(d.times[i])}</small></div>`).join('');
  const rows = d.grid.map((row, di) => {
    const date = d.dates[di], today = date === d.today;
    const day = `<div class="tt-d ${today ? 'today' : ''}"><b>${DAY_S[di]}</b><small>${dLabel(date)}</small></div>`;
    if (d.holidays.includes(date)) return day + `<div class="tt-hol">วันหยุด</div>`;
    return day + row.map(c => cellHtml(c, di, today && c.start <= d.hm && d.hm < c.end)).join('');
  }).join('');
  return `<div class="tt-grid">${head}${rows}</div>`;
}

function pickHtml() {
  if (!st.pick) return '<p class="muted small center">แตะที่คาบเพื่อดูรายละเอียด</p>';
  const [di, p] = st.pick, d = st.data, c = d.grid[di].find(x => x.p === p);
  if (!c) return '';
  const ch = c.ch;
  const base = c.kind === 'free' ? 'ไม่มีคาบเรียน' : c.kind === 'lunch' ? 'พักกลางวัน' :
    [c.kind === 'elective' ? 'วิชาเลือก ' + c.subject : `${c.code} ${c.subject}`, c.kind === 'elective' ? '' : c.teacher, c.room].filter(Boolean).join(' · ');
  let change = '';
  if (ch) {
    const what = ch.type === 'out' ? '' : ch.type === 'away' ? '' : [ch.code && `${ch.code} ${ch.subject}`, ch.teacher].filter(Boolean).join(' · ');
    change = `<div class="tt-chg x-${ch.type}${ch.state === 'pending' ? ' pend' : ''}"><b>${esc(ch.label)}</b>${what ? ' — ' + esc(what) : ''}
      ${ch.note ? `<div class="small">${esc(ch.note)}</div>` : ''}
      ${ch.state === 'pending' ? '<div class="small">จัดแล้ว รอครูผู้สอนแทนรับทราบ — อาจเปลี่ยนแปลงได้</div>' : ''}
      ${ch.type === 'todo' ? '<div class="small">ครูประจำวิชาไม่อยู่ กำลังจัดครูสอนแทน — รอฟังประกาศจากครู/หัวหน้าห้อง</div>' : ''}</div>`;
  }
  return `<div class="tt-pick"><div class="muted small">${DAY_S[di]} ${dLabel(d.dates[di])} · คาบ ${p} · ${esc(c.time)} น.</div>
    <div class="${ch && ch.type !== 'away' ? 'strike' : ''}">${esc(base)}</div>${change}</div>`;
}

/** รายละเอียดแบบ 1 บรรทัด (โหมดเต็มจอ) */
function pickLine() {
  if (!st.pick) return '';
  const [di, p] = st.pick, d = st.data, c = d.grid[di].find(x => x.p === p);
  if (!c) return '';
  const ch = c.ch;
  const txt = ch ? [ch.label, ch.code && `${ch.code} ${ch.subject}`, ch.teacher, ch.note, ch.state === 'pending' ? 'รอยืนยัน' : ''].filter(Boolean).join(' · ')
    : c.kind === 'free' ? 'ไม่มีคาบเรียน' : c.kind === 'lunch' ? 'พักกลางวัน' : [`${c.code} ${c.subject}`, c.teacher, c.room].filter(Boolean).join(' · ');
  return `<div class="tt-fline ${ch ? 'x-' + ch.type + (ch.state === 'pending' ? ' pend' : '') : ''}"><b>${DAY_S[di]} ${dLabel(d.dates[di])} คาบ ${p}</b> ${esc(c.time)} · ${esc(txt)}</div>`;
}

function changesHtml() {
  const d = st.data, items = [];
  d.grid.forEach((row, di) => row.forEach(c => { if (c.ch && c.ch.type !== 'away') items.push([di, c]); }));
  const away = d.dates.filter((x, di) => d.grid[di].some(c => c.ch && c.ch.type === 'away'));
  if (!items.length && !away.length) return '';
  return `<section class="card ann-card"><h3>การเปลี่ยนแปลงสัปดาห์นี้</h3>
    ${away.map(x => `<div class="ch-row"><span class="chip x-away">${esc(dLabel(x))}</span><span>ห้องไปกิจกรรมนอกห้องเรียน</span></div>`).join('')}
    ${items.map(([di, c]) => `<div class="ch-row"><span class="chip x-${c.ch.type}${c.ch.state === 'pending' ? ' pend' : ''}">${DAY_S[di]} ${esc(dLabel(d.dates[di]))} · คาบ ${c.p}</span>
      <span>${esc(c.ch.label)}${c.ch.subject ? ' ' + esc(c.ch.subject) : ''}${c.ch.teacher ? ' (' + esc(c.ch.teacher) + ')' : ''}${c.ch.note ? ' · ' + esc(c.ch.note) : ''}${c.ch.state === 'pending' ? ' · <em>รอยืนยัน</em>' : ''}</span></div>`).join('')}
  </section>`;
}

const LEGEND = `<div class="tt-legend"><span><i class="l-sub"></i>สอนแทน/สลับ/ย้าย</span><span><i class="l-pend"></i>จัดแล้ว รอยืนยัน</span><span><i class="l-todo"></i>รอจัดสอนแทน</span><span><i class="l-away"></i>ห้องไม่อยู่</span></div>`;

function render() {
  const d = st.data;
  return `
    <div class="tt-top">
      <div><b>${esc(d.classRoom)}</b> <span class="muted small">ภาคเรียน ${esc(d.term)}</span><div class="muted small">สัปดาห์ ${esc(weekLabel(d))}</div></div>
      <button class="mini tt-fs" data-act="full" title="เต็มจอแนวนอน">⤢ เต็มจอ</button>
    </div>
    <nav class="tt-week">
      <button class="mini" data-week="${d.week - 1}" ${d.week <= d.minWeek ? 'disabled' : ''}>‹</button>
      <button class="mini" data-week="0" ${d.week === 0 ? 'disabled' : ''}>สัปดาห์นี้</button>
      <button class="mini" data-week="${d.week + 1}" ${d.week >= d.maxWeek ? 'disabled' : ''}>›</button>
    </nav>
    <div class="tt-scroll">${gridHtml()}</div>
    ${LEGEND}
    ${pickHtml()}
    ${changesHtml()}
    <p class="muted small center">ตารางจากระบบสอนแทนของกลุ่มบริหารงานวิชาการ · ถ้าไม่ตรงแจ้งครูที่ปรึกษา</p>`;
}

/* ---------------- การโต้ตอบ ---------------- */

function bind() {
  const wrap = document.getElementById('ttWrap');
  if (!wrap) return;
  wrap.onclick = async e => {
    const cell = e.target.closest('[data-cell]'), wk = e.target.closest('[data-week]'), full = e.target.closest('[data-act="full"]');
    if (cell) {
      const [di, p] = cell.dataset.cell.split('-').map(Number);
      st.pick = st.pick && st.pick[0] === di && st.pick[1] === p ? null : [di, p];
      redraw();
    } else if (wk && !st.busy) {
      st.busy = true; wk.textContent = '…';
      try { st.data = await call('module', { module: 'timetable', params: { week: Number(wk.dataset.week) } }); st.pick = null; redraw(); }
      catch (err) { wrap.insertAdjacentHTML('afterbegin', alertBox(err.message)); }
      st.busy = false;
    } else if (full) openFull();
  };
}

function redraw() {
  const wrap = document.getElementById('ttWrap');
  if (wrap) wrap.innerHTML = render();
  const fs = document.getElementById('ttFull');
  if (fs) fs.querySelector('.tt-fbody').innerHTML = gridHtml();
}

/** เต็มจอ + แนวนอน: ใช้ Fullscreen API + screen.orientation.lock ถ้ามี (Android)
 *  ถ้าเครื่องยังเป็นแนวตั้ง (เช่น iPhone) หมุนกล่องด้วย CSS (.rot) */
async function openFull() {
  const d = st.data;
  const el = document.createElement('div');
  el.id = 'ttFull';
  el.innerHTML = `<div class="tt-fbar"><b>${esc(d.classRoom)}</b><span>สัปดาห์ ${esc(weekLabel(d))}</span><button class="mini" data-act="close">✕ ปิด</button></div>
    <div class="tt-fpick"></div>
    <div class="tt-fbody">${gridHtml()}</div>`;
  document.body.appendChild(el);
  document.body.classList.add('tt-lock');
  const fit = () => el.classList.toggle('rot', window.innerHeight > window.innerWidth);
  const close = async () => {
    window.removeEventListener('resize', fit);
    document.removeEventListener('fullscreenchange', onFs);
    try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) { /* ไม่รองรับ */ }
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (e) { /* ปิดไปแล้ว */ } }
    el.remove();
    document.body.classList.remove('tt-lock');
  };
  const onFs = () => { if (!document.fullscreenElement) close(); };
  el.onclick = e => {
    if (e.target.closest('[data-act="close"]')) return close();
    const cell = e.target.closest('[data-cell]');
    if (cell) {
      const [di, p] = cell.dataset.cell.split('-').map(Number);
      st.pick = [di, p];
      el.querySelector('.tt-fbody').innerHTML = gridHtml();
      el.querySelector('.tt-fpick').innerHTML = pickLine();
      redraw();
    }
  };
  window.addEventListener('resize', fit);
  try {
    const root = document.documentElement;
    if (root.requestFullscreen) { await root.requestFullscreen(); document.addEventListener('fullscreenchange', onFs); }
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch (e) { /* iOS / เบราว์เซอร์ที่ไม่รองรับ → ใช้การหมุนด้วย CSS */ }
  setTimeout(fit, 150);
  fit();
}
