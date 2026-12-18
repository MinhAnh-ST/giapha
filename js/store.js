// Lớp dữ liệu: chế độ DEMO (lưu trong trình duyệt) hoặc FIREBASE (Firestore + đăng nhập Google).
// Người trong phả được gom vào 4 "khối" (people/c0..c3) để mỗi lượt xem chỉ tốn vài lượt đọc.
import { FIREBASE, DEFAULT_SETTINGS } from './config.js';
import { makeSample } from './sample.js';

const FB_VER = '10.12.2';
// 16 khối × tối đa 1 MiB mỗi khối: đủ cho vài nghìn hồ sơ có tiểu sử, quá trình công tác dài
const CHUNKS = 16;
const loc = { people: {}, private: {}, graves: {} }; // người/mộ đang nằm ở khối nào (dữ liệu cũ có thể ở khối khác)
const chunkOf = (id, col = 'people') => loc[col]?.[id] || (() => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'c' + (h % CHUNKS); })();
export const chunkSizes = {};
export const newId = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const state = {
  mode: FIREBASE.apiKey ? 'firebase' : 'demo',
  ready: false,
  user: null,
  role: '', // '' khách | member | editor | admin
  settings: { ...DEFAULT_SETTINGS },
  people: new Map(),
  priv: {},
  graves: [],
};
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((f) => f());

export const can = {
  member: () => ['member', 'editor', 'admin'].includes(state.role),
  edit: () => ['editor', 'admin'].includes(state.role),
  admin: () => state.role === 'admin',
  seeGraves: () => can.member() || !!state.settings.gravesPublic,
};

// ---------------- DEMO ----------------
const DEMO_KEY = 'giapha-demo-v1';
let demo = null;
function demoLoad() {
  try { const raw = localStorage.getItem(DEMO_KEY); if (raw) demo = JSON.parse(raw); } catch (e) { /* bỏ qua */ }
  if (demo && !Array.isArray(demo.visits)) demo.visits = [];
  if (!demo || !demo.people) {
    const s = makeSample();
    demo = { settings: { ...DEFAULT_SETTINGS }, people: s.people, priv: s.priv, graves: s.graves, submissions: [], invites: [], members: [{ email: 'truongtoc@example.com', role: 'admin' }], log: [], visits: [], role: 'admin' };
    demo.invites.push({ id: 'demo123', label: 'Con cháu Phái Nhì', anchorId: demo.people.find((p) => p.branch === 'Phái Nhì')?.id || 'p1', active: true, createdAt: Date.now() });
    setTimeout(demoSave, 0);
    demo.submissions.push({ id: 's1', status: 'pending', createdAt: Date.now() - 3600e3, kind: 'family', inviteId: 'demo123', submitter: 'Lê Văn Hùng', anchorId: demo.invites[0].anchorId, data: { parentId: demo.invites[0].anchorId, self: { name: 'Lê Văn Hùng', gender: 'nam', order: 2, birthYear: 1978, alive: true, commonName: 'Hai Hùng' }, spouses: [{ name: 'Nguyễn Thị Hoa', role: 'Chánh thất', origin: 'Tam Quan', alive: true }], children: [{ name: 'Lê Minh Khang', gender: 'nam', birthYear: 2006, order: 2 }, { name: 'Lê Ngọc Hân', gender: 'nu', birthYear: 2010, order: 3 }], priv: { phone: '0905 000 000' } } });
  }
}
function demoSave() { try { localStorage.setItem(DEMO_KEY, JSON.stringify(demo)); } catch (e) { /* bộ nhớ đầy hoặc bị chặn */ } }
export function demoReset() { try { localStorage.removeItem(DEMO_KEY); } catch (e) { /* */ } demo = null; return init(); }
export function demoSetRole(r) { demo.role = r; state.role = r; state.user = r ? { name: 'Tài khoản demo', email: 'demo@example.com' } : null; demoSave(); applyDemo(); emit(); }
function applyDemo() {
  state.settings = { ...DEFAULT_SETTINGS, ...demo.settings };
  state.people = new Map(demo.people.map((p) => [p.id, p]));
  state.priv = can.member() ? demo.priv : {};
  state.graves = can.seeGraves() ? demo.graves : [];
}

// ---------------- FIREBASE ----------------
let fb = null; // { db, auth, f: firestore fns, a: auth fns }
async function fbLoad() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [app, a, f] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const inst = app.initializeApp(FIREBASE);
  fb = { db: f.getFirestore(inst), auth: a.getAuth(inst), f, a };
  await new Promise((res) => {
    let first = true;
    a.onAuthStateChanged(fb.auth, async (u) => {
      state.user = u ? { name: u.displayName, email: (u.email || '').toLowerCase(), photo: u.photoURL } : null;
      state.role = '';
      if (u) {
        try { const m = await f.getDoc(f.doc(fb.db, 'members', state.user.email)); if (m.exists()) state.role = m.data().role || 'member'; } catch (e) { /* chưa được cấp quyền */ }
      }
      await fbReadAll();
      if (first) { first = false; res(); } else { emit(); hitVisit(); }
    });
  });
}
async function fbReadAll() {
  const { f, db } = fb;
  const s = await f.getDoc(f.doc(db, 'settings', 'site')).catch(() => null);
  state.settings = { ...DEFAULT_SETTINGS, ...(s?.exists() ? s.data() : {}) };
  const ppl = new Map();
  const snap = await f.getDocs(f.collection(db, 'people')).catch(() => null);
  snap?.forEach((d) => { chunkSizes[d.id] = JSON.stringify(d.data()).length; Object.entries(d.data().p || {}).forEach(([id, p]) => { loc.people[id] = d.id; ppl.set(id, { ...p, id }); }); });
  state.people = ppl;
  state.priv = {};
  if (can.member()) {
    const ps = await f.getDocs(f.collection(db, 'private')).catch(() => null);
    ps?.forEach((d) => Object.entries(d.data().p || {}).forEach(([id, v]) => { loc.private[id] = d.id; state.priv[id] = v; }));
  }
  state.graves = [];
  if (can.seeGraves()) {
    const gs = await f.getDocs(f.collection(db, 'graves')).catch(() => null);
    gs?.forEach((d) => Object.entries(d.data().p || {}).forEach(([id, g]) => { loc.graves[id] = d.id; state.graves.push({ ...g, id }); }));
  }
}
async function fbPutChunk(col, id, data) {
  const { f, db } = fb;
  const c = chunkOf(id, col);
  const ref = f.doc(db, col, c);
  const clean = data === null ? f.deleteField() : JSON.parse(JSON.stringify(data));
  try { await f.updateDoc(ref, { ['p.' + id]: clean }); }
  catch (e) {
    if (data === null) return;
    await f.setDoc(ref, { p: { [id]: clean } }, { merge: true });
  }
  if (data === null) delete loc[col][id]; else loc[col][id] = c;
}

// ---------------- CHUNG ----------------
export async function init() {
  if (state.mode === 'demo') { demoLoad(); state.role = demo.role; state.user = demo.role ? { name: 'Tài khoản demo', email: 'demo@example.com' } : null; applyDemo(); }
  else await fbLoad();
  state.ready = true; emit();
  setTimeout(hitVisit, 1500);
}

// ---------------- Lượt truy cập ----------------
// Mỗi máy chỉ tính 1 lượt mỗi ngày. stats/dYYYYMMDD {day, views, members}, stats/total {views}; seen/{email} người đăng nhập xem gần nhất.
const dayKey = (d = new Date()) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const lsKey = () => 'gp-hit-' + (FIREBASE.projectId || 'demo');
export async function hitVisit() {
  const day = dayKey();
  let mark = {};
  try { mark = JSON.parse(localStorage.getItem(lsKey()) || '{}'); } catch (e) { /* */ }
  if (mark.day !== day) mark = { day };
  const email = state.user?.email || '';
  const newView = !mark.v, newMember = !!email && can.member() && !mark['m:' + email];
  if (!newView && !newMember) return;
  try {
    if (state.mode === 'demo') {
      demo.stats = demo.stats || {}; const d = demo.stats[day] = demo.stats[day] || { day, views: 0, members: 0 };
      if (newView) d.views++; if (newMember) d.members++;
      if (newMember) { demo.seen = demo.seen || {}; demo.seen[email] = { email, name: state.user.name, at: Date.now(), count: (demo.seen[email]?.count || 0) + 1 }; }
      demoSave();
    } else {
      const { f, db } = fb;
      const inc = f.increment(1);
      if (newView || newMember) await f.setDoc(f.doc(db, 'stats', 'd' + day), { day, ...(newView ? { views: inc } : {}), ...(newMember ? { members: inc } : {}) }, { merge: true });
      if (newView) await f.setDoc(f.doc(db, 'stats', 'total'), { views: inc }, { merge: true });
      if (newMember) await f.setDoc(f.doc(db, 'seen', email), { email, name: state.user.name || '', at: Date.now(), count: inc }, { merge: true });
    }
    if (newView) mark.v = 1; if (newMember) mark['m:' + email] = 1;
    localStorage.setItem(lsKey(), JSON.stringify(mark));
  } catch (e) { /* chưa cập nhật quy tắc bảo mật: bỏ qua, không ảnh hưởng xem gia phả */ }
}
// Dành cho admin: lượt xem 30 ngày gần nhất, tổng, người đăng nhập gần đây
export async function readStats() {
  const days = [...Array(30)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 29 + i); return dayKey(d); });
  if (state.mode === 'demo') {
    demo.stats = demo.stats || {};
    // dữ liệu minh họa cho bản demo
    days.forEach((k, i) => { if (!demo.stats[k]) demo.stats[k] = { day: k, views: Math.round(6 + 8 * Math.abs(Math.sin(i * 1.7)) + (i % 7 === 0 ? 14 : 0)), members: Math.round(2 + 3 * Math.abs(Math.cos(i))) }; });
    demoSave();
    const seen = Object.values(demo.seen || { a: { email: 'demo@example.com', name: 'Tài khoản demo', at: Date.now(), count: 3 } });
    const total = Object.values(demo.stats).reduce((a, b) => a + (b.views || 0), 0);
    return { days: days.map((k) => demo.stats[k]), total, seen };
  }
  const { f, db } = fb;
  const snap = await f.getDocs(f.query(f.collection(db, 'stats'), f.where('day', '>=', days[0])));
  const map = Object.fromEntries(snap.docs.map((d) => [d.data().day, d.data()]));
  const tot = await f.getDoc(f.doc(db, 'stats', 'total'));
  const seen = (await f.getDocs(f.query(f.collection(db, 'seen'), f.orderBy('at', 'desc'), f.limit(30)))).docs.map((d) => d.data());
  return { days: days.map((k) => map[k] || { day: k, views: 0, members: 0 }), total: tot.exists() ? tot.data().views || 0 : 0, seen };
}

export async function signIn() {
  if (state.mode === 'demo') return demoSetRole('admin');
  const { a, auth } = fb;
  const prov = new a.GoogleAuthProvider();
  prov.setCustomParameters({ prompt: 'select_account' }); // luôn hỏi chọn tài khoản Google, không tự vào tài khoản cũ
  try { await a.signInWithPopup(auth, prov); } catch (e) {
    // Chỉ chuyển sang kiểu chuyển trang khi trình duyệt chặn cửa sổ bật lên; người dùng tự đóng thì thôi
    if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') await a.signInWithRedirect(auth, prov);
  }
}
export async function signOut() {
  if (state.mode === 'demo') return demoSetRole('');
  await fb.a.signOut(fb.auth);
}

const strip = (o) => { const c = { ...o }; delete c.id; return c; };

export async function savePerson(p, privData) {
  if (!p.id) p.id = newId('p');
  if (state.mode === 'demo') {
    const i = demo.people.findIndex((x) => x.id === p.id);
    if (i >= 0) demo.people[i] = p; else demo.people.push(p);
    if (privData !== undefined) demo.priv[p.id] = privData;
    demoSave(); applyDemo();
  } else {
    await fbPutChunk('people', p.id, strip(p));
    if (privData !== undefined) await fbPutChunk('private', p.id, privData);
    state.people.set(p.id, p);
    if (privData !== undefined) state.priv[p.id] = privData;
  }
  emit(); return p.id;
}
export async function deletePerson(id) {
  if (state.mode === 'demo') {
    demo.people = demo.people.filter((x) => x.id !== id); delete demo.priv[id]; demoSave(); applyDemo();
  } else {
    await fbPutChunk('people', id, null); await fbPutChunk('private', id, null);
    state.people.delete(id); delete state.priv[id];
  }
  emit();
}
export async function saveSettings(s) {
  if (state.mode === 'demo') { demo.settings = s; demoSave(); applyDemo(); }
  else { await fb.f.setDoc(fb.f.doc(fb.db, 'settings', 'site'), JSON.parse(JSON.stringify(s))); state.settings = { ...DEFAULT_SETTINGS, ...s }; }
  emit();
}
export async function saveGrave(g) {
  if (!g.id) g.id = newId('g');
  if (state.mode === 'demo') {
    const i = demo.graves.findIndex((x) => x.id === g.id);
    if (i >= 0) demo.graves[i] = g; else demo.graves.push(g);
    demoSave(); applyDemo();
  } else {
    await fbPutChunk('graves', g.id, strip(g));
    const i = state.graves.findIndex((x) => x.id === g.id);
    if (i >= 0) state.graves[i] = g; else state.graves.push(g);
  }
  emit(); return g.id;
}
export async function deleteGrave(id) {
  if (state.mode === 'demo') { demo.graves = demo.graves.filter((g) => g.id !== id); demoSave(); applyDemo(); }
  else { await fbPutChunk('graves', id, null); state.graves = state.graves.filter((g) => g.id !== id); }
  emit();
}

// Bộ sưu tập thường (phiếu, link mời, thành viên, nhật ký, tảo mộ)
async function colList(name, order = 'createdAt') {
  if (state.mode === 'demo') return [...(demo[name] || [])].sort((a, b) => (b[order] || 0) - (a[order] || 0));
  const { f, db } = fb;
  const s = await f.getDocs(f.collection(db, name));
  const out = []; s.forEach((d) => out.push({ ...d.data(), id: d.id }));
  return out.sort((a, b) => (b[order] || 0) - (a[order] || 0));
}
async function colPut(name, obj) {
  if (!obj.id) obj.id = newId();
  if (state.mode === 'demo') {
    const arr = demo[name] || (demo[name] = []);
    const i = arr.findIndex((x) => x.id === obj.id);
    if (i >= 0) arr[i] = obj; else arr.push(obj);
    demoSave(); return obj.id;
  }
  await fb.f.setDoc(fb.f.doc(fb.db, name, obj.id), JSON.parse(JSON.stringify(strip(obj))));
  return obj.id;
}
async function colDel(name, id) {
  if (state.mode === 'demo') { demo[name] = (demo[name] || []).filter((x) => x.id !== id); demoSave(); return; }
  await fb.f.deleteDoc(fb.f.doc(fb.db, name, id));
}
async function colGet(name, id) {
  if (state.mode === 'demo') return (demo[name] || []).find((x) => x.id === id) || null;
  const d = await fb.f.getDoc(fb.f.doc(fb.db, name, id));
  return d.exists() ? { ...d.data(), id: d.id } : null;
}

export const submissions = { list: () => colList('submissions'), put: (o) => colPut('submissions', o), del: (id) => colDel('submissions', id) };
export const invites = { list: () => colList('invites'), put: (o) => colPut('invites', o), del: (id) => colDel('invites', id), get: (id) => colGet('invites', id) };
export const members = {
  list: () => colList('members', 'email'),
  put: (email, role) => colPut('members', { id: email.toLowerCase().trim(), email: email.toLowerCase().trim(), role }),
  del: (email) => colDel('members', email),
};
export const visits = {
  list: async (season) => (await colList('visits')).filter((v) => v.season === season),
  set: (season, graveId, done) => done
    ? colPut('visits', { id: season + '_' + graveId, season, graveId, by: state.user?.name || '', at: Date.now() })
    : colDel('visits', season + '_' + graveId),
};
export async function log(action, target = '') {
  if (!can.edit()) return;
  try { await colPut('log', { id: newId('l'), createdAt: Date.now(), by: state.user?.name || state.user?.email || '', action, target }); } catch (e) { /* không chặn thao tác chính */ }
}
export const listLog = () => colList('log');

// Ảnh: nén trong trình duyệt rồi tải lên Cloudinary (nếu đã cấu hình)
export async function compressImage(file, max = 1280, q = 0.8) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', q));
}

// Xuất toàn bộ dữ liệu đang xem được (sao lưu)
export async function exportAll() {
  const out = { exportedAt: new Date().toISOString(), settings: state.settings, people: [...state.people.values()], graves: state.graves };
  if (can.member()) out.private = state.priv;
  if (can.edit()) { out.submissions = await submissions.list().catch(() => []); out.invites = await invites.list().catch(() => []); }
  return out;
}
/** Ghi nhiều người một lượt (nhập Excel/CSV, khôi phục sao lưu) */
export async function bulkPeople(list, privMap = {}) {
  if (state.mode === 'demo') {
    for (const p of list) {
      const i = demo.people.findIndex((x) => x.id === p.id);
      if (i >= 0) demo.people[i] = p; else demo.people.push(p);
      if (privMap[p.id]) demo.priv[p.id] = privMap[p.id];
    }
    demoSave(); applyDemo(); emit(); return;
  }
  const { f, db } = fb;
  for (const col of ['people', 'private']) {
    const groups = {};
    for (const p of list) {
      const data = col === 'people' ? strip(p) : privMap[p.id];
      if (!data) continue;
      (groups[chunkOf(p.id, col)] ||= {})[p.id] = JSON.parse(JSON.stringify(data));
    }
    for (const [c, map] of Object.entries(groups)) {
      // Ghi đè trọn từng người (nhập lại file thì trường cũ bị bỏ đi đúng như file mới)
      const upd = {}; Object.entries(map).forEach(([id, v]) => (upd['p.' + id] = v));
      try { await f.updateDoc(f.doc(db, col, c), upd); }
      catch (e) { await f.setDoc(f.doc(db, col, c), { p: map }, { merge: true }); }
      Object.keys(map).forEach((id) => (loc[col][id] = c));
    }
  }
  list.forEach((p) => state.people.set(p.id, p));
  Object.assign(state.priv, privMap);
  emit();
}
export async function importAll(data) {
  if (data.settings) await saveSettings(data.settings);
  await bulkPeople(data.people || [], data.private || {});
  for (const g of data.graves || []) await saveGrave(g);
}
