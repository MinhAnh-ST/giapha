// Bản đồ mộ phần, chi tiết mộ, ghim mộ bằng GPS, lộ trình Chạp mả
import { state, can, saveGrave, deleteGrave, submissions, visits, log, signIn } from './store.js';
import { MAP_CENTER } from './config.js';
import * as F from './family.js';
import { esc, $, $$, icon, toast, confirmBox, loadScript, loadCss, copyText, formData } from './util.js';
import { pageHead, personDatalist, pickLabel, pickId } from './app.js';
import { photoField, bindUploads, uploadPhoto, canUpload } from './admin.js';
import { todayLunar } from './lunar.js';

const LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
async function leaflet() { loadCss(LEAFLET + 'leaflet.css'); await loadScript(LEAFLET + 'leaflet.js'); return window.L; }
const dirUrl = (g) => `https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`;
const pinSvg = (fill, ring = '#fff') => `<svg class="gpin" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 35s12-11.5 12-20A12 12 0 0 0 2 15c0 8.5 12 20 12 20z" fill="${fill}" stroke="${ring}" stroke-width="2"/><circle cx="14" cy="14.5" r="4.2" fill="${ring}"/></svg>`;
const isFounder = (g) => (g.personIds || []).some((id) => { const p = F.person(id); return p && !F.parentOf(p); });
function baseLayers(L) {
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
  const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const sat = L.layerGroup([
    L.tileLayer(esri + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Ảnh vệ tinh © Esri' }),
    L.tileLayer(esri + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, opacity: 0.85 }),
    L.tileLayer(esri + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18 }),
  ]);
  return { osm, sat };
}
let baseChoice = 'sat';
try { baseChoice = localStorage.getItem('gp-base') || 'sat'; } catch (e) { /* */ }

/** Tạo bản đồ: nút Vệ tinh/Bản đồ to rõ, thước tỉ lệ, báo khi không tải được nền */
function makeMap(L, id, center, zoom) {
  const map = L.map(id, { zoomControl: false }).setView(center, zoom);
  L.control.zoom({ position: 'topleft', zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(map);
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);
  const layers = baseLayers(L);
  let cur = layers[baseChoice] || layers.sat;
  cur.addTo(map);
  const Seg = L.Control.extend({ onAdd() {
    const d = L.DomUtil.create('div', 'map-seg');
    d.innerHTML = `<button data-b="sat">Vệ tinh</button><button data-b="osm">Bản đồ</button>`;
    const mark = () => d.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.b === baseChoice));
    mark();
    L.DomEvent.disableClickPropagation(d);
    d.onclick = (e) => {
      const b = e.target.closest('[data-b]'); if (!b) return;
      baseChoice = b.dataset.b; try { localStorage.setItem('gp-base', baseChoice); } catch (x) { /* */ }
      map.removeLayer(cur); cur = layers[baseChoice]; cur.addTo(map); mark(); watch();
    };
    return d;
  } });
  new Seg({ position: window.innerWidth > 760 ? 'bottomleft' : 'topright' }).addTo(map);
  // Nếu sau vài giây không ô nền nào tải được: hiện lưới thay nền và lời nhắn
  let loaded = false, timer = null;
  const box = map.getContainer();
  const watch = () => {
    loaded = false; clearTimeout(timer);
    const tl = []; cur.eachLayer ? cur.eachLayer((l) => tl.push(l)) : tl.push(cur);
    tl.forEach((l) => l.once('tileload', () => { loaded = true; box.classList.remove('no-tiles'); box.querySelector('.map-note')?.remove(); }));
    timer = setTimeout(() => {
      if (loaded || !box.isConnected) return;
      box.classList.add('no-tiles');
      if (!box.querySelector('.map-note')) {
        const n = document.createElement('div'); n.className = 'map-note';
        n.innerHTML = '<b>Chưa tải được nền bản đồ.</b> Có thể do mất sóng, hoặc đang xem trong khung xem trước (bị chặn ảnh bản đồ). Vị trí các ghim vẫn đúng — bấm <b>Chỉ đường</b> để mở Google Maps.';
        box.appendChild(n);
      }
    }, 4000);
  };
  watch();
  return map;
}
const pinIcon = (L, html) => L.divIcon({ className: '', html, iconSize: [30, 38], iconAnchor: [15, 37] });

const dist = (a, b) => { const R = 6371e3, r = Math.PI / 180; const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const fmtDist = (m) => (m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km');
let myPos = null;

function locked(el) {
  el.innerHTML = pageHead('Bản đồ mộ phần') + `<div class="card pad stack" style="max-width:560px"><div>Bản đồ mộ phần chỉ dành cho con cháu đã đăng nhập.</div>${state.user ? `<div class="small muted">Tài khoản ${esc(state.user.email)} chưa được cấp quyền — nhờ trưởng tộc thêm vào.</div>` : `<button class="btn primary" id="lg" style="align-self:flex-start">${icon('login', 18)}Đăng nhập</button>`}</div>`;
  $('#lg', el) && ($('#lg', el).onclick = () => signIn());
}

// ---------------- Bản đồ ----------------
const M = { q: '', sel: null };
export async function renderGraveMap(el) {
  if (!can.seeGraves()) return locked(el);
  const missing = [...state.people.values()].filter((p) => !p.alive && !state.graves.some((g) => (g.personIds || []).includes(p.id)));
  el.innerHTML = pageHead('Bản đồ mộ phần', 'Vị trí và hình ảnh mộ các cụ — để con cháu đi tảo mộ không quên, không sót.',
    `<a class="btn" href="#/chap-ma">${icon('incense', 18)}Lộ trình Chạp mả</a>${can.member() ? `<a class="btn primary" href="#/mo-phan/ghim">${icon('pin', 18)}Ghim mộ mới</a>` : ''}`) + `
  <div class="map-wrap"><div id="map"></div>
    <div class="map-side" id="mside"></div></div>`;
  const L = await leaflet();
  if (!$('#map')) return;
  const map = makeMap(L, 'map', MAP_CENTER, 14);
  const markers = {};
  const gs = state.graves.filter((g) => g.lat && g.lng);
  gs.forEach((g) => {
    const m = L.marker([g.lat, g.lng], { icon: L.divIcon({ className: '', html: isFounder(g) ? pinSvg('#2B1D14', '#E7C27A') : pinSvg(g.type === 'gio' ? '#2F5D8A' : '#8E1B1B'), iconSize: [30, 38], iconAnchor: [15, 37] }) }).addTo(map);
    m.on('click', () => select(g.id));
    markers[g.id] = m;
  });
  // Tên mộ: hiện thường trực khi phóng gần, chỉ hiện khi rê chuột khi ở xa
  let perm = null;
  const labels = () => {
    const p = map.getZoom() >= 17;
    if (p === perm) return; perm = p;
    gs.forEach((g) => { const m = markers[g.id]; m.unbindTooltip(); m.bindTooltip(g.title.replace(/^Mộ (Thủy tổ — )?/, ''), { direction: 'top', offset: [0, -34], className: 'gl', permanent: p }); });
  };
  map.on('zoomend', labels); labels();
  const wide = window.innerWidth > 760;
  if (gs.length) map.fitBounds(L.latLngBounds(gs.map((g) => [g.lat, g.lng])), { paddingTopLeft: [70, 60], paddingBottomRight: [wide ? 370 : 30, wide ? 40 : 110], maxZoom: 17 });
  const temple = state.settings.temple;
  if (temple?.lat) L.marker([temple.lat, temple.lng], { icon: L.divIcon({ className: '', html: pinSvg('#B8862B', '#fff'), iconSize: [30, 38], iconAnchor: [15, 37] }) }).addTo(map).bindTooltip(temple.name || 'Từ đường', { className: 'gl' });
  let meDot = null;
  const LocBtn = L.Control.extend({ onAdd() { const b = L.DomUtil.create('button', 'btn sm'); b.innerHTML = icon('target', 16) + 'Vị trí của tôi'; b.style.margin = '0'; b.onclick = (e) => { L.DomEvent.stop(e); locate(); }; return b; } });
  new LocBtn({ position: window.innerWidth > 760 ? 'bottomleft' : 'topright' }).addTo(map);
  function locate() {
    if (!navigator.geolocation) return toast('Máy không hỗ trợ định vị', 'err');
    navigator.geolocation.getCurrentPosition((p) => {
      myPos = [p.coords.latitude, p.coords.longitude];
      if (meDot) meDot.remove();
      meDot = L.circleMarker(myPos, { radius: 8, color: '#fff', weight: 3, fillColor: '#2F6FD6', fillOpacity: 1 }).addTo(map);
      map.setView(myPos, 16); list();
    }, () => toast('Không lấy được vị trí — kiểm tra quyền định vị', 'err'), { enableHighAccuracy: true, timeout: 15000 });
  }
  const side = $('#mside');
  if (window.innerWidth <= 760) side.classList.add('min');
  side.addEventListener('click', (e) => { if (e.target.closest('[data-min]')) side.classList.toggle('min'); });
  function list() {
    const f = F.fold(M.q);
    let arr = gs.filter((g) => !f || F.fold(g.title + ' ' + (g.area || '')).includes(f));
    if (myPos) arr = arr.map((g) => ({ g, d: dist(myPos, [g.lat, g.lng]) })).sort((a, b) => a.d - b.d).map((x) => ({ ...x.g, _d: x.d }));
    side.innerHTML = `<div style="padding:12px 14px;border-bottom:1px solid var(--line-2)"><div class="row" style="flex-wrap:nowrap"><input class="inp" id="mq" placeholder="Tìm mộ theo tên, xứ đồng…" value="${esc(M.q)}" aria-label="Tìm mộ"><button class="btn sm side-tg" data-min aria-label="Thu gọn hoặc mở danh sách">Danh sách</button></div>
      <div class="tiny muted" style="margin-top:6px">${gs.length} mộ đã ghim${missing.length ? ` · <b style="color:var(--red)">${missing.length} người đã mất chưa có vị trí mộ</b>` : ''}</div></div>
      <div class="glist">${arr.map((g) => `<a href="#/mo-phan/${g.id}" data-g="${g.id}">${g.photos?.[0] ? `<img src="${esc(g.photos[0])}" alt="" style="width:46px;height:46px;border-radius:8px;object-fit:cover">` : `<span style="width:46px;height:46px;border-radius:8px;background:#EFE3C8;display:grid;place-items:center;color:var(--red)">${icon('pin')}</span>`}
        <span style="flex:1;min-width:0"><b style="display:block;font-size:14px">${esc(g.title)}</b><span class="tiny muted">${esc(g.area || '')}${g._d != null ? ' · cách ' + fmtDist(g._d) : ''}</span></span></a>`).join('') || '<div class="empty small">Chưa có mộ nào</div>'}</div>`;
    const mq = $('#mq', side);
    mq.oninput = () => { M.q = mq.value; const pos = mq.selectionStart; list(); const n = $('#mq', side); n.focus(); n.setSelectionRange(pos, pos); };
    side.querySelector('.glist').onclick = (e) => { const a = e.target.closest('[data-g]'); if (a && window.innerWidth > 760 && M.sel !== a.dataset.g) { e.preventDefault(); select(a.dataset.g); } };
  }
  function select(id) {
    const g = state.graves.find((x) => x.id === id); if (!g) return;
    M.sel = id;
    map.setView([g.lat, g.lng], Math.max(map.getZoom(), 17));
    const people = (g.personIds || []).map(F.person).filter(Boolean);
    side.classList.remove('min');
    side.innerHTML = `<div style="padding:12px 14px"><button class="btn sm ghost" id="back">${icon('back', 16)}Danh sách</button></div>
      ${g.photos?.[0] ? `<img src="${esc(g.photos[0])}" alt="Ảnh mộ" style="width:100%;height:170px;object-fit:cover">` : ''}
      <div style="padding:14px" class="stack">
        <div><div class="eyebrow">${esc(F.GRAVE_TYPES[g.type] || 'Mộ')}${g.area ? ' · ' + esc(g.area) : ''}</div><h3 style="font-size:18px;margin:4px 0 0">${esc(g.title)}</h3>
        ${people.map((p) => `<a class="small" href="#/nguoi/${p.id}">${esc(F.displayName(p))} — ${F.genLabel(F.genOf(p.id))}</a>`).join('<br>')}</div>
        ${g.directions ? `<div class="note small"><b>Đường đi:</b> ${esc(g.directions)}</div>` : ''}
        ${g.warn ? `<div class="note warn small">${esc(g.warn)}</div>` : ''}
        <a class="btn primary" target="_blank" rel="noopener" href="${dirUrl(g)}">${icon('nav', 18)}Chỉ đường (Google Maps)</a>
        <div class="row"><a class="btn sm" href="#/mo-phan/${g.id}">Chi tiết &amp; ảnh</a><button class="btn sm" id="share">Gửi vị trí</button></div>
      </div>`;
    $('#back', side).onclick = () => { M.sel = null; list(); };
    $('#share', side).onclick = () => copyText(`${g.title}\n${g.directions || ''}\nhttps://www.google.com/maps?q=${g.lat},${g.lng}`);
  }
  M.sel && state.graves.some((g) => g.id === M.sel) ? select(M.sel) : list();
  setTimeout(() => map.invalidateSize(), 100);
}

// ---------------- Chi tiết ----------------
export function renderGrave(el, q, id) {
  if (!can.seeGraves()) return locked(el);
  const g = state.graves.find((x) => x.id === id);
  if (!g) { el.innerHTML = '<div class="empty">Không tìm thấy ngôi mộ. <a href="#/mo-phan">Về bản đồ</a></div>'; return; }
  const people = (g.personIds || []).map(F.person).filter(Boolean);
  el.innerHTML = `<div class="row" style="margin-bottom:12px"><a class="btn sm ghost" href="#/mo-phan">${icon('back', 18)}Bản đồ mộ</a></div>
  <div class="profile">
    <div class="stack">
      <div class="photos" style="grid-template-columns:1fr">${g.photos?.[0] ? `<a href="${esc(g.photos[0])}" target="_blank" rel="noopener" style="aspect-ratio:4/3"><img src="${esc(g.photos[0])}" alt="Ảnh toàn cảnh ngôi mộ"></a>` : '<div class="ph" style="aspect-ratio:4/3">Chưa có ảnh</div>'}</div>
      ${g.photos?.length > 1 ? `<div class="photos">${g.photos.slice(1).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt=""></a>`).join('')}</div>` : ''}
      <a class="btn primary lg" target="_blank" rel="noopener" href="${dirUrl(g)}">${icon('nav', 18)}Chỉ đường</a>
      <button class="btn" id="share">${icon('zalo', 18)}Sao chép vị trí gửi Zalo</button>
      ${can.member() ? `<a class="btn" href="#/mo-phan/ghim?id=${g.id}">${icon('edit', 18)}${can.edit() ? 'Sửa / thêm ảnh' : 'Đề xuất sửa, thêm ảnh'}</a>` : ''}
      ${can.edit() ? `<button class="btn danger" id="del">${icon('trash', 18)}Xóa mộ này</button>` : ''}
    </div>
    <div class="stack">
      <div class="card pad">
        <div class="eyebrow">${esc(F.GRAVE_TYPES[g.type] || 'Mộ')}${g.area ? ' · ' + esc(g.area) : ''}</div>
        <h1 style="font-size:28px;color:var(--red);margin:6px 0 10px">${esc(g.title)}</h1>
        <div class="kv">
          <div>Người an táng</div><div>${people.map((p) => `<a href="#/nguoi/${p.id}">${esc(F.displayName(p))}</a> <span class="tiny muted">${F.genLabel(F.genOf(p.id))}${p.death?.ld ? ', kỵ ' + esc(F.lunarText(p.death)) : ''}</span>`).join('<br>') || '—'}</div>
          <div>Tọa độ</div><div>${(+g.lat).toFixed(5)}, ${(+g.lng).toFixed(5)}</div>
          ${g.directions ? `<div>Đường đi</div><div>${esc(g.directions)}</div>` : ''}
          ${g.note ? `<div>Ghi chú</div><div>${esc(g.note)}</div>` : ''}
        </div>
        ${g.warn ? `<div class="note warn" style="margin-top:12px"><b>Cần lưu ý:</b> ${esc(g.warn)}</div>` : ''}
      </div>
      <div class="card" style="height:300px;overflow:hidden"><div id="gmap" style="height:100%"></div></div>
    </div>
  </div>`;
  $('#share', el).onclick = () => copyText(`${g.title}\n${g.directions || ''}\nhttps://www.google.com/maps?q=${g.lat},${g.lng}`);
  $('#del', el) && ($('#del', el).onclick = async () => { if (await confirmBox('Xóa ngôi mộ khỏi bản đồ?', 'Xóa', true)) { await deleteGrave(g.id); await log('Xóa mộ', g.title); location.hash = '#/mo-phan'; } });
  leaflet().then((L) => {
    if (!$('#gmap')) return;
    const map = makeMap(L, 'gmap', [g.lat, g.lng], 18);
    L.marker([g.lat, g.lng], { icon: pinIcon(L, pinSvg('#8E1B1B')) }).addTo(map).bindTooltip(g.title, { permanent: true, direction: 'top', offset: [0, -34], className: 'gl' });
  });
}

// ---------------- Ghim / sửa mộ ----------------
export async function renderGravePin(el, q) {
  if (!can.member()) return locked(el);
  const old = q.id ? state.graves.find((g) => g.id === q.id) : null;
  const g = old ? JSON.parse(JSON.stringify(old)) : { personIds: [], type: 'xay', photos: [] };
  if (!old && q.person) g.personIds = [q.person];
  el.innerHTML = pageHead(old ? 'Sửa thông tin mộ' : 'Ghim mộ tại chỗ', old ? '' : 'Đứng ngay tại mộ, bấm “Lấy vị trí của tôi”, kéo ghim cho đúng rồi chụp ảnh. ' + (can.edit() ? '' : 'Trưởng tộc sẽ duyệt trước khi hiện lên bản đồ.')) + `
  <div class="grid2" style="align-items:start">
    <div class="stack">
      <div class="card" style="height:380px;overflow:hidden;position:relative"><div id="pmap" style="height:100%"></div></div>
      <div class="row"><button class="btn primary" id="gps">${icon('target', 18)}Lấy vị trí của tôi</button><span class="small muted" id="acc">${g.lat ? `${(+g.lat).toFixed(5)}, ${(+g.lng).toFixed(5)}` : 'Chưa có vị trí — bấm nút hoặc chạm lên bản đồ'}</span></div>
    </div>
    <form class="card pad stack" id="gf">
      <div class="f"><label for="gp-add">Người an táng (chọn trong gia phả)</label><div class="stack" id="gp-list" style="gap:6px"></div>
        <div class="row" style="flex-wrap:nowrap"><input list="dl-people" id="gp-add" placeholder="Gõ tên rồi chọn…" style="flex:1"><button type="button" class="btn sm" id="gp-btn">${icon('plus', 16)}Thêm</button></div></div>
      ${personDatalist()}
      <label class="f">Tên ngôi mộ<input name="title" value="${esc(g.title || '')}" placeholder="Tự điền theo người an táng"></label>
      <label class="f">Loại mộ<select name="type">${Object.entries(F.GRAVE_TYPES).map(([k, v]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="f">Xứ đồng / khu vực<input name="area" value="${esc(g.area || '')}" placeholder="VD: Xứ Gò Dài"></label>
      <label class="f">Mô tả đường đi<textarea name="directions" placeholder="VD: Từ đường liên xã rẽ vào lối đất cạnh cây me lớn, đi bộ 200 m…">${esc(g.directions || '')}</textarea></label>
      <label class="f">Tình trạng cần lưu ý<input name="warn" value="${esc(g.warn || '')}" placeholder="VD: Bia mờ chữ, cần sơn lại"></label>
      <div class="f"><span style="font-size:13px;font-weight:600;color:var(--ink-2)">Ảnh (mộ · bia · mốc rẽ vào · lối đi)</span>
        <div class="photos" id="ph"></div>
        <div class="row">${canUpload() ? `<label class="btn sm">${icon('camera', 16)}Chụp / chọn ảnh<input type="file" accept="image/*" multiple id="phin" hidden></label>` : ''}<input class="inp" id="phurl" placeholder="hoặc dán link ảnh" style="flex:1;min-width:160px"><button type="button" class="btn sm" id="phadd">Thêm link</button></div></div>
      <button class="btn primary lg">${icon('check', 18)}${can.edit() ? 'Lưu lên bản đồ' : 'Gửi trưởng tộc duyệt'}</button>
    </form>
  </div>`;
  const form = $('#gf', el);
  const drawPeople = () => {
    $('#gp-list', el).innerHTML = g.personIds.map((id, i) => { const p = F.person(id); return p ? `<div class="row between pill" style="border-radius:10px">${esc(F.displayName(p))} — ${F.genLabel(F.genOf(id))}<button type="button" class="icon-btn" data-rm="${i}" aria-label="Bỏ">${icon('x', 16)}</button></div>` : ''; }).join('');
    if (!form.title.value || form.title.dataset.auto) { const ps = g.personIds.map(F.person).filter(Boolean); form.title.value = ps.length ? 'Mộ ' + ps.map((p) => F.displayName(p)).join(' & ') : ''; form.title.dataset.auto = '1'; }
  };
  form.title.addEventListener('input', () => delete form.title.dataset.auto);
  if (!g.title) form.title.dataset.auto = '1';
  const drawPhotos = () => { $('#ph', el).innerHTML = g.photos.map((u, i) => `<div class="ph" style="position:relative"><img src="${esc(u)}" alt=""><button type="button" class="icon-btn" data-rp="${i}" aria-label="Bỏ ảnh" style="position:absolute;right:2px;top:2px;background:#fff;width:30px;height:30px">${icon('x', 14)}</button></div>`).join('') || '<div class="ph">Chưa có ảnh</div>'; };
  drawPeople(); drawPhotos();
  $('#gp-btn', el).onclick = () => { const id = pickId($('#gp-add', el).value); if (!id) return toast('Chọn tên trong danh sách gợi ý', 'err'); if (!g.personIds.includes(id)) g.personIds.push(id); $('#gp-add', el).value = ''; drawPeople(); };
  $('#gp-add', el).addEventListener('change', () => $('#gp-btn', el).click());
  $('#gp-list', el).onclick = (e) => { const b = e.target.closest('[data-rm]'); if (b) { g.personIds.splice(+b.dataset.rm, 1); drawPeople(); } };
  $('#ph', el).onclick = (e) => { const b = e.target.closest('[data-rp]'); if (b) { g.photos.splice(+b.dataset.rp, 1); drawPhotos(); } };
  $('#phadd', el).onclick = () => { const u = $('#phurl', el).value.trim(); if (/^https?:\/\//.test(u)) { g.photos.push(u); $('#phurl', el).value = ''; drawPhotos(); } else toast('Link ảnh phải bắt đầu bằng http', 'err'); };
  $('#phin', el) && ($('#phin', el).onchange = async (e) => {
    for (const f of e.target.files) { toast('Đang tải ảnh…'); try { g.photos.push(await uploadPhoto(f)); drawPhotos(); } catch (err) { toast(err.message, 'err'); } }
  });

  const L = await leaflet();
  if (!$('#pmap')) return;
  const start = g.lat ? [g.lat, g.lng] : (state.graves[0] ? [state.graves[0].lat, state.graves[0].lng] : MAP_CENTER);
  const map = makeMap(L, 'pmap', start, g.lat ? 18 : 15);
  // Các mộ đã ghim hiện mờ để dễ định hướng
  state.graves.filter((x) => x.lat && x.id !== g.id).forEach((x) => L.marker([x.lat, x.lng], { icon: pinIcon(L, pinSvg('#9C8466')), opacity: 0.75, interactive: false }).addTo(map));
  let mk = null, accC = null;
  const setPos = (lat, lng, acc) => {
    g.lat = +lat.toFixed(6); g.lng = +lng.toFixed(6);
    if (!mk) { mk = L.marker([g.lat, g.lng], { draggable: true, icon: L.divIcon({ className: '', html: pinSvg('#8E1B1B'), iconSize: [30, 38], iconAnchor: [15, 37] }) }).addTo(map); mk.on('dragend', () => { const p = mk.getLatLng(); setPos(p.lat, p.lng); }); }
    else mk.setLatLng([g.lat, g.lng]);
    $('#acc', el).innerHTML = `${acc ? `<b style="color:var(--ok)">GPS ±${Math.round(acc)} m</b> · ` : ''}${g.lat}, ${g.lng} · kéo ghim để chỉnh`;
  };
  if (g.lat) setPos(g.lat, g.lng);
  map.on('click', (e) => setPos(e.latlng.lat, e.latlng.lng));
  $('#gps', el).onclick = () => {
    if (!navigator.geolocation) return toast('Máy không hỗ trợ định vị', 'err');
    toast('Đang lấy vị trí… đứng yên vài giây');
    navigator.geolocation.getCurrentPosition((p) => {
      setPos(p.coords.latitude, p.coords.longitude, p.coords.accuracy); map.setView([g.lat, g.lng], 19);
      if (accC) accC.remove(); accC = L.circle([g.lat, g.lng], { radius: p.coords.accuracy, color: '#2F6FD6', weight: 1, fillOpacity: 0.12 }).addTo(map);
    }, (err) => toast('Không lấy được vị trí: ' + err.message, 'err'), { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!g.lat) return toast('Chưa có vị trí mộ', 'err');
    if (!g.personIds.length && !form.title.value.trim()) return toast('Chọn người an táng hoặc ghi tên mộ', 'err');
    const d = formData(form);
    const out = { ...g, ...d, title: d.title || 'Mộ chưa rõ tên', updatedAt: Date.now() };
    try {
      if (can.edit()) { const id = await saveGrave(out); await log(old ? 'Sửa mộ' : 'Ghim mộ', out.title); toast('Đã lưu'); location.hash = '#/mo-phan/' + id; }
      else { await submissions.put({ kind: 'grave', status: 'pending', createdAt: Date.now(), submitter: state.user?.name || state.user?.email, data: out }); toast('Đã gửi — chờ trưởng tộc duyệt'); location.hash = '#/mo-phan'; }
    } catch (err) { toast('Không lưu được: ' + err.message, 'err'); }
  };
}

// ---------------- Chạp mả ----------------
export async function renderChapMa(el) {
  if (!can.seeGraves()) return locked(el);
  const tl = todayLunar();
  const season = 'chapma-' + (tl.m >= 6 ? tl.y : tl.y - 1);
  const done = new Set(can.member() ? (await visits.list(season).catch(() => [])).map((v) => v.graveId) : []);
  const gs = state.graves;
  const areas = {};
  gs.forEach((g) => (areas[g.area || 'Khu khác'] ||= []).push(g));
  const missing = [...state.people.values()].filter((p) => !p.alive && !gs.some((g) => (g.personIds || []).includes(p.id)));
  const pct = gs.length ? Math.round((done.size / gs.length) * 100) : 0;
  el.innerHTML = '<div id="cm">' + pageHead('Chạp mả · tảo mộ', `Danh sách mộ theo xứ đồng. Ai dọn xong mộ nào thì đánh dấu để cả nhà biết, không sót mộ nào.`) + `
  <div class="hero" style="padding:22px 26px;margin-bottom:18px"><div class="eyebrow">Mùa Chạp mả năm ${esc(season.split('-')[1])}</div>
    <h1 style="font-size:40px">Đã viếng ${done.size} / ${gs.length} mộ</h1>
    <div class="progress" style="margin-top:12px;background:rgba(0,0,0,.25)"><i style="width:${pct}%"></i></div>
    <div class="row" style="margin-top:16px">${(() => { const next = gs.find((g) => !done.has(g.id)); return next ? `<a class="btn" target="_blank" rel="noopener" href="${dirUrl(next)}">${icon('nav', 18)}Chỉ đường mộ kế tiếp: ${esc(next.title)}</a>` : ''; })()}
    ${can.member() ? `<a class="btn" href="#/mo-phan/ghim">${icon('pin', 18)}Ghim mộ mới</a>` : ''}</div></div>
  <div class="grid2" style="align-items:start">
    ${Object.entries(areas).map(([a, list]) => `<div class="card"><div class="row between" style="padding:14px 16px;border-bottom:1px solid var(--line-2)"><h3 style="margin:0">${esc(a)}</h3><span class="tag ${list.every((g) => done.has(g.id)) ? 'ok' : ''}">${list.filter((g) => done.has(g.id)).length}/${list.length}</span></div>
      ${list.map((g) => `<div class="row" style="padding:10px 16px;border-bottom:1px solid var(--line-2);flex-wrap:nowrap">
        ${can.member() ? `<input type="checkbox" data-v="${g.id}" ${done.has(g.id) ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--red)" aria-label="Đã viếng ${esc(g.title)}">` : ''}
        <a href="#/mo-phan/${g.id}" style="flex:1;color:var(--ink);${done.has(g.id) ? 'text-decoration:line-through;opacity:.65' : ''}">${esc(g.title)}</a>
        ${g.warn ? `<span class="tag red" title="${esc(g.warn)}">Lưu ý</span>` : ''}
        <a class="btn sm" target="_blank" rel="noopener" href="${dirUrl(g)}" aria-label="Chỉ đường">${icon('nav', 16)}</a></div>`).join('')}</div>`).join('') || '<div class="empty">Chưa ghim mộ nào. Bấm “Ghim mộ mới” khi ra tới mộ.</div>'}
    ${missing.length ? `<div class="card pad"><h3>${missing.length} người đã mất chưa có vị trí mộ</h3><div class="small muted" style="margin-bottom:8px">Ai biết mộ ở đâu, ra tới nơi bấm “Ghim” để bổ sung.</div>
      ${missing.slice(0, 40).map((p) => `<div class="row between" style="padding:6px 0;border-bottom:1px dashed var(--line)"><a href="#/nguoi/${p.id}">${esc(F.displayName(p))}</a><span class="row"><span class="tiny muted">${F.genLabel(F.genOf(p.id))}</span>${can.member() ? `<a class="btn sm" href="#/mo-phan/ghim?person=${p.id}">Ghim</a>` : ''}</span></div>`).join('')}</div>` : ''}
  </div></div>`;
  $('#cm', el).onchange = async (e) => {
    const c = e.target.closest('[data-v]'); if (!c) return;
    try { await visits.set(season, c.dataset.v, c.checked); toast(c.checked ? 'Đã đánh dấu đã viếng' : 'Đã bỏ đánh dấu'); renderChapMa(el); }
    catch (err) { toast(err.message, 'err'); c.checked = !c.checked; }
  };
}
