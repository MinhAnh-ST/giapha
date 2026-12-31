import { state, init, onChange, can, signIn, signOut, demoSetRole, demoReset, submissions } from './store.js';
import { esc, $, $$, icon, toast, fmtDate, WEEKDAY, modal, closeModal } from './util.js';
import * as F from './family.js';
import { nextOccurrence, todayLunar, lunarMonthName, canChiYear } from './lunar.js';
import { renderTree } from './tree.js';
import { renderGraveMap, renderGrave, renderGravePin, renderChapMa } from './graves.js';
import { renderAdmin, editPerson, editSpouse } from './admin.js';
import { renderKhaiBao } from './form.js';
import { renderPrint, renderQR } from './print.js';
import { renderHoSo } from './hoso.js';
import { tenant } from './boot.js';
// Khóa lưu tên họ cho màn hình mở trang — tính giống hệt đoạn script trong index.html
const brandKey = () => { const seg = location.pathname.split('/').filter(Boolean)[0] || ''; return 'gp-brand' + (/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(seg) && !['assets', 'js', 'quan-ly'].includes(seg) ? '-' + seg : ''); };

// ---------------- Định tuyến ----------------
const routes = [
  [/^\/?$/, home, 'home'],
  [/^\/pha-do$/, (el, q) => renderTree(el, q), 'tree', true],
  [/^\/thanh-vien$/, membersList, 'members'],
  [/^\/nguoi\/([\w-]+)$/, profile, 'members'],
  [/^\/phoi-ngau\/([\w-]+)\/([\w-]+)$/, spouseProfile, 'members'],
  [/^\/lich-gio$/, memorials, 'cal'],
  [/^\/xung-ho$/, xungHo, 'xungho'],
  [/^\/pha-ky$/, phaKy, 'phaky'],
  [/^\/mo-phan$/, renderGraveMap, 'graves', true],
  [/^\/mo-phan\/ghim$/, renderGravePin, 'graves'],
  [/^\/mo-phan\/([\w-]+)$/, renderGrave, 'graves'],
  [/^\/chap-ma$/, renderChapMa, 'chapma'],
  [/^\/khai-bao\/([\w-]+)$/, renderKhaiBao, 'form'],
  [/^\/quan-tri(?:\/(\w+))?$/, renderAdmin, 'admin'],
  [/^\/in-pha-do$/, renderPrint, 'print', true],
  [/^\/the-qr$/, renderQR, 'qr'],
  [/^\/in-ho-so\/([\w-]+)(?:\/([\w-]+))?$/, renderHoSo, 'members'],
];
export function go(path) { location.hash = '#' + path; }
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1) || '/');
  const [path, qs] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}
let lastPath = null;
function route() {
  if (!state.ready) return;
  const { path, query } = parseHash();
  const view = $('#view');
  if (!view) return;
  for (const [re, fn, key, full] of routes) {
    const m = path.match(re);
    if (m) {
      $$('.nav a, .bottom-nav a').forEach((a) => a.classList.toggle('on', a.dataset.k === key));
      view.className = 'content' + (full ? ' full' : '');
      // Người mở link mời chỉ thấy phiếu điền, không có menu hay đường sang trang khác
      document.body.classList.toggle('form-only', key === 'form');
      if (path !== lastPath) window.scrollTo(0, 0);
      lastPath = path;
      try { fn(view, query, ...m.slice(1)); }
      catch (e) { console.error(e); view.innerHTML = `<div class="card pad">Có lỗi khi hiển thị trang này: ${esc(e.message)}</div>`; }
      document.title = `${state.settings.familyName} — Gia phả`;
      return;
    }
  }
  view.innerHTML = `<div class="empty">Không tìm thấy trang. <a href="#/">Về trang chủ</a></div>`;
}

// ---------------- Khung ----------------
function shell() {
  const s = state.settings;
  const initial = (s.familyName || 'Họ').replace(/^Họ\s+/i, '').trim().charAt(0) || 'G';
  const nav = (k, href, ic, label, extra = '') => `<a href="#${href}" data-k="${k}">${icon(ic)}<span>${label}</span>${extra}</a>`;
  $('#app').innerHTML = `
  <div class="app">
    <aside class="side" id="side">
      <a class="brand" href="#/"><div class="seal">${esc(initial)}</div><div><b>Gia Phả</b><span>${esc(s.familyName)} · ${esc(s.place)}</span></div></a>
      <nav class="nav" aria-label="Menu chính">
        <div class="nav-h">Gia phả</div>
        ${nav('home', '/', 'home', 'Trang chủ')}
        ${nav('tree', '/pha-do', 'tree', 'Phả đồ')}
        ${nav('members', '/thanh-vien', 'users', 'Thành viên')}
        ${nav('cal', '/lich-gio', 'cal', 'Lịch giỗ')}
        ${nav('xungho', '/xung-ho', 'chat', 'Tra cứu xưng hô')}
        ${nav('phaky', '/pha-ky', 'book', 'Phả ký · Tộc ước')}
        <div class="nav-h">Mộ phần</div>
        ${nav('graves', '/mo-phan', 'map', 'Bản đồ mộ')}
        ${nav('chapma', '/chap-ma', 'incense', 'Chạp mả · tảo mộ')}
        <div class="nav-h">Tiện ích</div>
        ${nav('print', '/in-pha-do', 'print', 'In phả đồ')}
        ${nav('qr', '/the-qr', 'qr', 'Thẻ mã QR')}
        <div id="nav-admin"></div>
      </nav>
      <div class="side-foot">${esc(s.tagline || '')}</div>
    </aside>
    <div class="main">
      <div id="demo-bar"></div>
      <header class="topbar">
        <button class="icon-btn menu-btn" id="menu-btn" aria-label="Mở menu">${icon('menu')}</button>
        <div class="top-search">
          ${icon('search', 18)}
          <input id="q" type="search" placeholder="Tìm người trong gia phả (gõ không dấu cũng được)…" autocomplete="off" aria-label="Tìm người">
          <div class="search-pop hidden" id="qpop"></div>
        </div>
        <div class="user-chip" id="user-chip"></div>
      </header>
      <div class="credit">Phần mềm do <b>Cty TNHH Kỹ thuật - Khoa học Minh Anh</b> thực hiện · © 2026 · <span title="Phiên bản phần mềm">bản 31.12.2026</span></div>
      <main id="view" class="content"></main>
    </div>
  </div>
  <nav class="bottom-nav" aria-label="Menu nhanh">
    <a href="#/" data-k="home">${icon('home')}Trang chủ</a>
    <a href="#/pha-do" data-k="tree">${icon('tree')}Phả đồ</a>
    <a href="#/lich-gio" data-k="cal">${icon('cal')}Lịch giỗ</a>
    <a href="#/mo-phan" data-k="graves">${icon('map')}Mộ phần</a>
    <a href="#" id="more-btn">${icon('menu')}Thêm</a>
  </nav>`;
  const side = $('#side');
  const toggleSide = (open) => {
    side.classList.toggle('open', open);
    $('.scrim')?.remove();
    if (open) { const sc = document.createElement('div'); sc.className = 'scrim'; sc.onclick = () => toggleSide(false); document.body.appendChild(sc); }
  };
  $('#menu-btn').onclick = () => toggleSide(true);
  $('#more-btn').onclick = (e) => { e.preventDefault(); toggleSide(true); };
  side.addEventListener('click', (e) => { if (e.target.closest('a')) toggleSide(false); });
  // tìm kiếm
  const q = $('#q'), pop = $('#qpop');
  q.addEventListener('input', () => {
    const res = F.search(q.value, 12);
    const fq = F.fold(q.value).trim();
    const sp = [];
    if (fq) for (const p of state.people.values()) (p.spouses || []).forEach((s, i) => { if (sp.length < 6 && F.fold(s.name).includes(fq)) sp.push({ p, s, i }); });
    pop.classList.toggle('hidden', !q.value.trim());
    pop.innerHTML = res.length || sp.length ? res.map((p) => `<a href="#/nguoi/${p.id}"><span><b>${esc(F.displayName(p))}</b>${p.commonName ? ` <span class="muted small">(${esc(p.commonName)})</span>` : ''}</span><span class="tiny muted">${F.genLabel(F.genOf(p.id))}</span></a>`).join('')
      + sp.map(({ p, s, i }) => `<a href="${F.spouseUrl(p, s, i)}"><span><b>${esc(s.name)}</b> <span class="muted small">${s.role === 'Chồng' ? 'rể' : 'dâu'}, ${esc(s.role === 'Chồng' ? 'chồng' : 'vợ')} ${esc(p.name)}</span></span><span class="tiny muted">${F.genLabel(F.genOf(p.id))}</span></a>`).join('')
      : `<div class="empty small" style="padding:16px">Không thấy ai tên như vậy</div>`;
  });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') pop.querySelector('a')?.click(); if (e.key === 'Escape') { q.value = ''; pop.classList.add('hidden'); } });
  pop.addEventListener('click', () => { q.value = ''; pop.classList.add('hidden'); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.top-search')) pop.classList.add('hidden'); });
  refreshChrome();
}

async function refreshChrome() {
  const chip = $('#user-chip');
  if (!chip) return;
  const u = state.user;
  const roleName = { admin: 'Quản trị', editor: 'Biên tập', member: 'Thành viên' }[state.role] || (u ? 'Chưa được cấp quyền' : '');
  chip.innerHTML = u
    ? `<div class="uname" style="text-align:right;line-height:1.2"><b style="font-size:14px">${esc(u.name || u.email)}</b><br><span class="tiny muted">${roleName}</span></div>
       <div class="avatar">${u.photo ? `<img src="${esc(u.photo)}" alt="">` : esc((u.name || u.email || '?').charAt(0).toUpperCase())}</div>
       <button class="icon-btn" id="logout" aria-label="Đăng xuất" title="Đăng xuất">${icon('logout')}</button>`
    : `<button class="btn sm" id="login">${icon('login', 18)}Đăng nhập</button>`;
  $('#login') && ($('#login').onclick = () => signIn().catch((e) => toast('Không đăng nhập được: ' + e.message, 'err')));
  $('#logout') && ($('#logout').onclick = () => signOut());
  const na = $('#nav-admin');
  if (na) {
    na.innerHTML = can.edit() ? `<div class="nav-h">Quản trị</div><a href="#/quan-tri" data-k="admin">${icon('shield')}<span>Trang quản trị</span><span class="badge hidden" id="pend"></span></a>` : '';
    if (can.edit()) {
      submissions.list().then((l) => { const n = l.filter((s) => s.status === 'pending').length; const b = $('#pend'); if (b && n) { b.textContent = n; b.classList.remove('hidden'); } }).catch(() => {});
    }
  }
  const db = $('#demo-bar');
  if (db) {
    db.innerHTML = state.mode === 'demo' ? `<div class="demo-bar"><b>Chế độ demo</b><span>Dữ liệu minh họa, chỉ lưu trên trình duyệt này.</span>
      <label>Xem với vai <select id="demo-role" aria-label="Vai demo">
        ${[['', 'Khách (quét QR)'], ['member', 'Thành viên'], ['editor', 'Biên tập'], ['admin', 'Quản trị']].map(([v, l]) => `<option value="${v}" ${state.role === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></label><button id="demo-reset">Làm lại dữ liệu mẫu</button></div>` : '';
    $('#demo-role') && ($('#demo-role').onchange = (e) => demoSetRole(e.target.value));
    $('#demo-reset') && ($('#demo-reset').onclick = async () => { await demoReset(); toast('Đã nạp lại dữ liệu mẫu'); });
  }
}

export function pageHead(title, sub = '', actions = '') {
  return `<div class="page-h row between" style="align-items:flex-end"><div><h1>${esc(title)}</h1><div class="orn"><i></i><b></b><i></i></div>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="row">${actions}</div>` : ''}</div>`;
}
export const av = (p, cls = 'av') => `<div class="${cls}">${p?.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : esc((p?.name || '?').split(' ').pop().charAt(0))}</div>`;

// ---------------- Trang chủ ----------------
function upcoming(limit = 6) {
  const items = F.allMemorials().map((m) => ({ ...m, kind: 'gio' }));
  (state.settings.events || []).forEach((e) => { if (e.ld && e.lm) items.push({ ld: +e.ld, lm: +e.lm, title: e.name, sub: e.note || '', kind: 'le' }); });
  items.forEach((it) => { it.next = nextOccurrence(it.ld, it.lm); });
  return items.filter((i) => i.next).sort((a, b) => a.next.days - b.next.days || (a.kind === 'le' ? -1 : 1)).slice(0, limit);
}
const memoRow = (m) => `<div class="memo">
  <div class="day"><b>${m.ld}</b><span>${m.lm === 1 ? 'th. Giêng' : m.lm === 12 ? 'th. Chạp' : 'tháng ' + m.lm}</span></div>
  <div class="t">${m.personId ? `<a href="${m.href || '#/nguoi/' + m.personId}" style="color:inherit"><b>${esc(m.title)}</b></a>` : `<b>${esc(m.title)}</b>`}<div class="small muted">${esc(m.sub)}</div></div>
  <div class="when"><b>${m.next.days === 0 ? 'Hôm nay' : m.next.days === 1 ? 'Ngày mai' : 'Còn ' + m.next.days + ' ngày'}</b>${WEEKDAY[m.next.date.getDay()]}, ${fmtDate(m.next.date)}</div>
</div>`;

function home(el) {
  const s = state.settings;
  const n = state.people.size;
  const tl = todayLunar();
  const branches = new Set([...state.people.values()].map((p) => F.branchOf(p.id)).filter(Boolean));
  const tiles = [
    ['#/pha-do', 'tree', 'Phả đồ'], ['#/thanh-vien', 'users', 'Thành viên'], ['#/lich-gio', 'cal', 'Lịch giỗ'], ['#/mo-phan', 'map', 'Mộ phần'],
    ['#/xung-ho', 'chat', 'Xưng hô'], ['#/pha-ky', 'book', 'Phả ký'], ['#/chap-ma', 'incense', 'Chạp mả'], ['#/the-qr', 'qr', 'Mã QR'],
  ];
  el.innerHTML = `
  <section class="hero">
    <div class="eyebrow">Tộc phả · ${esc(s.placeOld || s.place)}</div>
    <h1>${esc(s.familyName)} — ${esc(s.place)}</h1>
    <p>Thủy tổ: <b>${esc(s.founder)}</b>. ${esc(s.tagline || '')}</p>
    ${can.admin() ? `<a class="btn sm" href="#/quan-tri/settings" style="margin-top:12px">${icon('settings', 16)}Đổi tên họ, thủy tổ, quê quán…</a>` : ''}
    <div class="stats">
      <div class="stat"><b>${F.maxGen()}</b><span>đời</span></div>
      <div class="stat"><b>${n}</b><span>người trong phả</span></div>
      <div class="stat"><b>${branches.size || '—'}</b><span>phái</span></div>
      <div class="stat"><b>${tl.d}/${tl.m}</b><span>hôm nay (âm lịch) · ${canChiYear(tl.y)}</span></div>
    </div>
    <svg class="cloud" width="210" height="90" viewBox="0 0 210 90" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 70c0-14 12-24 26-20 2-16 18-26 34-20 8-14 30-16 42-4 12-10 32-6 38 8 16-2 30 10 28 26"/><path d="M40 70c0-8 8-14 16-12M96 46c6-6 16-6 22 0M150 60c4-6 12-8 18-4"/><path d="M4 82h202"/></svg>
  </section>
  <div class="home-grid">
    <div class="card pad">
      <div class="row between"><h3 style="margin:0">Kỵ nhật &amp; lễ sắp tới</h3><a href="#/lich-gio" class="small">Xem cả năm →</a></div>
      <div class="tiny muted" style="margin-bottom:6px">Tính theo âm lịch, tự đổi sang dương lịch năm nay</div>
      ${upcoming().map(memoRow).join('') || '<div class="empty">Chưa có ngày giỗ nào</div>'}
    </div>
    <div class="stack">
      <div class="tiles">${tiles.map(([h, i, l]) => `<a class="tile" href="${h}">${icon(i, 26)}${l}</a>`).join('')}</div>
      ${!can.member() ? `<div class="note">Bạn đang xem bản <b>công khai</b>. Số điện thoại, địa chỉ, ngày sinh của người còn sống${s.gravesPublic ? '' : ' và bản đồ mộ phần'} chỉ hiện cho thành viên đã đăng nhập.</div>` : ''}
      <div class="card pad">
        <h3>${esc(s.temple?.name || 'Từ đường')}</h3>
        <div class="small muted">${esc(s.temple?.address || 'Admin bổ sung địa chỉ từ đường trong phần Cài đặt.')}</div>
        ${s.temple?.lat ? `<a class="btn sm" style="margin-top:10px" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.temple.lat},${s.temple.lng}">${icon('nav', 16)}Chỉ đường tới từ đường</a>` : ''}
      </div>
    </div>
  </div>`;
}

// ---------------- Danh sách thành viên ----------------
const listState = { q: '', branch: '', gen: '', gender: '', alive: '', page: 0 };
function membersList(el) {
  const ls = listState;
  const all = [...state.people.values()];
  const branches = [...new Set(all.map((p) => F.branchOf(p.id)).filter(Boolean))];
  const draw = () => {
    const f = F.fold(ls.q);
    let rows = all.filter((p) =>
      (!f || F.fold(p.name + ' ' + (p.commonName || '')).includes(f)) &&
      (!ls.branch || F.branchOf(p.id) === ls.branch) && (ls.gen === '' || F.genOf(p.id) === +ls.gen) &&
      (!ls.gender || p.gender === ls.gender) && (ls.alive === '' || String(!!p.alive) === ls.alive));
    rows.sort((a, b) => F.genOf(a.id) - F.genOf(b.id) || (F.branchOf(a.id) > F.branchOf(b.id) ? 1 : -1) || (a.order || 99) - (b.order || 99));
    const per = 50, pages = Math.max(1, Math.ceil(rows.length / per));
    ls.page = Math.min(ls.page, pages - 1);
    const slice = rows.slice(ls.page * per, ls.page * per + per);
    $('#mtable').innerHTML = `<table class="tbl"><thead><tr><th>Họ tên</th><th>Đời</th><th>Phái</th><th>Thứ</th><th>Cha / mẹ</th><th>Tình trạng</th><th>Năm sinh · Kỵ nhật</th></tr></thead><tbody>
      ${slice.map((p) => { const par = F.parentOf(p); return `<tr>
        <td><a href="#/nguoi/${p.id}"><b>${esc(F.displayName(p))}</b></a>${p.commonName ? `<div class="tiny muted">${esc(p.commonName)}</div>` : ''}</td>
        <td>${F.genOf(p.id) >= 1 ? F.genOf(p.id) : 'Tiền nhân'}</td><td>${esc(F.branchOf(p.id) || '—')}</td><td>${esc(F.thuName(p.order))}</td>
        <td>${par ? `<a href="#/nguoi/${par.id}">${esc(par.name)}</a>` : '—'}</td>
        <td>${p.alive ? '<span class="tag ok">Còn sống</span>' : '<span class="tag">Đã mất</span>'} ${p.gender === 'nu' ? '<span class="tag pink">Nữ</span>' : ''}${p.adopted ? ' <span class="tag blue">Dưỡng tử</span>' : ''}</td>
        <td class="small">${p.alive ? esc(p.birthYear || '') : esc(F.lunarText(p.death) || '')}</td></tr>`; }).join('') || `<tr><td colspan="7" class="empty">Không có ai khớp bộ lọc</td></tr>`}
      </tbody></table>`;
    $('#mcount').textContent = `${rows.length} người`;
    $('#mpage').innerHTML = pages > 1 ? `<button class="btn sm" data-pg="-1" ${ls.page === 0 ? 'disabled' : ''}>← Trước</button><span class="small">Trang ${ls.page + 1}/${pages}</span><button class="btn sm" data-pg="1" ${ls.page >= pages - 1 ? 'disabled' : ''}>Sau →</button>` : '';
  };
  el.innerHTML = pageHead('Thành viên', 'Danh sách mọi người trong phả, lọc theo đời, phái, giới tính.', can.edit() ? `<button class="btn primary" id="add-p">${icon('plus', 18)}Thêm người</button>` : '') + `
    <div class="card pad">
      <div class="row" style="margin-bottom:14px">
        <input class="inp" style="max-width:260px" id="f-q" placeholder="Tìm tên…" value="${esc(ls.q)}" aria-label="Tìm tên">
        <select class="inp" style="width:auto" id="f-branch" aria-label="Phái"><option value="">Tất cả phái</option>${branches.map((b) => `<option ${ls.branch === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
        <select class="inp" style="width:auto" id="f-gen" aria-label="Đời"><option value="">Mọi đời</option>${F.genRange().map((g) => `<option value="${g}" ${ls.gen !== '' && +ls.gen === g ? 'selected' : ''}>${F.genLabel(g)}</option>`).join('')}</select>
        <select class="inp" style="width:auto" id="f-gender" aria-label="Giới tính"><option value="">Nam &amp; nữ</option><option value="nam" ${ls.gender === 'nam' ? 'selected' : ''}>Nam</option><option value="nu" ${ls.gender === 'nu' ? 'selected' : ''}>Nữ</option></select>
        <select class="inp" style="width:auto" id="f-alive" aria-label="Tình trạng"><option value="">Còn sống &amp; đã mất</option><option value="true" ${ls.alive === 'true' ? 'selected' : ''}>Còn sống</option><option value="false" ${ls.alive === 'false' ? 'selected' : ''}>Đã mất</option></select>
        <span class="small muted" id="mcount" style="margin-left:auto"></span>
      </div>
      <div class="tbl-wrap" id="mtable"></div>
      <div class="row end" id="mpage" style="margin-top:12px"></div>
    </div>`;
  const bind = (id, key) => $(id).addEventListener('input', (e) => { ls[key] = e.target.value; ls.page = 0; draw(); });
  bind('#f-q', 'q'); bind('#f-branch', 'branch'); bind('#f-gen', 'gen'); bind('#f-gender', 'gender'); bind('#f-alive', 'alive');
  $('#mpage').addEventListener('click', (e) => { const b = e.target.closest('[data-pg]'); if (b) { ls.page += +b.dataset.pg; draw(); } });
  $('#add-p') && ($('#add-p').onclick = () => editPerson(null));
  draw();
}

// ---------------- Hồ sơ ----------------
function profile(el, q, id) {
  const p = F.person(id);
  if (!p) { el.innerHTML = '<div class="empty">Không tìm thấy người này. <a href="#/thanh-vien">Xem danh sách</a></div>'; return; }
  const par = F.parentOf(p);
  const mother = par?.spouses?.[p.otherParentIdx || 0];
  const children = F.kids(p.id);
  const siblings = par ? F.kids(par.id).filter((x) => x.id !== p.id) : [];
  const pv = state.priv[p.id] || {};
  const grave = state.graves.find((g) => (g.personIds || []).includes(p.id));
  const nx = !p.alive && p.death?.ld ? nextOccurrence(+p.death.ld, +p.death.lm) : null;
  const pill = (c) => `<a class="pill ${c.gender === 'nu' ? 'nu' : ''}" href="#/nguoi/${c.id}">${av(c)}${esc(c.name)}${c.order ? ` <span class="tiny muted">thứ ${esc(F.thuName(c.order))}</span>` : ''}</a>`;
  const kv = (k, v) => (v ? `<div>${k}</div><div>${v}</div>` : '');
  const byMother = (p.spouses?.length > 1)
    ? p.spouses.map((s, i) => { const cs = children.filter((c) => (c.otherParentIdx || 0) === i); return cs.length ? `<div class="small muted" style="margin:8px 0 6px">Con với ${esc(s.role || '')} ${esc(s.name)}</div><div class="pills">${cs.map(pill).join('')}</div>` : ''; }).join('')
    : `<div class="pills">${children.map(pill).join('')}</div>`;
  el.innerHTML = `
  <div class="row" style="margin-bottom:12px"><a class="btn sm ghost" href="javascript:history.back()">${icon('back', 18)}Quay lại</a></div>
  <div class="profile">
    <div class="stack">
      <div class="portrait">${p.photo ? `<img src="${esc(p.photo)}" alt="Ảnh ${esc(p.name)}">` : esc(p.name.split(' ').pop().charAt(0))}</div>
      <a class="btn" href="#/pha-do?focus=${p.id}">${icon('tree', 18)}Xem trên phả đồ</a>
      <a class="btn" href="#/xung-ho?a=${p.id}">${icon('chat', 18)}Tra cứu xưng hô</a>
      <a class="btn" href="#/in-ho-so/${p.id}">${icon('print', 18)}In hồ sơ (A4)</a>
      ${grave ? `<a class="btn" href="#/mo-phan/${grave.id}">${icon('pin', 18)}Mộ phần</a>` : ''}
      ${can.edit() ? `<button class="btn primary" id="ed">${icon('edit', 18)}Sửa thông tin</button><button class="btn" id="addc">${icon('plus', 18)}Thêm con</button>` : ''}
      ${can.member() && !can.edit() ? `<button class="btn" id="sug">${icon('edit', 18)}Đề xuất bổ sung, sửa</button>` : ''}
      ${can.member() && !p.alive && !grave ? `<a class="btn" href="#/mo-phan/ghim?person=${p.id}">${icon('pin', 18)}Ghim vị trí mộ</a>` : ''}
    </div>
    <div class="stack">
      <div class="card pad">
        <div class="eyebrow">${F.genLabel(F.genOf(p.id), true)}${F.branchOf(p.id) ? ' · ' + esc(F.branchOf(p.id)) : ''}${p.order ? ' · Con thứ ' + esc(F.thuName(p.order)) : ''}</div>
        <h1 style="font-size:30px;margin:6px 0 4px;color:var(--red)">${esc(F.displayName(p))}</h1>
        ${p.job || p.title ? `<div style="font-size:15px;color:var(--ink-2);margin-bottom:8px">${esc([p.title, p.job].filter(Boolean).join(' · '))}</div>` : ''}
        <div class="row">${p.alive ? '<span class="tag ok">Còn sống</span>' : '<span class="tag">Đã mất</span>'}${p.adopted ? '<span class="tag blue">Dưỡng tử</span>' : ''}${p.gender === 'nu' ? '<span class="tag pink">Nữ</span>' : ''}</div>
        <div class="kv" style="margin-top:14px">
          ${kv('Tên thường gọi', esc(p.commonName))}
          ${kv('Tên tự / thụy hiệu', esc([p.tenTu, p.thuyHieu].filter(Boolean).join(' · ')))}
          ${kv('Thân phụ / mẫu', par ? `<a href="#/nguoi/${par.id}">${esc(F.displayName(par))}</a>${mother ? ` · ${esc(mother.role === 'Chồng' ? 'Ông' : 'Bà')} ${esc(mother.name)}` : ''}` : '')}
          ${kv('Sinh', esc(F.birthText(p)))}
          ${kv('Kỵ nhật (âm lịch)', !p.alive ? `${esc(F.deathText(p))}${nx ? `<div class="tiny muted">Lần tới: ${WEEKDAY[nx.date.getDay()]}, ${fmtDate(nx.date)} — còn ${nx.days} ngày</div>` : ''}` : '')}
          ${kv('An táng · ghi chú', esc(p.deathNote))}
          ${kv('Xuất giá', esc(p.marriedTo))}
          ${can.member() ? kv('Ngày sinh', esc(pv.birthDate)) + kv('Điện thoại', pv.phone ? `<a href="tel:${esc(pv.phone)}">${esc(pv.phone)}</a>` : '') + kv('Địa chỉ', esc(pv.address)) + kv('Email', esc(pv.email)) : ''}
        </div>
        ${!can.member() && p.alive ? '<div class="note small" style="margin-top:12px">Thông tin liên lạc chỉ hiện với thành viên đã đăng nhập.</div>' : ''}
      </div>
      ${p.spouses?.length ? `<div class="card pad"><h3>Phối ngẫu</h3><div class="stack" style="gap:6px">${p.spouses.map((s, i) => `<a class="sp-link" href="${F.spouseUrl(p, s, i)}">
        <span class="sp-av">${s.photo ? `<img src="${esc(s.photo)}" alt="">` : esc((s.name || '?').split(' ').pop().charAt(0))}</span>
        <span style="flex:1;min-width:0"><b>${esc(s.role || '')}:</b> ${esc(s.name)}${s.birthYear ? ` <span class="muted small">sinh ${esc(s.birthYear)}</span>` : ''}${s.origin ? ` <span class="muted small">— quê ${esc(s.origin)}</span>` : ''}${s.job ? `<span class="small muted" style="display:block">${esc(s.job)}</span>` : ''}</span>
        <span class="small muted" style="text-align:right">${s.alive !== false ? 'Còn sống' : (s.death?.ld ? 'Giỗ ' + esc(F.lunarText(s.death)) : 'Đã mất')}</span>${icon('next', 18)}</a>`).join('')}</div></div>` : ''}
      ${children.length && F.showsDescendants(p) ? `<div class="card pad"><h3>Con (${F.genLabel(F.genOf(p.id) + 1)})</h3>${byMother}</div>` : ''}
      ${children.length && !F.showsDescendants(p) ? `<div class="card pad"><h3>Con</h3><div class="pills">${children.map(pill).join('')}</div><div class="tiny muted" style="margin-top:8px">Con của con gái (bên ngoại) — hiện vì đã được ghi vào phả.</div></div>` : ''}
      ${siblings.length ? `<div class="card pad"><h3>Anh chị em ruột</h3><div class="pills">${siblings.map(pill).join('')}</div></div>` : ''}
      ${p.job || p.education || p.career?.length || (p.title && p.title !== '') ? `<div class="card pad"><h3>Nghề nghiệp · sự nghiệp</h3>
        <div class="kv">${kv('Nghề nghiệp', esc(p.job))}${kv('Chức danh', esc(p.title))}${kv('Học vấn', esc(p.education))}</div>
        ${p.career?.length ? `<div class="eyebrow" style="margin:14px 0 8px">Quá trình công tác</div><div class="timeline">${p.career.map((c) => `<div class="tl"><b>${esc(F.careerSpan(c))}</b><span>${esc(c.text)}</span></div>`).join('')}</div>` : ''}</div>` : ''}
      ${p.honors ? `<div class="card pad"><h3>Công trạng · khen thưởng</h3><div class="bio">${esc(p.honors)}</div></div>` : ''}
      ${p.bio ? `<div class="card pad"><h3>Tiểu sử</h3><div class="bio">${esc(p.bio)}</div></div>` : ''}
    </div>
  </div>`;
  $('#ed') && ($('#ed').onclick = () => editPerson(p));
  $('#addc') && ($('#addc').onclick = () => editPerson(null, { parentId: p.id }));
  $('#sug') && ($('#sug').onclick = () => {
    const body = modal('Đề xuất cho ' + p.name, `<form class="stack" id="sgf"><label class="f">Cần bổ sung hay sửa gì?<textarea name="t" required placeholder="VD: Ngày giỗ đúng là 16 tháng 8; ông có thêm người con gái tên…"></textarea></label><div class="row end"><button class="btn primary">Gửi trưởng tộc</button></div></form>`);
    $('#sgf', body).onsubmit = async (e) => {
      e.preventDefault();
      await submissions.put({ kind: 'edit', status: 'pending', createdAt: Date.now(), submitter: state.user?.name || state.user?.email, data: { personId: p.id, text: e.target.t.value } });
      closeModal(); toast('Đã gửi đề xuất');
    };
  });
}

// ---------------- Hồ sơ dâu / rể ----------------
function spouseProfile(el, q, pid, key) {
  const p = F.person(pid);
  const f = p && F.findSpouse(p, key);
  if (!f) { el.innerHTML = '<div class="empty">Không tìm thấy. <a href="#/thanh-vien">Xem danh sách</a></div>'; return; }
  const { s, i } = f;
  const husband = s.role === 'Chồng';
  const rel = husband ? 'Rể' : 'Dâu';
  const kids = F.kids(p.id).filter((c) => (p.spouses.length > 1 ? (c.otherParentIdx || 0) === i : true));
  const pv = (state.priv[p.id]?.spouses || {})[s.sid] || {};
  const nx = s.alive === false && s.death?.ld ? nextOccurrence(+s.death.ld, +s.death.lm) : null;
  const kv = (k, v) => (v ? `<div>${k}</div><div>${v}</div>` : '');
  const pill = (c) => `<a class="pill ${c.gender === 'nu' ? 'nu' : ''}" href="#/nguoi/${c.id}">${av(c)}${esc(c.name)}</a>`;
  el.innerHTML = `
  <div class="row" style="margin-bottom:12px"><a class="btn sm ghost" href="javascript:history.back()">${icon('back', 18)}Quay lại</a></div>
  <div class="profile">
    <div class="stack">
      <div class="portrait">${s.photo ? `<img src="${esc(s.photo)}" alt="Ảnh ${esc(s.name)}">` : esc((s.name || '?').split(' ').pop().charAt(0))}</div>
      <a class="btn" href="#/nguoi/${p.id}">${icon('users', 18)}Hồ sơ ${husband ? 'vợ' : 'chồng'}: ${esc(p.name)}</a>
      <a class="btn" href="#/pha-do?focus=${p.id}">${icon('tree', 18)}Xem trên phả đồ</a>
      <a class="btn" href="#/in-ho-so/${p.id}/${key}">${icon('print', 18)}In hồ sơ (A4)</a>
      ${can.edit() ? `<button class="btn primary" id="eds">${icon('edit', 18)}Sửa hồ sơ ${rel.toLowerCase()}</button>` : ''}
    </div>
    <div class="stack">
      <div class="card pad">
        <div class="eyebrow">${rel} · ${esc(s.role || '')} của ${esc(F.displayName(p))} · ${F.genLabel(F.genOf(p.id))}</div>
        <h1 style="font-size:30px;margin:6px 0 4px;color:var(--red)">${esc(s.alive === false ? (husband ? 'Ông ' : 'Bà ') + s.name : s.name)}</h1>
        ${s.job || s.title ? `<div style="font-size:15px;color:var(--ink-2);margin-bottom:8px">${esc([s.title, s.job].filter(Boolean).join(' · '))}</div>` : ''}
        <div class="row">${s.alive !== false ? '<span class="tag ok">Còn sống</span>' : '<span class="tag">Đã mất</span>'}<span class="tag ${husband ? 'blue' : 'pink'}">${rel}</span></div>
        <div class="kv" style="margin-top:14px">
          ${kv('Tên thường gọi', esc(s.commonName))}
          ${kv('Năm sinh', s.birthYear ? esc(`Năm ${canChiYear(+s.birthYear)} (${s.birthYear})`) : '')}
          ${kv('Quê / họ gốc', esc(s.origin))}
          ${kv('Cha mẹ ruột', esc(s.parents))}
          ${kv('Ngày mất', s.alive === false && (s.death?.date || s.death?.ly) ? esc(F.deathText(s)) : '')}
          ${kv('Ngày giỗ (âm lịch)', s.alive === false && s.death?.ld ? `${esc(F.lunarText(s.death))}${nx ? `<div class="tiny muted">Lần tới: ${WEEKDAY[nx.date.getDay()]}, ${fmtDate(nx.date)} — còn ${nx.days} ngày</div>` : ''}` : '')}
          ${kv('An táng · ghi chú', esc(s.deathNote))}
          ${can.member() ? kv('Điện thoại', pv.phone ? `<a href="tel:${esc(pv.phone)}">${esc(pv.phone)}</a>` : '') + kv('Địa chỉ', esc(pv.address)) : ''}
        </div>
      </div>
      ${kids.length ? `<div class="card pad"><h3>Các con</h3><div class="pills">${kids.map(pill).join('')}</div></div>` : ''}
      ${s.education || s.career?.length ? `<div class="card pad"><h3>Sự nghiệp</h3><div class="kv">${kv('Học vấn', esc(s.education))}</div>
        ${s.career?.length ? `<div class="eyebrow" style="margin:14px 0 8px">Quá trình công tác</div><div class="timeline">${s.career.map((c) => `<div class="tl"><b>${esc(F.careerSpan(c))}</b><span>${esc(c.text)}</span></div>`).join('')}</div>` : ''}</div>` : ''}
      ${s.honors ? `<div class="card pad"><h3>Công trạng · khen thưởng</h3><div class="bio">${esc(s.honors)}</div></div>` : ''}
      ${s.bio ? `<div class="card pad"><h3>Tiểu sử</h3><div class="bio">${esc(s.bio)}</div></div>` : ''}
      ${!s.job && !s.bio && !s.parents && can.edit() ? `<div class="note small">Chưa có thông tin chi tiết. Bấm <b>Sửa hồ sơ ${rel.toLowerCase()}</b> để thêm cha mẹ ruột, nghề nghiệp, ngày mất, ảnh, tiểu sử…</div>` : ''}
    </div>
  </div>`;
  $('#eds') && ($('#eds').onclick = () => editSpouse(p, key));
}

// ---------------- Lịch giỗ ----------------
const calState = { branch: '', scope: 'year' };
function memorials(el) {
  const tl = todayLunar();
  const branches = [...new Set([...state.people.values()].map((p) => F.branchOf(p.id)).filter(Boolean))];
  const draw = () => {
    let items = F.allMemorials().map((m) => ({ ...m, kind: 'gio' }));
    if (calState.branch) items = items.filter((m) => F.branchOf(m.personId) === calState.branch);
    (state.settings.events || []).forEach((e) => { if (e.ld && e.lm) items.push({ ld: +e.ld, lm: +e.lm, title: e.name, sub: e.note || '', kind: 'le' }); });
    items.forEach((it) => { it.next = nextOccurrence(it.ld, it.lm); });
    items = items.filter((i) => i.next && (calState.scope === 'year' || i.next.days <= 31)).sort((a, b) => a.next.days - b.next.days);
    const groups = {};
    items.forEach((i) => { const k = `${i.next.date.getFullYear()}-${i.next.date.getMonth()}`; (groups[k] ||= { label: `Tháng ${i.next.date.getMonth() + 1}/${i.next.date.getFullYear()}`, items: [] }).items.push(i); });
    $('#cal-list').innerHTML = Object.values(groups).map((g) => `<div class="card pad" style="margin-bottom:14px"><h3>${g.label}</h3>${g.items.map((m) => memoRow(m).replace('<div class="memo">', `<div class="memo">${m.kind === 'le' ? '' : ''}`)).join('')}</div>`).join('') || '<div class="empty">Không có ngày giỗ nào</div>';
  };
  el.innerHTML = pageHead('Lịch giỗ', `Hôm nay: ngày ${tl.d} tháng ${esc(lunarMonthName(tl.m))} năm ${canChiYear(tl.y)} (âm lịch). Kỵ nhật ghi theo âm lịch, ngày dương được tính tự động.`) + `
    <div class="row" style="margin-bottom:16px">
      <button class="chip ${calState.scope === 'month' ? 'on' : ''}" data-scope="month">30 ngày tới</button>
      <button class="chip ${calState.scope === 'year' ? 'on' : ''}" data-scope="year">Cả năm</button>
      <select class="inp" style="width:auto;margin-left:8px" id="cal-br" aria-label="Phái"><option value="">Tất cả phái</option>${branches.map((b) => `<option ${calState.branch === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
    </div>
    <div id="cal-list"></div>`;
  $$('[data-scope]', el).forEach((b) => (b.onclick = () => { calState.scope = b.dataset.scope; memorials(el); }));
  $('#cal-br').onchange = (e) => { calState.branch = e.target.value; draw(); };
  draw();
}

// ---------------- Xưng hô ----------------
export function personDatalist(id = 'dl-people') {
  return `<datalist id="${id}">${[...state.people.values()].map((p) => `<option value="${esc(pickLabel(p))}"></option>`).join('')}</datalist>`;
}
export const pickLabel = (p) => `${p.name} — ${F.genLabel(F.genOf(p.id))}${F.branchOf(p.id) ? ', ' + F.branchOf(p.id) : ''} #${p.id}`;
export const pickId = (v) => { const m = String(v || '').match(/#([\w-]+)\s*$/); return m && state.people.has(m[1]) ? m[1] : null; };

function xungHo(el, q) {
  const a = q.a && F.person(q.a), b = q.b && F.person(q.b);
  el.innerHTML = pageHead('Tra cứu xưng hô', '') + `
  <div class="grid2" style="align-items:start">
    <div class="card pad stack">
      <label class="f">Tôi là<input list="dl-people" id="xa" placeholder="Gõ tên…" value="${a ? esc(pickLabel(a)) : ''}"></label>
      <label class="f">Người cần gọi<input list="dl-people" id="xb" placeholder="Gõ tên…" value="${b ? esc(pickLabel(b)) : ''}"></label>
      ${personDatalist()}
      <div class="tiny muted">Gõ vài chữ của tên rồi chọn trong danh sách gợi ý.</div>
    </div>
    <div id="xres"></div>
  </div>`;
  const run = () => {
    const ia = pickId($('#xa').value), ib = pickId($('#xb').value);
    const box = $('#xres');
    if (!ia || !ib) { box.innerHTML = '<div class="card pad muted">Chọn đủ hai người để xem kết quả.</div>'; return; }
    const r = F.relation(ia, ib);
    const A = F.person(ia), B = F.person(ib);
    box.innerHTML = `<div class="hero" style="padding:22px 24px"><div class="eyebrow">${esc(A.name)} gọi ${esc(B.name)} là</div>
      <h1 style="font-size:44px">${esc(r.aCallsB)}</h1>
      ${r.bCallsA ? `<p>${esc(B.name)} gọi ${esc(A.name)} là <b style="color:#fff">${esc(r.bCallsA)}</b>.</p>` : ''}</div>
      ${r.path.length ? `<div class="card pad" style="margin-top:12px"><div class="eyebrow" style="margin-bottom:8px">Đường quan hệ${r.lca ? ' — tổ chung: ' + esc(F.displayName(r.lca)) : ''}</div>
      ${r.path.map((p) => `<div class="row" style="padding:4px 0"><span style="width:9px;height:9px;border-radius:50%;background:${p.id === ia || p.id === ib ? 'var(--red)' : 'var(--gold)'}"></span><a href="#/nguoi/${p.id}">${esc(p.name)}</a><span class="tiny muted">${F.genLabel(F.genOf(p.id))}${p.order ? ', thứ ' + esc(F.thuName(p.order)) : ''}</span></div>`).join('')}</div>` : ''}`;
  };
  $('#xa').addEventListener('change', run); $('#xb').addEventListener('change', run);
  run();
}

// ---------------- Phả ký ----------------
function phaKy(el) {
  const s = state.settings;
  el.innerHTML = pageHead('Phả ký · Tộc ước', 'Lịch sử dòng họ và quy ước chung của con cháu.', can.admin() ? `<a class="btn" href="#/quan-tri/settings">${icon('edit', 18)}Sửa nội dung</a>` : '') + `
  <div class="grid2" style="align-items:start">
    <div class="card pad"><h3>Phả ký</h3><div class="bio">${esc(s.intro) || '<span class="muted">Chưa có nội dung. Admin chép lời tựa, lịch sử dòng họ vào phần Cài đặt.</span>'}</div></div>
    <div class="stack">
      <div class="card pad"><h3>Tộc ước</h3><div class="bio">${esc(s.tocUoc) || '<span class="muted">Chưa có nội dung.</span>'}</div></div>
      <div class="card pad"><h3>Địa danh</h3><div class="small" style="line-height:1.8">Theo phả cũ: <b>${esc(s.placeOld || '')}</b><br>Hiện nay: <b>${esc(s.placeNew || '')}</b></div>
        <div class="tiny muted" style="margin-top:6px">Từ 1/7/2025 tỉnh Bình Định nhập vào tỉnh Gia Lai — phả lưu cả tên cũ và mới.</div></div>
      <div class="card pad"><h3>Lễ trong năm</h3>${(s.events || []).map((e) => `<div class="row between" style="padding:6px 0;border-bottom:1px dashed var(--line)"><b>${esc(e.name)}</b><span class="small muted">${e.ld}/${e.lm} âm lịch</span></div>`).join('')}</div>
    </div>
  </div>`;
}

// ---------------- Khởi động ----------------
let shellBuilt = false;
// Màn hình chờ: giữ ít nhất 1,6 giây cho kịp xem câu đối, rồi mờ dần
function hideSplash() {
  const sp = document.getElementById('splash'); if (!sp || sp.dataset.done) return;
  sp.dataset.done = '1';
  const wait = Math.max(0, 1600 - (Date.now() - (window.__splashAt || 0)));
  setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 800); }, wait);
}
function rememberBrand() {
  const s = state.settings;
  try { localStorage.setItem(brandKey(), JSON.stringify({ name: s.familyName, place: [s.placeOld || s.place, s.tagline].filter(Boolean).join(' · '), left: s.cauDoiTrai, right: s.cauDoiPhai })); } catch (e) { /* */ }
}
onChange(() => {
  F.invalidate();
  if (!shellBuilt) { shell(); shellBuilt = true; rememberBrand(); hideSplash(); }
  else refreshChrome();
  const { path } = parseHash();
  // Không vẽ lại khi đang gõ trong biểu mẫu
  if (document.activeElement?.closest?.('#view form')) return;
  route();
});
window.addEventListener('hashchange', route);
init().catch((e) => {
  console.error(e); hideSplash();
  $('#app').innerHTML = `<div style="padding:40px;max-width:640px;margin:auto" class="card pad"><h2>Không kết nối được dữ liệu</h2><p>${esc(e.message)}</p><p class="small muted">Kiểm tra lại cấu hình Firebase trong js/config.js.</p></div>`;
});
