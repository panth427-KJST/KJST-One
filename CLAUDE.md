# KJST One — กฎของโปรเจกต์

พอร์ทัลนักเรียน "KJST One" โรงเรียนกาญจนาภิเษกวิทยาลัย สุราษฎร์ธานี ลงชื่อเข้าใช้ครั้งเดียว ดูข้อมูลจากทุกระบบ
เจ้าของ: ธนพันธ์ เพ็งสวัสดิ์ (หัวหน้ากลุ่มบริหารงานวิชาการ) · บัญชีเจ้าของข้อมูลและสคริปต์: panth427@kjst.ac.th

## โครงสร้าง
- `web/` หน้าเว็บ (GitHub Pages) — vanilla JS ES modules ไม่มี build step
  - `js/app.js` router + หน้าจอ, `js/api.js` เรียก API, `js/ui.js` ตัวช่วย, `js/modules/*.js` 1 ไฟล์ต่อ 1 ระบบ, `js/dashboard.js` หน้าหลักนักเรียน, `js/council.js` จัดการสภานักเรียน (#council — นักเรียนสภา + ครูที่ปรึกษาสภา), `js/councilReview.js` กล่องรออนุมัติของครูที่ปรึกษาสภา, `js/admin.js` หน้าแอดมิน (#admin), `js/lunch.js` เมนูอาหารกลางวัน (#lunch), `js/staffNav.js` แถบเมนูบุคลากร, `js/picker.js` ย่อรูป/ป้ายวัน, `js/annEditor.js` ฟอร์มประกาศที่ใช้ร่วมกัน, `js/resetPanel.js` คำขอรีเซ็ตรหัสผ่าน (สภา + แอดมิน), `js/exam.js` การสอบบนหน้าแรก (ประกาศ + ตารางสอบตามระดับ) + ตัวช่วยใช้ร่วม, `js/examMap.js` หน้าต่างผังที่นั่งในห้องสอบ, `css/exam.css`, `js/buddy.js` + `js/buddyMine.js` พี่รหัส-น้องรหัส (#buddy ธีมพิกเซล), `js/buddyPop.js` เกมหลง POP! + อันดับจอมรัว, `js/buddyAdmin.js` จัดการ (#buddyadmin), `css/buddy.css` (ใช้เฉพาะใน .bd, buddy.js โหลดเอง), `js/stats.js` + `css/stats.css` สถิติการใช้งาน (#stats เฉพาะ admin, stats.js โหลด CSS เอง), `js/update.js` ตรวจรุ่นหน้าเว็บ (แถบ "มีเวอร์ชันใหม่ แตะเพื่อโหลดใหม่")
- `gas/` Apps Script Web App (API) — push ด้วย clasp ผ่าน GitHub Actions
  - `Main.js` router + Guard, `Auth.js`, `Session.js`, `Students.js`, `Modules.js`, `Home.js`, `Council.js` (รูปทักทาย+ประกาศสภานักเรียน, สิทธิ์นักเรียนจากชีต Roles / ครูที่ปรึกษาจากชีต Staff role council, ระบบอนุมัติ councilReview_), `Announce.js` (ระบบประกาศใช้ร่วม: council / school), `Admin.js` (บุคลากร: สิทธิ์จาก ADMIN_EMAILS + ชีต Staff, ประกาศจากโรงเรียน), `Lunch.js` (เมนูอาหารกลางวัน role lunch), `Drive.js` (โฟลเดอร์ย่อย + บันทึกรูป), `Reset.js` (คำขอรีเซ็ตรหัสผ่าน: นักเรียนขอ → สภา/แอดมินยืนยันตัวตนต่อหน้าแล้วรีเซ็ต), `Exam.js` (KJST Exam: getExamPublic อ่าน Pub_Schedule เท่านั้น + ตัวช่วยอ่านแถวรายคนด้วย TextFinder; การสอบของฉันอยู่ที่ `modules/Exam.js`), `ExamSeatMap.js` (getExamSeatMap: ผังห้องสอบจาก Pub_Seats ทั้งชีต แคช 6 ชม. ต่อฉบับ), `Buddy.js` (พี่รหัส-น้องรหัส: รอบ, หน้าของฉัน, กระดาน, ฉายา, คำใบ้, ให้หัวใจ), `BuddyAdmin.js` (อันดับ, แจ้งคำใบ้, นำเข้าคู่, ตั้งรอบ), `BuddyPop.js` (หลง POP!: ยอดกด, แลกหัวใจ, อันดับจอมรัว), `Stats.js` (statsGet: สรุป AuditLog รายวันลงชีต UsageDaily แบบอ่านเฉพาะแถวใหม่ ตำแหน่งล่าสุดใน Script Property STATS_ROW), `Audit.js`, `Setup.js`, `modules/*.js`

## กฎสำคัญ (ห้ามละเมิด)
1. **PDPA**: ทุก action ที่ไม่ใช่ public ต้องผ่าน Guard ใน `Main.js` โมดูลใช้ `student` ที่ Guard ส่งให้เท่านั้น ห้ามรับรหัสนักเรียนจากหน้าเว็บ
2. **เลขประจำตัวประชาชน** ใช้เปรียบเทียบตอนล็อกอินในเซิร์ฟเวอร์เท่านั้น ห้ามส่งไปหน้าเว็บ (ยกเว้น `maskNid_`) ห้ามเขียนลงล็อก
3. ฐานข้อมูลนักเรียนกลาง (`CONFIG.CENTRAL_DB_ID`) และฐานข้อมูลของระบบอื่น (เช่น KJST Substitute Teaching ที่ `modules/Timetable.js` อ่าน, KJST Shield database ที่ `modules/Attendance.js` / `modules/Grades.js` อ่าน — ID อยู่ในชีต Modules → sheet_id) **อ่านอย่างเดียว** อ้างคอลัมน์ด้วยชื่อหัวตาราง ห้ามอ้างด้วยตำแหน่ง · ห้ามส่งเหตุผล/ประเภทการลาของครูไปหน้าเว็บ (รวมเหตุผลที่ห้องไม่อยู่) · ตารางเรียนแสดงการสอนแทนทันทีที่จัด: สมบูรณ์/รับทราบแล้ว = ปกติ, รอรับทราบ = เส้นประ "รอยืนยัน", ต้องจัดใหม่/ส่งกลับแก้ไข/ครูปฏิเสธ = "รอจัดสอนแทน", ยกเลิก = ไม่แสดง · ห้ามส่งข้อมูลของนักเรียนคนอื่น/ชื่อครูผู้สอนจากรายงานผลการเรียน
4. รหัสผ่านเก็บเป็น hash เท่านั้น (`hashPassword_`) ห้ามเปลี่ยน `HASH_ROUNDS` หลังเปิดใช้จริง (รหัสเดิมจะใช้ไม่ได้)
5. หน้าเว็บต้อง `esc()` ข้อความทุกตัวก่อนใส่ HTML
6. ห้ามใส่ค่าลับใน repo (repo เป็น public) ค่าลับอยู่ใน Script Properties / GitHub Secrets
7. **Google Drive**: ไฟล์/โฟลเดอร์ที่ระบบสร้าง ต้องเป็นโฟลเดอร์ย่อยใน `CONFIG.DRIVE_ROOT_ID` เสมอ (ใช้ `driveSubfolder_(ชื่อ)`) ห้ามสร้างที่ My Drive ราก
8. **บุคลากร** เข้าด้วย Google เท่านั้น: admin จาก `CONFIG.ADMIN_EMAILS` / Script Property `ADMIN_EMAILS`, role อื่นจากชีต Staff (lunch = งานโภชนาการ, council = ครูที่ปรึกษาสภานักเรียน) session บุคลากรเรียกได้เฉพาะ `STAFF_ACTIONS` (ตรวจ role ด้วย `requireRole_`) และไม่มีข้อมูลนักเรียน
9. **อนุมัติงานสภานักเรียน**: รูปทักทาย/ประกาศที่นักเรียน (role council) บันทึกหรือแก้ → status `pending` ไม่แสดงต่อนักเรียนจนครูที่ปรึกษาสภา (Staff role council) หรือ admin อนุมัติ (`active`) · ไม่อนุมัติ = `rejected` + `review_note` · งานที่ครูบันทึกเอง = `active` ทันที · แสดงสาธารณะเฉพาะ status `active` หรือว่าง (`isPublished_`)
10. **การสอบ (KJST Exam)**: แถว exam ในชีต Modules → sheet_id = `<Schedule-Public>,<Published>` · หน้าแรก (public) ห้ามเปิดไฟล์ Published · การสอบของฉันกรอง Pub_Seats/Pub_Changes ด้วยรหัสจาก Guard (`examStudentRows_`) · ห้ามส่งคอลัมน์ "หมายเหตุ" ของ Pub_Schedule · ผังห้องสอบ (`getExamSeatMap`) ให้ดูเฉพาะห้อง/ช่วงที่นักเรียนมีที่นั่งจริง และส่งแค่ระดับชั้น + ลำดับที่นั่งต่อโต๊ะ + ห้องเรียนต่อแถว ห้ามส่งรหัส/ชื่อ/เลขที่ของคนอื่น · ไม่อ่าน Pub_Proctors · `exam_test_mode` ในชีต Settings (ไม่มี = TRUE) → แถบเตือน "อยู่ระหว่างทดสอบระบบ" + ลายน้ำ
11. **พี่รหัส-น้องรหัส**: ชีต BuddyPairs/BuddyHints/BuddyHearts (สร้างเองถ้ายังไม่มี `buddyRows_`) · ห้ามส่งรหัส/ชื่อจริงของพี่ไปเครื่องน้องหรือกระดาน (ใช้ฉายา `aliasOf_`) จนกว่า Settings `buddy_reveal` = TRUE · กระดานแสดงน้องเป็นชื่อเล่น หรือ "น้อง ม.x/y เลขที่ n" ไม่ส่งรหัสนักเรียน · คำใบ้ผ่าน `buddyCleanText_` (คำหยาบ เลข ≥5 หลัก ลิงก์) · พี่ 1 คนมีน้องได้หลายคน (หลายแถวใน BuddyPairs, ฉายาใช้ร่วมกัน, หน้าเว็บอ้างน้องด้วยลำดับ `i` ไม่ใช้รหัส) · คำใบ้รอบละ 1 ครั้งต่อน้องแต่ละคน · หัวใจรอบละ 1 ครั้ง แก้ไม่ได้ · อันดับนับรายคู่ = หัวใจ 3 หมวด + หัวใจจากหลง POP! (ไม่มีเพดาน) · หลง POP! (ชีต BuddyPops/BuddyPopHearts): หน้าเว็บส่งยอดเป็นชุด `buddyPop {n, redeem}` เซิร์ฟเวอร์ตัดเกิน `buddy_pop_rate` ครั้ง/วินาที และ `buddy_pop_daily` ครั้ง/วัน · ยอดสะสมไม่ถูกหักเมื่อแลก (แลกได้ = floor(total/`buddy_pop_per_heart`) − redeemed) แลกให้พี่รหัสของตัวเองเท่านั้น · ยอดเดิมของเกมรุ่นแรก (localStorage) รับครั้งเดียวต่อคน ไม่เกิน `buddy_pop_legacy_max` (คอลัมน์ legacy) · อันดับจอมรัวแสดงฉายา/ชื่อเล่น/"ม.x/y เลขที่ n" ไม่มีรหัส · รายชื่อคู่ส่งให้ครูที่ปรึกษาสภา/admin เท่านั้น (นักเรียนสภาได้แค่ซ่อนคำใบ้) · รอบ: `buddy_start`, `buddy_first_end` แล้วรอบละสัปดาห์ จ.–อา.
12. **สถิติการใช้งาน** (`statsGet` เฉพาะ admin): นับเฉพาะนักเรียน (ไม่นับ `staff:` / เข้าสู่ระบบไม่สำเร็จ) · "ใช้งาน" = login หรือ bootstrap · รายชื่อรายห้องส่งได้แค่ เลขที่ ชื่อ จำนวนครั้ง วันที่ใช้ล่าสุด (ห้ามส่งเลข ปชช./วันเกิด/รหัสนักเรียน) · ห้ามแก้ AuditLog ย้อนหลัง ถ้าจำเป็นต้องล้าง ให้กด "สร้างสรุปใหม่ทั้งหมด" หลังแก้
13. **ผลตรวจข้อสอบ** (`Papers.js`, `modules/Papers.js`, `web/js/papersAdmin.js` #papers, `web/js/modules/papers.js`): ภาพข้อสอบเก็บแบบส่วนตัวใน Drive โฟลเดอร์ `ผลตรวจข้อสอบ` ด้วย `savePrivateImage_` เท่านั้น **ห้ามใช้ `saveImage_`/`imageUrl_`** (แชร์ทุกคนที่มีลิงก์) ห้ามส่ง file id/ลิงก์ Drive ไปหน้าเว็บ และห้ามใส่ภาพ/คะแนนนักเรียนใน repo · นักเรียนอ้างด้วย set_id แถวหาจากรหัสใน Guard เฉพาะ status `published` · เป็นข้อยกเว้นของข้อ 8: **admin** เห็นชื่อ คะแนน ภาพ เฉพาะในหน้านี้ · เผยแพร่ทีละห้องเมื่อภาพและคะแนนครบ · คำขอตรวจทานค้างได้ครั้งละ 1 ไม่เกิน `PAPER.REVIEW_MAX` ต่อชุด
14. ไฟล์โมดูลฝั่ง GAS ต้องขึ้นต้นด้วย `globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};` (ลำดับโหลดไฟล์ไม่แน่นอน)

## สไตล์
- คอมเมนต์และข้อความภาษาไทย, ไฟล์ละไม่เกิน ~300 บรรทัด
- ธีม navy-gold บนพื้นครีม #FFF9EE (แนว "อบอุ่นเป็นกันเอง"): #1E3A8A / #2563EB / #F59E0B / แดง #DC2626 / เขียว #059669
- ฟอนต์: Mitr (หัวข้อ/ตัวเลข) + Sarabun (เนื้อหา) + Kanit (ชื่อแบรนด์ KJST One) · ไอคอนเป็นเส้น SVG จาก `icon()` ใน ui.js ไม่ใช้อีโมจิ
- คำทักทายเปลี่ยนตามช่วงเวลา: `greeting()` ใน ui.js
- ใช้คำทางการ: กลุ่มบริหารงานวิชาการ (ไม่ใช่ ฝ่ายวิชาการ)

## เพิ่มระบบใหม่
1. `gas/modules/Xxx.js` — `KJST_MODULES.xxx = { summary(s, cfg), detail(s, cfg, params) }`
2. `web/js/modules/xxx.js` — `{ id, tab?, card(summary), page(data), mount?(root, data) }` แล้ว import ใน `web/js/modules/index.js`
3. เพิ่ม/เปิด `enabled` ในชีต Modules ของ Portal_DB

## Workflow
- เลขเวอร์ชันไฟล์: `tools/stamp-version.mjs` (รันใน pages.yml) ใส่ `?v=<commit>` ให้ CSS/`app.js` + import map ทุกไฟล์ใน `web/js/` ตอน deploy → ห้ามลบ `<!-- IMPORTMAP -->` ใน index.html · เพิ่มไฟล์ JS ใหม่ไม่ต้องแก้อะไร · `update.js` อ่าน `?v=` ของตัวเองเทียบกับ `app.js?v=` ใน index.html บนเซิร์ฟเวอร์ (ตรวจเมื่อกลับมาที่แท็บ/เปลี่ยนหน้า/มี error) → หน้าเก่าที่เปิดค้างได้แถบให้โหลดใหม่ ดังนั้นแก้รูปแบบข้อมูลจาก API ได้ แต่หน้าเก่าจะเห็นแถบแทน error
แก้โค้ด → สรุปให้อาจารย์ → **รออาจารย์ยืนยัน** → commit + push main → Actions deploy อัตโนมัติ
(web: Pages / gas: clasp push + update-deployment URL เดิม)
