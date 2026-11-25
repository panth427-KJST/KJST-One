// ============================================================
//  modules/profile.js — หน้า "ข้อมูลของฉัน"
// ============================================================
import { esc } from '../ui.js';

export default {
  id: 'profile',
  tab: { label: 'ฉัน', icon: '👤' },

  /** การ์ดบน Dashboard */
  card(summary) {
    if (!summary) return '';
    return `<div class="v-sm">${esc(summary.title)}</div>
            ${(summary.lines || []).map(l => `<div class="muted small">${esc(l)}</div>`).join('')}`;
  },

  /** หน้ารายละเอียด */
  page(data) {
    const rows = (data.fields || []).map(f =>
      `<div class="kv"><span>${esc(f.label)}</span><b>${esc(f.value)}</b></div>`).join('');
    const win = data.editWindow || {};
    const edit = win.open
      ? `<div class="alert alert-ok">✏️ เปิดรับคำขอแก้ไขข้อมูล ถึง ${esc(win.to)} (แบบฟอร์มคำขอจะเปิดใช้ในเฟสถัดไป)</div>`
      : '';
    return `
      <section class="card">
        <h3>ข้อมูลส่วนตัว <span class="muted small">แสดงบางส่วน</span></h3>
        ${rows || '<p class="muted">ไม่มีข้อมูล</p>'}
      </section>
      ${edit}
      <button class="btn btn-ghost" data-go="password">🔑 เปลี่ยนรหัสผ่าน</button>
      <p class="muted small center">ถ้าข้อมูลไม่ถูกต้อง แจ้งครูที่ปรึกษาหรือรอช่วงเปิดรับคำขอแก้ไขข้อมูล</p>`;
  }
};
