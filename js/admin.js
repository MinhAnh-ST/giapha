// Quản trị: sửa người, duyệt phiếu, link mời, phân quyền, cài đặt, nhập/xuất dữ liệu, nhật ký
import { readStats, state, can, savePerson, saveSettings, saveGrave, submissions, invites, members, log, listLog, exportAll, importAll, bulkPeople, newId, compressImage, chunkSizes } from './store.js';
import { CLOUDINARY, DEFAULT_SETTINGS } from './config.js';
import * as F from './family.js';
import { esc, $, $$, icon, toast, modal, closeModal, confirmBox, formData, download, copyText, ago, loadScript } from './util.js';
import { pageHead, personDatalist, pickLabel, pickId } from './app.js';
import { canChiYear } from './lunar.js';

// ---------------- Ảnh ----------------
export const canUpload = () => !!(CLOUDINARY.cloudName && CLOUDINARY.uploadPreset) || state.mode === 'demo';
export async function uploadPhoto(file) {
  const blob = await compressImage(file);
  if (state.mode === 'demo' && !CLOUDINARY.cloudName) {
    // Demo: lưu ảnh thu nhỏ ngay trong trình duyệt
    const small = await compressImage(new File([blob], 'a.jpg'), 480, 0.7);
    return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(small); });
  }
  const fd = new FormData();
  fd.append('file', blob, 'photo.jpg'); fd.append('upload_preset', CLOUDINARY.uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, { method: 'POST', body: fd });
  if (!res.ok) throw new Error('Tải ảnh lên không được (' + res.status + ')');
  return (await res.json()).secure_url;
}
export function photoField(name, value, label = 'Ảnh') {
  return `<div class="f"><label for="f-${name}">${label}</label><div class="row" style="flex-wrap:nowrap"><input id="f-${name}" name="${name}" value="${esc(value || '')}" placeholder="Dán đường link ảnh…" style="flex:1">
    ${canUpload() ? `<label class="btn sm" style="flex:none">${icon('camera', 16)}Chọn ảnh<input type="file" accept="image/*" data-up="${name}" hidden></label>` : ''}</div></div>`;
}
export function bindUploads(root) {
  $$('input[data-up]', root).forEach((inp) => inp.addEventListener('change', async () => {
    const f = inp.files[0]; if (!f) return;
    const target = root.querySelector(`input[name="${inp.dataset.up}"]`);
    toast('Đang tải ảnh…');
    try { target.value = await uploadPhoto(f); toast('Đã tải ảnh'); } catch (e) { toast(e.message, 'err'); }
  }));
}

// ---------------- Sửa / thêm người ----------------
const spouseRow = (s, i) => `<div class="card pad" style="padding:12px;background:#FFFDF7" data-sp="${i}">
  <input type="hidden" name="spouses.${i}.sid" value="${esc(s.sid || '')}">
  <div class="grid3">
    <label class="f">Vai<select name="spouses.${i}.role">${F.SPOUSE_ROLES.map((r) => `<option ${s.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <label class="f">Họ tên<input name="spouses.${i}.name" value="${esc(s.name || '')}" required></label>
    <label class="f">Quê / họ gốc<input name="spouses.${i}.origin" value="${esc(s.origin || '')}"></label>
  </div>
  <div class="grid3" style="margin-top:8px">
    <label class="f">Năm sinh<input name="spouses.${i}.birthYear" data-num value="${s.birthYear || ''}" inputmode="numeric"></label>
    <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="spouses.${i}.alive" data-spalive ${s.alive !== false ? 'checked' : ''}>Còn sống</label>
    <button type="button" class="btn sm danger" data-rmsp="${i}" style="align-self:end;justify-self:end">${icon('trash', 16)}Bỏ</button>
  </div>
  <div class="sp-death" style="margin-top:8px;${s.alive !== false ? 'display:none' : ''}">
    <div class="grid3">
      <label class="f">Ngày mất (dương lịch)<input type="date" name="spouses.${i}.death.date" data-gio value="${esc(s.death?.date || '')}"></label>
      <label class="f">hoặc ngày giỗ âm<input data-num name="spouses.${i}.death.ld" value="${s.death?.ld || ''}" placeholder="ngày" inputmode="numeric"></label>
      <label class="f">tháng giỗ âm<input data-num name="spouses.${i}.death.lm" value="${s.death?.lm || ''}" placeholder="tháng" inputmode="numeric"></label>
    </div><div class="tiny" style="color:var(--ok);margin-top:4px" data-hint>${esc(F.gioHint(s.death?.date))}</div>
  </div>
  <div class="tiny muted" style="margin-top:6px">Nghề nghiệp, cha mẹ ruột, tiểu sử, ảnh… của ${s.role === 'Chồng' ? 'rể' : 'dâu'}: lưu xong, mở hồ sơ người này rồi bấm vào tên ${s.role === 'Chồng' ? 'chồng' : 'vợ'}.</div></div>`;

/** Ô ngày mất: gõ ngày dương → tự hiện ngày giỗ âm lịch, tự điền ô ngày/tháng âm */
function bindGio(root) {
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-gio]')) {
      const box = t.closest('.sp-death, #death-box') || root;
      const x = F.deathFromDate(t.value);
      const h = box.querySelector('[data-hint]'); if (h) h.textContent = F.gioHint(t.value);
      if (x) {
        const ld = box.querySelector('[name$="death.ld"]'), lm = box.querySelector('[name$="death.lm"]');
        if (ld) ld.value = x.ld; if (lm) lm.value = x.lm;
      }
    }
    if (t.matches('[data-spalive]')) { const c = t.closest('[data-sp]').querySelector('.sp-death'); if (c) c.style.display = t.checked ? 'none' : ''; }
  });
}
/** Chuẩn hóa ngày mất: có ngày dương thì tính lại âm lịch */
function normDeath(dd, alive) {
  if (alive) return null;
  if (!dd) return null;
  if (dd.date) return F.deathFromDate(dd.date, {}) || null;
  const out = { ld: dd.ld ?? null, lm: dd.lm ?? null };
  if (dd.ly) out.ly = dd.ly;
  return out.ld || out.lm || out.ly ? out : null;
}
/** Gộp dòng vợ/chồng trong form với dữ liệu cũ (giữ nghề nghiệp, tiểu sử… không có trong form) */
function mergeSpouses(rows, old) {
  return rows.filter((s) => s.name).map((s) => {
    const o = (old || []).find((x) => x.sid && x.sid === s.sid) || {};
    const alive = s.alive === true || s.alive === 'on';
    const r = { ...o, ...s, sid: s.sid || o.sid || newId('s'), alive, death: normDeath(s.death, alive) };
    if (!r.death) delete r.death;
    return r;
  });
}

const toArr = (o) => (o ? Object.keys(o).sort((a, b) => a - b).map((k) => o[k]) : []);

export function editPerson(p, opts = {}) {
  if (!can.edit()) return toast('Bạn chưa có quyền sửa', 'err');
  const isNew = !p;
  const base = p ? JSON.parse(JSON.stringify(p)) : { gender: 'nam', alive: true, parentId: opts.parentId || null, spouses: [] };
  if (isNew && opts.parentId) base.order = Math.max(1, ...F.kids(opts.parentId).map((k) => k.order || 1)) + 1;
  if (opts.addSpouse) base.spouses = [...(base.spouses || []), { role: base.gender === 'nu' ? 'Chồng' : (base.spouses?.length ? 'Kế thất' : 'Chánh thất'), alive: true }];
  const pv = (p && state.priv[p.id]) || {};
  const par = base.parentId ? F.person(base.parentId) : null;
  let spouses = base.spouses || [];
  let career = base.career?.length ? base.career : [];
  const body = modal(isNew ? 'Thêm người vào gia phả' : 'Sửa: ' + base.name, `
  <form id="pform" class="stack" autocomplete="off">
    <fieldset><legend>Cơ bản</legend><div class="stack">
      <div class="grid2">
        <label class="f">Họ và tên (tên húy) *<input name="name" value="${esc(base.name || '')}" required placeholder="VD: Lê Văn Tư"></label>
        <label class="f">Tên thường gọi<input name="commonName" value="${esc(base.commonName || '')}" placeholder="VD: Ông Hai Tư"></label>
      </div>
      <div class="grid3">
        <label class="f">Giới tính<select name="gender"><option value="nam" ${base.gender === 'nam' ? 'selected' : ''}>Nam</option><option value="nu" ${base.gender === 'nu' ? 'selected' : ''}>Nữ</option></select></label>
        <label class="f">Con thứ<select name="order" data-num>${Array.from({ length: 14 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${+base.order === n ? 'selected' : ''}>${F.thuName(n)}${n === 2 ? ' (đầu lòng)' : ''}</option>`).join('')}</select></label>
        <label class="f">Phái <small>(chỉ ghi ở người đứng đầu phái)</small><input name="branch" value="${esc(base.branch || '')}" placeholder="${esc(F.branchOf(base.parentId) || 'VD: Phái Nhì')}"></label>
      </div>
      <div class="grid2">
        <label class="f">Cha / mẹ trong gia phả<input name="parentPick" list="dl-people" value="${par ? esc(pickLabel(par)) : ''}" placeholder="Để trống nếu là Thủy tổ"></label>
        <label class="f">Mẹ là<select name="otherParentIdx" data-num id="mother-sel"></select></label>
      </div>
      <div class="row"><label class="chk"><input type="checkbox" name="adopted" ${base.adopted ? 'checked' : ''}>Con nuôi (dưỡng tử)</label>
        <label class="f" style="flex-direction:row;align-items:center;gap:8px">Đời gốc <input name="rootGen" data-num value="${base.rootGen ?? ''}" style="width:70px" placeholder="1"></label><span class="tiny muted">(chỉ cho người không có cha mẹ trong phả; ghi 0 hoặc số âm nếu là tiền nhân phía trên Thủy tổ, VD họ ngoại giữ đất hương hỏa)</span></div>
    </div></fieldset>
    <fieldset><legend>Danh xưng</legend><div class="grid2">
      <label class="f">Tên tự<input name="tenTu" value="${esc(base.tenTu || '')}"></label>
      <label class="f">Thụy hiệu<input name="thuyHieu" value="${esc(base.thuyHieu || '')}"></label>
    </div></fieldset>
    <fieldset><legend>Nghề nghiệp · sự nghiệp</legend><div class="stack">
      <div class="grid3">
        <label class="f">Nghề nghiệp<input name="job" value="${esc(base.job || '')}" placeholder="VD: Giáo viên, nông dân, ngư dân"></label>
        <label class="f">Chức danh / chức vụ<input name="title" value="${esc(base.title || '')}" placeholder="VD: Trưởng chi, Hiệu trưởng"></label>
        <label class="f">Học vấn / học vị<input name="education" value="${esc(base.education || '')}" placeholder="VD: Kỹ sư, Thạc sĩ"></label>
      </div>
      <div class="f"><span>Quá trình công tác</span><div class="stack" id="cr-box" style="gap:8px"></div>
        <button type="button" class="btn sm" id="add-cr" style="align-self:flex-start">${icon('plus', 16)}Thêm giai đoạn</button></div>
      <label class="f">Công trạng · khen thưởng · danh hiệu<textarea name="honors" placeholder="VD: Huân chương Kháng chiến hạng Nhì; Nhà giáo ưu tú; công đức xây từ đường…">${esc(base.honors || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>Sinh — mất</legend><div class="stack">
      <div class="grid3">
        <label class="f">Năm sinh (dương lịch)<input name="birthYear" data-num value="${base.birthYear || ''}" inputmode="numeric" id="by"></label>
        <label class="f">Năm sinh âm lịch<input name="birthLunar" value="${esc(base.birthLunar || '')}" placeholder="Tự điền theo năm dương" id="bl"></label>
        <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="alive" id="alive" ${base.alive ? 'checked' : ''}>Còn sống</label>
      </div>
      <div id="death-box">
      <div class="grid3">
        <label class="f">Ngày mất (dương lịch)<input type="date" name="death.date" data-gio value="${esc(base.death?.date || '')}"><small>Nhập ngày này thì ngày giỗ tự tính</small></label>
        <div class="f" style="grid-column:span 2;align-self:center"><span class="small" data-hint style="color:var(--ok);font-weight:600">${esc(F.gioHint(base.death?.date))}</span></div>
      </div>
      <div class="tiny muted" style="margin:10px 0 4px">Không biết ngày dương? Ghi thẳng ngày giỗ âm lịch:</div>
      <div class="grid3">
        <label class="f">Kỵ nhật — ngày âm<input name="death.ld" data-num value="${base.death?.ld || ''}" inputmode="numeric"></label>
        <label class="f">Kỵ nhật — tháng âm<select name="death.lm" data-num><option value=""></option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${+base.death?.lm === i + 1 ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('')}</select></label>
        <label class="f">Năm mất (dương, nếu biết)<input name="death.ly" data-num value="${base.death?.ly || ''}" inputmode="numeric"></label>
      </div></div>
      <label class="f">Ghi chú về việc mất / an táng<input name="deathNote" value="${esc(base.deathNote || '')}" placeholder="VD: Mất ngoài biển"></label>
      <label class="f" id="married-box">Xuất giá (con gái)<input name="marriedTo" value="${esc(base.marriedTo || '')}" placeholder="VD: Xuất giá về họ Phạm, Hoài Thanh"></label>
    </div></fieldset>
    <fieldset><legend>Phối ngẫu</legend><div class="stack" id="sp-box"></div>
      <button type="button" class="btn sm" id="add-sp" style="margin-top:10px">${icon('plus', 16)}Thêm vợ / chồng</button></fieldset>
    <fieldset><legend>Ảnh &amp; tiểu sử</legend><div class="stack">
      ${photoField('photo', base.photo, 'Ảnh chân dung')}
      <label class="f">Tiểu sử<textarea name="bio">${esc(base.bio || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>Riêng tư — chỉ thành viên xem</legend><div class="grid2">
      <label class="f">Ngày sinh đầy đủ<input name="priv.birthDate" value="${esc(pv.birthDate || '')}" placeholder="dd/mm/yyyy"></label>
      <label class="f">Điện thoại<input name="priv.phone" value="${esc(pv.phone || '')}" inputmode="tel"></label>
      <label class="f">Địa chỉ<input name="priv.address" value="${esc(pv.address || '')}"></label>
      <label class="f">Email<input name="priv.email" value="${esc(pv.email || '')}" inputmode="email"></label>
    </div></fieldset>
    ${personDatalist()}
    <div class="row end"><button type="button" class="btn ghost" data-close>Hủy</button><button class="btn primary lg">${icon('check', 18)}${isNew ? 'Thêm vào gia phả' : 'Lưu thay đổi'}</button></div>
  </form>`, { wide: true });
  const form = $('#pform', body);
  const drawSp = () => { $('#sp-box', form).innerHTML = spouses.map(spouseRow).join('') || '<div class="small muted">Chưa có</div>'; };
  const crRow = (c, i) => `<div class="row" style="flex-wrap:nowrap;align-items:center"><input class="inp" name="career.${i}.from" value="${esc(c.from || '')}" placeholder="Từ năm" style="width:84px" inputmode="numeric" aria-label="Từ năm"><span>–</span><input class="inp" name="career.${i}.to" value="${esc(c.to || '')}" placeholder="Đến (nay)" style="width:92px" aria-label="Đến năm"><input class="inp" name="career.${i}.text" value="${esc(c.text || '')}" placeholder="Nơi công tác, chức vụ" style="flex:1" aria-label="Nơi công tác, chức vụ"><button type="button" class="icon-btn" data-rmcr="${i}" aria-label="Bỏ giai đoạn">${icon('trash', 18)}</button></div>`;
  const drawCr = () => { $('#cr-box', form).innerHTML = career.map(crRow).join('') || '<div class="small muted">Chưa có</div>'; };
  const syncCr = () => { career = toArr(formData(form).career); };
  const syncSp = () => { spouses = toArr(formData(form).spouses); };
  drawSp(); drawCr();
  $('#add-cr', form).onclick = () => { syncCr(); career.push({}); drawCr(); };
  $('#cr-box', form).addEventListener('click', (e) => { const b = e.target.closest('[data-rmcr]'); if (b) { syncCr(); career.splice(+b.dataset.rmcr, 1); drawCr(); } });
  $('#add-sp', form).onclick = () => { syncSp(); spouses.push({ role: form.gender.value === 'nu' ? 'Chồng' : (spouses.length ? 'Kế thất' : 'Chánh thất'), alive: true }); drawSp(); };
  $('#sp-box', form).addEventListener('click', (e) => { const b = e.target.closest('[data-rmsp]'); if (b) { syncSp(); spouses.splice(+b.dataset.rmsp, 1); drawSp(); } });
  const mother = () => {
    const pp = F.person(pickId(form.parentPick.value));
    $('#mother-sel', form).innerHTML = (pp?.spouses?.length ? pp.spouses : [{ name: '(không ghi)', role: '' }]).map((s, i) => `<option value="${i}" ${(+base.otherParentIdx || 0) === i ? 'selected' : ''}>${esc((s.role ? s.role + ': ' : '') + s.name)}</option>`).join('');
  };
  form.parentPick.addEventListener('change', mother); mother();
  const aliveSync = () => { $('#death-box', form).style.display = form.alive.checked ? 'none' : ''; };
  form.alive.addEventListener('change', aliveSync); aliveSync();
  const gSync = () => { $('#married-box', form).style.display = form.gender.value === 'nu' ? '' : 'none'; };
  form.gender.addEventListener('change', gSync); gSync();
  $('#by', form).addEventListener('input', (e) => { const y = +e.target.value; if (y > 1000 && y < 3000) $('#bl', form).value = canChiYear(y); });
  bindUploads(form); bindGio(form);
  if (opts.addSpouse) setTimeout(() => $('#sp-box', form).lastElementChild?.scrollIntoView({ block: 'center' }), 50);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(form);
    const pid = form.parentPick.value.trim() ? pickId(form.parentPick.value) : null;
    if (form.parentPick.value.trim() && !pid) return toast('Chọn cha/mẹ trong danh sách gợi ý', 'err');
    if (pid && p && (pid === p.id || isDescendant(pid, p.id))) return toast('Không thể chọn chính mình hoặc con cháu làm cha mẹ', 'err');
    const out = { ...(p || {}), ...d, parentId: pid, spouses: mergeSpouses(toArr(d.spouses), p?.spouses), career: toArr(d.career).filter((c) => c.text) };
    delete out.priv; delete out.parentPick;
    out.death = normDeath(d.death, out.alive);
    if (out.rootGen === null || out.rootGen === undefined || out.rootGen === '' || out.parentId) delete out.rootGen;
    if (!out.branch) delete out.branch;
    out.updatedAt = Date.now();
    const privData = Object.values(d.priv || {}).some(Boolean) || state.priv[p?.id] ? { ...(state.priv[p?.id] || {}), ...d.priv } : undefined;
    try {
      await savePerson(out, privData);
      await log(isNew ? 'Thêm người' : 'Sửa thông tin', out.name);
      closeModal(); toast(isNew ? 'Đã thêm ' + out.name : 'Đã lưu');
    } catch (err) { toast('Không lưu được: ' + err.message, 'err'); }
  });
}
/** Sửa hồ sơ riêng của một người vợ (dâu) hoặc chồng (rể) */
export function editSpouse(p, key) {
  if (!can.edit()) return toast('Bạn chưa có quyền sửa', 'err');
  const f0 = F.findSpouse(p, key);
  if (!f0) return toast('Không tìm thấy', 'err');
  const s = JSON.parse(JSON.stringify(f0.s));
  if (!s.sid) s.sid = newId('s');
  const pv = state.priv[p.id]?.spouses?.[s.sid] || {};
  const rel = s.role === 'Chồng' ? 'rể' : 'dâu';
  const body = modal(`Hồ sơ ${rel}: ${s.name}`, `<form id="sform" class="stack" autocomplete="off">
    <fieldset><legend>Cơ bản</legend><div class="stack">
      <div class="grid3">
        <label class="f">Vai<select name="role">${F.SPOUSE_ROLES.map((r) => `<option ${s.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="f">Họ và tên *<input name="name" value="${esc(s.name || '')}" required></label>
        <label class="f">Tên thường gọi<input name="commonName" value="${esc(s.commonName || '')}"></label>
      </div>
      <div class="grid3">
        <label class="f">Năm sinh<input name="birthYear" data-num value="${s.birthYear || ''}" inputmode="numeric"></label>
        <label class="f">Quê / họ gốc<input name="origin" value="${esc(s.origin || '')}"></label>
        <label class="f">Cha mẹ ruột<input name="parents" value="${esc(s.parents || '')}" placeholder="VD: Con ông Trần Cận, bà Đặng Thị Ư"></label>
      </div>
    </div></fieldset>
    <fieldset><legend>Nghề nghiệp · sự nghiệp</legend><div class="stack">
      <div class="grid3">
        <label class="f">Nghề nghiệp<input name="job" value="${esc(s.job || '')}"></label>
        <label class="f">Chức danh / chức vụ<input name="title" value="${esc(s.title || '')}"></label>
        <label class="f">Học vấn<input name="education" value="${esc(s.education || '')}"></label>
      </div>
      <label class="f">Quá trình công tác <small>(mỗi dòng một giai đoạn, VD: 1990-2010: Trạm y tế xã, y sĩ)</small><textarea name="careerText" rows="3">${esc((s.career || []).map((c) => (F.careerSpan(c) ? F.careerSpan(c).replace(' – ', '-') + ': ' : '') + c.text).join('\n'))}</textarea></label>
      <label class="f">Công trạng · khen thưởng<textarea name="honors" rows="2">${esc(s.honors || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>Sinh — mất</legend><div class="stack">
      <label class="chk"><input type="checkbox" name="alive" id="s-alive" ${s.alive !== false ? 'checked' : ''}>Còn sống</label>
      <div id="death-box" style="${s.alive !== false ? 'display:none' : ''}">
        <div class="grid3">
          <label class="f">Ngày mất (dương lịch)<input type="date" name="death.date" data-gio value="${esc(s.death?.date || '')}"></label>
          <label class="f">hoặc ngày giỗ âm<input name="death.ld" data-num value="${s.death?.ld || ''}" inputmode="numeric"></label>
          <label class="f">tháng giỗ âm<input name="death.lm" data-num value="${s.death?.lm || ''}" inputmode="numeric"></label>
        </div>
        <div class="small" data-hint style="color:var(--ok);font-weight:600;margin-top:6px">${esc(F.gioHint(s.death?.date))}</div>
        <label class="f" style="margin-top:10px">Ghi chú về việc mất / an táng<input name="deathNote" value="${esc(s.deathNote || '')}"></label>
      </div>
    </div></fieldset>
    <fieldset><legend>Ảnh &amp; tiểu sử</legend><div class="stack">
      ${photoField('photo', s.photo, 'Ảnh chân dung')}
      <label class="f">Tiểu sử<textarea name="bio">${esc(s.bio || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>Riêng tư — chỉ thành viên xem</legend><div class="grid2">
      <label class="f">Điện thoại<input name="priv.phone" value="${esc(pv.phone || '')}" inputmode="tel"></label>
      <label class="f">Địa chỉ<input name="priv.address" value="${esc(pv.address || '')}"></label>
    </div></fieldset>
    <div class="row end"><button type="button" class="btn ghost" data-close>Hủy</button><button class="btn primary lg">${icon('check', 18)}Lưu</button></div>
  </form>`, { wide: true });
  const form = $('#sform', body);
  bindUploads(form); bindGio(form);
  form.alive.addEventListener('change', () => { $('#death-box', form).style.display = form.alive.checked ? 'none' : ''; });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = formData(form);
    const out = { ...s, ...v, career: F.parseCareer(v.careerText), death: normDeath(v.death, v.alive) };
    delete out.careerText; delete out.priv;
    Object.keys(out).forEach((k) => (out[k] === '' || out[k] === null || out[k] === undefined) && k !== 'alive' && delete out[k]);
    const np = JSON.parse(JSON.stringify(p));
    np.spouses[f0.i] = out;
    let priv;
    if (v.priv.phone || v.priv.address || state.priv[p.id]?.spouses?.[s.sid]) {
      priv = { ...(state.priv[p.id] || {}), spouses: { ...(state.priv[p.id]?.spouses || {}), [s.sid]: v.priv } };
    }
    try {
      await savePerson(np, priv);
      await log('Sửa hồ sơ ' + rel, out.name);
      closeModal(); toast('Đã lưu');
      if (location.hash.startsWith('#/phoi-ngau/') && !location.hash.endsWith('/' + s.sid)) location.hash = `#/phoi-ngau/${p.id}/${s.sid}`;
    } catch (err) { toast('Không lưu được: ' + err.message, 'err'); }
  };
}

function isDescendant(id, ancestorId) { let p = F.person(id); while (p) { if (p.parentId === ancestorId) return true; p = F.parentOf(p); } return false; }

// ---------------- Trang quản trị ----------------
const TABS = [['pending', 'Phiếu chờ duyệt', 'form'], ['invites', 'Link mời khai báo', 'link'], ['members', 'Phân quyền', 'users'], ['settings', 'Cài đặt dòng họ', 'settings'], ['data', 'Nhập / xuất dữ liệu', 'download'], ['stats', 'Lượt truy cập', 'chart'], ['log', 'Nhật ký', 'history']];
export function renderAdmin(el, q, tab = 'pending') {
  if (!can.edit()) {
    el.innerHTML = pageHead('Quản trị') + `<div class="card pad">Trang này dành cho trưởng tộc và người được giao biên tập. ${state.user ? 'Tài khoản của bạn chưa được cấp quyền — nhờ admin thêm email <b>' + esc(state.user.email) + '</b>.' : 'Vui lòng đăng nhập.'}</div>`;
    return;
  }
  el.innerHTML = pageHead('Quản trị', 'Duyệt phiếu con cháu gửi, tạo link mời, phân quyền và cài đặt.') +
    `<div class="row" style="margin-bottom:16px">${TABS.filter(([k]) => can.admin() || !['members', 'settings', 'stats'].includes(k)).map(([k, l, i]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/quan-tri/${k}" style="height:38px">${icon(i, 16)}${l}</a>`).join('')}</div><div id="tab"></div>`;
  const box = $('#tab', el);
  ({ pending: tabPending, invites: tabInvites, members: tabMembers, settings: tabSettings, data: tabData, stats: tabStats, log: tabLog }[tab] || tabPending)(box);
}

// --- Phiếu chờ duyệt
async function tabPending(box) {
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  const list = await submissions.list().catch((e) => { box.innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return null; });
  if (!list) return;
  const pend = list.filter((s) => s.status === 'pending');
  const done = list.filter((s) => s.status !== 'pending').slice(0, 20);
  const kindName = { family: 'Khai báo gia đình', branch: 'Khai báo cả nhánh', grave: 'Ghim mộ', edit: 'Đề xuất sửa' };
  const summary = (s) => {
    const d = s.data || {};
    if (s.kind === 'family') return `${esc(d.self?.name || '')}${d.spouses?.length ? ', ' + d.spouses.length + ' vợ/chồng' : ''}${d.children?.length ? ', ' + d.children.length + ' con' : ''}`;
    if (s.kind === 'grave') return esc(d.title || 'Mộ mới');
    if (s.kind === 'branch') { const ns = d.nodes || []; return `${ns.length} người (${ns.filter((n) => !n.id).length} mới) · ${ns.reduce((a, n) => a + (n.spouses?.length || 0), 0)} dâu/rể`; }
    return esc((d.text || '').slice(0, 90));
  };
  box.innerHTML = `<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Người gửi</th><th>Loại</th><th>Nội dung</th><th>Gắn vào</th><th>Gửi lúc</th><th></th></tr></thead><tbody>
    ${pend.map((s) => `<tr><td><b>${esc(s.submitter || '')}</b>${s.contact ? `<div class="tiny muted">${esc(s.contact)}</div>` : ''}</td><td><span class="tag">${kindName[s.kind] || s.kind}</span></td><td>${summary(s)}</td>
      <td class="small">${s.kind === 'branch' && F.person(s.data?.anchorId) ? 'Nhánh ' + esc(F.person(s.data.anchorId).name) : s.data?.parentId && F.person(s.data.parentId) ? esc(F.person(s.data.parentId).name) + ' (' + F.genLabel(F.genOf(s.data.parentId)) + ')' : s.data?.personId && F.person(s.data.personId) ? esc(F.person(s.data.personId).name) : '—'}</td>
      <td class="small">${ago(s.createdAt)}</td><td><button class="btn sm primary" data-open="${s.id}">Xem &amp; duyệt</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Không có phiếu nào đang chờ</td></tr>'}
  </tbody></table></div></div>
  ${done.length ? `<h3 style="margin:22px 0 10px">Đã xử lý gần đây</h3><div class="card"><div class="tbl-wrap"><table class="tbl"><tbody>${done.map((s) => `<tr><td>${esc(s.submitter || '')}</td><td>${kindName[s.kind] || ''}</td><td>${summary(s)}</td><td>${s.status === 'approved' ? '<span class="tag ok">Đã duyệt</span>' : '<span class="tag red">Từ chối</span>'}</td><td class="small muted">${ago(s.doneAt || s.createdAt)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  box.onclick = (e) => { const b = e.target.closest('[data-open]'); if (b) reviewSubmission(list.find((s) => s.id === b.dataset.open), () => tabPending(box)); };
}

function reviewSubmission(s, after) {
  if (s.kind === 'branch') return reviewBranch(s, after);
  const d = { ...(s.data || {}) };
  if (!d.parentId && s.anchorId) d.parentId = s.anchorId;
  let html = '';
  if (s.kind === 'family') {
    const par = F.person(d.parentId);
    const dup = par ? F.kids(par.id).find((k) => F.fold(k.name) === F.fold(d.self?.name)) : [...state.people.values()].find((k) => F.fold(k.name) === F.fold(d.self?.name));
    html = `<div class="stack">
      <div class="kv"><div>Người khai</div><div><b>${esc(d.self?.name)}</b> ${d.self?.gender === 'nu' ? '(nữ)' : ''}${d.self?.commonName ? ' — ' + esc(d.self.commonName) : ''}</div>
      <div>Con của</div><div>${par ? esc(F.displayName(par)) + ' — Đời ' + F.genOf(par.id) : '<span class="tag red">Chưa chọn được cha/mẹ</span> ' + esc(d.parentText || '')}</div>
      <div>Con thứ</div><div>${esc(F.thuName(d.self?.order))}</div><div>Năm sinh</div><div>${esc(d.self?.birthYear || '')}</div>
      <div>Nghề nghiệp</div><div>${esc([d.self?.job, d.self?.title, d.self?.education].filter(Boolean).join(' · ')) || '—'}</div>
      <div>Quá trình công tác</div><div>${(d.self?.career || []).map((c) => esc(`${F.careerSpan(c)} ${c.text}`)).join('<br>') || '—'}</div>
      <div>Công trạng</div><div>${esc(d.self?.honors || '') || '—'}</div>
      <div>Tình trạng</div><div>${d.self?.alive === false ? 'Đã mất — kỵ nhật ' + esc(F.lunarText(d.self?.death)) : 'Còn sống'}</div>
      <div>Vợ / chồng</div><div>${(d.spouses || []).map((x) => esc(`${x.role}: ${x.name}${x.origin ? ' (' + x.origin + ')' : ''}`)).join('<br>') || '—'}</div>
      <div>Các con</div><div>${(d.children || []).map((c) => esc(`${c.name} (${c.gender === 'nu' ? 'nữ' : 'nam'}${c.birthYear ? ', ' + c.birthYear : ''})`)).join('<br>') || '—'}</div>
      <div>Liên hệ (riêng tư)</div><div>${esc([d.priv?.phone, d.priv?.address].filter(Boolean).join(' · ')) || '—'}</div>
      <div>Ghi chú</div><div>${esc(d.note || '')}</div></div>
      ${dup ? `<div class="note warn">Đã có người tên “${esc(dup.name)}” ${par ? 'là con của ' + esc(par.name) : 'trong phả'} — kiểm tra trùng trước khi duyệt.</div>` : ''}
      ${!par ? `<label class="f">Chọn cha/mẹ trong gia phả để duyệt<input list="dl-people" id="fix-parent">${personDatalist()}</label>` : ''}
    </div>`;
  } else if (s.kind === 'grave') {
    html = `<div class="kv"><div>Tên mộ</div><div>${esc(d.title)}</div><div>Vị trí</div><div>${d.lat?.toFixed?.(5)}, ${d.lng?.toFixed?.(5)} <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${d.lat},${d.lng}">xem bản đồ</a></div><div>Loại</div><div>${esc(F.GRAVE_TYPES[d.type] || '')}</div><div>Đường đi</div><div>${esc(d.directions || '')}</div></div>
      ${d.photos?.length ? `<div class="photos" style="margin-top:12px">${d.photos.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt=""></a>`).join('')}</div>` : ''}`;
  } else {
    const pp = F.person(d.personId);
    html = `<div class="kv"><div>Về người</div><div>${pp ? `<a href="#/nguoi/${pp.id}">${esc(pp.name)}</a>` : '—'}</div><div>Nội dung</div><div class="bio">${esc(d.text)}</div></div>`;
  }
  const body = modal('Phiếu của ' + (s.submitter || ''), html + `<div class="row end" style="margin-top:18px"><button class="btn danger" data-x="reject">Từ chối</button>
    <button class="btn primary" data-x="ok">${icon('check', 18)}${s.kind === 'edit' ? 'Đánh dấu đã xử lý' : 'Duyệt &amp; thêm vào gia phả'}</button></div>`, { wide: true });
  body.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    try {
      if (x === 'ok') {
        if (s.kind === 'family') {
          const pid = d.parentId && F.person(d.parentId) ? d.parentId : pickId($('#fix-parent', body)?.value);
          if (!pid) return toast('Chọn cha/mẹ trong gia phả trước', 'err');
          const self = { ...d.self, id: newId('p'), parentId: pid, spouses: (d.spouses || []).filter((x) => x.name), updatedAt: Date.now() };
          const list = [self];
          (d.children || []).filter((c) => c.name).forEach((c, i) => list.push({ id: newId('p') + i, name: c.name, gender: c.gender || 'nam', order: c.order || i + 2, birthYear: c.birthYear || null, alive: c.alive !== false, parentId: self.id, spouses: [] }));
          await bulkPeople(list, d.priv && Object.values(d.priv).some(Boolean) ? { [self.id]: d.priv } : {});
          await log('Duyệt phiếu khai báo', self.name);
        } else if (s.kind === 'grave') {
          await saveGrave({ ...d, id: undefined }); await log('Duyệt ghim mộ', d.title);
        } else await log('Xử lý đề xuất', s.submitter);
        await submissions.put({ ...s, status: 'approved', doneAt: Date.now(), by: state.user?.name || '' });
        toast('Đã duyệt');
      } else {
        if (!(await confirmBox('Từ chối phiếu này?', 'Từ chối', true))) return;
        await submissions.put({ ...s, status: 'rejected', doneAt: Date.now(), by: state.user?.name || '' });
        toast('Đã từ chối');
      }
      closeModal(); after();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// --- Duyệt phiếu khai báo cả nhánh
const NUM = (v) => (v === '' || v === null || v === undefined || isNaN(+v) ? null : +v);
function nodeToPerson(n, old) {
  const p = {
    ...(old || {}), name: n.name.trim(), gender: n.gender || 'nam', alive: !!n.alive,
    birthYear: NUM(n.birthYear), commonName: n.commonName || '', job: n.job || '', title: n.title || '', education: n.education || '',
    honors: n.honors || '', career: F.parseCareer(n.careerText),
    death: n.alive ? null : (n.deathDate ? F.deathFromDate(n.deathDate) : { ...(old?.death || {}), ld: NUM(n.deathLd), lm: NUM(n.deathLm) }),
    spouses: (n.spouses || []).filter((s) => s.name).map((s) => {
      const o = (old?.spouses || []).find((x) => (s.sid && x.sid === s.sid) || F.fold(x.name) === F.fold(s.name)) || {};
      const alive = s.alive !== false;
      const r = { ...o, sid: o.sid || s.sid || newId('s'), role: s.role, name: s.name.trim(), origin: s.origin || '', birthYear: NUM(s.birthYear), alive };
      if (s.job) r.job = s.job;
      r.death = alive ? null : (s.deathDate ? F.deathFromDate(s.deathDate) : (s.deathLd || s.deathLm ? { ld: NUM(s.deathLd), lm: NUM(s.deathLm) } : o.death || null));
      if (!r.death) delete r.death;
      return r;
    }),
    updatedAt: Date.now(),
  };
  if (n.order) p.order = n.order;
  Object.keys(p).forEach((k) => (p[k] === '' || p[k] === undefined) && delete p[k]);
  if (old && old.birthYear !== p.birthYear) delete p.birthLunar;
  return p;
}
const CMP = [['name', 'Họ tên'], ['gender', 'Giới tính'], ['order', 'Con thứ'], ['birthYear', 'Năm sinh'], ['alive', 'Còn sống'], ['commonName', 'Tên thường gọi'], ['job', 'Nghề nghiệp'], ['title', 'Chức danh'], ['education', 'Học vấn'], ['honors', 'Công trạng']];
function diffs(old, neu) {
  const out = [];
  const show = (k, v) => (k === 'alive' ? (v ? 'có' : 'không') : k === 'gender' ? (v === 'nu' ? 'nữ' : 'nam') : k === 'order' ? F.thuName(v) : v ?? '');
  CMP.forEach(([k, l]) => { const a = old[k] ?? '', b = neu[k] ?? ''; if (String(a) !== String(b) && !(a === '' && b === '')) out.push(`${l}: ${show(k, a) || '—'} → ${show(k, b) || '—'}`); });
  const g = (p) => (p.death?.ld ? p.death.ld + '/' + p.death.lm + (p.death.date ? ' (mất ' + F.fmtISO(p.death.date) + ')' : '') : '');
  if (g(old) !== g(neu)) out.push(`Ngày giỗ: ${g(old) || '—'} → ${g(neu) || '—'}`);
  if (F.careerText(old.career) !== F.careerText(neu.career)) out.push('Quá trình công tác: cập nhật');
  const sp = (p) => (p.spouses || []).map((s) => `${s.role}: ${s.name}${s.origin ? ' (' + s.origin + ')' : ''}${s.birthYear ? ' sinh ' + s.birthYear : ''}`).join('; ');
  if (sp(old) !== sp(neu)) out.push(`Vợ/chồng: ${sp(old) || '—'} → ${sp(neu) || '—'}`);
  return out;
}
function reviewBranch(s, after) {
  const nodes = s.data?.nodes || [];
  const kids = (key) => nodes.filter((n) => n.parentKey === key);
  const rootN = nodes.find((n) => !n.parentKey);
  const anchor = F.person(s.data?.anchorId);
  if (!rootN || !anchor) return modal('Phiếu không hợp lệ', '<p>Không tìm thấy người đứng đầu nhánh trong gia phả.</p>');
  const row = (n, depth, parentNew) => {
    const old = n.id ? F.person(n.id) : null;
    const neu = nodeToPerson(n, old);
    const ch = old ? diffs(old, neu) : [];
    const dupe = !old && n.parentKey === rootN.key ? F.kids(anchor.id).find((k) => F.fold(k.name) === F.fold(n.name)) : null;
    const status = !old ? '<span class="tag ok">Mới</span>' : ch.length ? '<span class="tag red">Có sửa</span>' : '<span class="tag">Không đổi</span>';
    const info = [n.birthYear && 'sinh ' + n.birthYear, !n.alive && ('đã mất' + (n.deathDate ? ' ngày ' + F.fmtISO(n.deathDate) : '') + (n.deathLd ? ', giỗ ' + n.deathLd + '/' + n.deathLm + ' âm' : '')), n.job, (n.spouses || []).map((x) => `${x.role === 'Chồng' ? 'chồng' : 'vợ'} ${x.name}`).join(', '), n.phone && 'có SĐT'].filter(Boolean).join(' · ');
    return `<div style="margin-left:${depth * 18}px;padding:8px 10px;border-left:2px solid var(--gold-2);margin-bottom:4px;background:#FFFDF7;border-radius:0 8px 8px 0">
      <label class="chk"><input type="checkbox" data-ck="${n.key}" ${old && !ch.length && !n.phone && !n.address && !n.note ? '' : 'checked'}><span><b>${esc(n.name)}</b> ${status} <span class="tiny muted">${n.order ? 'thứ ' + esc(F.thuName(n.order)) : ''}</span>
      ${info && !old ? `<div class="small muted">${esc(info)}</div>` : ''}
      ${ch.length ? `<div class="small" style="color:var(--red-ink)">${ch.map(esc).join('<br>')}</div>` : ''}
      ${n.note ? `<div class="small"><b>Ghi chú:</b> ${esc(n.note)}</div>` : ''}
      ${dupe ? `<div class="small" style="color:var(--red-ink)">Đã có “${esc(dupe.name)}” là con của ${esc(anchor.name)} — kiểm tra trùng.</div>` : ''}</span></label></div>` + kids(n.key).map((c) => row(c, depth + 1)).join('');
  };
  const body = modal('Phiếu nhánh ' + anchor.name + ' — ' + (s.submitter || ''), `<div class="small muted" style="margin-bottom:10px">Người điền: <b>${esc(s.submitter || '')}</b>${s.contact ? ' · ' + esc(s.contact) : ''} · ${ago(s.createdAt)}. Bỏ chọn những dòng không muốn ghi vào phả (bỏ một người mới thì con của người đó cũng bị bỏ).</div>
    <div>${row(rootN, 0)}</div>
    <div class="row end" style="margin-top:16px"><button class="btn danger" data-x="reject">Từ chối cả phiếu</button><button class="btn primary" data-x="ok">${icon('check', 18)}Duyệt những dòng đã chọn</button></div>`, { wide: true });
  body.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    try {
      if (x === 'reject') {
        if (!(await confirmBox('Từ chối cả phiếu này?', 'Từ chối', true))) return;
        await submissions.put({ ...s, status: 'rejected', doneAt: Date.now(), by: state.user?.name || '' });
      } else {
        const checked = new Set([...body.querySelectorAll('[data-ck]:checked')].map((c) => c.dataset.ck));
        const list = [], priv = {}, idOf = {};
        const apply = (n, parentId) => {
          const old = n.id ? F.person(n.id) : null;
          let id = old ? old.id : null;
          if (checked.has(n.key)) {
            const p = nodeToPerson(n, old);
            if (!old) { id = newId('p') + n.key; p.id = id; p.parentId = parentId; }
            list.push(p);
            if (n.phone || n.address) priv[id] = { ...(state.priv[id] || {}), ...(n.phone ? { phone: n.phone } : {}), ...(n.address ? { address: n.address } : {}) };
          }
          if (!id) return; // người mới bị bỏ chọn: bỏ luôn con cháu
          kids(n.key).forEach((c) => apply(c, id));
        };
        apply(rootN, anchor.parentId || null);
        Object.keys(priv).forEach((id) => { if (!list.find((p) => p.id === id)) delete priv[id]; });
        if (list.length) await bulkPeople(list, priv);
        await log('Duyệt phiếu nhánh', `${anchor.name}: ${list.length} người`);
        await submissions.put({ ...s, status: 'approved', doneAt: Date.now(), by: state.user?.name || '' });
        toast(`Đã ghi ${list.length} người vào gia phả`);
      }
      closeModal(); after();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// --- Link mời
export const inviteUrl = (id) => location.href.split('#')[0] + '#/khai-bao/' + id;
async function tabInvites(box) {
  const list = await invites.list().catch(() => []);
  box.innerHTML = `<div class="grid2" style="align-items:start">
    <div class="card pad"><h3>Tạo link mời mới</h3>
      <form id="inv" class="stack">
        <label class="f">Tên gợi nhớ<input name="label" required placeholder="VD: Gia đình ông Nguyễn Binh"></label>
        <label class="f">Nhánh của ai? *<input name="anchor" list="dl-people" required placeholder="VD: Nguyễn Binh"><small>Người nhận link sẽ thấy sẵn người này cùng con cháu đã có trong phả, và khai thêm con, cháu, dâu, rể. Họ chỉ xem được phiếu, không xem được phần còn lại của gia phả.</small></label>
        ${personDatalist()}
        <button class="btn primary">${icon('link', 18)}Tạo link</button>
      </form>
      <div class="note small" style="margin-top:14px">Gửi link qua Zalo cho một người đại diện. Họ điền không cần tài khoản, khai cả nhà nhiều đời trong một phiếu; phiếu vào mục “Phiếu chờ duyệt”, duyệt xong mới vào gia phả.</div>
    </div>
    <div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Link</th><th>Gắn vào</th><th></th></tr></thead><tbody>
      ${list.map((i) => `<tr><td><b>${esc(i.label)}</b><div class="tiny muted">${ago(i.createdAt)} · ${i.active ? '<span class="tag ok">Đang mở</span>' : '<span class="tag">Đã khóa</span>'}</div></td>
        <td class="small">${i.anchorId && F.person(i.anchorId) ? esc(F.person(i.anchorId).name) : '—'}</td>
        <td><div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-cp="${i.id}">Sao chép</button><button class="btn sm" data-qr="${i.id}" aria-label="Mã QR">${icon('qr', 16)}</button>
        <button class="btn sm" data-tg="${i.id}">${i.active ? 'Khóa' : 'Mở'}</button><button class="icon-btn" data-del="${i.id}" aria-label="Xóa">${icon('trash', 18)}</button></div></td></tr>`).join('') || '<tr><td colspan="3" class="empty">Chưa có link nào</td></tr>'}
    </tbody></table></div></div></div>`;
  $('#inv', box).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const anchorId = pickId(f.anchor.value);
    if (!anchorId) return toast('Chọn người đứng đầu nhánh trong danh sách gợi ý', 'err');
    const inv = { id: Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6), label: f.label.value.trim(), anchorId, active: true, createdAt: Date.now() };
    await invites.put(inv); await log('Tạo link mời', inv.label);
    copyText(inviteUrl(inv.id)); tabInvites(box);
  };
  box.querySelector('.tbl').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const it = list.find((i) => i.id === (b.dataset.cp || b.dataset.tg || b.dataset.del || b.dataset.qr));
    if (b.dataset.cp) copyText(inviteUrl(it.id));
    if (b.dataset.qr) showQR(inviteUrl(it.id), it.label);
    if (b.dataset.tg) { await invites.put({ ...it, active: !it.active }); tabInvites(box); }
    if (b.dataset.del && await confirmBox('Xóa link mời này? Người có link sẽ không gửi phiếu được nữa.', 'Xóa', true)) { await invites.del(it.id); tabInvites(box); }
  };
}
export async function qrSvg(text) {
  await loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js');
  const qr = window.qrcode(0, 'M'); qr.addData(unescape(encodeURIComponent(text))); qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
async function showQR(url, label) {
  const svg = await qrSvg(url);
  modal('Mã QR — ' + label, `<div style="text-align:center"><div style="width:240px;margin:0 auto;background:#fff;padding:8px;border-radius:8px">${svg}</div><p class="small muted" style="word-break:break-all">${esc(url)}</p></div>`);
}

// --- Phân quyền
async function tabMembers(box) {
  if (!can.admin()) return;
  const list = await members.list().catch(() => []);
  const roleName = { admin: 'Quản trị', editor: 'Biên tập', member: 'Thành viên' };
  box.innerHTML = `<div class="grid2" style="align-items:start">
    <div class="card pad"><h3>Thêm người được đăng nhập</h3>
      <form id="mf" class="stack"><label class="f">Email Google<input name="email" type="email" required placeholder="ten@gmail.com"></label>
        <label class="f">Quyền<select name="role"><option value="member">Thành viên — xem đầy đủ, ghim mộ, gửi đề xuất</option><option value="editor">Biên tập — sửa gia phả, duyệt phiếu</option><option value="admin">Quản trị — thêm toàn quyền, cài đặt</option></select></label>
        <button class="btn primary">${icon('plus', 18)}Thêm</button></form>
      <div class="note small" style="margin-top:14px">Người không có trong danh sách vẫn xem được bản công khai (như khi quét QR).</div></div>
    <div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Email</th><th>Quyền</th><th></th></tr></thead><tbody>
      ${list.map((m) => `<tr><td>${esc(m.email || m.id)}</td><td>${roleName[m.role] || m.role}</td><td><button class="icon-btn" data-del="${esc(m.id)}" aria-label="Xóa quyền">${icon('trash', 18)}</button></td></tr>`).join('') || '<tr><td colspan="3" class="empty">Chưa có ai</td></tr>'}
    </tbody></table></div></div></div>`;
  $('#mf', box).onsubmit = async (e) => { e.preventDefault(); await members.put(e.target.email.value, e.target.role.value); await log('Cấp quyền', e.target.email.value + ' → ' + e.target.role.value); toast('Đã thêm'); tabMembers(box); };
  box.querySelector('.tbl').onclick = async (e) => { const b = e.target.closest('[data-del]'); if (b && await confirmBox('Bỏ quyền của ' + b.dataset.del + '?', 'Bỏ quyền', true)) { await members.del(b.dataset.del); tabMembers(box); } };
}

// --- Cài đặt
function tabSettings(box) {
  if (!can.admin()) return;
  const s = { ...DEFAULT_SETTINGS, ...state.settings };
  let events = [...(s.events || [])];
  const evRow = (e, i) => `<div class="row" style="flex-wrap:nowrap"><input class="inp" name="events.${i}.name" value="${esc(e.name || '')}" placeholder="Tên lễ" style="flex:2"><input class="inp" data-num name="events.${i}.ld" value="${e.ld || ''}" placeholder="ngày" style="width:72px" aria-label="Ngày âm"><input class="inp" data-num name="events.${i}.lm" value="${e.lm || ''}" placeholder="tháng" style="width:72px" aria-label="Tháng âm"><input class="inp" name="events.${i}.note" value="${esc(e.note || '')}" placeholder="Ghi chú" style="flex:2"><button type="button" class="icon-btn" data-rmev="${i}" aria-label="Bỏ">${icon('trash', 18)}</button></div>`;
  box.innerHTML = `<form id="sf" class="stack">
    <div class="card pad stack"><h3>Dòng họ</h3>
      <div class="grid3"><label class="f">Tên họ<input name="familyName" value="${esc(s.familyName)}"></label><label class="f">Quê (ngắn)<input name="place" value="${esc(s.place)}"></label><label class="f">Thủy tổ<input name="founder" value="${esc(s.founder)}"></label></div>
      <div class="grid3"><label class="f">Địa danh theo phả cũ<input name="placeOld" value="${esc(s.placeOld)}"></label><label class="f">Địa danh hiện nay<input name="placeNew" value="${esc(s.placeNew)}"></label><label class="f">Câu khẩu hiệu<input name="tagline" value="${esc(s.tagline)}"></label></div>
      <label class="f">Dòng chữ dưới tên họ khi in phả đồ (ví dụ: Chi II)<input name="printSub" value="${esc(s.printSub || '')}" placeholder="Chi II"></label>
      <label class="f">Phả ký (lời tựa, lịch sử dòng họ)<textarea name="intro" rows="8">${esc(s.intro)}</textarea></label>
      <label class="f">Tộc ước<textarea name="tocUoc" rows="6">${esc(s.tocUoc)}</textarea></label>
      <div class="grid2"><label class="f">Câu đối / thơ bên trái<textarea name="cauDoiTrai" rows="4" placeholder="Một câu đối, hoặc mỗi câu thơ một dòng">${esc(s.cauDoiTrai)}</textarea></label><label class="f">Câu đối / thơ bên phải<textarea name="cauDoiPhai" rows="4">${esc(s.cauDoiPhai)}</textarea></label></div>
    </div>
    <div class="card pad stack"><h3>Từ đường</h3>
      <div class="grid2"><label class="f">Tên<input name="temple.name" value="${esc(s.temple?.name || '')}"></label><label class="f">Địa chỉ<input name="temple.address" value="${esc(s.temple?.address || '')}"></label></div>
      <div class="grid3"><label class="f">Vĩ độ<input name="temple.lat" data-num value="${s.temple?.lat ?? ''}" id="tlat"></label><label class="f">Kinh độ<input name="temple.lng" data-num value="${s.temple?.lng ?? ''}" id="tlng"></label><button type="button" class="btn" id="here" style="align-self:end">${icon('target', 18)}Lấy vị trí đang đứng</button></div>
    </div>
    <div class="card pad stack"><h3>Lễ trong năm (âm lịch)</h3><div class="stack" id="ev"></div><button type="button" class="btn sm" id="addev" style="align-self:flex-start">${icon('plus', 16)}Thêm lễ</button></div>
    <div class="card pad stack"><h3>Quyền riêng tư &amp; phong tục</h3>
      <label class="chk"><input type="checkbox" name="gravesPublic" ${s.gravesPublic ? 'checked' : ''}>Cho người lạ (quét QR, không đăng nhập) xem bản đồ mộ phần</label>
      <label class="chk"><input type="checkbox" name="showDaughtersChildren" ${s.showDaughtersChildren ? 'checked' : ''}>Chép tiếp con cháu của con gái (bên ngoại) vào phả đồ</label>
    </div>
    <div class="row end"><button class="btn primary lg">${icon('check', 18)}Lưu cài đặt</button></div>
  </form>`;
  const f = $('#sf', box);
  const drawEv = () => { $('#ev', f).innerHTML = events.map(evRow).join(''); };
  const syncEv = () => { events = toArr(formData(f).events); };
  drawEv();
  $('#addev', f).onclick = () => { syncEv(); events.push({}); drawEv(); };
  $('#ev', f).onclick = (e) => { const b = e.target.closest('[data-rmev]'); if (b) { syncEv(); events.splice(+b.dataset.rmev, 1); drawEv(); } };
  $('#here', f).onclick = () => navigator.geolocation?.getCurrentPosition((p) => { $('#tlat', f).value = p.coords.latitude.toFixed(6); $('#tlng', f).value = p.coords.longitude.toFixed(6); }, () => toast('Không lấy được vị trí', 'err'), { enableHighAccuracy: true });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    d.events = toArr(d.events).filter((x) => x.name);
    await saveSettings({ ...state.settings, ...d }); await log('Sửa cài đặt');
    toast('Đã lưu cài đặt'); location.reload();
  };
}

// --- Dung lượng (gói miễn phí: mỗi khối tối đa 1 MiB, tổng 1 GiB)
function usageNote() {
  const sizes = Object.values(chunkSizes);
  if (!sizes.length) return '';
  const max = Math.max(...sizes), total = sizes.reduce((a, b) => a + b, 0);
  const pct = Math.round((max / 1048576) * 100);
  return `<div class="small"><b>Dung lượng gia phả:</b> ${(total / 1024).toFixed(0)} KB trên ${sizes.length} khối · khối đầy nhất ${pct}% <div class="progress" style="margin-top:6px"><i style="width:${Math.max(2, pct)}%"></i></div><span class="tiny muted">Giới hạn miễn phí 1 GiB — còn rất xa.</span></div>`;
}

// --- Nhập / xuất
const COLS = ['id', 'ho_ten', 'gioi_tinh', 'cha_me_id', 'me_la_vo_so', 'thu', 'phai', 'ten_thuong_goi', 'ten_tu', 'thuy_hieu', 'chuc_danh', 'con_song', 'nam_sinh', 'ky_nhat_ngay', 'ky_nhat_thang', 'nam_mat', 'xuat_gia', 'duong_tu', 'vo_chong', 'tieu_su', 'dien_thoai', 'dia_chi', 'doi_goc', 'nghe_nghiep', 'hoc_van', 'qua_trinh_cong_tac', 'cong_trang', 'ngay_mat', 'ngay_sinh', 'noi_an_tang', 'vc_nghe_nghiep', 'vc_hoc_van', 'vc_cha_me', 'vc_cong_trang', 'vc_tieu_su'];
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function toCSV() {
  const rows = [COLS];
  for (const p of state.people.values()) {
    const pv = state.priv[p.id] || {};
    rows.push([p.id, p.name, p.gender, p.parentId || '', (p.otherParentIdx || 0) + 1, p.order || '', p.branch || '', p.commonName || '', p.tenTu || '', p.thuyHieu || '', p.title || '', p.alive ? 1 : 0, p.birthYear || '', p.death?.ld || '', p.death?.lm || '', p.death?.ly || '', p.marriedTo || '', p.adopted ? 1 : 0,
      (p.spouses || []).map((s) => `${s.role}: ${s.name}${s.origin ? ' (' + s.origin + ')' : ''}${s.birthYear ? ' [sinh ' + s.birthYear + ']' : ''}${s.alive === false ? ' [mất' + (s.death?.date ? ' ' + F.fmtISO(s.death.date) : s.death?.ld ? ' ' + s.death.ld + '/' + s.death.lm : '') + ']' : ''}`).join('; '), p.bio || '', pv.phone || '', pv.address || '', p.rootGen ?? '', p.job || '', p.education || '', F.careerText(p.career), p.honors || '', p.death?.date ? F.fmtISO(p.death.date) : '', pv.birthDate || '', p.deathNote || '',
      p.spouses?.[0]?.job || '', p.spouses?.[0]?.education || '', p.spouses?.[0]?.parents || '', p.spouses?.[0]?.honors || '', p.spouses?.[0]?.bio || '']);
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0];
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
const CSV_KEYS = ['deathNote', 'name', 'gender', 'parentId', 'otherParentIdx', 'order', 'branch', 'commonName', 'tenTu', 'thuyHieu', 'title', 'alive', 'birthYear', 'death', 'marriedTo', 'adopted', 'spouses', 'bio', 'rootGen', 'job', 'education', 'career', 'honors'];
function rowsToPeople(rows) {
  const head = rows[0].map((h) => F.fold(h).trim().replace(/\s+/g, '_'));
  const ix = (k) => head.indexOf(k);
  if (ix('ho_ten') < 0) return { errors: ['Không thấy cột “ho_ten”. Hãy dùng file mẫu.'] };
  const errors = [], people = [], priv = {};
  const ids = new Set();
  rows.slice(1).forEach((r, n) => {
    const g = (k) => (ix(k) >= 0 ? (r[ix(k)] || '').trim() : '');
    const line = n + 2;
    const id = (g('id') || newId('p') + n).replace(/[^\w-]/g, '_');
    if (!g('ho_ten')) { errors.push(`Dòng ${line}: thiếu họ tên`); return; }
    const gt = F.fold(g('gioi_tinh'));
    if (gt && !['nam', 'nu'].includes(gt)) errors.push(`Dòng ${line}: giới tính phải là “nam” hoặc “nữ”`);
    if (ids.has(id)) errors.push(`Dòng ${line}: trùng id ${id}`);
    ids.add(id);
    const num = (k) => (g(k) === '' ? null : Number(g(k)));
    const spouses = g('vo_chong') ? g('vo_chong').split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
      const by = x.match(/\[sinh\s*(\d{4})\]/); x = x.replace(/\s*\[sinh\s*\d{4}\]/, '');
      const dd = x.match(/\[mất\s*(\d{1,2}\/\d{1,2}\/\d{4})\]/); if (dd) x = x.replace(/\[mất\s*\d{1,2}\/\d{1,2}\/\d{4}\]/, '[mất]');
      const m = x.match(/^(?:([^:]+):)?\s*([^()[\]]+?)\s*(?:\(([^)]*)\))?\s*(?:\[mất\s*(\d+)?\/?(\d+)?\])?$/);
      const sp = m ? { role: (m[1] || 'Chánh thất').trim(), name: m[2].trim(), origin: m[3] || '', alive: !/\[mất/.test(x), death: m[4] ? { ld: +m[4], lm: +m[5] } : null } : { role: 'Chánh thất', name: x, alive: true };
      if (by) sp.birthYear = +by[1];
      if (dd) { sp.death = F.deathFromDate(dd[1]); sp.alive = false; }
      return sp;
    }) : [];
    const alive = g('con_song') === '' ? !(num('ky_nhat_ngay') || num('nam_mat')) : ['1', 'x', 'co', 'có', 'true'].includes(F.fold(g('con_song')));
    let p = { id, name: g('ho_ten'), gender: gt || 'nam', parentId: g('cha_me_id') ? g('cha_me_id').replace(/[^\w-]/g, '_') : null, otherParentIdx: Math.max(0, (num('me_la_vo_so') || 1) - 1), order: num('thu'), branch: g('phai') || undefined,
      commonName: g('ten_thuong_goi'), tenTu: g('ten_tu'), thuyHieu: g('thuy_hieu'), title: g('chuc_danh'), alive, birthYear: num('nam_sinh'),
      death: alive ? null : { ld: num('ky_nhat_ngay'), lm: num('ky_nhat_thang'), ly: num('nam_mat') }, marriedTo: g('xuat_gia') === '0' ? '' : g('xuat_gia'), adopted: g('duong_tu') === '1', spouses, bio: g('tieu_su'), rootGen: g('doi_goc') === '' ? undefined : num('doi_goc'), job: g('nghe_nghiep'), education: g('hoc_van'), career: g('qua_trinh_cong_tac') ? F.parseCareer(g('qua_trinh_cong_tac')) : undefined, honors: g('cong_trang') };
    if (g('noi_an_tang')) p.deathNote = g('noi_an_tang');
    // Thông tin chi tiết của vợ/chồng thứ nhất
    if (p.spouses?.[0]) {
      const vc = { job: g('vc_nghe_nghiep'), education: g('vc_hoc_van'), parents: g('vc_cha_me'), honors: g('vc_cong_trang'), bio: g('vc_tieu_su') };
      Object.entries(vc).forEach(([k, v]) => { if (v) p.spouses[0][k] = v; });
    }
    if (!alive && g('ngay_mat')) { const x = F.deathFromDate(g('ngay_mat')); if (x) p.death = x; else errors.push(`Dòng ${line}: ngày mất phải dạng ngày/tháng/năm, VD 12/05/2001`); }
    Object.keys(p).forEach((k) => (p[k] === '' || p[k] === undefined) && delete p[k]);
    // Giữ những gì không có trong file (ảnh, hồ sơ dâu/rể, ghi chú…) của người đã có
    const old = state.people.get(id);
    if (old) {
      const keep = { ...old };
      CSV_KEYS.forEach((k) => { if (p[k] === undefined) delete keep[k]; });
      p.spouses = (p.spouses || []).map((s) => { const o = (old.spouses || []).find((x) => F.fold(x.name) === F.fold(s.name)); return o ? { ...o, ...s, sid: o.sid } : s; });
      Object.assign(keep, p); p = keep;
    }
    if (p.death && p.death.lm && (p.death.lm < 1 || p.death.lm > 12)) errors.push(`Dòng ${line}: tháng giỗ phải từ 1 đến 12`);
    if (g('dien_thoai') || g('dia_chi') || g('ngay_sinh')) priv[id] = { ...(state.priv[id] || {}), ...(g('dien_thoai') ? { phone: g('dien_thoai') } : {}), ...(g('dia_chi') ? { address: g('dia_chi') } : {}), ...(g('ngay_sinh') ? { birthDate: g('ngay_sinh') } : {}) };
    people.push({ p, line });
  });
  people.forEach(({ p, line }) => { if (p.parentId && !ids.has(p.parentId) && !state.people.has(p.parentId)) errors.push(`Dòng ${line}: không tìm thấy cha/mẹ có id “${p.parentId}”`); });
  return { errors, people: people.map((x) => x.p), priv };
}

function tabData(box) {
  box.innerHTML = `<div class="grid2" style="align-items:start">
    <div class="card pad stack"><h3>Xuất dữ liệu</h3>
      <button class="btn" id="x-csv">${icon('download', 18)}Tải danh sách (Excel .csv)</button>
      <button class="btn" id="x-json">${icon('download', 18)}Tải bản sao lưu đầy đủ (.json)</button>
      <div class="note small">Nên tải bản sao lưu mỗi khi sửa nhiều — cất vào Google Drive của gia đình.</div>
      ${usageNote()}</div>
    <div class="card pad stack"><h3>Nhập từ Excel</h3>
      <div class="small">Điền theo file mẫu (mỗi người một dòng, cột <b>cha_me_id</b> ghi id của cha/mẹ). Trong Excel chọn <i>Lưu thành → CSV UTF-8</i>.</div>
      <div class="row"><button class="btn sm" id="tpl">${icon('download', 16)}Tải file mẫu</button>
        <label class="btn sm primary">${icon('upload', 16)}Chọn file CSV<input type="file" accept=".csv,text/csv" id="in-csv" hidden></label>
        ${can.admin() ? `<label class="btn sm">${icon('upload', 16)}Khôi phục .json<input type="file" accept=".json" id="in-json" hidden></label>` : ''}</div>
      <div id="imp-res"></div></div></div>`;
  $('#x-csv', box).onclick = () => download(`gia-pha-${Date.now()}.csv`, toCSV(), 'text/csv;charset=utf-8');
  $('#x-json', box).onclick = async () => download(`sao-luu-gia-pha-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportAll(), null, 1));
  $('#tpl', box).onclick = () => download('mau-nhap-gia-pha.csv', '﻿' + [COLS, ['t1', 'Lê Văn A', 'nam', '', 1, 2, 'Phái Nhất', 'Ông Hai A', '', '', 'Trưởng chi', 0, 1890, 15, 8, 1960, '', 0, 'Chánh thất: Nguyễn Thị B (Tam Quan) [mất 3/10]', '', '', '', 1, 'Nông dân', '', '', 'Công đức hiến đất xây từ đường'], ['t2', 'Lê Văn C', 'nam', 't1', 1, 2, '', '', '', '', '', 1, 1950, '', '', '', '', 0, 'Chánh thất: Trần Thị D', '', '0905000000', 'Hoài Nhơn', '', 'Giáo viên', 'Cử nhân Sư phạm', '1972-1990: Trường cấp 2 Tam Quan, giáo viên; 1990-2010: Trường THCS Hoài Thanh, hiệu trưởng', 'Nhà giáo ưu tú']].map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  $('#in-csv', box).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const res = rowsToPeople(parseCSV(await f.text()));
    const out = $('#imp-res', box);
    if (res.errors.length) { out.innerHTML = `<div class="note warn"><b>${res.errors.length} lỗi — chưa nhập dòng nào.</b> Sửa rồi chọn lại file.<ul style="margin:6px 0 0;padding-left:18px">${res.errors.slice(0, 30).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`; return; }
    const upd = res.people.filter((p) => state.people.has(p.id)).length;
    out.innerHTML = `<div class="note">Hợp lệ: <b>${res.people.length}</b> dòng (${res.people.length - upd} người mới, ${upd} người cập nhật).<div class="row" style="margin-top:8px"><button class="btn sm primary" id="do-imp">Nhập vào gia phả</button></div></div>`;
    $('#do-imp', out).onclick = async () => { await bulkPeople(res.people, res.priv); await log('Nhập từ Excel', res.people.length + ' người'); toast('Đã nhập ' + res.people.length + ' người'); out.innerHTML = ''; };
  };
  $('#in-json', box) && ($('#in-json', box).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!(await confirmBox(`Khôi phục ${data.people?.length || 0} người, ${data.graves?.length || 0} mộ từ bản sao lưu? Người trùng id sẽ bị ghi đè.`, 'Khôi phục'))) return;
      await importAll(data); await log('Khôi phục sao lưu'); toast('Đã khôi phục');
    } catch (err) { toast('File không hợp lệ: ' + err.message, 'err'); }
  });
}

async function tabLog(box) {
  const list = await listLog().catch(() => []);
  box.innerHTML = `<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Lúc</th><th>Ai</th><th>Làm gì</th><th>Đối tượng</th></tr></thead><tbody>
    ${list.slice(0, 200).map((l) => `<tr><td class="small">${ago(l.createdAt)}</td><td>${esc(l.by)}</td><td>${esc(l.action)}</td><td>${esc(l.target)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có thay đổi nào</td></tr>'}
  </tbody></table></div></div>`;
}

// --- Lượt truy cập (chỉ admin)
async function tabStats(box) {
  if (!can.admin()) { box.innerHTML = '<div class="note">Chỉ trưởng tộc (admin) xem được mục này.</div>'; return; }
  box.innerHTML = '<div class="empty">Đang tải…</div>';
  let s;
  try { s = await readStats(); } catch (e) {
    box.innerHTML = `<div class="note warn">Chưa đọc được số liệu. Cần cập nhật <b>quy tắc bảo mật</b> mới (file firestore.rules) trong Firebase Console → Firestore → Rules.<div class="tiny muted">${esc(e.code || e.message)}</div></div>`;
    return;
  }
  const d = s.days, sum = (arr, k = 'views') => arr.reduce((a, x) => a + (x[k] || 0), 0);
  const today = d[d.length - 1], max = Math.max(1, ...d.map((x) => x.views || 0));
  const lbl = (k) => k.slice(6, 8) + '/' + k.slice(4, 6);
  box.innerHTML = `<div class="st-tiles">
      ${[['Hôm nay', today.views || 0, (today.members || 0) + ' người đăng nhập'], ['7 ngày qua', sum(d.slice(-7)), sum(d.slice(-7), 'members') + ' lượt thành viên'], ['30 ngày qua', sum(d), sum(d, 'members') + ' lượt thành viên'], ['Tổng cộng', Math.max(s.total, sum(d)), 'từ khi bắt đầu đếm']]
        .map(([t, n, sub]) => `<div class="card pad st-tile"><div class="small muted">${t}</div><b>${n.toLocaleString('vi-VN')}</b><div class="tiny muted">${sub}</div></div>`).join('')}
    </div>
    <div class="card pad" style="margin-top:14px"><h3 style="margin-top:0">Lượt xem 30 ngày gần nhất</h3>
      <div class="st-chart">${d.map((x) => `<div class="st-col" title="${lbl(x.day)}: ${x.views || 0} lượt xem, ${x.members || 0} thành viên"><i style="height:${Math.round(((x.views || 0) / max) * 100)}%"><span>${(x.views || 0) || ''}</span><em style="height:${x.views ? Math.round(((x.members || 0) / x.views) * 100) : 0}%"></em></i></div>`).join('')}</div>
      <div class="st-axis"><span>${lbl(d[0].day)}</span><span>${lbl(d[14].day)}</span><span>Hôm nay</span></div>
      <div class="tiny muted" style="margin-top:6px"><span class="st-key v"></span> lượt xem (mỗi máy tính 1 lượt/ngày) &nbsp; <span class="st-key m"></span> trong đó thành viên đăng nhập</div></div>
    <div class="card" style="margin-top:14px"><h3 style="margin:0;padding:16px 18px 10px">Thành viên xem gần đây</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Người xem</th><th>Email</th><th>Lần gần nhất</th><th>Số ngày đã xem</th></tr></thead><tbody>
      ${s.seen.map((x) => `<tr><td>${esc(x.name || '')}</td><td class="small">${esc(x.email || '')}</td><td class="small">${ago(x.at)}</td><td>${x.count || 1}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Chưa có ai đăng nhập xem.</td></tr>'}
    </tbody></table></div></div>`;
}
