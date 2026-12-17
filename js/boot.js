// Khởi động: xác định dòng họ từ đường link rồi mới tải ứng dụng.
//   https://ten-mien/ma-ho/#/pha-do  → gia phả của "ma-ho" (Firebase riêng của họ đó)
//   https://ten-mien/                → trang giới thiệu công ty (danh sách họ công khai)
//   https://ten-mien/quan-ly/        → trang quản lý khách hàng (chỉ công ty)
import * as CFG from './config.js';
// config.js cũ (chưa có CENTRAL / COMPANY) vẫn chạy bình thường như một dòng họ
const { FIREBASE, CLOUDINARY, DEFAULT_SETTINGS } = CFG;
const CENTRAL = CFG.CENTRAL || {};
const COMPANY = { name: 'Cty TNHH Kỹ thuật - Khoa học Minh Anh', product: 'Gia Phả Online', ...(CFG.COMPANY || {}) };

const RESERVED = new Set(['index.html', 'assets', 'js', 'quan-ly', 'favicon.ico']);
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function slugFromUrl() {
  const seg = location.pathname.split('/').filter(Boolean)[0] || '';
  if (seg === 'quan-ly') return { console: true };
  if (seg && !RESERVED.has(seg) && SLUG_RE.test(seg)) return { slug: seg };
  const q = new URLSearchParams(location.search).get('ho');
  if (q && SLUG_RE.test(q)) return { slug: q };
  return {};
}

// Đọc danh bạ trung tâm qua REST (không cần tải thư viện Firebase lần 2)
const REST = () => `https://firestore.googleapis.com/v1/projects/${CENTRAL.projectId}/databases/(default)/documents`;
function fromFs(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return +v.integerValue;
  if ('doubleValue' in v) return v.doubleValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromFs(x)]));
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
  return null;
}
export const docData = (d) => fromFs({ mapValue: { fields: d.fields || {} } });

async function getTenant(slug) {
  const key = 'gp-tenant-' + slug;
  try {
    const r = await fetch(`${REST()}/tenants/${slug}?key=${CENTRAL.apiKey}`);
    if (r.status === 404) { localStorage.removeItem(key); return null; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = docData(await r.json());
    try { localStorage.setItem(key, JSON.stringify(t)); } catch (e) { /* */ }
    return t;
  } catch (e) {
    // Mất mạng hoặc lỗi tạm: dùng bản đã nhớ lần trước
    try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c) return c; } catch (x) { /* */ }
    throw e;
  }
}
export async function listPublicTenants() {
  const r = await fetch(`${REST()}/tenants?key=${CENTRAL.apiKey}&pageSize=300`);
  if (!r.ok) return [];
  const j = await r.json();
  return (j.documents || []).map((d) => ({ slug: d.name.split('/').pop(), ...docData(d) })).filter((t) => t.public && t.status !== 'locked');
}

function hideSplash() { const s = document.getElementById('splash'); if (s) { s.classList.add('out'); setTimeout(() => s.remove(), 800); } }
function page(html) {
  hideSplash();
  document.getElementById('app').innerHTML = `<div class="land">${html}
    <footer class="land-foot">${esc(COMPANY.name)} · © ${new Date().getFullYear()}${COMPANY.phone ? ' · ĐT: ' + esc(COMPANY.phone) : ''}${COMPANY.email ? ' · ' + esc(COMPANY.email) : ''}</footer></div>`;
}
const contact = () => [COMPANY.phone && `Điện thoại / Zalo: <b>${esc(COMPANY.phone)}</b>`, COMPANY.email && `Email: <b>${esc(COMPANY.email)}</b>`, COMPANY.address && esc(COMPANY.address), COMPANY.website && `<a href="${esc(COMPANY.website)}">${esc(COMPANY.website)}</a>`].filter(Boolean).join('<br>');

async function landing() {
  document.title = COMPANY.product + ' · ' + COMPANY.name;
  page(`<header class="land-hero">
      <img class="land-dragon l" src="assets/img/rong.webp" alt=""><img class="land-dragon r" src="assets/img/rong.webp" alt="">
      <div class="land-banner"><b>${esc(COMPANY.product)}</b></div>
      <p class="land-tag">Lưu giữ cội nguồn · Nối kết con cháu muôn phương</p>
      <p class="land-by">${esc(COMPANY.name)}</p>
    </header>
    <section class="land-grid">
      ${[['Phả đồ trực quan', 'Cây gia phả nhiều đời, phóng to thu nhỏ, in khổ lớn treo từ đường.'],
         ['Lịch giỗ âm lịch', 'Tự tính ngày giỗ từ ngày mất, nhắc trước cho cả họ.'],
         ['Bản đồ mộ phần', 'Ghim vị trí, hình ảnh mộ các cụ; lộ trình Chạp mả không sót mộ nào.'],
         ['Con cháu cùng khai báo', 'Gửi link cho từng nhà tự điền, trưởng tộc duyệt.'],
         ['Mã QR', 'In thẻ treo từ đường, ai quét cũng mở được gia phả.'],
         ['Dữ liệu là của dòng họ', 'Mỗi họ một cơ sở dữ liệu riêng, đứng tên dòng họ.']].map(([h, d]) => `<div class="land-card"><h3>${h}</h3><p>${d}</p></div>`).join('')}
    </section>
    <section class="land-box"><h2>Các dòng họ đang dùng</h2><div id="land-list" class="land-list"><span class="muted">Đang tải…</span></div></section>
    ${contact() ? `<section class="land-box"><h2>Liên hệ lập gia phả cho dòng họ</h2><p>${contact()}</p></section>` : ''}`);
  const list = await listPublicTenants().catch(() => []);
  document.getElementById('land-list').innerHTML = list.length
    ? list.map((t) => `<a class="land-item" href="${esc(t.slug)}/"><b>Gia Phả ${esc(t.name || t.slug)}</b><span>${esc(t.place || '')}</span></a>`).join('')
    : '<span class="muted">Chưa có dòng họ nào công khai.</span>';
}
function notice(title, msg) {
  page(`<div class="land-box land-notice"><h2>${esc(title)}</h2><p>${msg}</p>${contact() ? `<p class="small">${contact()}</p>` : ''}<p><a class="btn" href="${location.pathname.split('/').filter(Boolean).length ? '../' : './'}">Về trang chủ</a></p></div>`);
}

export const tenant = { slug: '', info: null };

async function start() {
  const u = slugFromUrl();
  const multi = !!CENTRAL.apiKey;
  if (multi && u.console) { const m = await import('./console.js'); hideSplash(); return m.renderConsole(document.getElementById('app')); }
  if (multi && u.slug) {
    let t;
    try { t = await getTenant(u.slug); } catch (e) { return notice('Không kết nối được', 'Không tải được thông tin dòng họ. Kiểm tra mạng rồi tải lại trang.'); }
    if (!t || !t.firebase?.apiKey) return notice('Không tìm thấy gia phả', `Không có dòng họ nào với mã “${esc(u.slug)}”. Kiểm tra lại đường link hoặc mã QR.`);
    if (t.status === 'locked') return notice('Gia phả đang tạm khóa', `Gia phả ${esc(t.name || '')} đang tạm ngưng. Vui lòng liên hệ ${esc(COMPANY.name)} để mở lại.`);
    Object.assign(FIREBASE, t.firebase);
    Object.assign(CLOUDINARY, t.cloudinary || {});
    if (t.name) DEFAULT_SETTINGS.familyName = t.name;
    if (t.place) DEFAULT_SETTINGS.place = t.place;
    tenant.slug = u.slug; tenant.info = t;
  } else if (multi && !FIREBASE.apiKey) {
    return landing();
  }
  await import('./app.js');
}
start();
