# KJST One

พอร์ทัลนักเรียน โรงเรียนกาญจนาภิเษกวิทยาลัย สุราษฎร์ธานี — ลงชื่อเข้าใช้ครั้งเดียว ดูข้อมูลการเรียนจากทุกระบบในที่เดียว

- หน้าเว็บ: GitHub Pages (`web/`) → https://panth427-kjst.github.io/KJST-One/
- API: Google Apps Script Web App (`gas/`) ทำงานในนาม panth427@kjst.ac.th
- ฐานข้อมูล: Google Sheets (Portal_DB + ฐานข้อมูลนักเรียนกลาง + ชีตของแต่ละระบบ)

repo นี้เป็น public ได้ เพราะไม่มีข้อมูลนักเรียนหรือค่าลับใดๆ อยู่ในโค้ด

## ตั้งค่าครั้งแรก (ทำครั้งเดียว)

### 1. สร้าง Apps Script project
1. เข้า https://script.google.com ด้วย **panth427@kjst.ac.th** → New project → ตั้งชื่อ `KJST One API`
2. Project Settings → คัดลอก **Script ID** ใส่ใน `gas/.clasp.json`

### 2. ให้ GitHub Actions push โค้ดแทนได้
1. บนเครื่อง Windows: `clasp logout` แล้ว `clasp login` ด้วย **panth427@kjst.ac.th**
2. เปิดไฟล์ `C:\Users\<ชื่อผู้ใช้>\.clasprc.json` คัดลอกเนื้อหาทั้งหมด
3. GitHub repo → Settings → Secrets and variables → Actions → New repository secret
   ชื่อ `CLASPRC_JSON` วางเนื้อหาที่คัดลอก
4. เปิด Apps Script API ของบัญชีนี้ที่ https://script.google.com/home/usersettings

### 3. รัน setup และ deploy ครั้งแรก
1. push โค้ด → Actions จะ `clasp push` ให้
2. ใน Apps Script Editor รันฟังก์ชัน `setup` (อนุญาตสิทธิ์) → ได้สเปรดชีต Portal_DB
3. รัน `checkSetup` ดูว่าอ่านฐานข้อมูลกลางได้ และมีเลข ปชช./อีเมลกี่คน
4. Deploy → New deployment → Web app → Execute as: **Me** · Who has access: **Anyone**
5. คัดลอก URL (ลงท้าย `/exec`) ใส่ใน `web/js/config.js` และคัดลอก **Deployment ID**
   ไปตั้งเป็น Variable ชื่อ `GAS_DEPLOYMENT_ID` ใน GitHub
   ตั้งแต่นี้ทุกการ push จะอัปเดต deployment เดิม URL ไม่เปลี่ยน

### 4. เปิด GitHub Pages
Settings → Pages → Source: **GitHub Actions**

### 5. (ภายหลัง) Google Sign-In
เมื่อได้อีเมลนักเรียนจากแอดมินแล้ว ทำตาม `docs/google-signin.md`

## การใช้งานประจำ (ในชีต Portal_DB)
| แท็บ | ใช้ทำอะไร |
|---|---|
| Settings | เปิด/ปิดช่องทางล็อกอิน, โหมดปิดปรับปรุง, ช่วงเข้าใช้ครั้งแรก, ช่วงรับคำขอแก้ไข |
| Home_Content | ข่าว ปฏิทิน ลิงก์ หน้า Home (แก้แล้วขึ้นภายใน 5 นาที หรือรัน `clearCache`) |
| Modules | เปิด/ปิดแต่ละระบบ |
| Credentials | รีเซ็ตรหัสผ่าน: ใส่ `TRUE` ในคอลัมน์ reset → นักเรียนใช้วันเกิดเข้าได้อีกครั้ง |
| AuditLog | ประวัติการเข้าถึง |
