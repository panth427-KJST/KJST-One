/**
 * ============================================================
 *  modules/Profile.js — ข้อมูลของฉัน (จากฐานข้อมูลกลาง)
 * ============================================================
 *  แสดงเฉพาะฟิลด์ที่ระบุใน Settings → profile_fields
 *  เลข ปชช. แสดงแบบปิดบังเท่านั้น และแสดงเฉพาะเมื่อมีข้อมูล
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

KJST_MODULES.profile = {
  summary: function (s) {
    return {
      title: s.classRoom + ' เลขที่ ' + s.number,
      lines: ['รหัส ' + s.id]
    };
  },

  detail: function (s) {
    const st = settings_();
    const blocked = [CONFIG.COL.NATIONAL_ID, CONFIG.COL.DOB_BE, 'วันเกิด (ค.ศ.)'];
    const wanted = String(st.profile_fields || '').split(',').map(x => x.trim())
      .filter(x => x && blocked.indexOf(x) < 0);

    const t = masterTable_();
    const fields = wanted.filter(name => t.idx[name] >= 0).map(name => ({
      label: name,
      value: String(s._row[t.idx[name]] || '').trim() || '—'
    }));
    if (s._nid) fields.push({ label: 'เลขประจำตัวประชาชน', value: maskNid_(s._nid) });

    const advisors = advisorsOf_(s.classRoom);
    if (advisors.length) fields.push({ label: 'ครูที่ปรึกษา', value: advisors.join(', ') });

    return {
      fields: fields,
      editWindow: editWindow_(st)
    };
  }
};

/** สถานะช่วงเปิดรับคำขอแก้ไขข้อมูล (ใช้ในเฟส 3) */
function editWindow_(st) {
  const open = String(st.edit_open || ''), close = String(st.edit_close || '');
  if (!open || !close) return { open: false };
  const today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  return { open: today >= open && today <= close, from: open, to: close };
}
