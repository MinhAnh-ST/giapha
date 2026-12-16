// Tính toán phả hệ: đời, phái, con cái, xưng hô
import { state } from './store.js';
import { canChiYear, lunarMonthName, solarToLunar } from './lunar.js';

export const THU = { 1: 'Cả', 2: 'Hai', 3: 'Ba', 4: 'Tư', 5: 'Năm', 6: 'Sáu', 7: 'Bảy', 8: 'Tám', 9: 'Chín', 10: 'Mười', 11: 'Mười Một', 12: 'Mười Hai', 13: 'Mười Ba', 14: 'Mười Bốn' };
export const thuName = (n) => THU[n] || (n ? String(n) : '');
export const GRAVE_TYPES = { xay: 'Mộ xây', dat: 'Mộ đất', caitang: 'Đã cải táng', gio: 'Mộ gió (mất ngoài biển)', hop: 'Mộ hợp táng' };
export const SPOUSE_ROLES = ['Chánh thất', 'Kế thất', 'Thứ thất', 'Chồng'];

let cache = null;
export function invalidate() { cache = null; }

/** Dựng chỉ mục: children, gen, branch */
export function idx() {
  if (cache && cache.size === state.people.size && cache.ver === state.people) return cache;
  const children = new Map();
  for (const p of state.people.values()) {
    const k = p.parentId && state.people.has(p.parentId) ? p.parentId : null;
    if (!children.has(k)) children.set(k, []);
    children.get(k).push(p);
  }
  for (const arr of children.values()) arr.sort((a, b) => (a.order || 99) - (b.order || 99) || (a.birthYear || 0) - (b.birthYear || 0));
  const gen = new Map(), branch = new Map();
  const walk = (p, g, br) => {
    gen.set(p.id, g);
    const b = p.branch || br || '';
    branch.set(p.id, b);
    for (const c of children.get(p.id) || []) walk(c, g + 1, b);
  };
  for (const r of children.get(null) || []) walk(r, r.rootGen === null || r.rootGen === undefined || r.rootGen === '' || isNaN(+r.rootGen) ? 1 : +r.rootGen, r.branch);
  cache = { children, gen, branch, size: state.people.size, ver: state.people, roots: children.get(null) || [] };
  return cache;
}
export const kids = (id) => idx().children.get(id) || [];
export const genOf = (id) => idx().gen.get(id) ?? 1;
export const branchOf = (id) => idx().branch.get(id) || '';
export const person = (id) => state.people.get(id);
export const parentOf = (p) => (p?.parentId ? state.people.get(p.parentId) : null);
/** Thủy tổ: người có tên khớp ô “Thủy tổ” trong Cài đặt (tính một lần mỗi lần dữ liệu đổi) */
export function founderId() {
  const c = idx();
  if (c.founder !== undefined) return c.founder;
  const f = fold(state.settings.founder || '');
  const hit = f ? [...state.people.values()].filter((p) => f.endsWith(fold(p.name)) && genOf(p.id) === 1) : [];
  c.founder = hit.length === 1 ? hit[0].id : null;
  return c.founder;
}
export const maxGen = () => Math.max(1, ...idx().gen.values());
export const minGen = () => Math.min(1, ...idx().gen.values());
/** Nhãn đời. Đời ≤ 0 là tiền nhân phía trên Thủy tổ (VD: họ ngoại có đất hương hỏa) */
export const genLabel = (g, long = false) => (g >= 1 ? (long ? 'Đời thứ ' : 'Đời ') + g : (long ? 'Tiền nhân — trên Thủy tổ ' : 'Trên ') + (1 - g) + ' đời');
export const genRange = () => { const a = []; for (let g = minGen(); g <= maxGen(); g++) a.push(g); return a; };

/** Có hiện con của người này trong phả không (con gái xuất giá: tùy cài đặt) */
export const showsDescendants = (p) => p.gender === 'nam' || state.settings.showDaughtersChildren;

export const honor = (p) => (!p.alive ? (p.gender === 'nam' ? 'Ngài ' : 'Bà ') : '');
export const displayName = (p) => (p ? honor(p) + p.name : '');

export function lunarText(dm) {
  if (!dm || !dm.ld || !dm.lm) return '';
  return `${dm.ld} tháng ${lunarMonthName(dm.lm)}`;
}
export function birthText(p) {
  if (p.birthLunar && p.birthYear) return `Năm ${p.birthLunar} (${p.birthYear})`;
  if (p.birthYear) return `Năm ${canChiYear(+p.birthYear)} (${p.birthYear})`;
  return p.birthLunar ? 'Năm ' + p.birthLunar : '';
}
/** Ngày mất dương lịch (yyyy-mm-dd hoặc dd/mm/yyyy) → ngày giỗ âm lịch tự tính */
export function parseSolar(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return { y: +m[3], m: +m[2], d: +m[1] };
  return null;
}
export function deathFromDate(s, base = {}) {
  const d = parseSolar(s);
  if (!d || d.m < 1 || d.m > 12 || d.d < 1 || d.d > 31) return null;
  const l = solarToLunar(d.d, d.m, d.y);
  const iso = `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  return { ...base, date: iso, ld: l.d, lm: l.m, lunarYear: l.y, leap: l.leap || 0, ly: d.y };
}
export const fmtISO = (iso) => { const d = parseSolar(iso); return d ? `${String(d.d).padStart(2, '0')}/${String(d.m).padStart(2, '0')}/${d.y}` : ''; };
/** Câu mô tả ngày giỗ tính từ ngày mất, để hiện ngay dưới ô nhập */
export function gioHint(s) {
  const x = deathFromDate(s);
  if (!x) return '';
  return `Âm lịch: ngày ${x.ld} tháng ${lunarMonthName(x.lm)}${x.leap ? ' (nhuận)' : ''} năm ${canChiYear(x.lunarYear)} → giỗ hằng năm ngày ${x.ld} tháng ${lunarMonthName(x.lm)} âm lịch`;
}
export function deathText(p) {
  if (p.alive !== false) return '';
  const d = p.death || {};
  if (d.date) {
    return `${fmtISO(d.date)} (dương lịch), tức ngày ${d.ld} tháng ${lunarMonthName(d.lm)}${d.leap ? ' nhuận' : ''}${d.lunarYear ? ' năm ' + canChiYear(+d.lunarYear) : ''}`;
  }
  let s = d.ld && d.lm ? `${d.ld} tháng ${lunarMonthName(d.lm)}` : '';
  if (d.ly) s += ` năm ${canChiYear(+d.ly)} (${d.ly})`;
  return s || 'Đã mất';
}
/** Mã ổn định cho từng vợ/chồng (để mở hồ sơ riêng) */
export const spouseKey = (s, i) => s?.sid || 'i' + i;
export function findSpouse(p, key) {
  const i = (p?.spouses || []).findIndex((s, j) => spouseKey(s, j) === key);
  return i < 0 ? null : { s: p.spouses[i], i };
}
export const spouseUrl = (p, s, i) => `#/phoi-ngau/${p.id}/${spouseKey(s, i)}`;

/** Các ngày giỗ: người trong họ + phối ngẫu đã mất */
export function allMemorials() {
  const out = [];
  // Vợ/chồng đã có hồ sơ riêng trong phả (VD bà Trư bên họ Trần) thì không tính giỗ hai lần
  const deadKey = new Set([...state.people.values()].filter((p) => !p.alive && p.death?.ld).map((p) => fold(p.name) + '|' + p.death.ld + '|' + p.death.lm));
  for (const p of state.people.values()) {
    if (!p.alive && p.death?.ld && p.death?.lm) out.push({ ld: +p.death.ld, lm: +p.death.lm, title: displayName(p), sub: `${genLabel(genOf(p.id))}${branchOf(p.id) ? ' · ' + branchOf(p.id) : ''}`, personId: p.id });
    (p.spouses || []).forEach((s) => {
      if (s.alive === false && s.death?.ld && s.death?.lm && !deadKey.has(fold(s.name) + '|' + s.death.ld + '|' + s.death.lm)) out.push({ ld: +s.death.ld, lm: +s.death.lm, title: (s.role === 'Chồng' ? 'Ông ' : 'Bà ') + s.name, sub: `${s.role || 'Phối ngẫu'} của ${p.name}`, personId: p.id, href: spouseUrl(p, s, (p.spouses || []).indexOf(s)) });
    });
  }
  return out;
}

/** Tìm kiếm không dấu */
export const fold = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export function search(q, limit = 30) {
  const f = fold(q).trim();
  if (!f) return [];
  const out = [];
  for (const p of state.people.values()) {
    const hay = fold([p.name, p.commonName, p.thuyHieu, p.job, p.title, ...(p.spouses || []).map((s) => s.name)].join(' '));
    if (hay.includes(f)) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

/** Đường lên tổ (chính người đó trước) */
function lineage(id) { const a = []; let p = person(id); while (p) { a.push(p); p = parentOf(p); } return a; }

/** Xưng hô theo vai vế (cách gọi miền Trung). Trả về {aCallsB, bCallsA, path, note} */
export function relation(aId, bId) {
  if (aId === bId) return { aCallsB: 'Chính mình', bCallsA: '', path: [] };
  const A = lineage(aId), B = lineage(bId);
  const bIds = new Map(B.map((p, i) => [p.id, i]));
  let ia = A.findIndex((p) => bIds.has(p.id));
  if (ia < 0) return { aCallsB: 'Không tìm được tổ chung', bCallsA: '', path: [] };
  const ib = bIds.get(A[ia].id);
  const lca = A[ia];
  const a = person(aId), b = person(bId);
  const d = genOf(aId) - genOf(bId); // d>0: B ở đời trên
  const path = [...A.slice(0, ia + 1), ...B.slice(0, ib).reverse()];
  const male = b.gender === 'nam';
  // Ngành trên/dưới: so thứ của hai nhánh ngay dưới tổ chung
  const ca = A[ia - 1], cb = B[ib - 1];
  const senior = ca && cb ? ((cb.order || 99) < (ca.order || 99) || ((cb.order || 99) === (ca.order || 99) && (cb.birthYear || 0) < (ca.birthYear || 0))) : false;
  const ho = ia > 1 || ib > 1 ? ' (họ)' : '';

  const up = ['', 'Cha', 'Ông nội', 'Ông cố', 'Ông sơ'];
  const upF = ['', 'Mẹ', 'Bà nội', 'Bà cố', 'Bà sơ'];
  const down = ['', 'Con', 'Cháu nội', 'Chắt', 'Chít'];
  let aCallsB, bCallsA;
  if (ia === 0) { // A là tổ tiên của B
    aCallsB = down[ib] || `Hậu duệ đời thứ ${ib}`;
    bCallsA = (a.gender === 'nam' ? up : upF)[ib] || `Tổ bậc trên ${ib} đời`;
  } else if (ib === 0) { // B là tổ tiên của A
    aCallsB = (male ? up : upF)[ia] || `Tổ bậc trên ${ia} đời`;
    bCallsA = down[ia] || `Hậu duệ đời thứ ${ia}`;
  } else if (d === 0) {
    aCallsB = (senior ? (male ? 'Anh' : 'Chị') : 'Em') + ho;
    bCallsA = (senior ? 'Em' : (a.gender === 'nam' ? 'Anh' : 'Chị')) + ho;
  } else if (d === 1) {
    aCallsB = (male ? (senior ? 'Bác' : 'Chú') : 'Cô') + ho;
    bCallsA = 'Cháu' + ho;
  } else if (d === -1) {
    aCallsB = 'Cháu' + ho;
    bCallsA = (a.gender === 'nam' ? (senior ? 'Chú' : 'Bác') : 'Cô') + ho;
    if (a.gender === 'nam') bCallsA = (senior ? 'Chú' : 'Bác') + ho;
  } else if (d === 2) {
    aCallsB = male ? `Ông ${thuName(b.order) || ''}`.trim() + (senior ? ' (ông bác)' : ' (ông chú)') : `Bà ${thuName(b.order) || ''}`.trim() + ' (bà cô)';
    bCallsA = 'Cháu';
  } else if (d === -2) {
    aCallsB = 'Cháu'; bCallsA = a.gender === 'nam' ? `Ông ${thuName(a.order) || ''}`.trim() : `Bà ${thuName(a.order) || ''}`.trim();
  } else if (d > 2) {
    aCallsB = (male ? 'Ông' : 'Bà') + ` (bậc trên ${d} đời)`; bCallsA = 'Cháu';
  } else {
    aCallsB = 'Cháu'; bCallsA = (a.gender === 'nam' ? 'Ông' : 'Bà') + ` (bậc trên ${-d} đời)`;
  }
  return { aCallsB, bCallsA, path, lca, senior };
}

/** Quá trình công tác: mỗi dòng (hoặc ngăn bằng ;) dạng "1975-1980: Đơn vị, chức vụ" */
export function parseCareer(text) {
  return String(text || '').split(/\n|;/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^(\d{4}|\?)?\s*(?:[-–—]|đến)\s*(\d{4}|nay|hiện nay|\?)?\s*[:.]\s*(.+)$/i) || x.match(/^(\d{4})\s*[:.]\s*(.+)$/);
    if (!m) return { from: '', to: '', text: x };
    return m.length === 4 ? { from: m[1] || '', to: m[2] || '', text: m[3].trim() } : { from: m[1], to: '', text: m[2].trim() };
  });
}
const span = (c, sep) => (c.from && c.to ? `${c.from}${sep}${c.to}` : c.from || (c.to ? `?${sep}${c.to}` : ''));
export const careerText = (arr) => (arr || []).filter((c) => c.text).map((c) => (span(c, '-') ? span(c, '-') + ': ' : '') + c.text).join('; ');
export const careerSpan = (c) => span(c, ' – ');
