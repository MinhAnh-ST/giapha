// Dữ liệu MINH HỌA cho chế độ demo. Tên người, ngày tháng, vị trí đều bịa.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];

const MALE = ['Văn Thành', 'Văn Đức', 'Văn Tư', 'Văn Năm', 'Văn Sáu', 'Văn Bảy', 'Văn Lộc', 'Văn Phúc', 'Văn Thọ', 'Văn Hùng', 'Văn Dũng', 'Văn Tâm', 'Văn Định', 'Văn Cường', 'Văn Hải', 'Văn Sơn', 'Văn Tài', 'Văn Trí', 'Minh Khang', 'Minh Quân', 'Quốc Bảo', 'Đức Anh', 'Gia Huy', 'Hoàng Nam', 'Văn Lợi', 'Văn Mười', 'Văn Ba', 'Văn Thuận', 'Văn Nghĩa', 'Văn Hòa'];
const FEMALE = ['Thị Nhàn', 'Thị Lan', 'Thị Huệ', 'Thị Mai', 'Thị Cúc', 'Thị Hoa', 'Thị Hương', 'Thị Thu', 'Thị Hạnh', 'Ngọc Hân', 'Thị Liên', 'Thị Sen', 'Thị Yến', 'Bảo Trâm', 'Thị Ngọc'];
const WIVES = ['Nguyễn Thị', 'Trần Thị', 'Phạm Thị', 'Huỳnh Thị', 'Võ Thị', 'Đặng Thị', 'Bùi Thị', 'Đỗ Thị'];
const WIFE_GIVEN = ['Hiền', 'Lựu', 'Tâm', 'Hoa', 'Thảo', 'Lý', 'Xuân', 'Dung', 'Nga', 'Phượng', 'Bích', 'Kim'];
const ORIGINS = ['Tam Quan', 'Hoài Thanh', 'Hoài Hảo', 'Bồng Sơn', 'Hoài Mỹ', 'Hoài Xuân', 'Phù Mỹ'];

export function makeSample() {
  const people = [], priv = {}, graves = [];
  let n = 0;
  const used = new Set();
  const name = (g) => {
    for (let i = 0; i < 50; i++) {
      const v = 'Lê ' + pick(g === 'nam' ? MALE : FEMALE);
      if (!used.has(v) || i > 40) { used.add(v); return v; }
    }
  };
  const add = (p) => { p.id = 'p' + (++n); people.push(p); return p; };
  const wife = (gen, alive) => ({
    name: pick(WIVES) + ' ' + pick(WIFE_GIVEN), role: 'Chánh thất', origin: pick(ORIGINS),
    alive, death: alive ? null : { ld: 1 + Math.floor(rnd() * 29), lm: 1 + Math.floor(rnd() * 12) },
  });

  const root = add({
    name: 'Lê Quý Công', gender: 'nam', parentId: null, order: 2, rootGen: 1, branch: '',
    commonName: 'Ngài Thủy tổ', thuyHieu: 'Khai Canh', alive: false, birthLunar: 'Canh Tý', birthYear: 1660,
    death: { ld: 12, lm: 1 }, title: 'Thủy tổ — khai canh đất Hoài Nhơn',
    bio: 'Theo phả cũ, Ngài từ xứ Thanh vào khai canh vùng đất Hoài Nhơn, lập nghiệp bằng nghề nông và đánh bắt ven biển. (Nội dung minh họa.)',
    spouses: [{ name: 'Nguyễn Thị Hiền', role: 'Chánh thất', origin: 'Thanh Hóa', alive: false, death: { ld: 3, lm: 10 } }],
  });

  const branches = ['Phái Nhất', 'Phái Nhì', 'Phái Ba'];
  const gen2 = [];
  [['nam', 'Lê Văn Thành', 2], ['nam', 'Lê Văn Đức', 3], ['nu', 'Lê Thị Nhàn', 4], ['nam', 'Lê Văn Thuận', 5]].forEach(([g, nm, ord], i) => {
    used.add(nm);
    const p = add({
      name: nm, gender: g, parentId: root.id, order: ord, alive: false,
      branch: g === 'nam' ? branches[gen2.filter((x) => x.gender === 'nam').length] : '',
      death: { ld: 1 + Math.floor(rnd() * 29), lm: 1 + Math.floor(rnd() * 12) },
      birthYear: 1690 + i * 3, spouses: g === 'nam' ? [wife(2, false)] : [],
      marriedTo: g === 'nu' ? 'Xuất giá về họ Phạm, Hoài Thanh' : '',
    });
    if (nm === 'Lê Văn Thành') p.spouses.push({ name: 'Trần Thị Lý', role: 'Kế thất', origin: 'Bồng Sơn', alive: false, death: { ld: 9, lm: 3 } });
    gen2.push(p);
  });

  // Các đời sau
  let frontier = gen2.filter((p) => p.gender === 'nam');
  for (let gen = 3; gen <= 7; gen++) {
    const next = [];
    frontier.forEach((parent, pi) => {
      const kids = gen <= 4 ? 2 + Math.floor(rnd() * 2) : (pi % 3 === 2 ? 1 : 2) + (rnd() > 0.7 ? 1 : 0);
      for (let k = 0; k < kids; k++) {
        const g = rnd() > 0.72 ? 'nu' : 'nam';
        const alive = gen >= 6 || (gen === 5 && rnd() > 0.5);
        const by = 1690 + (gen - 1) * 28 + k * 3 + Math.floor(rnd() * 4);
        const p = add({
          name: name(g), gender: g, parentId: parent.id, order: k + 2, alive,
          birthYear: gen >= 5 ? by + 160 : by,
          death: alive ? null : { ld: 1 + Math.floor(rnd() * 29), lm: 1 + Math.floor(rnd() * 12) },
          spouses: g === 'nam' && gen <= 6 ? [wife(gen, alive)] : [],
          marriedTo: g === 'nu' && gen <= 6 ? 'Xuất giá về họ ' + pick(['Phạm', 'Nguyễn', 'Trần', 'Võ', 'Huỳnh']) : '',
          adopted: gen === 4 && k === 1 && pi === 0,
          otherParentIdx: parent.spouses?.length > 1 && k === 0 ? 1 : 0,
        });
        if (gen === 3 && k === 0 && pi === 0) { p.commonName = 'Ông Hai Tư'; p.title = 'Trưởng chi'; }
        if (gen === 5 && k === 0 && rnd() > 0.4) p.commonName = 'Ông Hai ' + p.name.split(' ').pop();
        if (alive && g === 'nam' && k === 0) { p.job = pick(['Giáo viên', 'Ngư dân', 'Kỹ sư xây dựng', 'Bác sĩ', 'Buôn bán']); }
        if (alive) priv[p.id] = { phone: '09' + String(10000000 + Math.floor(rnd() * 89999999)), address: 'Phường Hoài Nhơn, Gia Lai' };
        if (g === 'nam') next.push(p);
      }
    });
    frontier = next.slice(0, gen >= 5 ? 9 : 20);
  }

  // Một hồ sơ có đủ sự nghiệp để xem thử
  const t = people.find((p) => p.alive && p.gender === 'nam' && p.birthYear && p.birthYear < 1970) || people.find((p) => p.alive);
  if (t) Object.assign(t, { job: 'Giáo viên', title: 'Hiệu trưởng', education: 'Cử nhân Sư phạm', honors: 'Nhà giáo ưu tú (2008). Công đức tu bổ từ đường năm 2015.',
    career: [{ from: '1985', to: '1995', text: 'Trường cấp 2 Tam Quan — giáo viên Toán' }, { from: '1995', to: '2010', text: 'Trường THCS Hoài Thanh — hiệu trưởng' }, { from: '2010', to: '', text: 'Nghỉ hưu, Trưởng ban liên lạc họ' }] });
  // Một người mất ngoài biển (mộ gió)
  const sea = people.filter((p) => !p.alive && p.gender === 'nam')[12];
  if (sea) { sea.deathNote = 'Mất ngoài biển khi đi ghe, chưa tìm được thi thể'; }

  // Mộ phần
  const base = [14.528, 109.04];
  const areas = ['Xứ Gò Dài', 'Đồng Bàu Sen', 'Gò Mả Vôi', 'Xứ Cây Me'];
  const dead = people.filter((p) => !p.alive).slice(0, 24);
  dead.forEach((p, i) => {
    if (i % 7 === 6) return; // vài mộ chưa có vị trí
    const area = areas[i % 4];
    const ai = i % 4;
    graves.push({
      id: 'g' + (i + 1), personIds: [p.id],
      title: (p.id === 'p1' ? 'Mộ Thủy tổ — ' : 'Mộ ') + (p.gender === 'nam' ? 'Ngài ' : 'Bà ') + p.name,
      lat: base[0] + [0.002, -0.006, 0.009, -0.002][ai] + (rnd() - 0.5) * 0.003,
      lng: base[1] + [-0.012, 0.004, 0.011, -0.002][ai] + (rnd() - 0.5) * 0.003,
      type: p === sea ? 'gio' : (i % 3 === 0 ? 'dat' : 'xay'), area,
      directions: area === 'Xứ Cây Me' ? 'Từ đường liên xã rẽ vào lối đất cạnh cây me lớn, đi bộ khoảng 200 m; mộ quay hướng Đông.' : 'Theo đường bê tông ra đồng, qua mương nước thì rẽ trái, mộ nằm trong hàng mộ họ Lê.',
      photos: [], warn: i === 3 ? 'Bia mờ chữ, nên sơn lại' : '', note: '',
    });
  });
  return { people, priv, graves };
}
