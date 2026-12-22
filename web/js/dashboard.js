// ============================================================
//  dashboard.js — HTML หน้า Dashboard (#app)
//  ลำดับ: คำทักทาย → รูปทักทายประธาน (บนสุดเสมอ) → ประกาศจากโรงเรียน → ประกาศจากสภานักเรียน
//        → เมนูอาหารกลางวัน → การ์ดระบบ
//  ส่วนประกาศที่ไม่มีข้อมูล = ไม่แสดง
// ============================================================
import { esc, icon } from './ui.js';
import { MODULES } from './modules/index.js';
import { lunchCard } from './lunch.js';

// ไอคอนของแต่ละระบบ (ใช้แทนอีโมจิในชีต Modules)
export const MODULE_ICON = { profile: 'user', attendance: 'check', score: 'chart', shield: 'shield', timetable: 'calendar', exam: 'exam', papers: 'paper' };


export function dashboardHtml(b, helloBlock) {
  const s = b.student;
  const today = new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });

  const { greet, annBlock, schoolBlock } = liveBlocks(b);

  // ปุ่มจัดการ เฉพาะผู้มีบทบาท council
  const councilBtn = (b.roles || []).includes('council')
    ? `<button class="tile t-council" data-go="council"><span class="ico">${icon('megaphone')}</span><div class="big">รูปทักทาย<br>& ประกาศ</div><div class="n">จัดการสภานักเรียน</div></button>` : '';

  // พี่รหัส-น้องรหัส (ระหว่างเปิดกิจกรรม แสดงให้ทุกคน — ดูกระดานคำใบ้ได้)
  const bd = b.buddy;
  const buddyBtn = bd ? `<button class="tile t-buddy" data-go="buddy"><span class="ico">${icon('heart')}</span><div class="big">พี่รหัส<br>น้องรหัส</div><div class="n">${bd.state === 'soon' ? 'เร็ว ๆ นี้' : bd.state === 'ended' ? 'จบกิจกรรมแล้ว' : 'รอบที่ ' + esc(bd.round)}${bd.mentor || bd.mentee ? ' · ' + (bd.mentor && bd.mentee ? 'พี่+น้อง' : bd.mentor ? 'คุณเป็นพี่' : 'คุณเป็นน้อง') : ''}</div></button>` : '';

  const cards = b.modules.map(m => {
    const ui = MODULES[m.id];
    const body = m.error ? `<div class="s">${esc(m.error)}</div>` : (ui ? ui.card(m.summary) : '');
    return `<button class="tile t-${esc(m.id)}" data-go="m-${esc(m.id)}">
      <span class="ico">${icon(MODULE_ICON[m.id])}</span>${body}<div class="n">${esc(m.name)}</div></button>`;
  }).join('');
  const soon = (b.upcoming || []).map(m => `
    <div class="tile soon"><span class="ico">${icon(MODULE_ICON[m.id])}</span><div class="big">${esc(m.name)}</div><div class="s">เร็ว ๆ นี้</div></div>`).join('');

  return `
    ${helloBlock(s.first, `${today} · ${s.classRoom} เลขที่ ${s.number}`)}
    ${greet}
    ${schoolBlock}
    ${annBlock}
    ${lunchCard(b.lunch)}
    <div class="section-head"><span class="head">ของฉันวันนี้</span>${b.term ? `<span class="muted small">ภาคเรียน ${esc(b.term)}</span>` : ''}</div>
    <div class="tiles">${buddyBtn}${cards}${councilBtn}${soon}</div>
  `;
}

/**
 * ส่วนที่แสดงทั้งหน้าแรกสาธารณะและ Dashboard: รูปทักทาย · ประกาศจากโรงเรียน · ประกาศจากสภานักเรียน
 * ส่วนที่ไม่มีข้อมูล = สตริงว่าง (ไม่แสดง)
 */
export function liveBlocks(b) {
  // คำทักทายจากประธานนักเรียน/ตัวแทน (ชีต Home_Content type = greeting)
  const g = b.greeting;
  const greet = g ? `
    <section class="hero ${g.image ? 'hero-img' : ''}" aria-label="คำทักทายวันนี้">
      ${g.image ? `<img class="poster" src="${esc(g.image)}" alt="รูปทักทายจากสภานักเรียน">` : `<div class="photo" aria-hidden="true">${icon('user')}</div>`}
      <div><span class="pill">ทักทายวันนี้</span>${g.text ? `<div class="msg">${esc(g.text)}</div>` : ''}${g.by ? `<div class="by">${esc(g.by)}</div>` : ''}</div>
    </section>` : '';

  // ประกาศจากสภานักเรียน — ไม่มีประกาศ = ไม่แสดงส่วนนี้
  const anns = (b.announcements || []).map(a => `
    <div class="ann">${annImg(a)}${a.title ? `<b>${esc(a.title)}</b>` : ''}${a.body ? `<div class="small">${esc(a.body)}</div>` : ''}</div>`).join('');
  const annBlock = anns ? `
    <section class="card ann-card" aria-label="ประกาศจากสภานักเรียน">
      <h3>${icon('megaphone')}ประกาศจากสภานักเรียน</h3>${anns}
    </section>` : '';

  // ประกาศจากโรงเรียน — อยู่ใต้รูปทักทาย ไม่มีประกาศ = ไม่แสดง
  const school = (b.schoolNews || []).map(a => `
    <div class="ann ${a.level === 'urgent' ? 'urgent' : ''}">${annImg(a)}${a.level === 'urgent' ? '<span class="st st-hide">ด่วน</span> ' : ''}${a.title ? `<b>${esc(a.title)}</b>` : ''}${a.body ? `<div class="small">${esc(a.body)}</div>` : ''}</div>`).join('');
  const schoolBlock = school ? `
    <section class="card ann-card school" aria-label="ประกาศจากโรงเรียน">
      <h3>${icon('school')}ประกาศจากโรงเรียน</h3>${school}
    </section>` : '';

  return { greet, annBlock, schoolBlock };
}

/** รูปประกาศ: แสดงเต็มกว้างไม่ครอป (โปสเตอร์ต้องเห็นครบ) แตะเพื่อเปิดรูปเต็มขยายอ่านได้ */
function annImg(a) {
  if (!a.image) return '';
  return `<a class="ann-img" href="${esc(a.image)}" target="_blank" rel="noopener" aria-label="เปิดรูปประกาศขนาดเต็ม">
    <img src="${esc(a.image)}" alt="${esc(a.title || 'ประกาศ (รูปภาพ)')}" loading="lazy"><span class="zoom">แตะเพื่อขยาย</span></a>`;
}
