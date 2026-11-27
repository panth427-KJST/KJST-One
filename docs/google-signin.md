# เปิดใช้ Google Sign-In (@kjst.ac.th)

**ปัจจุบัน:** ใช้ Client ID ตัวเดียวกับ KJST Shield / e-Attendance (ตั้งไว้ใน `CONFIG.GOOGLE_CLIENT_ID`) เพราะหน้าเว็บทั้งหมดอยู่ที่ origin `https://panth427-kjst.github.io` เหมือนกัน — ไม่ต้องตั้งค่าเพิ่ม
ขั้นตอนด้านล่างใช้เมื่อต้องการสร้าง Client ID ใหม่ แล้วใส่ใน Script Property `GOOGLE_CLIENT_ID` (มีผลก่อนค่าใน CONFIG)

ทำเมื่อนักเรียนได้บัญชีอีเมลแล้ว และกรอกคอลัมน์ **อีเมลนักเรียน** ในทะเบียนนักเรียนครบ

1. เข้า https://console.cloud.google.com ด้วย panth427@kjst.ac.th → สร้างโปรเจกต์ `KJST One`
2. APIs & Services → OAuth consent screen → User type: **Internal** (เฉพาะ kjst.ac.th) → กรอกชื่อแอปและอีเมลติดต่อ
3. Credentials → Create credentials → **OAuth client ID** → Application type: **Web application**
   - Authorized JavaScript origins: `https://panth427-kjst.github.io`
4. คัดลอก **Client ID** (ลงท้าย `.apps.googleusercontent.com`)
5. Apps Script Editor → เปิด `Setup.js` → ใส่ค่าในฟังก์ชัน `setClientId` → รัน 1 ครั้ง
6. รัน `clearCache` → หน้า Login จะแสดงปุ่ม Google เอง

Client ID ไม่ใช่ค่าลับ แต่เก็บไว้ใน Script Properties เพื่อให้เปลี่ยนได้โดยไม่ต้องแก้โค้ด
