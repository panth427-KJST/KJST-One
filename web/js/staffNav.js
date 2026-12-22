// ============================================================
//  staffNav.js — แถบเมนูของบุคลากร (แสดงเฉพาะเมนูที่มีสิทธิ์)
// ============================================================
import { session } from './api.js';
import { esc, icon } from './ui.js';

const MENUS = [
  { route: 'admin', role: 'admin', label: 'ประกาศจากโรงเรียน', icon: 'school' },
  { route: 'papers', role: 'admin', label: 'ผลตรวจข้อสอบ', icon: 'paper' },
  { route: 'stats', role: 'admin', label: 'สถิติการใช้งาน', icon: 'chart' },
  { route: 'council', role: 'council', label: 'สภานักเรียน', icon: 'megaphone' },
  { route: 'buddyadmin', role: 'council', label: 'พี่รหัส-น้องรหัส', icon: 'heart' },
  { route: 'lunch', role: 'lunch', label: 'เมนูอาหารกลางวัน', icon: 'food' }
];

export function staffNav(current) {
  const items = MENUS.filter(m => session.can(m.role));
  const tabs = items.length > 1 ? `<nav class="staff-nav">${items.map(m =>
    `<button class="${m.route === current ? 'on' : ''}" data-go="${esc(m.route)}">${icon(m.icon)}${esc(m.label)}</button>`).join('')}</nav>` : '';
  return `${tabs}`;
}

export const staffLogout = () => `<button class="btn btn-ghost" data-action="logout">${icon('logout')} ออกจากระบบ</button>`;
