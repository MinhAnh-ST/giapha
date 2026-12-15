// Phiếu khai báo gia đình — con cháu mở bằng link mời, không cần tài khoản
import { state, can, invites, submissions } from './store.js';
import * as F from './family.js';
import { esc, $, icon, toast, formData } from './util.js';
import { personDatalist, pickLabel, pickId } from './app.js';
import { canChiYear } from './lunar.js';

const toArr = (o) => (o ? Object.keys(o).sort((a, b) => a - b).map((k) => o[k]) : []);

export async function renderKhaiBao(el, q, token) {
  el.innerHTML = '<div class="empty">Đang mở phiếu…</div>';
  let inv = null;
  if (token === 'thanh-vien' && can.member()) inv = { id: 'thanh-vien', label: 'Thành viên tự khai', active: true };
  else inv = await invites.get(token).catch(() => null);
  if (!inv || !inv.active) {
    el.innerHTML = `<div class="card pad" style="max-width:560px;margin:30px auto;text-align:center"><h2 style="color:var(--red)">Link không còn dùng được</h2><p class="muted">Link mời này đã bị khóa hoặc không đúng. Xin trưởng tộc gửi lại link mới.</p><a class="btn" href="#/">Về trang gia phả</a></div>`;
    return;
  }
  const anchor = inv.anchorId ? F.person(inv.anchorId) : null;
  let spouses = [{ role: 'Chánh thất', alive: true }];
  let children = [];
  el.innerHTML = `<div style="max-width:760px;margin:0 auto">
  <div class="hero" style="padding:24px 26px;margin-bottom:16px"><div class="eyebrow">${esc(state.settings.familyName)} — ${esc(state.settings.place)}</div>
    <h1 style="font-size:40px">Phiếu khai báo gia đình</h1>
    <p>${esc(inv.label)}. Điền thông tin của mình (hoặc của người thân), vợ/chồng và các con. Trưởng tộc sẽ xem và duyệt trước khi ghi vào gia phả.</p></div>
  <form id="kb" class="stack" autocomplete="off">
    <fieldset><legend>1 · Người được khai là con của ai?</legend><div class="stack">
      ${anchor ? `<div class="note">Theo link mời: con của <b>${esc(F.displayName(anchor))}</b> (${F.genLabel(F.genOf(anchor.id))}${F.branchOf(anchor.id) ? ', ' + esc(F.branchOf(anchor.id)) : ''}). Nếu không đúng, chọn lại bên dưới.</div>` : ''}
      <label class="f">Cha (hoặc mẹ) trong gia phả<input name="parentPick" list="dl-people" value="${anchor ? esc(pickLabel(anchor)) : ''}" placeholder="Gõ tên cha rồi chọn trong gợi ý"></label>
      <label class="f">Không tìm thấy trong danh sách? Ghi tên cha và ông nội<input name="parentText" placeholder="VD: Cha Lê Văn Ba, ông nội Lê Văn Lộc"></label>
      ${personDatalist()}
    </div></fieldset>
    <fieldset><legend>2 · Người được khai</legend><div class="stack">
      <div class="grid2"><label class="f">Họ và tên khai sinh *<input name="self.name" required></label><label class="f">Tên thường gọi<input name="self.commonName" placeholder="VD: Hai Hùng"></label></div>
      <div class="grid3">
        <label class="f">Giới tính<select name="self.gender"><option value="nam">Nam</option><option value="nu">Nữ</option></select></label>
        <label class="f">Con thứ mấy<select name="self.order" data-num>${Array.from({ length: 12 }, (_, i) => i + 2).map((n) => `<option value="${n}">${F.thuName(n)}${n === 2 ? ' (đầu lòng)' : ''}</option>`).join('')}</select></label>
        <label class="f">Năm sinh (dương)<input name="self.birthYear" data-num inputmode="numeric" id="kby"><small id="kbl"></small></label>
      </div>
      <div class="grid3"><label class="f">Nghề nghiệp<input name="self.job" placeholder="VD: Giáo viên"></label><label class="f">Chức danh / chức vụ<input name="self.title"></label><label class="f">Học vấn<input name="self.education"></label></div>
      <label class="f">Quá trình công tác <small>(mỗi dòng một giai đoạn, VD: 1990-2010: Trường THCS Hoài Thanh, hiệu trưởng)</small><textarea name="careerText" rows="3"></textarea></label>
      <label class="f">Công trạng · khen thưởng · danh hiệu<textarea name="self.honors" rows="2"></textarea></label>
      <label class="chk"><input type="checkbox" id="kdead">Người này đã mất</label>
      <div class="grid2 hidden" id="kdeath"><label class="f">Ngày giỗ (âm lịch)<input name="self.death.ld" data-num inputmode="numeric" placeholder="ngày"></label><label class="f">Tháng giỗ (âm lịch)<input name="self.death.lm" data-num inputmode="numeric" placeholder="tháng"></label></div>
      <div class="grid2"><label class="f">Điện thoại / Zalo <small>(chỉ thành viên thấy)</small><input name="priv.phone" inputmode="tel"></label><label class="f">Nơi ở hiện nay <small>(chỉ thành viên thấy)</small><input name="priv.address"></label></div>
    </div></fieldset>
    <fieldset><legend>3 · Vợ / chồng</legend><div class="stack" id="ksp"></div><button type="button" class="btn sm" id="kaddsp" style="margin-top:10px">${icon('plus', 16)}Thêm vợ / chồng</button></fieldset>
    <fieldset><legend>4 · Các con</legend><div class="stack" id="kch"></div><button type="button" class="btn sm" id="kaddch" style="margin-top:10px">${icon('plus', 16)}Thêm con</button></fieldset>
    <fieldset><legend>5 · Người điền phiếu</legend><div class="stack">
      <div class="grid2"><label class="f">Họ tên người điền *<input name="submitter" required></label><label class="f">Số điện thoại để trưởng tộc hỏi lại<input name="contact" inputmode="tel"></label></div>
      <label class="f">Ghi chú thêm<textarea name="note" placeholder="Ngày giỗ ông bà, nơi an táng, chuyện cần đính chính…"></textarea></label>
      <label class="chk"><input type="checkbox" id="kok" required>Tôi đồng ý cho hiện tên, đời, quan hệ ở trang gia phả công khai. Số điện thoại, địa chỉ chỉ thành viên trong họ xem được.</label>
    </div></fieldset>
    <button class="btn primary lg block">${icon('check', 18)}Gửi phiếu cho trưởng tộc</button>
  </form></div>`;
  const form = $('#kb', el);
  const sync = () => { const d = formData(form); spouses = toArr(d.spouses); children = toArr(d.children); };
  const drawSp = () => { $('#ksp', el).innerHTML = spouses.map((s, i) => `<div class="grid3" style="align-items:end"><label class="f">Vai<select name="spouses.${i}.role">${F.SPOUSE_ROLES.map((r) => `<option ${s.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label><label class="f">Họ tên<input name="spouses.${i}.name" value="${esc(s.name || '')}"></label><label class="f">Quê<input name="spouses.${i}.origin" value="${esc(s.origin || '')}"></label><input type="hidden" name="spouses.${i}.alive" value="1"></div>`).join(''); };
  const drawCh = () => { $('#kch', el).innerHTML = children.map((c, i) => `<div class="grid3" style="align-items:end"><label class="f">Tên con ${i + 1}<input name="children.${i}.name" value="${esc(c.name || '')}"></label><label class="f">Giới tính<select name="children.${i}.gender"><option value="nam" ${c.gender !== 'nu' ? 'selected' : ''}>Nam</option><option value="nu" ${c.gender === 'nu' ? 'selected' : ''}>Nữ</option></select></label><label class="f">Năm sinh<input name="children.${i}.birthYear" data-num inputmode="numeric" value="${c.birthYear || ''}"></label></div>`).join('') || '<div class="small muted">Chưa có — bấm “Thêm con”.</div>'; };
  drawSp(); drawCh();
  $('#kaddsp', el).onclick = () => { sync(); spouses.push({ role: 'Kế thất' }); drawSp(); };
  $('#kaddch', el).onclick = () => { sync(); children.push({}); drawCh(); };
  $('#kby', el).oninput = (e) => { const y = +e.target.value; $('#kbl', el).textContent = y > 1000 && y < 3000 ? 'Năm ' + canChiYear(y) : ''; };
  $('#kdead', el).onchange = (e) => $('#kdeath', el).classList.toggle('hidden', !e.target.checked);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(form);
    const parentId = pickId(d.parentPick);
    if (!parentId && !d.parentText) return toast('Chọn cha/mẹ trong gia phả hoặc ghi tên cha và ông nội', 'err');
    const dead = $('#kdead', el).checked;
    const self = { ...d.self, alive: !dead, death: dead ? d.self.death : null, career: F.parseCareer(d.careerText) };
    const data = {
      parentId, parentText: d.parentText, self, note: d.note, priv: d.priv,
      spouses: toArr(d.spouses).filter((s) => s.name).map((s) => ({ role: s.role, name: s.name, origin: s.origin, alive: true })),
      children: toArr(d.children).filter((c) => c.name).map((c, i) => ({ ...c, order: i + 2 })),
    };
    const btn = form.querySelector('button.primary'); btn.disabled = true;
    try {
      await submissions.put({ kind: 'family', status: 'pending', inviteId: inv.id, createdAt: Date.now(), submitter: d.submitter, contact: d.contact, data });
      el.innerHTML = `<div class="card pad" style="max-width:560px;margin:30px auto;text-align:center"><div style="color:var(--ok)">${icon('check', 48)}</div><h2 style="color:var(--red);margin:8px 0">Đã gửi phiếu</h2><p>Cảm ơn ${esc(d.submitter)}. Trưởng tộc sẽ xem và ghi vào gia phả. Có thể khai thêm cho gia đình khác bằng cùng link này.</p><div class="row" style="justify-content:center"><a class="btn" href="#/">Xem gia phả</a><button class="btn primary" id="again">Khai thêm phiếu</button></div></div>`;
      $('#again', el).onclick = () => renderKhaiBao(el, q, token);
    } catch (err) { btn.disabled = false; toast('Chưa gửi được: ' + err.message, 'err'); }
  };
}
