// In hồ sơ một người (hoặc dâu / rể) ra khổ A4 — viền hồi văn, đầu trang băng tên, mã QR dẫn về hồ sơ trực tuyến.
// Nhiều trang: khung viền và chân trang lặp lại ở mọi trang; nội dung tự sang trang.
import { state, can } from './store.js';
import * as F from './family.js';
import { esc, $ } from './util.js';
import { canChiYear } from './lunar.js';
import { fretURI } from './decor.js';
import { qrSvg } from './admin.js';

const yearOf = (x) => (x?.date ? +String(x.date).slice(0, 4) : +x?.ly || 0);
function lifeLine(by, alive, d) {
  const dy = yearOf(d);
  if (alive !== false) return { years: by ? `Sinh năm ${by}` : '', note: '' };
  const years = `${by || '?'} – ${dy || '?'}`;
  const age = by && dy ? dy - by + 1 : 0; // tuổi ta
  return { years, note: age > 0 ? `${age >= 60 ? 'Hưởng thọ' : 'Hưởng dương'} ${age} tuổi` : '' };
}
function descCounts(id) {
  const lv = [0, 0, 0];
  const walk = (pid, depth) => F.kids(pid).forEach((c) => { if (depth < 3) lv[depth]++; walk(c.id, depth + 1); });
  walk(id, 0);
  let total = 0; const all = (pid) => F.kids(pid).forEach((c) => { total++; all(c.id); }); all(id);
  return { con: lv[0], chau: lv[1], chat: lv[2], total };
}
function ancestors(p) {
  const out = []; let cur = F.parentOf(p), guard = 0;
  while (cur && guard++ < 40) { out.unshift(cur); cur = F.parentOf(cur); }
  return out;
}
// Năm sinh – năm mất ghi gọn bên phải danh sách gia đình
const yrs = (o) => {
  const by = o.birthYear, dy = yearOf(o.death);
  if (o.alive !== false) return by ? 'sinh ' + by : '';
  if (by && dy) return `${by} – ${dy}`;
  if (dy) return 'mất ' + dy;
  return by ? `sinh ${by} · đã mất` : 'đã mất';
};
const row = (k, v) => (v ? `<tr><td>${k}</td><td>${v}</td></tr>` : '');
const kin = (label, name, right = '') => `<div><em>${label} <b>${esc(name)}</b></em><span>${esc(right)}</span></div>`;
const timeline = (arr) => (arr?.length ? `<div class="hs-box"><h2>Quá trình công tác</h2><div class="hs-tl">${arr.map((c) => `<div>${F.careerSpan(c) ? `<b>${esc(F.careerSpan(c))}</b><br>` : ''}${esc(c.text)}</div>`).join('')}</div></div>` : '');
const box = (title, html, cls = '') => (html ? `<div class="hs-box ${cls}"><h2>${title}</h2>${html}</div>` : '');

function personData(p) {
  const par = F.parentOf(p);
  const mother = par?.spouses?.[p.otherParentIdx || 0];
  const pv = state.priv[p.id] || {};
  const grave = state.graves.find((g) => (g.personIds || []).includes(p.id));
  const gen = F.genOf(p.id), isFounder = F.founderId() === p.id;
  const badges = [isFounder ? ['Thủy tổ', 'red'] : null, [F.genLabel(gen, true)], F.branchOf(p.id) ? [F.branchOf(p.id)] : null,
    p.order ? ['Con thứ ' + F.thuName(p.order)] : null, p.adopted ? ['Dưỡng tử'] : null].filter(Boolean);
  const life = lifeLine(+p.birthYear || 0, p.alive, p.death);
  const gio = p.alive === false && p.death?.ld ? F.lunarText(p.death) : '';
  const priv = can.member() && p.alive !== false;
  const info = [
    row('Tên thường gọi', esc(p.commonName)),
    row('Tên tự · thụy hiệu', esc([p.tenTu, p.thuyHieu].filter(Boolean).join(' · '))),
    row('Năm sinh', esc(F.birthText(p))),
    can.member() ? row('Ngày sinh', esc(pv.birthDate)) : '',
    row('Ngày mất', p.alive === false ? esc(F.deathText(p)) : ''),
    row('Ngày giỗ', gio ? `<b>${esc(gio)}</b> âm lịch` : ''),
    row('Chức danh', esc(p.title)), row('Nghề nghiệp', esc(p.job)), row('Học vấn', esc(p.education)),
    row('Xuất giá', esc(p.marriedTo)),
    row('An táng', esc(p.deathNote)),
    row('Mộ phần', grave ? esc([grave.title, grave.area].filter(Boolean).join(' · ')) : ''),
    priv ? row('Điện thoại', esc(pv.phone)) + row('Địa chỉ', esc(pv.address)) + row('Email', esc(pv.email)) : '',
  ].join('');
  const fam = [
    par ? kin('Thân phụ:', F.displayName(par), F.genLabel(F.genOf(par.id))) : '',
    mother ? kin('Thân mẫu:', mother.name, yrs(mother)) : '',
    ...(p.spouses || []).map((s) => kin((s.role || 'Phối ngẫu') + ':', s.name, yrs(s))),
    ...F.kids(p.id).map((c) => kin(c.gender === 'nu' ? 'Con gái:' : 'Con trai:', c.name, yrs(c))),
  ].join('');
  const anc = ancestors(p), dc = descCounts(p.id);
  const lineage = (anc.length || dc.total) ? `<div class="hs-lineage">${anc.length ? anc.map((a) => esc(a.name)).join(' → ') + ' → ' : ''}<b>${esc(p.name)}</b>${dc.total ? `<br>Con cháu: ${[dc.con && dc.con + ' con', dc.chau && dc.chau + ' cháu', dc.chat && dc.chat + ' chắt'].filter(Boolean).join(' · ')}${dc.total > dc.con + dc.chau + dc.chat ? ` · tổng ${dc.total} người` : ''}` : ''}</div>` : '';
  return {
    name: F.displayName(p), photo: p.photo, initial: p.name.split(' ').pop().charAt(0), badges, life, gio,
    sub: [p.title, p.job].filter(Boolean).join(' · '), info, fam, career: p.career, honors: p.honors, lineage, bio: p.bio,
    url: location.href.split('#')[0] + '#/nguoi/' + p.id, file: p.name,
  };
}
function spouseData(p, key) {
  const f = F.findSpouse(p, key); if (!f) return null;
  const { s, i } = f, husband = s.role === 'Chồng', rel = husband ? 'Rể' : 'Dâu';
  const pv = (state.priv[p.id]?.spouses || {})[s.sid] || {};
  const kids = F.kids(p.id).filter((c) => (p.spouses.length > 1 ? (c.otherParentIdx || 0) === i : true));
  const life = lifeLine(+s.birthYear || 0, s.alive, s.death);
  const gio = s.alive === false && s.death?.ld ? F.lunarText(s.death) : '';
  const info = [
    row('Tên thường gọi', esc(s.commonName)),
    row('Năm sinh', s.birthYear ? esc(`Năm ${canChiYear(+s.birthYear)} (${s.birthYear})`) : ''),
    row('Quê · họ gốc', esc(s.origin)),
    row('Ngày mất', s.alive === false && (s.death?.date || s.death?.ly) ? esc(F.deathText(s)) : ''),
    row('Ngày giỗ', gio ? `<b>${esc(gio)}</b> âm lịch` : ''),
    row('Chức danh', esc(s.title)), row('Nghề nghiệp', esc(s.job)), row('Học vấn', esc(s.education)),
    row('An táng', esc(s.deathNote)),
    can.member() && s.alive !== false ? row('Điện thoại', esc(pv.phone)) + row('Địa chỉ', esc(pv.address)) : '',
  ].join('');
  const fam = [s.parents ? kin('Cha mẹ ruột:', s.parents) : '', kin(husband ? 'Vợ:' : 'Chồng:', F.displayName(p), yrs(p)),
    ...kids.map((c) => kin(c.gender === 'nu' ? 'Con gái:' : 'Con trai:', c.name, yrs(c)))].join('');
  return {
    name: (s.alive === false ? (husband ? 'Ông ' : 'Bà ') : '') + s.name, photo: s.photo, initial: (s.name || '?').split(' ').pop().charAt(0),
    badges: [[rel, 'red'], [`${s.role || ''} của ${F.displayName(p)}`], [F.genLabel(F.genOf(p.id), true)]], life, gio,
    sub: [s.title, s.job].filter(Boolean).join(' · '), info, fam, career: s.career, honors: s.honors, lineage: '', bio: s.bio,
    url: location.href.split('#')[0] + F.spouseUrl(p, s, i), file: s.name,
  };
}

export async function renderHoSo(el, q, pid, key) {
  const p = F.person(pid);
  const d = p && (key ? spouseData(p, key) : personData(p));
  if (!d) { el.innerHTML = '<div class="empty">Không tìm thấy người này. <a href="#/thanh-vien">Xem danh sách</a></div>'; return; }
  const s = state.settings;
  const lifeNote = [d.life.note, d.gio ? 'Giỗ ngày ' + d.gio + ' âm lịch' : ''].filter(Boolean).join(' · ');
  el.innerHTML = `
  <div class="row no-print" style="margin-bottom:14px;gap:8px;flex-wrap:wrap">
    <a class="btn sm ghost" href="javascript:history.back()">← Quay lại</a>
    <button class="btn primary" id="hs-print">In / Lưu PDF (A4)</button>
    <span class="small muted">Trong hộp thoại in: chọn “Lưu dưới dạng PDF”, bật “Hình nền”.</span>
  </div>
  <div class="hs-wrap"><div class="hs-paper" id="hs-paper">
    <div class="hs-frame" style="background-image:${fretURI()}"><div class="hs-frame-in"></div>
      <img class="hs-orn" src="assets/img/may.webp" alt="" style="left:10mm;top:34mm;width:40mm">
      <img class="hs-orn" src="assets/img/may.webp" alt="" style="right:10mm;top:128mm;width:34mm;transform:scaleX(-1)">
      <img class="hs-orn sen" src="assets/img/sen.webp" alt="" style="left:8mm;bottom:30mm;width:28mm">
      <img class="hs-orn sen" src="assets/img/sen.webp" alt="" style="right:8mm;bottom:30mm;width:28mm;transform:scaleX(-1)">
    </div>
    <div class="hs-foot">
      <div class="hs-qr" id="hs-qr"></div>
      <div class="hs-fmid"><i>${esc(s.tagline || 'Uống nước nhớ nguồn')}</i>Trích từ Gia phả ${esc(s.familyName || '')}${s.printSub ? ' – ' + esc(s.printSub) : ''}${s.placeOld || s.place ? ' · ' + esc(s.placeOld || s.place) : ''}<br>Phần mềm do Cty TNHH Kỹ thuật - Khoa học Minh Anh thực hiện</div>
      <div class="hs-fr">Quét mã để xem<br>hồ sơ trực tuyến</div>
    </div>
    <table class="hs-flow"><thead><tr><td><div class="hs-sp-top"></div></td></tr></thead>
      <tfoot><tr><td><div class="hs-sp-bot"></div></td></tr></tfoot>
      <tbody><tr><td class="hs-body">
        <div class="hs-head"><div class="hs-ban"><b>Gia Phả ${esc(s.familyName || '')}</b></div>${s.printSub ? `<div class="hs-chi">${esc(s.printSub)}</div>` : ''}<div class="hs-doc">HỒ SƠ THÀNH VIÊN</div></div>
        <div class="hs-hero">
          <div class="hs-photo">${d.photo ? `<img src="${esc(d.photo)}" alt="">` : `<span>${esc(d.initial)}</span>`}</div>
          <div class="hs-who"><h1>${esc(d.name)}</h1>
            <div class="hs-badges">${d.badges.map(([t, c]) => `<span class="hs-bd ${c || ''}">${esc(t)}</span>`).join('')}</div>
            ${d.sub ? `<div class="hs-subt">${esc(d.sub)}</div>` : ''}
            ${d.life.years ? `<div class="hs-life">${esc(d.life.years)}${lifeNote ? `<small>${esc(lifeNote)}</small>` : ''}</div>` : ''}
          </div>
        </div>
        <div class="hs-cols">
${(() => {
          const infoB = box('Thông tin', d.info ? `<table class="hs-kv">${d.info}</table>` : ''), famB = box('Gia đình', d.fam ? `<div class="hs-kin">${d.fam}</div>` : '');
          const right = timeline(d.career) + box('Công trạng · khen thưởng', d.honors ? `<div class="hs-honor">${esc(d.honors)}</div>` : '') + box('Dòng dõi', d.lineage);
          // Không có cột phải (thường gặp ở dâu rể): đưa Gia đình sang phải cho cân
          return right ? `<div>${infoB}${famB}</div><div>${right}</div>` : `<div>${infoB}</div><div>${famB}</div>`;
        })()}
        </div>
        ${box('Tiểu sử', d.bio ? `<div class="hs-bio">${esc(d.bio)}</div>` : '', 'hs-biobox')}
      </td></tr></tbody></table>
  </div></div>`;
  // Khổ A4 dọc cho cả khi bấm Ctrl+P
  let ps0 = document.getElementById('page-size'); if (!ps0) { ps0 = document.createElement('style'); ps0.id = 'page-size'; document.head.appendChild(ps0); }
  ps0.textContent = '@page{size:210mm 297mm;margin:0}';
  qrSvg(d.url).then((svg) => { const b = $('#hs-qr'); if (b) b.innerHTML = svg; }).catch(() => {});
  $('#hs-print').onclick = () => {
    let ps = document.getElementById('page-size'); if (!ps) { ps = document.createElement('style'); ps.id = 'page-size'; document.head.appendChild(ps); }
    ps.textContent = '@page{size:210mm 297mm;margin:0}';
    const t = document.title; document.title = 'Ho so - ' + d.file; // tên file PDF gợi ý
    window.print();
    setTimeout(() => { document.title = t; }, 1000);
  };
}
