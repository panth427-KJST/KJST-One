/**
 * ============================================================
 *  Drive.js — ไฟล์รูปใน Google Drive
 * ============================================================
 *  ทุกไฟล์อยู่ในโฟลเดอร์ย่อยของ CONFIG.DRIVE_ROOT_ID เสมอ
 *  รูปแชร์แบบ "ทุกคนที่มีลิงก์ดูได้" แล้วแสดงผ่าน CDN ของ Google (lh3)
 *  หน้าเว็บย่อรูปก่อนส่ง (≤ 900 px JPEG) จึงจำกัดขนาดไว้ที่ IMG_MAX_BYTES
 * ============================================================
 */
const IMG_MAX_BYTES = 2 * 1024 * 1024;

/** โฟลเดอร์ย่อยใน CONFIG.DRIVE_ROOT_ID (หาเจอใช้ของเดิม ไม่เจอสร้างใหม่) จำ ID ไว้ใน Script Properties */
function driveSubfolder_(name) {
  const props = PropertiesService.getScriptProperties();
  const key = 'FOLDER_' + name;
  const id = props.getProperty(key);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* ถูกลบ → สร้างใหม่ */ } }
  const root = DriveApp.getFolderById(CONFIG.DRIVE_ROOT_ID);
  const it = root.getFoldersByName(name);
  const folder = it.hasNext() ? it.next() : root.createFolder(name);
  props.setProperty(key, folder.getId());
  return folder;
}

/** ลิงก์รูปผ่าน CDN ของ Google (width = ความกว้างสูงสุด, ค่าเริ่มต้น 900) */
function imageUrl_(fileId, width) {
  return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(fileId) + '=w' + (width || 900);
}

/** บันทึกรูปจาก data URL ลงโฟลเดอร์ย่อย แล้วย้ายไฟล์เดิม (ถ้ามี) ลงถังขยะ → คืน file id ใหม่ */
function saveImage_(folderName, dataUrl, fileName, oldFileId) {
  const m = String(dataUrl || '').match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new AppError('BAD', 'ไฟล์รูปไม่ถูกต้อง');
  const bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > IMG_MAX_BYTES) throw new AppError('BAD', 'รูปใหญ่เกินไป');
  const blob = Utilities.newBlob(bytes, m[1], fileName + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]));
  const file = driveSubfolder_(folderName).createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  trashFile_(oldFileId);
  return file.getId();
}

function trashFile_(fileId) {
  if (!fileId) return;
  try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { /* ไฟล์อาจถูกลบไปแล้ว */ }
}
