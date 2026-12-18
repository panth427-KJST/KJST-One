// ============================================================
//  admin.js — หน้าแอดมิน (#admin): ประกาศจากโรงเรียน
//  เข้าได้เฉพาะ session แอดมิน (เซิร์ฟเวอร์ตรวจทุกคำขอ)
// ============================================================
import { call } from './api.js';
import { $, setView, loading, alertBox, icon } from './ui.js';
import { staffNav, staffLogout } from './staffNav.js';
import { loadResets, resetSectionHtml, bindResets } from './resetPanel.js';
import { annListHtml, annFormHtml, readAnnForm, bindAnnImage, confirmThen } from './annEditor.js';

let data = null;
let editAnn = null;

export async function viewAdmin() {
  setView(loading());
  [data] = await Promise.all([call('adminList'), loadResets()]);
  editAnn = null;
  draw();
}

function draw(msg = '') {
  setView(`
    ${staffNav('admin')}
    <div class="hello"><h2 class="greet">ผู้ดูแลระบบ</h2><div class="sub">${icon('key')} ${data.name}@kjst.ac.th</div></div>
    ${msg}
    <div class="section-head"><span class="head">ประกาศจากโรงเรียน</span><button class="mini" id="aNew">+ ประกาศใหม่</button></div>
    ${editAnn ? annFormHtml(editAnn, data.limits, true) : ''}
    <section class="card">${annListHtml(data.school)}</section>
    <div class="section-head"><span class="head">ประกาศจากสภานักเรียน</span><span class="muted small">ดูอย่างเดียว</span></div>
    <section class="card">${annListHtml(data.council, true)}
      <p class="muted small">ต้องการซ่อน: แก้ status เป็น hidden ในชีต Announcements ของ Portal_DB</p></section>
    ${resetSectionHtml({ bulk: true })}
    ${staffLogout()}
  `);
  bindResets(m => { draw(); $('#rsMsg').innerHTML = m; $('#rsBox').scrollIntoView({ block: 'center' }); }, { bulk: true });
  $('#aNew').addEventListener('click', () => { editAnn = {}; draw(); $('#aTitle').focus(); });
  document.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
    editAnn = data.school.find(a => a.id === b.dataset.edit); draw(); $('#aTitle').focus();
  }));
  document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', e =>
    confirmThen(e.target, () => save('schoolAnnDelete', { id: b.dataset.del }, 'ลบประกาศแล้ว'))));
  if ($('#aSave')) {
    bindAnnImage();
    $('#aSave').addEventListener('click', () => save('schoolAnnSave', readAnnForm(editAnn.id), 'บันทึกประกาศแล้ว'));
    $('#aCancel').addEventListener('click', () => { editAnn = null; draw(); });
  }
}

async function save(action, payload, okText) {
  const btn = $('#aSave');
  if (btn && action === 'schoolAnnSave') { btn.disabled = true; btn.textContent = 'กำลังบันทึก…'; }
  try {
    data = await call(action, payload);
    editAnn = null;
    draw(alertBox(okText, 'ok'));
    window.scrollTo(0, 0);
  } catch (err) {
    if ($('#aMsg')) { $('#aMsg').innerHTML = alertBox(err.message); if (btn) { btn.disabled = false; btn.textContent = 'ลองอีกครั้ง'; } }
    else draw(alertBox(err.message));
  }
}
