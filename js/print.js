// In phả đồ (khung, băng chữ, câu đối) và thẻ mã QR
import { state } from './store.js';
import * as F from './family.js';
import { esc, $, icon, toast, loadScript, download } from './util.js';
import { pageHead, personDatalist, pickId, pickLabel } from './app.js';
import { computeLayout, stageHTML } from './tree.js';
import { qrSvg } from './admin.js';
import { decoratedSheet, simpleSheet, curveText, fitText } from './decor.js';

const P = { branch: '', from: null, to: 0, spouses: true, meta: true, photos: false, orient: 'auto', paper: 'A3', frame: 'tranh' };
// [rộng px, cao px, tên, rộng mm, cao mm] — trình duyệt không hiểu tên A2/A1/A0 nên phải ghi kích thước mm
const PAPER = { A3: [1500, 1040, 'A3', 420, 297], A2: [2120, 1500, 'A2', 594, 420], A1: [3000, 2120, 'A1', 841, 594], A0: [4240, 3000, 'A0', 1189, 841] };
let SHEET = { w: 1500, h: 1040 };
const words = (t) => (t || '').split(/\s+/).filter(Boolean).map((w) => `<span>${esc(w)}</span>`).join('');

const cloud = (flip) => `<svg width="120" height="60" viewBox="0 0 120 60" fill="none" stroke="#B8862B" stroke-width="2.2" style="${flip ? 'transform:scaleX(-1)' : ''}" aria-hidden="true"><path d="M6 46c0-10 9-17 19-14 2-12 15-19 27-13 7-10 23-10 30 0 9-5 21 0 22 11 9 0 14 8 12 16"/><path d="M26 46c1-6 7-9 12-7M60 30c4-4 11-4 15 0M92 40c3-4 9-5 13-2"/><path d="M2 54h116"/></svg>`;

export function renderPrint(el) {
  const branches = [...new Set([...state.people.values()].map((p) => F.branchOf(p.id)).filter(Boolean))];
  const mg = F.maxGen();
  if (!P.to) P.to = mg;
  if (P.from === null) P.from = F.minGen();
  const gr = F.genRange();
  el.innerHTML = `<div class="no-print">${pageHead('In phả đồ', '')}
    <div class="card pad row" style="margin-bottom:16px">
      <select class="inp" style="width:auto" id="pb" aria-label="Phái"><option value="">Toàn tộc</option>${branches.map((b) => `<option ${P.branch === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
      <label class="small">Từ <select class="inp" style="width:auto" id="pf">${gr.map((g) => `<option value="${g}" ${P.from === g ? 'selected' : ''}>${F.genLabel(g)}</option>`).join('')}</select></label>
      <label class="small">đến <select class="inp" style="width:auto" id="pt">${gr.map((g) => `<option value="${g}" ${P.to === g ? 'selected' : ''}>${F.genLabel(g)}</option>`).join('')}</select></label>
      <label class="chk small"><input type="checkbox" id="ps" ${P.spouses ? 'checked' : ''}>Vợ / chồng</label>
      <label class="chk small"><input type="checkbox" id="pm" ${P.meta ? 'checked' : ''}>Năm sinh · kỵ nhật</label>
      <label class="small">Khổ giấy <select class="inp" style="width:auto" id="pz">${Object.keys(PAPER).map((k) => `<option ${P.paper === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="small">Khung <select class="inp" style="width:auto" id="pk">${[['tranh', 'Tranh rồng phượng'], ['gon', 'Viền gọn (chữ to hơn)']].map(([v, l]) => `<option value="${v}" ${P.frame === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="small">Hướng cây <select class="inp" style="width:auto" id="po">${[['auto', 'Tự chọn cho vừa'], ['v', 'Dọc'], ['h', 'Ngang']].map(([v, l]) => `<option value="${v}" ${P.orient === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <span style="margin-left:auto" class="row"><button class="btn" id="png">${icon('download', 18)}Tải ảnh PNG</button><button class="btn primary" id="prt">${icon('print', 18)}In / Lưu PDF</button></span>
    </div><div id="pwarn"></div></div>
    <div id="pwrap" style="width:100%;overflow:hidden"><div id="pscale" style="transform-origin:0 0;width:${SHEET.w}px"></div></div>`;
  const draw = () => {
    const pz = PAPER[P.paper]; SHEET = { w: pz[0], h: pz[1] };
    let ps = document.getElementById('page-size'); if (!ps) { ps = document.createElement('style'); ps.id = 'page-size'; document.head.appendChild(ps); }
    // Phóng tờ phả đồ cho khít đúng một trang giấy (lề 0), không bị chia 2–3 trang
    const fitPage = Math.min((pz[3] * 96 / 25.4) / pz[0], (pz[4] * 96 / 25.4) / pz[1]) * 0.99;
    ps.textContent = `@page{size:${pz[3]}mm ${pz[4]}mm;margin:0}
      @media print{html,body{margin:0!important;padding:0!important;width:${pz[3]}mm;height:${pz[4]}mm;overflow:hidden}
        .main,.content,#view{margin:0!important;padding:0!important;min-height:0!important}
        #pwrap{width:auto!important;height:${pz[4]}mm!important;overflow:hidden!important}
        #pscale{transform:scale(${fitPage})!important;transform-origin:0 0!important}
        #sheet{page-break-inside:avoid;break-inside:avoid}}`;
    $('#pscale').style.width = SHEET.w + 'px';
    const roots = P.branch ? [...state.people.values()].filter((p) => F.branchOf(p.id) === P.branch && F.branchOf(p.parentId) !== P.branch) : F.idx().roots;
    const s = SHEET;
    const s2 = state.settings;
    // Vùng đặt cây do khung trang trí quy định
    const make = P.frame === 'gon' ? simpleSheet : decoratedSheet;
    const probe = make({ w: s.w, h: s.h, title: '' });
    const aw = probe.area.w - 20, ah = probe.area.h - 10;
    const base = { roots, spouses: P.spouses, genFrom: P.from, genTo: Math.max(P.from, P.to) };
    const lay = (h) => computeLayout(h ? { ...base, horizontal: true, dim: { cw: 186, sw: 180, h: 33, gyH: 24, gap: 2 } } : { ...base, dim: { cw: 82, sw: 76, h: 66, gy: 40, gx: 8, gap: 4 } });
    const fitK = (L) => Math.min(1.8, aw / Math.max(1, L.width), ah / Math.max(1, L.height));
    let L;
    if (P.orient === 'auto') { const a = lay(false), b = lay(true); L = fitK(b) * 13.5 >= fitK(a) * 11.5 ? b : a; } // so theo cỡ chữ thật khi in else L = lay(P.orient === 'h');
    const k = fitK(L);
    $('#pwarn').innerHTML = '';
    const tree = `<div style="position:relative;width:${L.width * k}px;height:${L.height * k}px"><div class="stage" style="width:${L.width}px;height:${L.height}px;transform:scale(${k})">${stageHTML(L, { spouses: P.spouses, compact: true, line: L.H, meta: P.meta ? undefined : '' })}</div></div>`;
    const sheet = make({
      w: s.w, h: s.h, title: 'Gia Phả ' + (s2.familyName || ''),
      chi: s2.printSub || '',
      subtitle: `${s2.placeOld || s2.place} · Thủy tổ ${String(s2.founder || '').replace(/^Ngài\s+/, '')}${P.branch ? ' · ' + P.branch : ''} · ${F.genLabel(P.from)} – ${F.genLabel(Math.max(P.from, P.to))}`,
      left: s2.cauDoiTrai, right: s2.cauDoiPhai, body: tree,
      footer: `${state.people.size} người trong phả`,
    });
    $('#pscale').innerHTML = sheet.html;
    const bend = () => { curveText(document.querySelector('#sheet .ps-ttl')); document.querySelectorAll('#sheet .ps-cd.poem').forEach((b) => fitText(b, s.w * 0.03)); };
    bend(); document.fonts?.ready.then(bend);
    fit();
  };
  const fit = () => { const w = $('#pwrap')?.clientWidth || SHEET.w; const sc = Math.min(1, w / SHEET.w); $('#pscale').style.transform = `scale(${sc})`; $('#pwrap').style.height = SHEET.h * sc + 'px'; };
  const bind = (id, fn) => ($(id).onchange = (e) => { fn(e.target); draw(); });
  bind('#pb', (t) => (P.branch = t.value)); bind('#pf', (t) => (P.from = +t.value)); bind('#pt', (t) => (P.to = +t.value));
  bind('#ps', (t) => (P.spouses = t.checked)); bind('#pm', (t) => (P.meta = t.checked)); bind('#po', (t) => (P.orient = t.value)); bind('#pz', (t) => (P.paper = t.value)); bind('#pk', (t) => (P.frame = t.value));
  $('#prt').onclick = () => {
    const sc = $('#pscale'); const old = sc.style.transform; sc.style.transform = 'none'; $('#pwrap').style.height = 'auto';
    const after = () => { sc.style.transform = old; fit(); window.removeEventListener('afterprint', after); };
    window.addEventListener('afterprint', after); window.print();
  };
  $('#png').onclick = async () => {
    toast('Đang tạo ảnh…');
    try {
      await loadScript('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js');
      const sc = $('#pscale'); const old = sc.style.transform; sc.style.transform = 'none';
      // Ảnh PNG đủ nét để in: khoảng 150 điểm ảnh mỗi inch theo khổ giấy đang chọn
      const pz = PAPER[P.paper], scale = Math.max(1.5, Math.min(3, (pz[3] / 25.4 * 150) / pz[0]));
      const canvas = await window.html2canvas($('#sheet'), { scale, backgroundColor: null, useCORS: true });
      sc.style.transform = old;
      canvas.toBlob((b) => download(`pha-do-${F.fold(state.settings.familyName).replace(/\s+/g, '-')}.png`, b), 'image/png');
    } catch (e) { toast('Không tạo được ảnh: ' + e.message, 'err'); }
  };
  window._pfit = fit;
  if (!window._pfitBound) { window._pfitBound = true; window.addEventListener('resize', () => document.getElementById('pscale') && window._pfit?.()); }
  draw();
}

export async function renderQR(el, q) {
  const base = location.href.split('#')[0];
  const pid = q.p && F.person(q.p) ? q.p : null;
  const url = pid ? base + '#/nguoi/' + pid : base;
  const s = state.settings;
  const p = pid && F.person(pid);
  el.innerHTML = `<div class="no-print">${pageHead('Thẻ mã QR', '')}
    <div class="card pad row" style="margin-bottom:18px">
      <label class="f" style="flex:1;min-width:240px">Mã riêng cho một người (để trống = cả gia phả)<input list="dl-people" id="qp" value="${p ? esc(pickLabel(p)) : ''}" placeholder="Gõ tên…"></label>${personDatalist()}
      <button class="btn" id="qsvg" style="align-self:end">${icon('download', 18)}Tải mã QR (SVG)</button>
      <button class="btn primary" id="qprint" style="align-self:end">${icon('print', 18)}In thẻ</button>
    </div></div>
  <div class="qr-card"><div class="in">
    <div class="eyebrow">Tộc phả</div>
    <div style="font-family:var(--script);font-size:44px;color:var(--red);font-weight:700;line-height:1">${esc(s.familyName)}</div>
    <div style="font-family:var(--serif);color:var(--gold-ink)">${esc(p ? F.displayName(p) + ' — Đời ' + F.genOf(p.id) : s.placeOld || s.place)}</div>
    <div id="qrbox" style="min-height:220px">Đang tạo mã…</div>
    <div style="font-weight:700;font-size:17px">Quét để xem ${p ? 'hồ sơ' : 'gia phả'}</div>
    <div class="small muted" style="word-break:break-all">${esc(url.replace(/^https?:\/\//, ''))}</div>
    ${!p && s.events?.[0] ? `<div class="small" style="color:var(--ink-2)">${esc(s.events[0].name)}: ${s.events[0].ld} tháng ${s.events[0].lm} âm lịch${s.temple?.name ? ' · ' + esc(s.temple.name) : ''}</div>` : ''}
  </div></div>`;
  let svg = '';
  try { svg = await qrSvg(url); $('#qrbox', el).innerHTML = svg; } catch (e) { $('#qrbox', el).textContent = 'Không tạo được mã QR (cần mạng để tải thư viện).'; }
  $('#qp', el).onchange = (e) => { const id = pickId(e.target.value); location.hash = '#/the-qr' + (id ? '?p=' + id : ''); };
  $('#qprint', el).onclick = () => window.print();
  $('#qsvg', el).onclick = () => svg && download('ma-qr-gia-pha.svg', svg, 'image/svg+xml');
}
