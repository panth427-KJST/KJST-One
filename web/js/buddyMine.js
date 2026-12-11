// ============================================================
//  buddyMine.js — แท็บส่วนตัวของหน้าพี่รหัส-น้องรหัส
//    menteeHtml: "พี่ของฉัน" (ฉันเป็นน้อง) → ฉายาพี่ คำใบ้ ตั้งชื่อเล่น ให้หัวใจ 3 หัวข้อ (รอบละครั้ง แก้ไม่ได้)
//    mentorHtml: "น้องของฉัน" (ฉันเป็นพี่) → ตั้งฉายา ส่งคำใบ้รอบละครั้ง ดูหัวใจรายหัวข้อ + ผลรวม
//    popHtml:    มินิเกมหลง POP! (ยังไม่นับคะแนน — รอเกณฑ์) นับในเครื่องเท่านั้น
// ============================================================
import { esc, $ } from './ui.js';

const TOPIC = {
  care: ['การดูแล', 'ถามไถ่ ช่วยเหลือ ให้คำปรึกษา ดูแลน้อง'],
  talk: ['การพูดคุย', 'ทักทาย คุยสนุก เป็นกันเอง'],
  hint: ['ความสม่ำเสมอในการให้คำใบ้', 'ส่งคำใบ้ทุกรอบ คำใบ้น่าสนใจ']
};
const HEART = (fill) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.5 12 21 12 21z" fill="${fill}" stroke="#111" stroke-width="1.6"/></svg>`;
let pick = { care: 0, talk: 0, hint: 0 };

/* ==================== ฉันเป็นน้อง ==================== */

export function menteeHtml(me) {
  const m = me.mentor, open = me.state === 'open';
  const hints = m.hints.length
    ? m.hints.map(h => `<div class="bd-rk"><div class="n">R${esc(h.round)}</div><div class="w" style="white-space:pre-wrap">${esc(h.text)}</div></div>`).join('')
    : '<p class="small">พี่ยังไม่ได้ส่งคำใบ้ รอติดตามนะ</p>';
  const rated = m.rated;
  const form = rated ? `
      <div class="bd-score">${['care', 'talk', 'hint'].map(k => `<div>${esc(TOPIC[k][0].split('ใน')[0])}<b>${rated[k]}</b></div>`).join('')}<div>รวม<b>${rated.total}</b></div></div>
      <div class="alert alert-ok" style="margin-top:10px">ส่งหัวใจรอบนี้แล้ว · ให้ได้อีกครั้งในรอบถัดไป</div>`
    : !open ? `<p class="small">${me.state === 'soon' ? 'ให้หัวใจได้เมื่อกิจกรรมเริ่ม' : 'ปิดรับการให้หัวใจแล้ว'}</p>`
    : `${['care', 'talk', 'hint'].map((k, i) => `
      <div class="bd-topic">
        <div class="h">${i + 1}) ${esc(TOPIC[k][0])}<span id="v-${k}">${pick[k] ? pick[k] + ' / 5' : 'ยังไม่เลือก'}</span></div>
        <div class="desc">${esc(TOPIC[k][1])}</div>
        <div class="bd-hearts" role="radiogroup" aria-label="${esc(TOPIC[k][0])}">${[1, 2, 3, 4, 5].map(n =>
          `<button type="button" role="radio" aria-checked="${pick[k] === n}" aria-label="${esc(TOPIC[k][0])} ${n} ดวง" data-ht="${k}" data-n="${n}" class="${n <= pick[k] ? 'on' : ''}">${HEART(n <= pick[k] ? '#E5392B' : '#fff')}</button>`).join('')}</div>
      </div>`).join('')}
      <button class="bd-btn" id="bdRate" ${['care', 'talk', 'hint'].every(k => pick[k]) ? '' : 'disabled'}>ส่งหัวใจ ${pick.care + pick.talk + pick.hint} ดวง</button>
      <p class="small center" style="margin:6px 0 0">ส่งแล้วแก้ไม่ได้ · พี่เห็นคะแนนรายหัวข้อและผลรวม</p>`;
  return `
    <section class="bd-box" style="display:flex;gap:12px;align-items:center">
      <div class="bd-q" style="position:static;flex:none" aria-hidden="true">?</div>
      <div><div class="small">${m.realName ? 'เฉลยแล้ว! พี่รหัสของฉันคือ' : 'ฉายาพี่รหัส (ชื่อจริงรอวันเฉลย)'}</div>
        <div style="font-size:1.15rem;font-weight:600">${esc(m.realName || m.alias)}</div>
        ${m.realName ? `<div class="small">ฉายา ${esc(m.alias)}</div>` : ''}</div>
    </section>
    <section class="bd-box"><h3>คำใบ้จากพี่</h3>${hints}</section>
    <section class="bd-box">
      <h3>ชื่อของฉันบนกระดาน</h3>
      <p class="small" style="margin:0">ตอนนี้แสดงเป็น <b>${esc(m.label)}</b> ตั้งชื่อเล่นได้ (เปลี่ยนได้ตลอด)</p>
      <form id="bdNickF" class="row"><label style="flex:3">ชื่อเล่น<input id="bdNick" maxlength="${me.limits.NICK_MAX}" value="${esc(m.nick)}" placeholder="เช่น ข้าวปุ้น"></label><button class="bd-chip" style="flex:1;align-self:end">บันทึก</button></form>
    </section>
    <section class="bd-box">
      <h3>ให้หัวใจพี่ · รอบที่ ${me.round || '-'}</h3>
      <p class="small" style="margin:0">ให้ได้รอบละ 1 ครั้ง หัวข้อละ 1–5 ดวง · รอบใหม่เริ่มนับใหม่</p>
      ${form}
    </section>`;
}

export function bindMentee(me, save) {
  document.querySelectorAll('[data-ht]').forEach(b => b.addEventListener('click', () => {
    pick[b.dataset.ht] = Number(b.dataset.n);
    const k = b.dataset.ht;
    document.querySelectorAll(`[data-ht="${k}"]`).forEach(x => {
      const on = Number(x.dataset.n) <= pick[k];
      x.classList.toggle('on', on); x.setAttribute('aria-checked', String(Number(x.dataset.n) === pick[k]));
      x.innerHTML = HEART(on ? '#E5392B' : '#fff');
    });
    $('#v-' + k).textContent = pick[k] + ' / 5';
    const btn = $('#bdRate'), all = ['care', 'talk', 'hint'].every(t => pick[t]);
    btn.disabled = !all; btn.textContent = `ส่งหัวใจ ${pick.care + pick.talk + pick.hint} ดวง`;
  }));
  $('#bdRate')?.addEventListener('click', e => {
    const b = e.target;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'แตะอีกครั้งเพื่อยืนยัน (แก้ไม่ได้)'; return; }
    b.disabled = true; b.textContent = 'กำลังส่ง…';
    save('buddyRate', pick, 'ส่งหัวใจให้พี่แล้ว').then(() => { pick = { care: 0, talk: 0, hint: 0 }; });
  });
  $('#bdNickF')?.addEventListener('submit', e => { e.preventDefault(); save('buddySetNick', { nick: $('#bdNick').value }, 'บันทึกชื่อเล่นแล้ว'); });
}

/* ==================== ฉันเป็นพี่ ==================== */

export function mentorHtml(me) {
  const n = me.mentee, open = me.state === 'open', L = me.limits, many = n.kids.length > 1;
  const alias = n.canAlias ? `
      <form id="bdAliasF" class="row"><label style="flex:3">ฉายาของฉัน (ใช้แทนชื่อจริงจนวันเฉลย)<input id="bdAlias" maxlength="${L.ALIAS_MAX}" value="${esc(n.alias.replace(/^พี่/, ''))}" placeholder="เช่น ดาวซุปเปอร์สตาร์"></label><button class="bd-chip" style="flex:1;align-self:end">บันทึก</button></form>
      <p class="small" style="margin:4px 0 0">เปลี่ยนได้จนกว่าจะส่งคำใบ้แรก · ระบบเติม "พี่" ข้างหน้าให้${many ? ' · น้องทุกคนเห็นฉายาเดียวกัน' : ''}</p>`
    : `<div style="font-size:1.05rem;font-weight:600">${esc(n.alias)}</div>`;
  const kid = k => {
    const hearts = k.hearts.length ? k.hearts.map(h => `
      <div class="small" style="margin-top:8px"><b>รอบที่ ${h.round}</b></div>
      <div class="bd-score"><div>การดูแล<b>${h.care}</b></div><div>การพูดคุย<b>${h.talk}</b></div><div>ความสม่ำเสมอฯ<b>${h.hint}</b></div><div>รวม<b>${h.total}</b></div></div>`).join('')
      : '<p class="small">น้องยังไม่ได้ให้หัวใจ</p>';
    let send;
    if (!n.alias) send = '<p class="small">ตั้งฉายาก่อน แล้วจึงส่งคำใบ้ได้</p>';
    else if (k.sentThisRound) send = '<div class="alert alert-ok">ส่งคำใบ้ถึงน้องคนนี้รอบนี้แล้ว ขึ้นกระดานทันที · ส่งครั้งถัดไปได้เมื่อเริ่มรอบใหม่</div>';
    else if (!open) send = `<p class="small">${me.state === 'soon' ? 'ส่งคำใบ้ได้เมื่อกิจกรรมเริ่ม' : 'ปิดรับคำใบ้แล้ว'}</p>`;
    else send = `
      <label>คำใบ้ถึงน้อง${many ? 'คนนี้' : ''} (ไม่เกิน ${L.HINT_MAX} ตัวอักษร)<textarea data-hint="${k.i}" rows="4" maxlength="${L.HINT_MAX}" placeholder="เช่น พี่เป็นนักกีฬาประจำห้อง ชอบเล่นบาสตอนเย็น"></textarea></label>
      <div class="small" style="display:flex;justify-content:space-between;margin-top:4px"><span>ห้ามบอกชื่อจริง เลขประจำตัว เบอร์โทร หรือลิงก์</span><span data-count="${k.i}">0/${L.HINT_MAX}</span></div>
      <button class="bd-btn green" data-send="${k.i}">ส่งคำใบ้ (รอบละ 1 ครั้ง)</button>`;
    return `
    <section class="bd-box">
      <div class="small">น้องรหัส${many ? ` คนที่ ${k.i + 1} จาก ${n.kids.length}` : 'ของฉัน'}</div>
      <div style="font-size:1.1rem;font-weight:600">${esc(k.name)}</div>
      <div class="small">${esc(k.classRoom)} เลขที่ ${esc(k.number)}${k.nick ? ` · ชื่อเล่นบนกระดาน: น้อง${esc(k.nick)}` : ''}</div>
      <h3 style="margin-top:12px">ส่งคำใบ้ · รอบที่ ${me.round || '-'}</h3>${send}
      <h3 style="margin-top:12px">หัวใจที่น้องให้</h3>${hearts}
      ${k.hints.length ? `<h3 style="margin-top:12px">คำใบ้ที่ส่งแล้ว</h3>${k.hints.map(h => `<div class="bd-rk"><div class="n">R${esc(h.round)}</div><div class="w" style="white-space:pre-wrap">${esc(h.text)}${h.hidden ? '<small>ถูกซ่อนโดยสภานักเรียน</small>' : ''}</div></div>`).join('')}` : ''}
    </section>`;
  };
  return `
    <section class="bd-box"><h3>ฉายาของฉัน</h3>${alias}${many ? `<p class="small" style="margin:6px 0 0">คุณดูแลน้อง ${n.kids.length} คน ส่งคำใบ้แยกให้น้องแต่ละคนได้คนละ 1 ครั้งต่อรอบ</p>` : ''}</section>
    ${n.kids.map(kid).join('')}`;
}

export function bindMentor(me, save) {
  document.querySelectorAll('[data-hint]').forEach(ta => ta.addEventListener('input', () => {
    document.querySelector(`[data-count="${ta.dataset.hint}"]`).textContent = `${ta.value.length}/${me.limits.HINT_MAX}`;
  }));
  document.querySelectorAll('[data-send]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.send), ta = document.querySelector(`[data-hint="${i}"]`);
    if (!ta.value.trim()) { ta.focus(); return; }
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'แตะอีกครั้งเพื่อยืนยันส่ง'; return; }
    b.disabled = true; b.textContent = 'กำลังส่ง…';
    save('buddySendHint', { text: ta.value, i }, 'ส่งคำใบ้แล้ว ขึ้นกระดานทันที');
  }));
  $('#bdAliasF')?.addEventListener('submit', e => { e.preventDefault(); save('buddySetAlias', { alias: $('#bdAlias').value }, 'บันทึกฉายาแล้ว'); });
}

/* ==================== หลง POP! ==================== */

const POP_KEY = 'kjst_buddy_pop';
const popGet = () => { try { const v = JSON.parse(localStorage.getItem(POP_KEY) || '{}'); return v; } catch { return {}; } };
const popSet = v => { try { localStorage.setItem(POP_KEY, JSON.stringify(v)); } catch { /* เก็บไม่ได้ไม่เป็นไร */ } };
const todayKey = () => new Date().toLocaleDateString('en-CA');

export function popHtml() {
  const v = popGet(), n = v.day === todayKey() ? v.n || 0 : 0;
  return `
    <section class="bd-box" style="text-align:center">
      <span class="px" style="font-size:8px;background:#111;color:#FFD54A;padding:5px 8px;border-radius:4px">DAILY MINI-GAME</span>
      <h3 style="margin-top:10px;justify-content:center">หลง POP!</h3>
      <div class="small">แตะน้องหลง หรือกด Space เพื่อเก็บกระดูก</div>
      <button class="bd-pop" id="bdPop" aria-label="แตะน้องหลง">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <ellipse cx="46" cy="78" rx="24" ry="40" fill="#fff" stroke="#111" stroke-width="5" transform="rotate(-18 46 78)"/>
          <ellipse cx="154" cy="78" rx="24" ry="40" fill="#fff" stroke="#111" stroke-width="5" transform="rotate(18 154 78)"/>
          <ellipse cx="100" cy="108" rx="66" ry="62" fill="#fff" stroke="#111" stroke-width="5"/>
          <circle cx="76" cy="98" r="7" fill="#111"/><circle cx="124" cy="98" r="7" fill="#111"/>
          <circle cx="62" cy="122" r="9" fill="#FFB3B3"/><circle cx="138" cy="122" r="9" fill="#FFB3B3"/>
          <ellipse cx="100" cy="116" rx="10" ry="7" fill="#111"/>
          <g class="open"><ellipse cx="100" cy="146" rx="22" ry="20" fill="#7A1E1E" stroke="#111" stroke-width="4"/><ellipse cx="100" cy="156" rx="12" ry="7" fill="#FF7A7A"/></g>
          <path class="shut" d="M86 132 q7 8 14 0 q7 8 14 0" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>
          <path d="M44 166 q56 22 112 0" fill="none" stroke="#D93A2E" stroke-width="10" stroke-linecap="round"/>
          <circle cx="100" cy="178" r="7" fill="#F8C030" stroke="#111" stroke-width="3"/>
        </svg>
      </button>
      <div class="bd-stats"><div><small>กระดูกวันนี้</small><b id="bdPopN">${n}</b></div><div><small>สะสมทั้งหมด</small><b id="bdPopAll">${v.all || 0}</b></div></div>
    </section>
    <div class="bd-note"><b>รอกำหนดเกณฑ์</b> · อัตราแลกกระดูกเป็นคะแนนและเพดานต่อวัน สภานักเรียนจะประกาศภายหลัง ตอนนี้เล่นสนุกได้ แต่ยังไม่นับคะแนนในอันดับ</div>`;
}

export function bindPop() {
  const btn = $('#bdPop');
  if (!btn) return;
  let t = null;
  const pop = () => {
    const v = popGet(), d = todayKey();
    if (v.day !== d) { v.day = d; v.n = 0; }
    v.n = (v.n || 0) + 1; v.all = (v.all || 0) + 1; popSet(v);
    $('#bdPopN').textContent = v.n; $('#bdPopAll').textContent = v.all;
    btn.classList.add('popped'); clearTimeout(t); t = setTimeout(() => btn.classList.remove('popped'), 120);
  };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); pop(); });
  btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pop(); } });
  btn.focus({ preventScroll: true });
}
