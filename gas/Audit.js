/**
 * ============================================================
 *  Audit.js — บันทึกการเข้าถึงข้อมูล (PDPA)
 * ============================================================
 *  ไม่บันทึกข้อมูลลับ (เลข ปชช. รหัสผ่าน token) ลงในล็อก
 * ============================================================
 */

function audit_(sid, action, moduleId, method, result) {
  try {
    portalDb_().getSheetByName('AuditLog')
      .appendRow([new Date(), sid ? "'" + sid : '', action, moduleId || '', method || '', result || '']);
  } catch (e) {
    console.error('audit failed: ' + e.message); // ล็อกล้มเหลวต้องไม่ทำให้ระบบล้ม
  }
}
