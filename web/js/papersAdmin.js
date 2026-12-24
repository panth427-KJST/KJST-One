// ============================================================
//  papersAdmin.js — จัดการผลตรวจข้อสอบ (#papers) เฉพาะแอดมิน
//  ขั้นตอน: เลือก/สร้างชุด → วางคะแนน (ตรวจรายชื่อก่อนบันทึก) → เลือกภาพทั้งห้อง → เผยแพร่ทีละห้อง
//  ภาพจับคู่ด้วยรหัสนักเรียนท้ายชื่อไฟล์ เช่น 5-1_23_01234.jpg
// ============================================================
import { call } from './api.js';
import { $, esc, setView, loading, alertBox, icon } from './ui.js';
import { staffNav, staffLogout } from './staffNav.js';
import { shrinkImage } from './picker.js';
import { confirmThen } from './annEditor.js';
import { zoomImage } from './modules/papers.js';

const IMG_MAX = 3508, IMG_Q = 0.75, PARALLEL = 3;   // ภาพรวม 4 หน้า (2×2) = หน้าละราว 120 dpi อ่านลายมือได้ ราว 1 MB
const IMG_CHARS = 2.5e6;   // ความยาว data URL ≈ 1.88 MB (เซิร์ฟเวอร์รับไม่เกิน 2 MB: IMG_MAX_BYTES ใน gas/Drive.js)

/** ย่อภาพข้อสอบ ถ้ายังใหญ่เกินที่เซิร์ฟเวอร์รับ ลดคุณภาพลงทีละขั้น */
async function paperJpeg(file) {
  let out = '';
  for (const q of [IMG_Q, 0.6, 0.45]) { out = await shrinkImage(file, IMG_MAX, q); if (out.length <= IMG_CHARS) break; }
  return out;
}

let data = null, creating = false, adding = false, check = null, busy = false;

export async function viewPapersAdmin() {
  setView(loading());
  creating = adding = false; check = null;
  data = await call('papersAdmin');
  draw();
}

const sid5 = v => { const d = String(v).replace(/\D/g, '').replace(/^0+/, ''); return d ? d.padStart(5, '0') : ''; };
/** รหัสนักเรียน = เลขกลุ่มสุดท้ายก่อนนามสกุลไฟล์ (4–5 หลัก) */
export function idFromFile(name) {
  const m = String(name).replace(/\.[^.]+$/, '').match(/(?:^|\D)(\d{4,5})$/);
  return m ? sid5(m[1]) : '';
}

/** ข้อความที่คัดลอกจากชีต (มีหัวตาราง: รหัสนักเรียน, ข้อ 1, ข้อ 2, …) → [{ id, scores }] */
export function parseScores(text, nItems) {
  const lines = String(text).replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t').map(c => c.trim()));
  if (lines.length < 2) throw new Error('คัดลอกมาทั้งตาราง รวมแถวหัวตารางด้วย');
  const h = lines[0], idCol = h.findIndex(x => x.includes('รหัสนักเรียน'));
  const cols = h.map((x, i) => [(x.match(/^ข้อ\s*(\d+)/) || [])[1], i]).filter(x => x[0]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const totalCol = h.findIndex(x => x.startsWith('รวม'));
  if (idCol < 0) throw new Error('ไม่พบคอลัมน์ "รหัสนักเรียน" ในแถวแรก');
  if (cols.length !== nItems) throw new Error(`ชุดนี้มี ${nItems} ข้อ แต่พบคอลัมน์คะแนน ${cols.length} ข้อ`);
  return lines.slice(1).map((r, i) => {
    const scores = cols.map(c => (r[c] === '' || r[c] == null ? NaN : Number(r[c])));
    const id = sid5(r[idCol]);
    if (!id || scores.some(Number.isNaN)) throw new Error(`แถวที่ ${i + 2}: รหัสหรือคะแนนไม่ครบ`);
    if (totalCol >= 0 && r[totalCol] && Math.abs(Number(r[totalCol]) - scores.reduce((a, b) => a + b, 0)) > 0.001) throw new Error(`แถวที่ ${i + 2}: คะแนนรวมไม่ตรงกับผลบวกรายข้อ`);
    return { id, scores };
  });
}

const n2 = n => String(Math.round(Number(n) * 100) / 100);
const setName = s => (s.round ? `${s.title} · ซ่อมครั้งที่ ${s.round}` : s.title);

/* ==================== หน้าจอ ==================== */

function draw(msg = '') {
  const c = data.current;
  setView(`
    ${staffNav('papers')}
    <div class="section-head"><span class="head">ผลตรวจข้อสอบ</span><button class="mini" id="pNew">+ ชุดใหม่</button></div>
    <div id="pMsg">${msg}</div>
    ${creating || !data.sets.length ? newForm() : ''}
    ${data.sets.length > 1 ? `<label for="pSel">ชุดข้อสอบ</label><select id="pSel">${data.sets.map(s => `<option value="${esc(s.id)}" ${c && s.id === c.id ? 'selected' : ''}>${s.round ? '↳ ' : ''}${esc(setName(s))}${s.open ? ` (ขอตรวจทาน ${s.open})` : ''}</option>`).join('')}</select>` : ''}
    ${c ? current(c) : ''}
    ${staffLogout()}`);
  bind(c);
}

function newForm() {
  return `<form class="card form" id="pForm" novalidate>
    <h3>ชุดข้อสอบใหม่</h3>
    <label for="pTitle">ชื่อแบบทดสอบ</label><input id="pTitle" maxlength="${data.limits.TITLE_MAX}" placeholder="เช่น กฎของคูลอมบ์">
    <label for="pSub">วิชา</label><input id="pSub" maxlength="${data.limits.SUBJECT_MAX}" placeholder="เช่น ฟิสิกส์4 ว32202">
    <label for="pItems">คะแนนเต็มรายข้อ (คั่นด้วย ,)</label><input id="pItems" placeholder="เช่น 5, 5">
    <button class="btn btn-navy" type="submit">สร้างชุด</button>
  </form>`;
}

function retakeForm(c) {
  return `<form class="form" id="pRForm" novalidate>
    <label for="pRItems">คะแนนเต็มรายข้อของชุดซ่อม (คั่นด้วย ,)</label><input id="pRItems" value="${esc(c.items.join(', '))}">
    <label for="pRCap">คืนคะแนนสูงสุดกี่ % ของคะแนนที่ถูกหักครั้งแรก</label><input id="pRCap" type="number" min="1" max="100" value="${esc(c.cap)}">
    <button class="btn btn-navy" type="submit">สร้างชุดสอบซ่อม</button>
  </form>`;
}

function current(c) {
  const rooms = [...new Set(c.rows.map(r => r.room))];
  const openRv = c.reviews.filter(r => r.status === 'open'), who = Object.fromEntries(c.rows.map(r => [r.id, r]));
  return `
    <section class="card"><h3>${esc(setName(c))}</h3><div class="muted small">${esc(c.subject)} · ${c.items.length} ข้อ เต็ม ${c.items.reduce((a, b) => a + b, 0)} คะแนน${c.round ? ` · คืนไม่เกิน ${esc(c.cap)}% ของคะแนนที่ถูกหักครั้งแรก` : ''}</div>
      ${c.round ? '<p class="small">ใส่คะแนนดิบของชุดซ่อม ระบบคิดคะแนนหลังซ่อมให้เอง คนขาดสอบไม่ต้องใส่</p>' : adding ? retakeForm(c) : '<button class="mini" id="pRetake">+ เพิ่มสอบซ่อม</button>'}</section>
    ${openRv.length ? `<div class="section-head"><span class="head">ขอให้ตรวจทาน (${openRv.length})</span></div>${openRv.map(r => {
      const s = who[r.sid];
      return `<section class="card form"><div><b>${esc(s ? `${s.name} ${s.room} เลขที่ ${s.no}` : r.sid)}</b> <span class="muted small">${esc(r.at)}</span></div>
        <div>${esc(r.message)}</div>
        ${s && s.file ? `<button class="mini" data-view="${esc(r.sid)}">ดูข้อสอบ</button>` : ''}
        <label for="rv-${esc(r.id)}">คำตอบถึงนักเรียน</label><textarea id="rv-${esc(r.id)}" rows="2" maxlength="${data.limits.MSG_MAX}"></textarea>
        <button class="btn btn-navy" data-reply="${esc(r.id)}">ส่งคำตอบ</button></section>`;
    }).join('')}` : ''}
    <section class="card form">
      <h3>1. คะแนน</h3>
      <label for="pPaste">วางตารางจากชีต (รวมหัวตาราง รหัสนักเรียน, ข้อ 1, …)</label>
      <textarea id="pPaste" rows="4" spellcheck="false"></textarea>
      <button class="btn btn-ghost" id="pCheck">ตรวจรายชื่อ</button>
      <div id="pList">${check ? checkHtml() : ''}</div>
    </section>
    <section class="card form">
      <h3>2. ภาพข้อสอบ</h3>
      <p class="muted small">เลือกหลายไฟล์พร้อมกันได้ ชื่อไฟล์ต้องลงท้ายด้วยรหัสนักเรียน เช่น 5-1_23_01234.jpg</p>
      <label for="pFiles">เลือกภาพ</label><input type="file" id="pFiles" accept="image/jpeg,image/png" multiple ${c.rows.length ? '' : 'disabled'}>
      <div id="pUp" aria-live="polite"></div>
    </section>
    ${rooms.length ? `<div class="section-head"><span class="head">3. ตรวจและเผยแพร่</span></div>${rooms.map(r => roomHtml(c, r)).join('')}` : ''}`;
}

function checkHtml() {
  const bad = check.list.filter(x => x.problem).length;
  return `<div class="pa-scroll"><table class="pa-table"><thead><tr><th>รหัส</th><th>ชื่อ</th><th>ห้อง</th><th>คะแนน</th></tr></thead><tbody>${check.list.map(x =>
    `<tr class="${x.problem ? 'bad' : ''}"><td>${esc(x.id)}</td><td>${esc(x.name)}${x.problem ? `<b>${esc(x.problem)}</b>` : ''}</td><td>${esc(x.room)} เลขที่ ${esc(x.no)}</td><td class="pa-btns">${esc(x.scores.join(' + '))} = ${esc(x.total)}</td></tr>`).join('')}</tbody></table></div>
    ${bad ? alertBox(`มี ${bad} แถวที่ต้องแก้ก่อนบันทึก`) : `<button class="btn btn-navy" id="pSave">ถูกต้อง บันทึก ${check.list.length} คน</button>`}`;
}

function roomHtml(c, room) {
  const rows = c.rows.filter(r => r.room === room), pub = rows.every(r => r.status === 'published');
  const some = rows.some(r => r.status === 'published'), noFile = rows.filter(r => !r.file).length;
  const viewed = rows.filter(r => r.viewed).length;
  const btn = on => `<button class="mini ${on ? 'ok' : 'danger'}" data-pub="${esc(room)}" data-on="${on ? 1 : ''}" ${on && noFile ? 'disabled' : ''}>${on ? 'เผยแพร่ห้องนี้' : 'ซ่อนห้องนี้'}</button>`;
  return `<section class="card">
    <div class="pa-room"><div><b>${esc(room)}</b> <span class="muted small">${rows.length} คน · ${noFile ? `ขาดภาพ ${noFile}` : 'ภาพครบ'}${some ? ` · เปิดดูแล้ว ${viewed}` : ''}</span></div>
      <div class="pa-act"><span class="st ${pub ? 'pa-on' : 'st-pend'}">${pub ? 'เผยแพร่แล้ว' : some ? 'เผยแพร่บางคน' : 'ฉบับร่าง'}</span>${pub ? '' : btn(true)}${some ? btn(false) : ''}</div></div>
    <details><summary>รายชื่อ</summary><div class="pa-scroll"><table class="pa-table"><thead><tr><th>เลขที่</th><th>ชื่อ</th><th>คะแนน</th>${c.round ? '<th>หลังซ่อม</th>' : ''}<th></th></tr></thead><tbody>${rows.map(r =>
      `<tr><td>${esc(r.no)}</td><td>${esc(r.name)}<small>${esc(r.id)}</small></td><td class="pa-btns">${esc(r.scores.join(' + '))} = <b>${esc(r.total)}</b></td>
        ${c.round ? `<td class="pa-btns">${r.retake ? `${esc(n2(r.retake.first))} + ${esc(n2(r.retake.gain))} = <b>${esc(n2(r.retake.first + r.retake.gain))}</b>` : '–'}</td>` : ''}
        <td class="pa-btns">${r.file ? `<button class="mini" data-view="${esc(r.id)}">ดูภาพ</button>` : '<span class="muted small">ไม่มีภาพ</span>'}<button class="mini danger" data-rm="${esc(r.id)}">ลบ</button></td></tr>`).join('')}</tbody></table></div></details>
  </section>`;
}

/* ==================== การทำงาน ==================== */

function bind(c) {
  $('#pNew').addEventListener('click', () => { creating = !creating; draw(); if (creating) $('#pTitle').focus(); });
  $('#pForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const items = $('#pItems').value.split(/[,\s]+/).filter(Boolean).map(Number);
    act(e.submitter, 'paperSetAdd', { title: $('#pTitle').value, subject: $('#pSub').value, items }, 'สร้างชุดแล้ว วางคะแนนต่อได้เลย', () => { creating = false; });
  });
  $('#pRetake')?.addEventListener('click', () => { adding = true; draw(); $('#pRItems').focus(); });
  $('#pRForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const items = $('#pRItems').value.split(/[,\s]+/).filter(Boolean).map(Number);
    act(e.submitter, 'paperRetakeAdd', { parent: c.id, items, cap: Number($('#pRCap').value) }, 'สร้างชุดสอบซ่อมแล้ว วางคะแนนดิบของชุดซ่อมต่อได้เลย', () => { adding = false; });
  });
  $('#pSel')?.addEventListener('change', async e => { check = null; adding = false; await act(null, 'papersAdmin', { set: e.target.value }, ''); });
  if (!c) return;
  $('#pCheck').addEventListener('click', async e => {
    const btn = e.target;
    btn.disabled = true; btn.textContent = 'กำลังตรวจ…';
    try {
      const rows = parseScores($('#pPaste').value, c.items.length);
      check = { rows, list: (await call('paperImport', { set: c.id, rows, dry: true })).list };
      $('#pList').innerHTML = checkHtml(); bindSave(c);
    } catch (err) { check = null; $('#pList').innerHTML = alertBox(err.message); }
    btn.disabled = false; btn.textContent = 'ตรวจรายชื่อ';
  });
  bindSave(c);
  $('#pFiles').addEventListener('change', e => upload(c, [...e.target.files]));
  document.querySelectorAll('[data-pub]').forEach(b => b.addEventListener('click', () => {
    const on = !!b.dataset.on;
    act(b, 'paperPublish', { set: c.id, room: b.dataset.pub, on }, on ? `เผยแพร่ ${b.dataset.pub} แล้ว นักเรียนเห็นเมื่อเข้าระบบ` : `ซ่อน ${b.dataset.pub} แล้ว`);
  }));
  document.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => confirmThen(b, () => act(b, 'paperRemove', { set: c.id, id: b.dataset.rm }, 'ลบแล้ว'))));
  document.querySelectorAll('[data-reply]').forEach(b => b.addEventListener('click', () => act(b, 'paperReviewDone', { id: b.dataset.reply, reply: $('#rv-' + b.dataset.reply).value }, 'ส่งคำตอบแล้ว')));
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', async () => {
    const t = b.textContent; b.disabled = true; b.textContent = 'กำลังเปิด…';
    const s = c.rows.find(r => r.id === b.dataset.view);
    try { zoomImage((await call('paperPreview', { set: c.id, id: b.dataset.view })).image, `${s.name} ${s.room} เลขที่ ${s.no}`); }
    catch (err) { $('#pMsg').innerHTML = alertBox(err.message); window.scrollTo(0, 0); }
    b.disabled = false; b.textContent = t;
  }));
}

function bindSave(c) {
  $('#pSave')?.addEventListener('click', e => act(e.target, 'paperImport', { set: c.id, rows: check.rows }, 'บันทึกคะแนนแล้ว ต่อไปเลือกภาพข้อสอบ', () => { check = null; }));
}

async function act(btn, action, payload, okText, after) {
  if (busy) return;
  busy = true;
  if (btn) btn.disabled = true;
  try {
    data = await call(action, payload);
    if (after) after();
    draw(okText ? alertBox(okText, 'ok') : '');
  } catch (err) {
    if (err.code === 'AUTH') { location.hash = 'login'; return; }
    $('#pMsg').innerHTML = alertBox(err.message); window.scrollTo(0, 0);
    if (btn) btn.disabled = false;
  } finally { busy = false; }
}

/** อัปโหลดหลายภาพ: จับคู่จากชื่อไฟล์ → ย่อในเครื่อง → ส่งพร้อมกันไม่เกิน PARALLEL ภาพ (ลองซ้ำ 1 ครั้ง) */
async function upload(c, files) {
  if (!files.length || busy) return;
  const box = $('#pUp'), known = Object.fromEntries(c.rows.map(r => [r.id, r]));
  const jobs = [], skip = [], seen = {};
  files.forEach(f => {
    const id = idFromFile(f.name);
    if (!known[id]) skip.push(`${f.name}: ไม่พบรหัสนี้ในชุด`);
    else if (seen[id]) skip.push(`${f.name}: รหัสซ้ำกับไฟล์อื่น`);
    else { seen[id] = true; jobs.push({ id, f }); }
  });
  if (skip.length) { box.innerHTML = alertBox(`ยังไม่ได้อัปโหลด แก้ชื่อไฟล์ก่อน — ${skip.slice(0, 5).join(' · ')}${skip.length > 5 ? ` และอีก ${skip.length - 5} ไฟล์` : ''}`); return; }
  busy = true; $('#pFiles').disabled = true;
  const stay = e => { e.preventDefault(); };
  window.addEventListener('beforeunload', stay);
  let done = 0; const fail = [], total = jobs.length;
  const show = () => { if (box.isConnected) box.innerHTML = `<progress max="${total}" value="${done}"></progress><p class="small">อัปโหลดแล้ว ${done}/${total} ภาพ อย่าปิดหน้านี้</p>`; };
  show();
  const worker = async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      let err = null;
      for (let k = 0; k < 2; k++) {
        try { await call('paperUpload', { set: c.id, id: j.id, image: await paperJpeg(j.f) }); err = null; break; }
        catch (e) { err = e; if (e.code === 'AUTH' || e.code === 'SHARED') { jobs.length = 0; break; } }
      }
      if (err) fail.push(`${j.f.name}: ${err.message}`); else done++;
      show();
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  window.removeEventListener('beforeunload', stay);
  busy = false;
  if (!box.isConnected) return;
  const msg = done === total ? alertBox(`อัปโหลดครบ ${done} ภาพ`, 'ok') : alertBox(`สำเร็จ ${done} จาก ${total} ภาพ — ${fail.slice(0, 3).join(' · ')} เลือกไฟล์ที่เหลือแล้วลองใหม่`);
  try { data = await call('papersAdmin', { set: c.id }); draw(msg); }
  catch (e) { if (e.code === 'AUTH') location.hash = 'login'; else box.innerHTML = msg + alertBox(e.message); }
}
