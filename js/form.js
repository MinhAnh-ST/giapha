// Phiếu khai báo cả nhánh — người đại diện mở bằng link mời, không cần tài khoản.
// Chỉ hiện đúng phiếu: không menu, không danh sách cả họ; chỉ những người thuộc nhánh được mời.
import { state, can, invites, submissions } from './store.js';
import * as F from './family.js';
import { esc, $, icon, toast, confirmBox } from './util.js';
import { canChiYear } from './lunar.js';

const FIELDS = ['name', 'gender', 'birthYear', 'alive', 'deathDate', 'deathLd', 'deathLm', 'job', 'title', 'education', 'careerText', 'honors', 'phone', 'address', 'note', 'commonName'];
let seq = 0;
const nk = () => 'k' + (++seq);

/** Dựng cây phiếu từ một người đã có trong phả (gồm toàn bộ con cháu đã ghi) */
function fromPerson(p) {
  return {
    key: nk(), id: p.id, name: p.name, commonName: p.commonName || '', gender: p.gender, birthYear: p.birthYear || '', alive: p.alive !== false,
    deathDate: p.death?.date || '', deathLd: p.death?.ld || '', deathLm: p.death?.lm || '', job: p.job || '', title: p.title || '', education: p.education || '',
    careerText: F.careerText(p.career), honors: p.honors || '', phone: '', address: '', note: '',
    spouses: (p.spouses || []).map((s) => ({ sid: s.sid || '', role: s.role || '', name: s.name || '', origin: s.origin || '', birthYear: s.birthYear || '', job: s.job || '', alive: s.alive !== false, deathDate: s.death?.date || '', deathLd: s.death?.ld || '', deathLm: s.death?.lm || '' })),
    children: F.kids(p.id).map(fromPerson), open: false,
  };
}
const blank = (gender = 'nam') => ({ key: nk(), id: null, name: '', commonName: '', gender, birthYear: '', alive: true, deathDate: '', deathLd: '', deathLm: '', job: '', title: '', education: '', careerText: '', honors: '', phone: '', address: '', note: '', spouses: [], children: [], open: true, more: false });

function walk(n, fn, parent = null) { fn(n, parent); n.children.forEach((c) => walk(c, fn, n)); }
const count = (root) => { let p = 0, s = 0, nw = 0; walk(root, (n) => { p++; s += n.spouses.filter((x) => x.name).length; if (!n.id && n.name) nw++; }); return { p, s, nw }; };

/** Phẳng hóa để gửi (Firestore giới hạn độ sâu lồng nhau) */
function flatten(root) {
  const out = [];
  walk(root, (n, par) => {
    const c = { key: n.key, parentKey: par?.key || null, id: n.id || null, order: par ? par.children.indexOf(n) + 2 : null };
    FIELDS.forEach((f) => (c[f] = n[f]));
    c.spouses = n.spouses.filter((s) => s.name);
    out.push(c);
  });
  return out;
}

export async function renderKhaiBao(el, q, token) {
  el.innerHTML = '<div class="empty">Đang mở phiếu…</div>';
  const inv = await invites.get(token).catch(() => null);
  const anchor = inv?.anchorId ? F.person(inv.anchorId) : null;
  if (!inv || !inv.active || !anchor) {
    el.innerHTML = `<div class="card pad" style="max-width:560px;margin:30px auto;text-align:center"><h2 style="color:var(--red)">Link không còn dùng được</h2><p class="muted">Link mời này đã bị khóa hoặc không đúng. Xin trưởng tộc gửi lại link mới.</p></div>`;
    return;
  }
  const DKEY = 'gp-draft-' + token;
  let root = null, restored = false;
  try { const d = JSON.parse(localStorage.getItem(DKEY) || 'null'); if (d?.root?.id === anchor.id) { root = d.root; restored = true; walk(root, (n) => { seq = Math.max(seq, +String(n.key).slice(1) || 0); }); } } catch (e) { /* */ }
  if (!root) { root = fromPerson(anchor); root.open = true; }
  const byKey = () => { const m = new Map(); walk(root, (n, p) => m.set(n.key, { n, p })); return m; };
  let idx = byKey();
  const save = () => { try { localStorage.setItem(DKEY, JSON.stringify({ root, at: Date.now() })); } catch (e) { /* */ } };

  const spRow = (n, s, i) => {
    const husband = n.gender === 'nu';
    return `<div class="kb-sp">
      <div class="row" style="flex-wrap:nowrap;align-items:end">
        <label class="f" style="flex:none;width:118px">${husband ? 'Chồng (rể)' : 'Vợ (dâu)'}<select data-sp="${n.key}|${i}|role">${(husband ? ['Chồng'] : ['Chánh thất', 'Kế thất', 'Thứ thất']).map((r) => `<option ${s.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="f" style="flex:1;min-width:0">Họ tên<input data-sp="${n.key}|${i}|name" value="${esc(s.name)}" placeholder="${husband ? 'Tên chồng' : 'Tên vợ'}"></label>
        <button type="button" class="icon-btn" data-act="rmsp|${n.key}|${i}" aria-label="Bỏ dòng này">${icon('trash', 18)}</button>
      </div>
      <div class="grid3" style="margin-top:8px">
        <label class="f">Quê / họ gốc<input data-sp="${n.key}|${i}|origin" value="${esc(s.origin)}"></label>
        <label class="f">Năm sinh<input data-sp="${n.key}|${i}|birthYear" value="${esc(s.birthYear)}" inputmode="numeric"></label>
        <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" data-sp="${n.key}|${i}|alive" ${s.alive !== false ? 'checked' : ''}>Còn sống</label>
      </div>
      <div class="grid2" style="margin-top:8px"><label class="f">Nghề nghiệp<input data-sp="${n.key}|${i}|job" value="${esc(s.job || '')}"></label>
        ${s.alive === false ? `<label class="f">Ngày mất (dương lịch)<input type="date" data-sp="${n.key}|${i}|deathDate" value="${esc(s.deathDate || '')}"><small class="gio-hint" style="color:var(--ok)">${esc(F.gioHint(s.deathDate))}</small></label>` : ''}</div>
      ${s.alive === false ? `<div class="grid2" style="margin-top:6px"><label class="f">hoặc ngày giỗ âm<input data-sp="${n.key}|${i}|deathLd" value="${esc(s.deathLd || '')}" inputmode="numeric"></label><label class="f">tháng giỗ âm<input data-sp="${n.key}|${i}|deathLm" value="${esc(s.deathLm || '')}" inputmode="numeric"></label></div>` : ''}
    </div>`;
  };

  const nodeHTML = (n, par, depth) => {
    const i = par ? par.children.indexOf(n) : 0;
    const label = par ? `Con thứ ${F.thuName(i + 2)} của ${par.name || '…'}` : 'Người đứng đầu nhánh';
    const k = n.key, v = (f) => esc(n[f] ?? '');
    const sum = [n.birthYear && 'sinh ' + n.birthYear, !n.alive && 'đã mất', n.spouses.filter((s) => s.name).map((s) => s.name).join(', '), n.children.length && n.children.length + ' con'].filter(Boolean).join(' · ');
    return `<div class="kb-node d${Math.min(depth, 5)}" data-node="${k}">
      <div class="kb-head" data-act="toggle|${k}">
        <span class="kb-av ${n.gender === 'nu' ? 'nu' : ''}">${esc((n.name || '?').split(' ').pop().charAt(0))}</span>
        <span style="flex:1;min-width:0"><span class="tiny muted">${esc(label)}</span><b style="display:block">${esc(n.name || 'Người chưa có tên')}</b>${!n.open && sum ? `<span class="tiny muted">${esc(sum)}</span>` : ''}</span>
        ${n.id ? '<span class="tag">Đã có trong phả</span>' : '<span class="tag ok">Mới</span>'}
        <span class="kb-chev">${icon(n.open ? 'collapse' : 'expand', 18)}</span>
      </div>
      ${n.open ? `<div class="kb-body">
        <div class="grid2">
          <label class="f">Họ và tên *<input data-k="${k}|name" value="${v('name')}" placeholder="Họ tên khai sinh"></label>
          <label class="f">Tên thường gọi<input data-k="${k}|commonName" value="${v('commonName')}" placeholder="VD: Hai Hùng"></label>
        </div>
        <div class="grid3" style="margin-top:10px">
          <label class="f">Giới tính<select data-k="${k}|gender"><option value="nam" ${n.gender !== 'nu' ? 'selected' : ''}>Nam</option><option value="nu" ${n.gender === 'nu' ? 'selected' : ''}>Nữ</option></select></label>
          <label class="f">Năm sinh<input data-k="${k}|birthYear" value="${v('birthYear')}" inputmode="numeric"><small>${n.birthYear > 1000 ? 'Năm ' + canChiYear(+n.birthYear) : ''}</small></label>
          <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" data-k="${k}|alive" ${n.alive ? 'checked' : ''}>Còn sống</label>
        </div>
        ${!n.alive ? `<div class="kb-death">
          <label class="f">Ngày mất (dương lịch)<input type="date" data-k="${k}|deathDate" value="${v('deathDate')}"><small class="gio-hint" style="color:var(--ok);font-weight:600">${esc(F.gioHint(n.deathDate))}</small></label>
          <div class="tiny muted" style="margin:8px 0 4px">Không nhớ ngày dương? Ghi thẳng ngày giỗ âm lịch:</div>
          <div class="grid2"><label class="f">Ngày giỗ (âm)<input data-k="${k}|deathLd" value="${v('deathLd')}" inputmode="numeric"></label><label class="f">Tháng giỗ (âm)<input data-k="${k}|deathLm" value="${v('deathLm')}" inputmode="numeric"></label></div>
        </div>` : ''}
        <div class="grid2" style="margin-top:10px">
          <label class="f">Nghề nghiệp<input data-k="${k}|job" value="${v('job')}"></label>
          <label class="f">Điện thoại / Zalo <small>(chỉ người trong họ thấy)</small><input data-k="${k}|phone" value="${v('phone')}" inputmode="tel"></label>
        </div>
        ${n.more ? `<div class="stack" style="margin-top:10px;gap:10px">
          <div class="grid2"><label class="f">Chức danh / chức vụ<input data-k="${k}|title" value="${v('title')}"></label><label class="f">Học vấn<input data-k="${k}|education" value="${v('education')}"></label></div>
          <label class="f">Nơi ở hiện nay <small>(chỉ người trong họ thấy)</small><input data-k="${k}|address" value="${v('address')}"></label>
          <label class="f">Quá trình công tác <small>(mỗi dòng một giai đoạn, VD: 1990-2010: Trường THCS Hoài Thanh, hiệu trưởng)</small><textarea data-k="${k}|careerText" rows="3">${v('careerText')}</textarea></label>
          <label class="f">Công trạng · khen thưởng<textarea data-k="${k}|honors" rows="2">${v('honors')}</textarea></label>
          <label class="f">Ghi chú cho trưởng tộc <small>(sai sót cần sửa, nơi an táng…)</small><textarea data-k="${k}|note" rows="2">${v('note')}</textarea></label>
        </div>` : `<button type="button" class="btn sm ghost kb-more" data-act="more|${k}">${icon('plus', 16)}Thêm chi tiết: chức danh, học vấn, công tác, công trạng…</button>`}
        <div class="kb-sec">${n.spouses.map((s, j) => spRow(n, s, j)).join('')}
          <button type="button" class="btn sm" data-act="addsp|${k}">${icon('plus', 16)}${n.gender === 'nu' ? 'Thêm chồng (rể)' : 'Thêm vợ (dâu)'}</button></div>
        ${par && !n.id ? `<div class="row end" style="margin-top:10px"><button type="button" class="btn sm ghost" data-act="up|${k}" ${i === 0 ? 'disabled' : ''}>↑ Lên</button><button type="button" class="btn sm ghost" data-act="down|${k}" ${i >= par.children.length - 1 ? 'disabled' : ''}>↓ Xuống</button><button type="button" class="btn sm danger" data-act="rm|${k}">${icon('trash', 16)}Bỏ người này</button></div>` : ''}
      </div>` : ''}
      <div class="kb-kids">
        ${n.children.map((c) => nodeHTML(c, n, depth + 1)).join('')}
        <button type="button" class="btn sm kb-addkid" data-act="addkid|${k}">${icon('plus', 16)}Thêm con của ${esc(n.name || 'người này')}</button>
      </div>
    </div>`;
  };

  const draw = () => {
    idx = byKey();
    const c = count(root);
    $('#kb-tree', el).innerHTML = nodeHTML(root, null, 0);
    $('#kb-count', el).textContent = `${c.p} người · ${c.s} dâu/rể · ${c.nw} người mới`;
    save();
  };

  el.innerHTML = `<div class="kb-wrap">
  <div class="hero" style="padding:22px 24px;margin-bottom:14px"><div class="eyebrow">${esc(state.settings.familyName)} — ${esc(state.settings.place)}</div>
    <h1 style="font-size:38px">Phiếu khai báo gia đình</h1>
    <p>Nhánh của <b style="color:#fff">${esc(F.displayName(anchor))}</b>. Một người đại diện điền cho cả nhà: con, cháu, chắt, dâu, rể. Những người đã có trong phả hiện sẵn — sửa nếu sai, bổ sung chỗ thiếu.</p></div>
  ${restored ? `<div class="note" style="margin-bottom:12px">Đã mở lại bản đang điền dở trên máy này. <button type="button" class="btn sm ghost" id="kb-reset">Bỏ bản nháp, làm lại từ đầu</button></div>` : ''}
  <div class="note small" style="margin-bottom:14px">Bấm vào tên từng người để mở ra điền. Bấm <b>“Thêm con của …”</b> để khai đời sau. Phiếu tự lưu trên máy, tắt máy mở lại vẫn còn. Trưởng tộc duyệt xong mới ghi vào gia phả.</div>
  <form id="kb" autocomplete="off">
    <div id="kb-tree"></div>
    <fieldset style="margin-top:16px"><legend>Người điền phiếu</legend><div class="grid2">
      <label class="f">Họ tên người điền *<input id="kb-sub" required></label>
      <label class="f">Số điện thoại để trưởng tộc hỏi lại<input id="kb-contact" inputmode="tel"></label></div>
      <label class="chk" style="margin-top:12px"><input type="checkbox" id="kb-ok" required>Tôi đồng ý cho hiện tên, đời, quan hệ trong gia phả của họ. Số điện thoại, nơi ở chỉ người trong họ xem được.</label>
    </fieldset>
    <div class="kb-bar"><span class="small" id="kb-count"></span><button class="btn primary lg">${icon('check', 18)}Gửi phiếu cho trưởng tộc</button></div>
  </form></div>`;
  draw();

  const form = $('#kb', el);
  // Gõ ngày mất dương lịch → hiện và tự điền ngày giỗ âm lịch
  const gioFill = (t, obj) => {
    const x = F.deathFromDate(t.value);
    const h = t.closest('label').querySelector('.gio-hint'); if (h) h.textContent = F.gioHint(t.value);
    if (!x) return;
    obj.deathLd = x.ld; obj.deathLm = x.lm;
    const box = t.closest('.kb-death, .kb-sp');
    box?.querySelectorAll('input').forEach((inp) => { const name = (inp.dataset.k || inp.dataset.sp || '').split('|').pop(); if (name === 'deathLd') inp.value = x.ld; if (name === 'deathLm') inp.value = x.lm; });
  };
  form.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.k) {
      const [key, f] = t.dataset.k.split('|'); const n = idx.get(key)?.n; if (!n) return;
      n[f] = t.type === 'checkbox' ? t.checked : t.value;
      if (f === 'name') {
        const h = t.closest('.kb-node').querySelector('.kb-head b'); if (h) h.textContent = t.value || 'Người chưa có tên';
        const ak = el.querySelector(`[data-act="addkid|${key}"]`); if (ak) ak.lastChild.textContent = 'Thêm con của ' + (t.value || 'người này');
        const c = count(root); $('#kb-count', el).textContent = `${c.p} người · ${c.s} dâu/rể · ${c.nw} người mới`;
      }
      if (f === 'deathDate') gioFill(t, n);
      if (['alive', 'gender'].includes(f)) draw();
      save();
    } else if (t.dataset.sp) {
      const [key, i, f] = t.dataset.sp.split('|'); const n = idx.get(key)?.n; if (!n) return;
      n.spouses[+i][f] = t.type === 'checkbox' ? t.checked : t.value; save();
      if (f === 'deathDate') gioFill(t, n.spouses[+i]);
      if (f === 'alive') draw();
      if (f === 'name') { const c = count(root); $('#kb-count', el).textContent = `${c.p} người · ${c.s} dâu/rể · ${c.nw} người mới`; }
    }
  });
  form.addEventListener('change', (e) => { if (e.target.dataset.k?.endsWith('|gender')) draw(); });
  form.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    if (b.tagName === 'DIV' && e.target.closest('input,select,textarea,button')) return;
    const [act, key, i] = b.dataset.act.split('|');
    const it = idx.get(key); if (!it) return;
    const { n, p } = it;
    if (act === 'toggle') n.open = !n.open;
    if (act === 'more') n.more = true;
    if (act === 'addsp') n.spouses.push({ role: n.gender === 'nu' ? 'Chồng' : (n.spouses.length ? 'Kế thất' : 'Chánh thất'), name: '', origin: '', birthYear: '', alive: true });
    if (act === 'rmsp') n.spouses.splice(+i, 1);
    if (act === 'addkid') { n.children.push(blank()); n.open = false; }
    if (act === 'rm') { if (n.name && !(await confirmBox(`Bỏ ${n.name}${n.children.length ? ' và các con đã khai' : ''} khỏi phiếu?`, 'Bỏ', true))) return; p.children.splice(p.children.indexOf(n), 1); }
    if (act === 'up' || act === 'down') { const a = p.children, j = a.indexOf(n), t = act === 'up' ? j - 1 : j + 1; if (t >= 0 && t < a.length) [a[j], a[t]] = [a[t], a[j]]; }
    draw();
    if (act === 'addkid') setTimeout(() => { const last = n.children.at(-1); el.querySelector(`[data-k="${last.key}|name"]`)?.focus(); }, 30);
  });
  $('#kb-reset', el) && ($('#kb-reset', el).onclick = () => { try { localStorage.removeItem(DKEY); } catch (e) { /* */ } renderKhaiBao(el, q, token); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let missing = null;
    walk(root, (n) => { if (!missing && !n.name.trim()) missing = n; });
    if (missing) { missing.open = true; draw(); toast('Còn người chưa ghi tên — điền tên hoặc bấm “Bỏ người này”', 'err'); el.querySelector(`[data-k="${missing.key}|name"]`)?.focus(); return; }
    const btn = form.querySelector('.kb-bar .primary'); btn.disabled = true;
    const subName = $('#kb-sub', el).value.trim();
    try {
      await submissions.put({ kind: 'branch', status: 'pending', inviteId: inv.id, createdAt: Date.now(), submitter: subName, contact: $('#kb-contact', el).value.trim(), data: { anchorId: anchor.id, nodes: flatten(root) } });
      try { localStorage.removeItem(DKEY); } catch (x) { /* */ }
      const c = count(root);
      el.innerHTML = `<div class="card pad" style="max-width:560px;margin:30px auto;text-align:center"><div style="color:var(--ok)">${icon('check', 48)}</div><h2 style="color:var(--red);margin:8px 0">Đã gửi phiếu</h2><p>Cảm ơn ${esc(subName)}. Phiếu gồm ${c.p} người, ${c.s} dâu/rể. Trưởng tộc sẽ xem và ghi vào gia phả.</p><p class="small muted">Cần bổ sung thêm thì mở lại đúng link này.</p></div>`;
    } catch (err) { btn.disabled = false; toast('Chưa gửi được: ' + err.message, 'err'); }
  });
}
