// ============================================================
//  modules/index.js — ทะเบียนโมดูลฝั่งหน้าเว็บ
//  เพิ่มระบบใหม่: สร้างไฟล์ modules/xxx.js แล้ว import มาเพิ่มที่นี่
//  (ฝั่ง API: gas/modules/Xxx.js + เปิด enabled ในชีต Modules)
// ============================================================
import profile from './profile.js';

const list = [profile];

export const MODULES = Object.fromEntries(list.map(m => [m.id, m]));
