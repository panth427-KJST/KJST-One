// ============================================================
//  modules/papers.js — หน้า "ผลตรวจข้อสอบ" ของนักเรียน
//  คะแนนรวม + ภาพข้อสอบของตัวเอง (โหลดเมื่อกดดู) + ขอให้ครูตรวจทาน
// ============================================================
import { $, esc, alertBox, icon } from '../ui.js';
import { call } from '../api.js';

const num = n => String(Math.round(Number(n) * 100) / 100);
let data = null;

export default {
  id: 'papers',

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.isNew ? '<div class="s"><span class="pp-new">ใหม่</span></div>' : ''}`;
  },

  page(d) { data = d; return '<div id="ppWrap" class="pp-wrap"></div>'; },
  mount() { draw(); }
};

function draw() {
  const wrap = $('#ppWrap');
  if (!wrap) return;
  wrap.innerHTML = data.list.length ? data.list.map(item).join('') : '<p class="muted center">ยังไม่มีผลตรวจข้อสอบที่เผยแพร่</p>';
  wrap.querySelectorAll('[data-pp-img]').forEach(b => b.addEventListener('click', () => showImage(b)));
  wrap.querySelectorAll('[data-pp-ask]').forEach(b => b.addEventListener('click', () => {
    const f = wrap.querySelector(`form[data-set="${CSS.escape(b.dataset.ppAsk)}"]`);
    f.hidden = !f.hidden;
    if (!f.hidden) f.querySelector('textarea').focus();
  }));
  wrap.querySelectorAll('form[data-set]').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); ask(f); }));
}

function item(x) {
  const open = x.reviews.some(r => r.status === 'open');
  const canAsk = !open && x.reviews.length < data.limits.REVIEW_MAX;
  const id = 'pp-' + x.set;
  return `
  <section class="card pp-card">
    <div class="pp-head">
      <div><h3>${esc(x.title)}</h3><div class="muted small">${esc(x.subject)}</div></div>
      <div class="pp-total"><b>${esc(num(x.total))}</b><span>/${esc(num(x.max))}</span></div>
    </div>
    <div class="pp-img" data-box="${esc(x.set)}"><button class="btn btn-navy" data-pp-img="${esc(x.set)}">${icon('image')} ดูข้อสอบที่ตรวจแล้ว</button></div>
    ${x.reviews.map(r => `
      <div class="pp-rv">
        <div><b>คุณขอให้ตรวจทาน</b> <span class="muted small">${esc(r.at)}</span></div><div>${esc(r.message)}</div>
        ${r.status === 'open' ? '<div class="pp-wait">รอครูตอบ</div>' : `<div class="pp-reply"><b>ครูตอบ:</b> ${esc(r.reply)}</div>`}
      </div>`).join('')}
    ${canAsk ? `
      <button class="link-btn" type="button" data-pp-ask="${esc(x.set)}">ขอให้ครูตรวจทาน</button>
      <form class="form" data-set="${esc(x.set)}" hidden novalidate>
        <label for="${esc(id)}">อยากให้ครูดูข้อไหน เพราะอะไร</label>
        <textarea id="${esc(id)}" rows="3" maxlength="${Number(data.limits.MSG_MAX)}" placeholder="เช่น ข้อ 2 เขียนหน่วยไว้แล้วในบรรทัดที่ 3"></textarea>
        <div class="pp-msg"></div>
        <button class="btn btn-gold" type="submit">ส่งคำขอถึงครู</button>
      </form>` : ''}
  </section>`;
}

async function showImage(btn) {
  const set = btn.dataset.ppImg, box = btn.parentElement;
  btn.disabled = true; btn.textContent = 'กำลังเปิดภาพ…';
  try {
    const r = await call('paperImage', { set });
    if (!box.isConnected) return;
    const x = data.list.find(i => i.set === set);
    box.innerHTML = `<button class="pp-zoom" type="button" aria-label="ขยายภาพข้อสอบ"><img alt="ข้อสอบที่ตรวจแล้ว ${esc(x.title)}"></button><p class="muted small center">แตะที่ภาพเพื่อขยาย</p>`;
    box.querySelector('img').src = r.image;
    box.querySelector('.pp-zoom').addEventListener('click', () => zoomImage(r.image, x.title));
  } catch (err) {
    if (err.code === 'AUTH') { location.hash = 'login'; return; }
    if (!box.isConnected) return;
    box.querySelectorAll('.alert').forEach(a => a.remove());
    box.insertAdjacentHTML('afterbegin', alertBox(err.message));
    btn.disabled = false; btn.textContent = 'ลองอีกครั้ง';
  }
}

/** ดูภาพเต็มจอ เลื่อน/ซูมได้ (ใช้ร่วมกับหน้าแอดมิน) */
export function zoomImage(src, title) {
  const back = document.activeElement;
  const d = document.createElement('div');
  d.className = 'pp-full'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="pp-bar"><span>${esc(title)}</span><button type="button" data-z>ขยาย</button><button type="button" data-x>ปิด</button></div><div class="pp-scroll"><img alt="${esc(title)}"></div>`;
  d.querySelector('img').src = src;
  const close = () => { d.remove(); document.removeEventListener('keydown', key); window.removeEventListener('hashchange', close); if (back?.isConnected) back.focus(); };
  const key = e => { if (e.key === 'Escape') close(); };
  const z = d.querySelector('[data-z]');
  const toggle = () => { const big = d.classList.toggle('big'); z.textContent = big ? 'พอดีจอ' : 'ขยาย'; };
  z.addEventListener('click', toggle);
  d.querySelector('img').addEventListener('click', toggle);
  d.querySelector('[data-x]').addEventListener('click', close);
  document.addEventListener('keydown', key);
  window.addEventListener('hashchange', close);
  document.body.appendChild(d);
  d.querySelector('[data-x]').focus();
}

async function ask(f) {
  const btn = f.querySelector('button[type=submit]'), msg = f.querySelector('.pp-msg');
  btn.disabled = true; msg.innerHTML = '';
  try {
    data = await call('paperReviewAsk', { set: f.dataset.set, message: f.querySelector('textarea').value });
    draw();
  } catch (err) { msg.innerHTML = alertBox(err.message); btn.disabled = false; }
}
