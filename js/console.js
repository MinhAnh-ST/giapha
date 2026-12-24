// Trang QUẢN LÝ KHÁCH HÀNG (chỉ công ty): danh bạ các dòng họ trong Firebase trung tâm.
//   tenants/{maHo}        → công khai: tên họ, quê, trạng thái, cấu hình Firebase/Cloudinary riêng của họ
//   tenantsPrivate/{maHo} → chỉ công ty: người liên hệ, điện thoại, email admin, gói, hạn dùng, ghi chú
//   admins/{email}        → ai được vào trang này
import * as CFG from './config.js';
const CENTRAL = CFG.CENTRAL || {};
const COMPANY = { name: 'Cty TNHH Kỹ thuật - Khoa học Minh Anh', product: 'Gia Phả Online', ...(CFG.COMPANY || {}) };
import { SLUG_RE } from './boot.js';
import { esc, $, $$, toast, modal, closeModal, confirmBox, copyText, loadScript } from './util.js';

const FB_VER = '10.12.2';
let fb = null, me = null, rows = [], root = null;

async function fbInit() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [app, a, f] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const inst = app.initializeApp(CENTRAL, 'central');
  fb = { db: f.getFirestore(inst), auth: a.getAuth(inst), f, a };
}
const siteBase = () => location.origin + '/';
export const tenantUrl = (slug) => siteBase() + slug + '/';

async function qrSvg(text) {
  await loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js');
  const qr = window.qrcode(0, 'M'); qr.addData(unescape(encodeURIComponent(text))); qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

// Dán nguyên đoạn "const firebaseConfig = {...}" lấy ở Firebase Console
export function parseFirebase(text) {
  const out = {};
  for (const m of String(text || '').matchAll(/(apiKey|authDomain|projectId|storageBucket|messagingSenderId|appId|measurementId)\s*:\s*["'`]([^"'`]+)["'`]/g)) out[m[1]] = m[2].trim();
  return out;
}
const cfgText = (c) => c && c.apiKey ? `{\n  apiKey: "${c.apiKey}",\n  authDomain: "${c.authDomain || ''}",\n  projectId: "${c.projectId || ''}",\n  storageBucket: "${c.storageBucket || ''}",\n  messagingSenderId: "${c.messagingSenderId || ''}",\n  appId: "${c.appId || ''}"\n}` : '';

export async function renderConsole(el) {
  root = el;
  document.title = 'Quản lý khách hàng · ' + COMPANY.product;
  el.innerHTML = `<div class="cs"><div class="cs-in"><div class="empty">Đang kết nối…</div></div></div>`;
  try { await fbInit(); } catch (e) { el.querySelector('.cs-in').innerHTML = `<div class="note warn">Không tải được Firebase trung tâm: ${esc(e.message)}</div>`; return; }
  fb.a.onAuthStateChanged(fb.auth, async (u) => {
    me = u ? (u.email || '').toLowerCase() : null;
    if (!me) return loginView();
    let ok = false;
    try { ok = (await fb.f.getDoc(fb.f.doc(fb.db, 'admins', me))).exists(); } catch (e) { ok = false; }
    if (!ok) return deniedView();
    await load();
    listView();
  });
}
const shell = (body) => {
  root.innerHTML = `<div class="cs"><header class="cs-top"><div><b>${esc(COMPANY.product)}</b> · Quản lý khách hàng</div>
    <div class="row">${me ? `<span class="small">${esc(me)}</span><button class="btn sm ghost" id="cs-out">Đăng xuất</button>` : ''}</div></header>
    <div class="cs-in">${body}</div><div class="credit">${esc(COMPANY.name)} · © ${new Date().getFullYear()}</div></div>`;
  $('#cs-out')?.addEventListener('click', () => fb.a.signOut(fb.auth));
};
function loginView() {
  shell(`<div class="card pad stack" style="max-width:440px;margin:40px auto;text-align:center"><h2>Đăng nhập</h2>
    <p class="small muted">Chỉ tài khoản của công ty được vào trang này.</p>
    <button class="btn primary" id="cs-in">Đăng nhập bằng Google</button></div>`);
  $('#cs-in').onclick = () => { const pv = new fb.a.GoogleAuthProvider(); pv.setCustomParameters({ prompt: 'select_account' }); return fb.a.signInWithPopup(fb.auth, pv).catch((e) => toast('Đăng nhập lỗi: ' + e.code, 'err')); };
}
function deniedView() {
  shell(`<div class="card pad stack" style="max-width:520px;margin:40px auto"><h2>Chưa có quyền</h2>
    <p>Tài khoản <b>${esc(me)}</b> chưa có trong danh sách quản lý.</p>
    <p class="small">Thêm quyền: Firebase Console (project trung tâm) → Firestore → collection <code>admins</code> → document ID = <code>${esc(me)}</code> → trường <code>role</code> = <code>owner</code>.</p></div>`);
}

async function load() {
  const { f, db } = fb;
  const [pub, priv] = await Promise.all([f.getDocs(f.collection(db, 'tenants')), f.getDocs(f.collection(db, 'tenantsPrivate'))]);
  const pv = Object.fromEntries(priv.docs.map((d) => [d.id, d.data()]));
  rows = pub.docs.map((d) => ({ slug: d.id, ...d.data(), priv: pv[d.id] || {} })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
const STATUS = { active: ['Đang dùng', 'ok'], trial: ['Dùng thử', 'warn'], locked: ['Tạm khóa', 'err'] };
const fmtD = (t) => t ? new Date(t).toLocaleDateString('vi-VN') : '';
function expired(r) { return r.priv.paidUntil && new Date(r.priv.paidUntil) < new Date(); }

function listView(filter = '') {
  const q = filter.toLowerCase();
  const list = rows.filter((r) => !q || [r.slug, r.name, r.place, r.priv.contactName, r.priv.phone, r.priv.email].join(' ').toLowerCase().includes(q));
  const n = (s) => rows.filter((r) => (r.status || 'active') === s).length;
  shell(`<div class="row between" style="margin-bottom:16px;flex-wrap:wrap;gap:10px">
      <div class="row" style="gap:8px;flex-wrap:wrap"><span class="tag">${rows.length} dòng họ</span><span class="tag">${n('active')} đang dùng</span><span class="tag">${n('trial')} dùng thử</span><span class="tag">${n('locked')} tạm khóa</span></div>
      <div class="row" style="gap:8px"><input id="cs-q" type="search" placeholder="Tìm họ, mã, người liên hệ…" value="${esc(filter)}" style="min-width:220px"><button class="btn primary" id="cs-add">+ Thêm dòng họ</button></div></div>
    ${list.length ? `<div class="tbl-wrap card"><table class="cs-tbl"><thead><tr><th>Dòng họ</th><th>Mã / link</th><th>Liên hệ</th><th>Trạng thái</th><th>Hạn dùng</th><th></th></tr></thead><tbody>
      ${list.map((r) => { const [st, k] = STATUS[r.status || 'active'] || STATUS.active; return `<tr>
        <td><b>Gia Phả ${esc(r.name || '')}</b><div class="small muted">${esc(r.place || '')}${r.public ? ' · công khai' : ''}</div></td>
        <td><a href="${esc(tenantUrl(r.slug))}" target="_blank" rel="noopener">${esc(r.slug)}</a><div class="small muted">${esc(r.firebase?.projectId || '— chưa có Firebase')}</div></td>
        <td>${esc(r.priv.contactName || '')}<div class="small muted">${esc([r.priv.phone, r.priv.email].filter(Boolean).join(' · '))}</div></td>
        <td><span class="cs-st ${k}">${st}</span></td>
        <td class="${expired(r) ? 'cs-exp' : ''}">${esc(r.priv.paidUntil ? new Date(r.priv.paidUntil).toLocaleDateString('vi-VN') : '')}</td>
        <td><div class="row" style="gap:6px;justify-content:flex-end;flex-wrap:nowrap"><button class="btn sm" data-qr="${esc(r.slug)}">QR</button><button class="btn sm" data-ck="${esc(r.slug)}">Cài đặt</button><button class="btn sm" data-ed="${esc(r.slug)}">Sửa</button></div></td></tr>`; }).join('')}
      </tbody></table></div>` : `<div class="empty card pad">${rows.length ? 'Không có kết quả.' : 'Chưa có dòng họ nào. Bấm “Thêm dòng họ” để bắt đầu.'}</div>`}`);
  const qi = $('#cs-q'); qi.oninput = () => { const v = qi.value, pos = qi.selectionStart; listView(v); const n2 = $('#cs-q'); n2.focus(); n2.setSelectionRange(pos, pos); };
  $('#cs-add').onclick = () => editTenant(null);
  $$('[data-ed]').forEach((b) => b.onclick = () => editTenant(rows.find((r) => r.slug === b.dataset.ed)));
  $$('[data-ck]').forEach((b) => b.onclick = () => checklist(rows.find((r) => r.slug === b.dataset.ck)));
  $$('[data-qr]').forEach((b) => b.onclick = async () => {
    const r = rows.find((x) => x.slug === b.dataset.qr), url = tenantUrl(r.slug), svg = await qrSvg(url);
    modal('Mã QR · Gia Phả ' + (r.name || ''), `<div class="stack" style="align-items:center"><div style="width:240px">${svg}</div><div class="small">${esc(url)}</div>
      <div class="row"><button class="btn" id="qr-copy">Chép link</button><button class="btn primary" id="qr-dl">Tải mã QR (SVG)</button></div></div>`);
    $('#qr-copy').onclick = () => copyText(url).then(() => toast('Đã chép link'));
    $('#qr-dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); a.download = 'qr-' + r.slug + '.svg'; a.click(); };
  });
}

function editTenant(r) {
  const isNew = !r; r = r || { status: 'trial', public: false, priv: {} };
  const p = r.priv || {};
  modal(isNew ? 'Thêm dòng họ' : 'Sửa · Gia Phả ' + (r.name || ''), `<form id="tf" class="stack">
    <div class="cs-2">
      <label class="f">Tên dòng họ<input name="name" required placeholder="Họ Trần" value="${esc(r.name || '')}"></label>
      <label class="f">Mã họ (trong đường link)<input name="slug" required ${isNew ? '' : 'readonly'} placeholder="tran-hoai-an" value="${esc(r.slug || '')}" pattern="[a-z0-9][a-z0-9\\-]{1,38}[a-z0-9]"></label>
    </div>
    <div class="small muted" id="t-link">${r.slug ? esc(tenantUrl(r.slug)) : 'Chữ thường không dấu, số và dấu gạch ngang. Ví dụ: tran-hoai-an'}</div>
    <label class="f">Quê quán<input name="place" placeholder="Hoài Ân, Bình Định" value="${esc(r.place || '')}"></label>
    <div class="cs-2">
      <label class="f">Trạng thái<select name="status">${Object.entries(STATUS).map(([k, [t]]) => `<option value="${k}" ${(r.status || 'active') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="f">Hạn dùng (để trống = không hạn)<input type="date" name="paidUntil" value="${esc(p.paidUntil || '')}"></label>
    </div>
    <label class="row" style="gap:8px"><input type="checkbox" name="public" ${r.public ? 'checked' : ''}> Hiện tên dòng họ ở trang giới thiệu của công ty</label>
    <h4 style="margin:8px 0 0">Firebase riêng của dòng họ</h4>
    <label class="f">Dán đoạn cấu hình (firebaseConfig) lấy ở Firebase Console<textarea name="fbcfg" rows="7" spellcheck="false" style="font-family:monospace;font-size:12px" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;...&quot;,&#10;  ...&#10;};">${esc(cfgText(r.firebase))}</textarea></label>
    <div class="cs-2">
      <label class="f">Cloudinary · cloud name (tùy chọn)<input name="cloudName" value="${esc(r.cloudinary?.cloudName || '')}"></label>
      <label class="f">Cloudinary · upload preset<input name="uploadPreset" value="${esc(r.cloudinary?.uploadPreset || '')}"></label>
    </div>
    <h4 style="margin:8px 0 0">Liên hệ (chỉ công ty thấy)</h4>
    <div class="cs-2">
      <label class="f">Người đại diện / trưởng tộc<input name="contactName" value="${esc(p.contactName || '')}"></label>
      <label class="f">Điện thoại / Zalo<input name="phone" value="${esc(p.phone || '')}"></label>
    </div>
    <div class="cs-2">
      <label class="f">Gmail quản trị của dòng họ<input name="email" type="email" value="${esc(p.email || '')}"></label>
      <label class="f">Gói / giá<input name="plan" placeholder="Trọn gói 2.000.000đ" value="${esc(p.plan || '')}"></label>
    </div>
    <label class="f">Ghi chú<textarea name="notes" rows="3">${esc(p.notes || '')}</textarea></label>
    <div class="row between"><div>${isNew ? '' : '<button type="button" class="btn ghost danger" id="t-del">Xóa khỏi danh bạ</button>'}</div>
      <div class="row"><button type="button" class="btn" id="t-test">Kiểm tra kết nối</button><button class="btn primary">${isNew ? 'Tạo' : 'Lưu'}</button></div></div>
  </form>`, { wide: true });
  const fm = $('#tf');
  if (isNew) fm.name.addEventListener('input', () => {
    if (fm.slug.dataset.touched) return;
    fm.slug.value = fm.name.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/^ho\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    $('#t-link').textContent = tenantUrl(fm.slug.value || 'ma-ho');
  });
  fm.slug.addEventListener('input', () => { fm.slug.dataset.touched = 1; $('#t-link').textContent = tenantUrl(fm.slug.value || 'ma-ho'); });
  $('#t-test').onclick = async () => {
    const c = parseFirebase(fm.fbcfg.value);
    if (!c.apiKey || !c.projectId) return toast('Chưa dán đúng đoạn cấu hình Firebase', 'err');
    const res = await testTenant(c);
    toast(res.msg, res.ok ? '' : 'err');
  };
  $('#t-del')?.addEventListener('click', async () => {
    if (!await confirmBox(`Xóa “${r.name}” khỏi danh bạ? Dữ liệu gia phả trong Firebase của họ KHÔNG bị xóa, chỉ link ${r.slug} ngừng hoạt động.`, 'Xóa', true)) return;
    await fb.f.deleteDoc(fb.f.doc(fb.db, 'tenants', r.slug)); await fb.f.deleteDoc(fb.f.doc(fb.db, 'tenantsPrivate', r.slug));
    closeModal(); toast('Đã xóa'); await load(); listView();
  });
  fm.onsubmit = async (e) => {
    e.preventDefault();
    const slug = fm.slug.value.trim();
    if (!SLUG_RE.test(slug) || ['assets', 'js', 'quan-ly', 'index-html'].includes(slug)) return toast('Mã họ không hợp lệ', 'err');
    if (isNew && rows.some((x) => x.slug === slug)) return toast('Mã họ này đã có', 'err');
    const firebase = parseFirebase(fm.fbcfg.value);
    if (fm.fbcfg.value.trim() && !firebase.apiKey) return toast('Đoạn cấu hình Firebase chưa đúng', 'err');
    const pub = { name: fm.name.value.trim(), place: fm.place.value.trim(), status: fm.status.value, public: fm.public.checked,
      firebase, cloudinary: { cloudName: fm.cloudName.value.trim(), uploadPreset: fm.uploadPreset.value.trim() }, updatedAt: Date.now() };
    if (isNew) pub.createdAt = Date.now();
    const priv = { contactName: fm.contactName.value.trim(), phone: fm.phone.value.trim(), email: fm.email.value.trim().toLowerCase(), plan: fm.plan.value.trim(), paidUntil: fm.paidUntil.value, notes: fm.notes.value.trim(), updatedAt: Date.now(), by: me };
    try {
      await fb.f.setDoc(fb.f.doc(fb.db, 'tenants', slug), pub, { merge: true });
      await fb.f.setDoc(fb.f.doc(fb.db, 'tenantsPrivate', slug), priv, { merge: true });
    } catch (err) { return toast('Lưu lỗi: ' + err.code, 'err'); }
    closeModal(); toast(isNew ? 'Đã tạo dòng họ' : 'Đã lưu'); await load(); listView();
    if (isNew) checklist(rows.find((x) => x.slug === slug));
  };
}

// Đọc thử settings/site của dòng họ bằng REST: 200/404 = cấu hình + quy tắc đúng; 403 = chưa dán quy tắc
export async function testTenant(c) {
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${c.projectId}/databases/(default)/documents/settings/site?key=${c.apiKey}`);
    if (r.ok) return { ok: true, msg: 'Kết nối tốt · đã có dữ liệu cài đặt' };
    if (r.status === 404) {
      const j = await r.json().catch(() => ({}));
      if (/database.*does not exist|NOT_FOUND.*database/i.test(JSON.stringify(j)) && !/document/i.test(j.error?.message || '')) return { ok: false, msg: 'Chưa tạo Firestore Database trong Firebase của họ' };
      return { ok: true, msg: 'Kết nối tốt · gia phả còn trống' };
    }
    if (r.status === 403) return { ok: false, msg: 'Kết nối được nhưng chưa dán quy tắc bảo mật (Rules)' };
    if (r.status === 400) return { ok: false, msg: 'Mã apiKey không đúng' };
    return { ok: false, msg: 'Lỗi ' + r.status };
  } catch (e) { return { ok: false, msg: 'Không kết nối được: ' + e.message }; }
}

async function checklist(r) {
  const host = location.hostname, email = r.priv?.email || '(gmail quản trị của họ)';
  let rules = '';
  try { rules = await (await fetch(new URL('firestore.rules', location.origin + '/'))).text(); } catch (e) { /* */ }
  const proj = r.firebase?.projectId;
  const fc = (path) => proj ? `https://console.firebase.google.com/project/${proj}/${path}` : 'https://console.firebase.google.com/';
  modal('Cài đặt Firebase · Gia Phả ' + (r.name || ''), `<ol class="cs-steps">
    <li><b>Tạo project</b> tại <a href="https://console.firebase.google.com/" target="_blank" rel="noopener">Firebase Console</a> (tên gợi ý: <code>giapha-${esc(r.slug)}</code>), thêm <b>Web app</b>, chép đoạn <code>firebaseConfig</code> dán vào ô “Sửa” của dòng họ này.</li>
    <li><b>Firestore Database</b> → Create database → khu vực <code>asia-southeast1</code> (Singapore) → <a href="${fc('firestore/rules')}" target="_blank" rel="noopener">Rules</a> → dán quy tắc bên dưới → Publish.
      <div class="row" style="margin-top:6px"><button class="btn sm" id="ck-rules" ${rules ? '' : 'disabled'}>Chép quy tắc bảo mật</button></div></li>
    <li><b>Authentication</b> → Get started → <a href="${fc('authentication/providers')}" target="_blank" rel="noopener">Sign-in method</a> → bật <b>Google</b>.</li>
    <li>Authentication → <a href="${fc('authentication/settings')}" target="_blank" rel="noopener">Settings → Authorized domains</a> → Add domain: <code>${esc(host)}</code> <button class="btn sm" id="ck-host">Chép</button></li>
    <li>Firestore → <a href="${fc('firestore/data')}" target="_blank" rel="noopener">Data</a> → Start collection <code>members</code> → Document ID <code>${esc(email)}</code> → thêm trường <code>role</code> (string) = <code>admin</code>.</li>
    <li>Bấm <b>Kiểm tra kết nối</b> bên dưới. Đạt thì mở link, đăng nhập bằng Gmail quản trị để chắc chắn.</li>
    <li><b>Bàn giao quyền chủ</b>: Project settings → <a href="${fc('settings/iam')}" target="_blank" rel="noopener">Users and permissions</a> → Add member: <code>${esc(email)}</code> → quyền <b>Owner</b>. Họ chấp nhận lời mời trong email là Firebase thuộc về dòng họ.</li>
  </ol>
  <div class="row between" style="margin-top:12px"><div class="small">Link: <a href="${esc(tenantUrl(r.slug))}" target="_blank" rel="noopener">${esc(tenantUrl(r.slug))}</a></div>
  <button class="btn primary" id="ck-test" ${proj ? '' : 'disabled'}>Kiểm tra kết nối</button></div><div id="ck-res" class="small" style="margin-top:8px"></div>`, { wide: true });
  $('#ck-rules')?.addEventListener('click', () => copyText(rules).then(() => toast('Đã chép quy tắc')));
  $('#ck-host').onclick = () => copyText(host).then(() => toast('Đã chép ' + host));
  $('#ck-test')?.addEventListener('click', async () => { const res = await testTenant(r.firebase); $('#ck-res').innerHTML = `<span class="${res.ok ? '' : 'cs-exp'}">${res.ok ? '✓' : '✗'} ${esc(res.msg)}</span>`; });
}
