// ============================================================
//  modules/shield.js — หน้า "ความประพฤติ" (ข้อมูลจาก KJST Shield)
//  คะแนน + ระดับใบรับรอง · มาตรการที่ต้องปฏิบัติ · ประวัติเพิ่ม/หักคะแนน · ผลตรวจการแต่งกาย
//  ไม่มีแท็บด้านล่าง (เข้าจากการ์ดหน้าหลัก)
// ============================================================
import { esc } from '../ui.js';

const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dTh = ymd => { const p = String(ymd || '').split('-').map(Number); return p.length === 3 && p[0] ? `${p[2]} ${TH_MON[p[1] - 1]} ${String(p[0] + 543).slice(2)}` : ymd || ''; };
const STATE_CLS = { 'กำลังดำเนินการ': 'ch-sub', 'ยังไม่เริ่ม': 'ch-move', 'ครบกำหนดแล้ว': 'ch-away', 'บันทึกแล้ว': 'ch-away' };
const scoreCls = n => n >= 70 ? 'sh-good' : n >= 50 ? 'sh-mid' : 'sh-low';

export default {
  id: 'shield',

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.alert ? `<div class="s warn">${esc(summary.alert)}</div>` : ''}`;
  },

  page(d) {
    const head = `
      <section class="card sh-head ${scoreCls(d.score)}">
        <div class="sh-score"><b>${esc(d.score)}</b><span>คะแนน</span></div>
        <div class="sh-info">
          <div class="sh-cert">${esc(d.cert)}</div>
          <div class="small">${d.certOk ? 'ออกหนังสือรับรองความประพฤติได้' : 'ยังไม่ออกหนังสือรับรองความประพฤติ'}</div>
          <div class="sh-pm"><span class="p">+${esc(d.plus)}</span><span class="m">−${esc(d.minus)}</span><span class="muted small">เริ่มต้น ${esc(d.base)} · ช่วงชั้น ${esc(d.stage)}</span></div>
        </div>
      </section>`;

    const scale = `<div class="sh-scale">${d.certRules.map(r => `
      <div class="${r.label === d.cert ? 'on' : ''}"><b>${esc(r.min == null ? '≤ ' + r.max : r.max == null ? '≥ ' + r.min : r.min + '–' + r.max)}</b><span>${esc(r.label)}</span></div>`).join('')}</div>`;

    const now = d.measuresNow.length ? `
      <div class="section-head"><span class="head">มาตรการที่ต้องปฏิบัติ</span></div>
      <section class="card sh-now">${d.measuresNow.map(m => `
        <div class="sh-m"><b>${esc(m.name)}</b><span class="chip ${STATE_CLS[m.state]}">${esc(m.state)}</span>
          <div class="muted small">${m.start ? esc(dTh(m.start)) + ' – ' + esc(dTh(m.end)) : esc(dTh(m.date))}${m.days ? ` · ${esc(m.days)} วัน` : ''}</div></div>`).join('')}
        <p class="small">ติดตามและรายงานตัวกับครูที่ปรึกษา/งานกิจการนักเรียนตามกำหนด</p>
      </section>` : '';

    const flags = d.probation || d.contract ? `<div class="alert">ปีการศึกษานี้: ${[d.probation ? `ทำทัณฑ์บน ${d.probation} ครั้ง` : '', d.contract ? `ทำสัญญาปรับพฤติกรรม ${d.contract} ครั้ง` : ''].filter(Boolean).join(' · ')}</div>` : '';

    const logs = d.logs.map(l => `
      <div class="sh-log ${l.counted ? '' : 'off'}">
        <span class="pts ${l.points < 0 ? 'm' : 'p'}">${l.points > 0 ? '+' : ''}${esc(l.points)}</span>
        <div><b>${esc(l.item)}</b>
          <div class="muted small">${esc(dTh(l.date))}${l.category ? ' · ' + esc(l.category) : ''}${l.voided ? ' · <s>ยกเลิกแล้ว</s>' : !l.counted ? ' · ช่วงชั้นก่อน ไม่นับ' : ''}</div>
          ${l.note ? `<div class="small">${esc(l.note)}</div>` : ''}
          ${l.measures ? `<div class="small sh-ml">มาตรการ: ${esc(l.measures)}</div>` : ''}</div>
      </div>`).join('');

    const dress = d.dress.map(x => `<div class="sh-dr"><span class="muted small">${esc(dTh(x.date))}</span> ${esc(x.items)}${x.note ? ` <span class="muted small">(${esc(x.note)})</span>` : ''}</div>`).join('');

    return `${head}${scale}${flags}${now}
      <div class="section-head"><span class="head">ประวัติการเพิ่ม/หักคะแนน</span><span class="muted small">${d.logs.length} รายการ</span></div>
      <section class="card">${logs || '<p class="muted small">ยังไม่มีรายการ · รักษาความดีไว้นะ</p>'}</section>
      ${dress ? `<div class="section-head"><span class="head">ผลตรวจการแต่งกาย/ทรงผม</span></div><section class="card">${dress}</section>` : ''}
      <p class="muted small center">ข้อมูลจาก KJST Shield ภาคเรียน ${esc(d.term)}/${esc(d.year)} · สงสัยติดต่อครูที่ปรึกษาหรืองานกิจการนักเรียน</p>`;
  }
};
