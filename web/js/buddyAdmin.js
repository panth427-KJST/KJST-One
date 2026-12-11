// ============================================================
//  buddyAdmin.js — หน้าจัดการพี่รหัส-น้องรหัส (#buddyadmin)
//  ครูที่ปรึกษาสภานักเรียน / admin: ตั้งรอบ · เฉลย · นำเข้าคู่ (วางจาก Excel) · ลบคู่ · ซ่อนคำใบ้
//  นักเรียนสภา: ดู/ซ่อนคำใบ้ที่ถูกแจ้งเท่านั้น (เซิร์ฟเวอร์ไม่ส่งรายชื่อคู่มาให้)
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox } from './ui.js';
import { staffNav, staffLogout } from './staffNav.js';
import { ago, rangeTh } from './buddy.js';

let d = null, preview = null, q = '';

export async function viewBuddyAdmin() {
  setView(loading());
  d = await call('buddyAdmin');
  preview = null;
  draw();
}

function draw(msg = '') {
  const me = d.me, c = d.conf;
  const flagged = d.flagged.length ? d.flagged.map(h => `
    <tr><td>R${esc(h.round)}<br><span class="small">${esc(ago(h.at))}</span></td>
      <td><b>${esc(h.to)}</b> ← ${esc(h.from)}<div style="white-space:pre-wrap">${esc(h.text)}</div><span class="small">${h.hidden ? 'ซ่อนอยู่' : 'แสดงอยู่'} · ถูกแจ้ง ${h.reports} ครั้ง</span></td>
      <td>${h.hidden ? `<button class="bd-chip" data-mod="show" data-id="${esc(h.id)}">แสดง</button>` : `<button class="bd-chip" data-mod="hide" data-id="${esc(h.id)}">ซ่อน</button>`}</td></tr>`).join('')
    : '<tr><td>ยังไม่มีคำใบ้ที่ถูกแจ้ง</td></tr>';

  const teacher = !me.teacher ? '' : `
    <section class="bd-box">
      <h3>รอบกิจกรรม</h3>
      <form id="baSet">
        <label style="display:flex;gap:8px;align-items:center;font-size:.9rem"><input type="checkbox" id="baOn" style="width:auto;min-height:0" ${c.enabled ? 'checked' : ''}> เปิดกิจกรรม</label>
        <div class="row"><label>วันเริ่ม<input type="date" id="baStart" value="${esc(c.start)}"></label><label>สิ้นสุดรอบที่ 1<input type="date" id="baFirst" value="${esc(c.firstEnd)}"></label></div>
        <div class="row"><label>สิ้นสุดกิจกรรม (ว่าง = ไม่กำหนด)<input type="date" id="baEnd" value="${esc(c.end)}"></label></div>
        <p class="small">หลังรอบที่ 1 ระบบนับรอบละ 1 สัปดาห์ (จันทร์–อาทิตย์) คะแนนเริ่มใหม่ทุกรอบ</p>
        <label style="display:flex;gap:8px;align-items:center;font-size:.9rem"><input type="checkbox" id="baReveal" style="width:auto;min-height:0" ${c.reveal ? 'checked' : ''}> เฉลยสายรหัส (น้องเห็นชื่อจริงของพี่)</label>
        <button class="bd-btn green">บันทึกการตั้งค่า</button>
      </form>
    </section>
    <section class="bd-box">
      <h3>นำเข้า / แก้คู่</h3>
      <p class="small" style="margin:0">วางจาก Excel บรรทัดละ 1 คู่: <b>เลขประจำตัวพี่</b> แล้ว <b>เลขประจำตัวน้อง</b> (คั่นด้วยแท็บ เว้นวรรค หรือจุลภาค) · พี่ 1 คนมีน้องได้หลายคน (ใส่หลายบรรทัด) · ถ้าจะเปลี่ยนน้อง ให้ลบคู่เดิมก่อน</p>
      <textarea id="baText" rows="6" placeholder="6755	7516&#10;6695	8074">${esc(preview ? preview.text : '')}</textarea>
      <button class="bd-btn ghost" id="baCheck">ตรวจก่อนนำเข้า</button>
      ${preview ? previewHtml() : ''}
    </section>
    <section class="bd-box">
      <h3>คู่ทั้งหมด ${d.pairs.length} คู่</h3>
      <label>ค้นหา<input id="baQ" value="${esc(q)}" placeholder="เลขประจำตัว ชื่อ ห้อง หรือฉายา"></label>
      <div class="scroll" style="margin-top:8px"><table><thead><tr><th>พี่</th><th>น้อง</th><th></th></tr></thead><tbody id="baPairs">${pairRows()}</tbody></table></div>
    </section>`;

  setView(`
    ${me.teacher ? staffNav('buddyadmin') : ''}
    <div class="bd bd-admin">
      <div class="bd-hud"><div><span class="c1">PAIRS</span><b>${d.stats.pairs}</b></div><div><span class="c1">HINTS</span><b>${d.stats.hints}</b></div><div><span class="c2">RATED</span><b>${d.stats.rated}</b></div><div><span class="c3">ROUND</span><b>${d.round || '-'}</b></div></div>
      <section class="bd-box"><h3>จัดการพี่รหัส-น้องรหัส</h3>
        <p class="small" style="margin:0">${d.state === 'open' ? `รอบที่ ${d.round} · ${esc(rangeTh(d.range))}` : d.state === 'soon' ? 'ยังไม่เริ่มกิจกรรม' : d.state === 'ended' ? 'จบกิจกรรมแล้ว' : 'ปิดกิจกรรมอยู่'} · ส่งคำใบ้รอบนี้ ${d.stats.hints} · น้องให้หัวใจแล้ว ${d.stats.rated}</p>
        ${me.teacher ? '' : '<p class="small">สภานักเรียนดูและซ่อนคำใบ้ที่ถูกแจ้งได้ (รายชื่อคู่ดูได้เฉพาะครูที่ปรึกษา เพื่อรักษาความลับ)</p>'}
        <a href="#buddy" class="small">${me.teacher ? '' : 'กลับหน้ากิจกรรม'}</a>
      </section>
      ${msg ? `<div style="margin:0 12px">${msg}</div>` : ''}
      <section class="bd-box"><h3>คำใบ้ที่ถูกแจ้ง / ซ่อนอยู่</h3><div class="scroll"><table>${flagged}</table></div></section>
      ${teacher}
    </div>
    ${me.teacher ? staffLogout() : ''}`);
  bind();
}

function previewHtml() {
  const p = preview;
  return `<div style="margin-top:10px">
    <p class="small"><b>ถูกต้อง ${p.ok.length} คู่</b>${p.ok.filter(x => x.same).length ? ` (มีอยู่แล้ว ${p.ok.filter(x => x.same).length} คู่ ข้ามให้)` : ''} · <b class="err">ผิด ${p.errors.length} รายการ</b></p>
    ${p.errors.length ? `<div class="scroll"><table>${p.errors.map(e => `<tr class="err"><td>บรรทัด ${e.line}</td><td>${esc(e.mentor)} → ${esc(e.mentee)}</td><td>${esc(e.error)}</td></tr>`).join('')}</table></div>` : ''}
    <div class="scroll"><table>${p.ok.slice(0, 50).map(x => `<tr><td>${esc(x.mentorName)}</td><td>→ ${esc(x.menteeName)}${x.same ? ' (มีอยู่แล้ว)' : ''}</td></tr>`).join('')}</table></div>
    ${p.ok.length > 50 ? `<p class="small">…และอีก ${p.ok.length - 50} คู่</p>` : ''}
    <button class="bd-btn" id="baCommit" ${p.errors.length || !p.ok.length ? 'disabled' : ''}>นำเข้า ${p.ok.length} คู่</button>
    ${p.errors.length ? '<p class="small err">แก้หรือลบบรรทัดที่ผิดก่อน แล้วกดตรวจอีกครั้ง</p>' : ''}
  </div>`;
}

function pairRows() {
  const k = q.toLowerCase();
  const list = d.pairs.filter(p => !k || [p.mentor, p.mentee, p.mentorName, p.menteeName, p.mentorRoom, p.menteeRoom, p.alias, p.nick].join(' ').toLowerCase().includes(k));
  return list.slice(0, 200).map(p => `<tr>
    <td>${esc(p.mentorName)}<br><span class="small">${esc(p.mentor)} · ${esc(p.mentorRoom)}${p.alias ? ' · ' + esc(p.alias) : ''}</span></td>
    <td>${esc(p.menteeName)}<br><span class="small">${esc(p.mentee)} · ${esc(p.menteeRoom)}${p.nick ? ' · น้อง' + esc(p.nick) : ''}</span></td>
    <td><button class="bd-chip" data-rm="${esc(p.mentor)}" data-rmk="${esc(p.mentee)}">ลบ</button></td></tr>`).join('') + (list.length > 200 ? `<tr><td colspan="3" class="small">แสดง 200 จาก ${list.length} — พิมพ์ค้นหาเพื่อกรอง</td></tr>` : '');
}

async function act(action, payload, ok) {
  try { d = await call(action, payload); preview = null; draw(alertBox(ok, 'ok')); window.scrollTo(0, 0); }
  catch (e) { draw(alertBox(e.message)); window.scrollTo(0, 0); }
}

function bind() {
  document.querySelectorAll('[data-mod]').forEach(b => b.addEventListener('click', () =>
    act('buddyModerate', { id: b.dataset.id, action: b.dataset.mod }, b.dataset.mod === 'hide' ? 'ซ่อนคำใบ้แล้ว' : 'แสดงคำใบ้แล้ว')));
  if (!d.me.teacher) return;
  $('#baSet').addEventListener('submit', e => {
    e.preventDefault();
    act('buddySettingsSave', { enabled: $('#baOn').checked, start: $('#baStart').value, firstEnd: $('#baFirst').value, end: $('#baEnd').value, reveal: $('#baReveal').checked }, 'บันทึกการตั้งค่าแล้ว');
  });
  $('#baCheck').addEventListener('click', async e => {
    const text = $('#baText').value; e.target.disabled = true; e.target.textContent = 'กำลังตรวจ…';
    try { const r = await call('buddyImport', { text }); preview = Object.assign(r, { text }); draw(); $('#baText').scrollIntoView({ block: 'start' }); }
    catch (err) { draw(alertBox(err.message)); }
  });
  $('#baCommit')?.addEventListener('click', e => {
    e.target.disabled = true; e.target.textContent = 'กำลังนำเข้า…';
    act('buddyImport', { text: preview.text, commit: true }, 'นำเข้าคู่แล้ว');
  });
  $('#baQ').addEventListener('input', e => { q = e.target.value; $('#baPairs').innerHTML = pairRows(); bindRemove(); });
  bindRemove();
}

function bindRemove() {
  document.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'ยืนยันลบ'; return; }
    act('buddyPairRemove', { mentor: b.dataset.rm, mentee: b.dataset.rmk }, 'ลบคู่แล้ว');
  }));
}
