// ============================================================
//  modules/profile.js — หน้า "ข้อมูลของฉัน"
// ============================================================
import { esc, icon } from '../ui.js';

export default {
  id: 'profile',
  tab: { label: 'ฉัน', icon: 'user' },

  /** การ์ดบน Dashboard */
  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>`;
  },

  /** หน้ารายละเอียด */
  page(data) {
    const rows = (data.fields || []).map(f =>
      `<div class="kv"><span>${esc(f.label)}</span><b>${esc(f.value)}</b></div>`).join('');
    const win = data.editWindow || {};
    const edit = win.open
      ? `<div class="alert alert-ok">เปิดรับคำขอแก้ไขข้อมูล ถึง ${esc(win.to)} (แบบฟอร์มคำขอจะเปิดใช้ในเฟสถัดไป)</div>`
      : '';
    return `
      <section class="card">
        <h3>ข้อมูลส่วนตัว <span class="muted small">แสดงบางส่วน</span></h3>
        ${rows || '<p class="muted">ไม่มีข้อมูล</p>'}
      </section>
      ${edit}
      <p class="muted small center">ถ้าข้อมูลไม่ถูกต้อง แจ้งครูที่ปรึกษาหรือรอช่วงเปิดรับคำขอแก้ไขข้อมูล</p>
      <div class="tiles">
        <button class="link-tile" data-go="password">${icon('key')}เปลี่ยนรหัสผ่าน</button>
        <button class="link-tile" data-action="logout">${icon('logout')}ออกจากระบบ</button>
      </div>`;
  }
};
