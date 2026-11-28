// ============================================================
//  picker.js — ตัวช่วยหน้าจัดการรูปรายวัน (รูปทักทาย / เมนูอาหารกลางวัน)
// ============================================================
export const TH_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];


/** ป้ายวัน เช่น "วันนี้ · ศ. 27 พ.ย." (today = วันนี้ yyyy-mm-dd จากเซิร์ฟเวอร์) */
export function dayLabel(ymd, today) {
  const d = new Date(ymd + 'T00:00:00');
  const base = `${TH_DAY[d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]}`;
  const i = Math.round((d - new Date(today + 'T00:00:00')) / 86400000);
  return i === 0 ? `วันนี้ · ${base}` : i === 1 ? `พรุ่งนี้ · ${base}` : base;
}
/** ย่อรูปในเครื่องก่อนส่ง: กว้าง/สูงไม่เกิน 900 px, JPEG คุณภาพ 0.82 */
/** ย่อรูปในเครื่อง: ด้านยาวไม่เกิน max px (ประกาศใช้ 1600 ให้อ่านตัวหนังสือบนโปสเตอร์ได้) */
export function shrinkImage(file, max = 900, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('เปิดไฟล์รูปนี้ไม่ได้'));
    img.src = URL.createObjectURL(file);
  });
}

