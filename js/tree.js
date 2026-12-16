// Phả đồ: bố cục cây từ trên xuống, kéo – phóng to – thu gọn nhánh
import { state, can, deletePerson, log } from './store.js';
import * as F from './family.js';
import { esc, $, $$, icon, toast, confirmBox } from './util.js';
import { editPerson, editSpouse } from './admin.js';
import * as D from './decor.js';

export const DIM = { cw: 150, sw: 128, gap: 6, h: 68, gx: 22, gy: 74 };

/** Tính bố cục. opts: {roots, collapsed:Set, spouses, genFrom, genTo, dim, horizontal}
 *  Dọc: đời xếp từ trên xuống. Ngang: đời xếp từ trái sang phải, vợ/chồng xếp dưới. */
export function computeLayout(opts) {
  const d = { ...DIM, ...(opts.dim || {}) };
  const H = !!opts.horizontal;
  const collapsed = opts.collapsed || new Set();
  const genTo = opts.genTo || 999, genFrom = opts.genFrom ?? -999;
  const nSp = (p) => (opts.spouses ? p.spouses?.length || 0 : 0);
  // bề rộng theo trục "anh em" và độ dày theo trục "đời"
  const breadth = (p) => (H ? d.h : d.cw + nSp(p) * (d.sw + d.gap));
  const maxSp = opts.spouses ? Math.max(0, ...[...state.people.values()].map((p) => p.spouses?.length || 0)) : 0;
  const thick = H ? d.cw + maxSp * (d.sw + d.gap) : d.h;
  const gb = H ? d.gap * 2 + 4 : d.gx; // khe giữa anh em
  const step = thick + (H ? d.gyH || 46 : d.gy);
  const visKids = (p) => (F.showsDescendants(p) && !collapsed.has(p.id) && F.genOf(p.id) < genTo ? F.kids(p.id) : []);
  const W = new Map();
  const measure = (p) => {
    const ks = visKids(p);
    const sum = ks.reduce((a, k) => a + measure(k), 0) + Math.max(0, ks.length - 1) * gb;
    const w = Math.max(breadth(p), sum);
    W.set(p.id, w); return w;
  };
  let roots = opts.roots;
  if (genFrom > F.minGen()) {
    const out = [];
    const down = (p) => { if (F.genOf(p.id) >= genFrom) out.push(p); else if (F.showsDescendants(p)) F.kids(p.id).forEach(down); };
    roots.forEach(down); roots = out;
  }
  if (!roots.length) return { units: [], links: [], width: 0, height: 0, gens: [], d, H };
  const g0 = Math.min(...roots.map((r) => F.genOf(r.id)));
  const units = [], links = [];
  const head = H ? d.h : d.cw; // kích thước thẻ chính theo trục anh em
  const place = (p, b) => {
    const w = W.get(p.id), bw = breadth(p), ks = visKids(p);
    const dep = (F.genOf(p.id) - g0) * step;
    let cb = b + (w - (ks.reduce((a, k) => a + W.get(k.id), 0) + Math.max(0, ks.length - 1) * gb)) / 2;
    const centers = ks.map((k) => { const c = place(k, cb); cb += W.get(k.id) + gb; return c; });
    let pc = centers.length ? (centers[0] + centers.at(-1)) / 2 : b + w / 2 - (bw - head) / 2;
    let ub = Math.max(b, Math.min(pc - head / 2, b + w - bw));
    pc = ub + head / 2;
    const nk = F.showsDescendants(p) && F.genOf(p.id) < genTo ? F.kids(p.id).length : 0;
    units.push({ p, x: H ? dep : ub, y: H ? ub : dep, pc, hasKids: nk > 0, collapsed: collapsed.has(p.id) && nk > 0 });
    if (centers.length) {
      const a1 = (H ? dep + d.cw + nSp(p) * (d.sw + d.gap) : dep + thick) + (opts.toggles ? 12 : 0), am = dep + thick + (step - thick) / 2, a2 = dep + step;
      const lo = Math.min(centers[0], pc), hi = Math.max(centers.at(-1), pc);
      let path = H ? `M${a1},${pc}H${am}M${am},${lo}V${hi}` : `M${pc},${a1}V${am}M${lo},${am}H${hi}`;
      centers.forEach((c) => (path += H ? `M${am},${c}H${a2}` : `M${c},${am}V${a2}`));
      links.push({ d: path, ngoai: p.gender === 'nu' });
    }
    return pc;
  };
  let b = 0;
  roots.forEach((r) => { measure(r); place(r, b); b += W.get(r.id) + gb * 3; });
  // Vợ chồng cùng có tên trong phả ở hai nhánh khác nhau (VD con rể ở rễ): nối bằng nét đứt
  const byName = new Map(units.map((u) => [F.fold(u.p.name), u]));
  const done = new Set();
  units.forEach((u) => (u.p.spouses || []).forEach((s) => {
    const v = byName.get(F.fold(s.name));
    if (!v || v === u || done.has(v.p.id + u.p.id)) return;
    if (!(v.p.spouses || []).some((x) => F.fold(x.name) === F.fold(u.p.name))) return;
    done.add(u.p.id + v.p.id);
    if (H) { const xm = Math.min(u.x, v.x) - 10; links.push({ d: `M${u.x},${u.pc}H${xm}V${v.pc}H${v.x}`, phuthe: true }); }
    else { const ym = Math.max(u.y, v.y) + d.h + 14; links.push({ d: `M${u.pc},${u.y + d.h}V${ym}H${v.pc}V${v.y + d.h}`, phuthe: true }); }
  }));
  const span = Math.max(0, b - gb * 3);
  const maxDep = Math.max(...units.map((u) => (H ? u.x : u.y))) + thick;
  const gens = [...new Set(units.map((u) => F.genOf(u.p.id)))].sort((a, c) => a - c).map((g) => ({ g, y: (g - g0) * step }));
  return { units, links, width: H ? maxDep : span, height: H ? span : maxDep, gens, d, H };
}

export function cardHTML(p, opts = {}) {
  const meta = opts.meta ?? (p.alive ? (p.birthYear ? 'Sinh ' + p.birthYear : `${F.genLabel(F.genOf(p.id))}`) : (p.death?.ld ? 'Kỵ ' + p.death.ld + '/' + p.death.lm + ' âm' : 'Đã mất'));
  // Thẻ đỏ cho Thủy tổ: tên khớp ô “Thủy tổ” trong Cài đặt; không khớp thì lấy người đời 1 không có cha mẹ
  const fid = F.founderId();
  const root = fid ? p.id === fid : !F.parentOf(p) && F.genOf(p.id) === 1;
  return `<div class="pc ${p.gender === 'nu' ? 'nu' : ''} ${root ? 'root' : ''} ${opts.compact ? 'compact' : ''} ${opts.line ? 'line' : ''}" data-id="${p.id}" style="width:${opts.cw || DIM.cw}px;height:${opts.h || DIM.h}px" title="${esc(F.displayName(p))}">
    ${opts.noAv || opts.compact ? '' : `<div class="av">${p.photo && opts.photos !== false ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : esc(p.name.split(' ').pop().charAt(0))}</div>`}
    <div style="min-width:0"><div class="nm">${esc(p.name)}</div><div class="meta">${esc(meta)}</div></div>
    ${!p.alive && !root ? '<span class="dead" title="Đã mất"></span>' : ''}</div>`;
}
const spouseHTML = (s, sw, h, compact, line, pid, i) => `<div class="pc sp ${compact ? 'compact' : ''} ${line ? 'line' : ''}" data-sp="${pid}|${F.spouseKey(s, i)}" style="width:${sw}px;height:${h}px" title="${esc(s.role)}: ${esc(s.name)}">${compact ? '' : `<div class="av">${esc((s.name || '?').split(' ').pop().charAt(0))}</div>`}<div style="min-width:0"><div class="nm">${esc(s.name)}</div><div class="meta">${esc(s.role || '')}</div></div></div>`;

export function stageHTML(L, opts = {}) {
  const { d } = L;
  return `<svg class="links" width="${L.width}" height="${L.height}">${L.links.map((l) => `<path d="${l.d}" class="${l.ngoai ? 'ngoai' : ''}${l.phuthe ? ' phuthe' : ''}"/>`).join('')}</svg>` +
    L.units.map((u) => `<div class="unit" style="left:${u.x}px;top:${u.y}px">${cardHTML(u.p, { cw: d.cw, h: d.h, ...opts })}${opts.spouses ? (u.p.spouses || []).map((s, si) => spouseHTML(s, d.sw, d.h, opts.compact, opts.line, u.p.id, si)).join('') : ''}</div>` +
      (opts.toggles && u.hasKids ? `<button class="toggle" data-tg="${u.p.id}" style="${L.H ? `left:${u.x + d.cw + (opts.spouses ? (u.p.spouses?.length || 0) * (d.sw + d.gap) : 0) - 4}px;top:${u.pc - 11}px` : `left:${u.pc - 13}px;top:${u.y + d.h - 2}px`}" aria-label="${u.collapsed ? 'Mở nhánh' : 'Thu gọn nhánh'}">${u.collapsed ? '+' + countDesc(u.p.id) : '−'}</button>` : '')).join('');
}
function countDesc(id) { let n = 0; const w = (i) => F.kids(i).forEach((k) => { n++; w(k); }); w(id); return n; }

// ---------------- Trang phả đồ ----------------
const T = { collapsed: null, branch: '', spouses: true, horiz: false, tx: 40, ty: 40, s: 0.9, sel: null, fitted: false };

function branchRoots(br) {
  const all = [...state.people.values()];
  if (!br) return F.idx().roots;
  return all.filter((p) => F.branchOf(p.id) === br && F.branchOf(p.parentId) !== br);
}

export function renderTree(el, q = {}) {
  if (!T.collapsed) {
    T.collapsed = new Set();
    // Phả lớn: mặc định thu gọn từ đời 6 trở đi
    if (state.people.size > 250) for (const p of state.people.values()) if (F.genOf(p.id) >= 6 && F.kids(p.id).length) T.collapsed.add(p.id);
  }
  if (q.focus && F.person(q.focus)) {
    let p = F.parentOf(F.person(q.focus));
    while (p) { T.collapsed.delete(p.id); p = F.parentOf(p); }
    T.sel = q.focus; T.branch = ''; T.fitted = false; T.focusPending = q.focus;
  }
  const branches = [...new Set([...state.people.values()].map((p) => F.branchOf(p.id)).filter(Boolean))];
  el.innerHTML = `
  <div class="page-h" style="margin-bottom:12px"><h1>Phả đồ</h1><div class="orn"><i></i><b></b><i></i></div>
    <p class="small hide-m">Bấm vào một người để xem${can.edit() ? ', sửa, thêm con' : ''}. Kéo để di chuyển, cuộn chuột hoặc chụm hai ngón để phóng to / thu nhỏ.</p></div>
  <div class="tree-tools">
    <button class="chip ${!T.branch ? 'on' : ''}" data-br="">Toàn tộc · ${state.people.size} người</button>
    ${branches.map((b) => `<button class="chip ${T.branch === b ? 'on' : ''}" data-br="${esc(b)}">${esc(b)}</button>`).join('')}
    <span class="sep"></span>
    <button class="btn sm" data-a="fit">${icon('fit', 16)}Vừa khung</button>
    <button class="btn sm" data-a="open">${icon('expand', 16)}Mở hết</button>
    <button class="btn sm" data-a="close">${icon('collapse', 16)}Thu gọn</button>
    <span class="row" style="gap:4px" role="group" aria-label="Hướng cây"><button class="chip ${!T.horiz ? 'on' : ''}" data-or="v">Dọc</button><button class="chip ${T.horiz ? 'on' : ''}" data-or="h">Ngang</button></span>
    <label class="chk small" style="align-items:center"><input type="checkbox" id="t-sp" ${T.spouses ? 'checked' : ''}>Hiện vợ/chồng</label>
    <span class="sep"></span>
    <a class="btn sm" href="#/in-pha-do">${icon('print', 16)}In / xuất ảnh</a>
    ${can.edit() ? `<button class="btn sm primary" data-a="add">${icon('plus', 16)}Thêm người</button>` : ''}
  </div>
  <div class="frame deco" style="background-image:${D.fretURI()}"><div class="frame-in" style="--wave:${D.waveURI('#E2C994')}">
    <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
    <div class="fd-orn" aria-hidden="true">
      <div class="fd-c1">${D.cloud({ w: 170, opacity: 0.35 })}</div><div class="fd-c2">${D.cloud({ w: 140, opacity: 0.3 })}</div>
      <div class="fd-dl">${D.dragon({ w: 190 })}</div><div class="fd-dr">${D.dragon({ w: 190, flip: true })}</div>
      <div class="fd-ll">${D.lotus({ w: 96 })}</div><div class="fd-lr">${D.lotus({ w: 96 })}</div><div class="fd-wave"></div>
    </div>
    <div class="viewport" id="vp"><div class="stage" id="stage"></div><div class="gen-rail" id="rail"></div>
      <div class="zoom-box"><button data-a="zo" aria-label="Thu nhỏ">${icon('minus')}</button><span id="zv">100%</span><button data-a="zi" aria-label="Phóng to">${icon('plus')}</button></div>
      <div id="drawer"></div>
    </div>
  </div></div>`;

  const vp = $('#vp', el), stage = $('#stage', el), rail = $('#rail', el);
  let L;
  const draw = () => {
    L = computeLayout({ roots: branchRoots(T.branch), collapsed: T.collapsed, spouses: T.spouses, toggles: true, horizontal: T.horiz, dim: T.horiz ? { gyH: 50, h: 60 } : {} });
    stage.innerHTML = stageHTML(L, { spouses: T.spouses, toggles: true });
    stage.style.width = L.width + 'px'; stage.style.height = L.height + 'px';
    if (T.sel) stage.querySelector(`.pc[data-id="${T.sel}"]`)?.classList.add('sel');
    apply();
  };
  const apply = () => {
    if (!vp.isConnected) return;
    stage.style.transform = `translate(${T.tx}px,${T.ty}px) scale(${T.s})`;
    $('#zv', el).textContent = Math.round(T.s * 100) + '%';
    rail.style.width = L.H ? '100%' : '';
    rail.innerHTML = L.gens.map((g) => {
      if (L.H) { const x = T.tx + (g.y + L.d.cw / 2) * T.s - 24; return x > -40 && x < vp.clientWidth ? `<div style="top:8px;left:${x}px">${F.genLabel(g.g)}</div>` : ''; }
      const y = T.ty + (g.y + L.d.h / 2) * T.s - 11; return y > -20 && y < vp.clientHeight ? `<div style="top:${y}px">${F.genLabel(g.g)}</div>` : '';
    }).join('');
  };
  const fit = () => {
    const W = vp.clientWidth, H = vp.clientHeight;
    T.s = Math.max(0.15, Math.min(1, (W - 100) / Math.max(L.width, 1), (H - 70) / Math.max(L.height, 1)));
    T.tx = (W - L.width * T.s) / 2 + 20; T.ty = Math.max(40, (H - L.height * T.s) / 2); apply();
  };
  // Mở đầu: nếu cả cây quá nhỏ khi vừa khung thì phóng to vào Thủy tổ
  const start = () => {
    fit();
    if (T.s >= 0.55) return;
    const r = L.units.find((u) => !F.parentOf(u.p)) || L.units[0]; if (!r) return;
    T.s = 0.8;
    if (L.H) { T.tx = 80; T.ty = vp.clientHeight / 2 - r.pc * T.s; }
    else { T.tx = vp.clientWidth / 2 - r.pc * T.s; T.ty = 44; }
    apply();
  };
  const centerOn = (id) => {
    const u = L.units.find((x) => x.p.id === id); if (!u) return;
    T.s = Math.max(T.s, 0.85);
    if (L.H) { T.tx = vp.clientWidth / 3 - u.x * T.s; T.ty = vp.clientHeight / 2 - u.pc * T.s; } else { T.tx = vp.clientWidth / 2 - u.pc * T.s; T.ty = vp.clientHeight / 3 - u.y * T.s; }
    apply();
  };
  const zoomAt = (f, cx = vp.clientWidth / 2, cy = vp.clientHeight / 2) => {
    const ns = Math.max(0.15, Math.min(2.5, T.s * f));
    T.tx = cx - (cx - T.tx) * (ns / T.s); T.ty = cy - (cy - T.ty) * (ns / T.s); T.s = ns; apply();
  };

  // Kéo / chụm
  const pts = new Map(); let moved = 0, last = null, pinch = null, downEl = null;
  vp.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.drawer,.zoom-box,.toggle')) return;
    downEl = e.target; vp.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; last = { x: e.clientX, y: e.clientY };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; }
    vp.classList.add('drag');
  });
  vp.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()]; const dd = Math.hypot(a.x - b.x, a.y - b.y); const r = vp.getBoundingClientRect();
      zoomAt(dd / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch.d = dd; moved = 99; return;
    }
    const dx = e.clientX - last.x, dy = e.clientY - last.y; last = { x: e.clientX, y: e.clientY };
    moved += Math.abs(dx) + Math.abs(dy); T.tx += dx; T.ty += dy; apply();
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) vp.classList.remove('drag'); };
  vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
  vp.addEventListener('wheel', (e) => { e.preventDefault(); const r = vp.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }, { passive: false });

  vp.addEventListener('click', (ev) => {
    if (moved > 6) return;
    // Khi kéo, trình duyệt giao sự kiện cho khung; lấy lại phần tử thật dưới ngón tay
    const tgt = ev.target === vp && downEl ? downEl : ev.target;
    const e = { target: tgt };
    const tg = e.target.closest('[data-tg]');
    if (tg) { const id = tg.dataset.tg; T.collapsed.has(id) ? T.collapsed.delete(id) : T.collapsed.add(id); draw(); return; }
    const spc = e.target.closest('.pc[data-sp]');
    if (spc) { $$('.pc.sel', stage).forEach((x) => x.classList.remove('sel')); spc.classList.add('sel'); const [pid, key] = spc.dataset.sp.split('|'); showSpouse(pid, key); return; }
    const pc = e.target.closest('.pc[data-id]');
    if (pc) { T.sel = pc.dataset.id; $$('.pc.sel', stage).forEach((x) => x.classList.remove('sel')); pc.classList.add('sel'); showDrawer(T.sel); return; }
    if (!e.target.closest('.drawer')) { T.sel = null; $$('.pc.sel', stage).forEach((x) => x.classList.remove('sel')); $('#drawer', el).innerHTML = ''; }
  });

  el.querySelector('.tree-tools').addEventListener('click', (e) => {
    const b = e.target.closest('[data-br]');
    if (b) { T.branch = b.dataset.br; $$('[data-br]', el).forEach((x) => x.classList.toggle('on', x === b)); draw(); start(); return; }
    const o = e.target.closest('[data-or]');
    if (o) { T.horiz = o.dataset.or === 'h'; $$('[data-or]', el).forEach((x) => x.classList.toggle('on', x === o)); draw(); start(); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'fit') fit();
    if (a === 'open') { T.collapsed.clear(); draw(); fit(); }
    if (a === 'close') { for (const p of state.people.values()) if (F.genOf(p.id) >= 3 && F.kids(p.id).length) T.collapsed.add(p.id); draw(); fit(); }
    if (a === 'add') editPerson(null);
  });
  $('.zoom-box', el).addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'zi') zoomAt(1.25); if (a === 'zo') zoomAt(0.8); });
  $('#t-sp', el).onchange = (e) => { T.spouses = e.target.checked; draw(); };

  function showSpouse(pid, key) {
    const p = F.person(pid); const f = p && F.findSpouse(p, key); if (!f) return;
    const { s } = f; const rel = s.role === 'Chồng' ? 'Rể' : 'Dâu';
    const dl = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
    $('#drawer', el).innerHTML = `<div class="drawer" role="dialog" aria-label="Thông tin ${esc(s.name)}">
      <div class="dh"><div class="av" style="background:#B49A73;color:#fff;display:grid;place-items:center;font-weight:700;overflow:hidden">${s.photo ? `<img src="${esc(s.photo)}" alt="" style="width:100%;height:100%;object-fit:cover">` : esc((s.name || '?').split(' ').pop().charAt(0))}</div>
        <div style="flex:1;min-width:0"><div style="font-family:var(--serif);font-weight:700;font-size:17px">${esc(s.name)}</div><div class="tiny muted">${rel} · ${esc(s.role || '')} của ${esc(p.name)}</div></div>
        <button class="icon-btn" data-d="close" aria-label="Đóng">${icon('x')}</button></div>
      <dl>${dl('Năm sinh', esc(s.birthYear || ''))}${dl('Quê', esc(s.origin))}${dl('Cha mẹ ruột', esc(s.parents))}${dl('Nghề nghiệp', esc(s.job))}${dl('Ngày mất', s.alive === false ? esc(F.deathText(s)) : '')}${dl('Ngày giỗ', s.alive === false && s.death?.ld ? esc(F.lunarText(s.death)) + ' âm lịch' : '')}</dl>
      <div class="acts"><a class="btn sm" href="#/phoi-ngau/${p.id}/${key}">${icon('info', 16)}Xem hồ sơ đầy đủ</a>
        ${can.edit() ? `<button class="btn sm" data-d="eds">${icon('edit', 16)}Sửa hồ sơ ${rel.toLowerCase()}</button>` : ''}</div></div>`;
    $('#drawer', el).onclick = (e) => {
      const a = e.target.closest('[data-d]')?.dataset.d;
      if (a === 'close') $('#drawer', el).innerHTML = '';
      if (a === 'eds') editSpouse(p, key);
    };
  }

  function showDrawer(id) {
    const p = F.person(id); if (!p) return;
    const par = F.parentOf(p);
    const ks = F.kids(p.id);
    const dl = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
    $('#drawer', el).innerHTML = `<div class="drawer" role="dialog" aria-label="Thông tin ${esc(p.name)}">
      <div class="dh"><div class="av" style="background:${p.gender === 'nu' ? 'var(--nu)' : 'var(--nam)'};color:#fff;display:grid;place-items:center;font-weight:700;overflow:hidden">${p.photo ? `<img src="${esc(p.photo)}" alt="" style="width:100%;height:100%;object-fit:cover">` : esc(p.name.split(' ').pop().charAt(0))}</div>
        <div style="flex:1;min-width:0"><div style="font-family:var(--serif);font-weight:700;font-size:17px">${esc(F.displayName(p))}</div><div class="tiny muted">${p.gender === 'nu' ? 'Nữ' : 'Nam'} · ${F.genLabel(F.genOf(p.id))}${F.branchOf(p.id) ? ' · ' + esc(F.branchOf(p.id)) : ''}</div></div>
        <button class="icon-btn" data-d="close" aria-label="Đóng">${icon('x')}</button></div>
      <dl>${dl('Con thứ', esc(F.thuName(p.order)))}${dl('Nghề nghiệp', esc(p.job))}${dl('Chức danh', esc(p.title))}${dl('Tên thường gọi', esc(p.commonName))}${dl('Sinh', esc(F.birthText(p)))}${dl('Kỵ nhật', esc(F.deathText(p)))}
        ${dl('Thân phụ', par ? `<a href="#/nguoi/${par.id}">${esc(par.name)}</a>` : '')}${dl('Vợ / chồng', esc((p.spouses || []).map((s) => s.name).join(', ')))}${dl('Số con', ks.length || '')}${dl('Xuất giá', esc(p.marriedTo))}</dl>
      <div class="acts">
        <a class="btn sm" href="#/nguoi/${p.id}">${icon('info', 16)}Xem hồ sơ đầy đủ</a>
        <a class="btn sm" href="#/xung-ho?a=${p.id}">${icon('chat', 16)}Xưng hô với người này</a>
        ${can.edit() ? `<button class="btn sm" data-d="edit">${icon('edit', 16)}Sửa thông tin</button>
        <button class="btn sm" data-d="child">${icon('plus', 16)}Thêm con</button>
        <button class="btn sm" data-d="spouse">${icon('plus', 16)}Thêm vợ / chồng</button>
        ${!ks.length ? `<button class="btn sm danger" data-d="del">${icon('trash', 16)}Xóa khỏi gia phả</button>` : ''}` : ''}
      </div></div>`;
    $('#drawer', el).onclick = async (e) => {
      const a = e.target.closest('[data-d]')?.dataset.d; if (!a) return;
      if (a === 'close') { $('#drawer', el).innerHTML = ''; return; }
      if (a === 'edit') editPerson(p);
      if (a === 'child') editPerson(null, { parentId: p.id });
      if (a === 'spouse') editPerson(p, { addSpouse: true });
      if (a === 'del' && await confirmBox(`Xóa ${p.name} khỏi gia phả? Thao tác này không hoàn tác được.`, 'Xóa', true)) {
        await deletePerson(p.id); await log('Xóa người', p.name); toast('Đã xóa'); T.sel = null;
      }
    };
  }

  draw();
  if (T.focusPending) { centerOn(T.focusPending); showDrawer(T.focusPending); T.focusPending = null; T.fitted = true; }
  else if (!T.fitted) { start(); T.fitted = true; }
  if (T.sel && F.person(T.sel)) showDrawer(T.sel);
  const ro = new ResizeObserver(() => { if (!vp.isConnected) return ro.disconnect(); apply(); });
  ro.observe(vp);
}
