// Bộ họa tiết truyền thống vẽ bằng SVG (tự vẽ, không dùng ảnh ngoài):
// rồng kiểu thời Lý, phượng, mây cuộn, sen, sóng nước, viền hồi văn, cuộn thư câu đối, băng tiêu đề lưỡng long chầu nguyệt.
let uid = 0, PREFIX = '';
/** Tiền tố id cho các dải màu (màn hình chờ dựng sẵn dùng tiền tố riêng để không trùng) */
export const idPrefix = (p) => { PREFIX = p; };
const id = (p) => PREFIX + p + (++uid);

/** Dải màu vàng đồng dùng chung (đặt trong <defs> của từng SVG) */
const goldDefs = (g) => `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6DE9A"/><stop offset=".45" stop-color="#D9A848"/><stop offset="1" stop-color="#9C6B1F"/></linearGradient>`;

/** Rồng thời Lý: thân uốn hình sin, mảnh, đầu hướng sang phải. flip = quay sang trái */
export function dragon({ w = 360, flip = false, cls = '' } = {}) {
  const g = id('dg'), r = id('dr');
  const body = 'M300 62 C278 36 250 34 232 58 S196 118 168 92 S130 34 102 60 S68 118 42 96 S14 58 4 74';
  const legs = [[246, 70, 1], [176, 96, -1], [112, 66, 1], [52, 98, -1]].map(([x, y, s]) =>
    `<g transform="translate(${x} ${y}) scale(1 ${s})" fill="none" stroke="#7A4E12" stroke-width="2.2" stroke-linecap="round">
      <path d="M0 0 C-4 12 -12 18 -20 20" stroke="url(#${g})" stroke-width="6"/>
      <path d="M-20 20 l-8 -2 M-20 20 l-7 5 M-20 20 l-2 8"/></g>`).join('');
  return `<svg class="${cls}" viewBox="-40 -20 400 160" width="${w}" style="${flip ? 'transform:scaleX(-1)' : ''}" aria-hidden="true">
  <defs>${goldDefs(g)}<linearGradient id="${r}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C0392B"/><stop offset="1" stop-color="#E67E22"/></linearGradient></defs>
  ${legs}
  <path d="${body}" pathLength="100" fill="none" stroke="#7A4E12" stroke-width="15" stroke-linecap="round" stroke-dasharray="100 0"/>
  <path d="${body}" pathLength="100" fill="none" stroke="url(#${g})" stroke-width="12" stroke-linecap="round"/>
  <path d="${body}" pathLength="100" fill="none" stroke="#7A4E12" stroke-width="16" stroke-linecap="round" stroke-dasharray="0 62 38 0" opacity=".9"/>
  <path d="${body}" pathLength="100" fill="none" stroke="url(#${g})" stroke-width="13" stroke-linecap="round" stroke-dasharray="0 62 38 0"/>
  <path d="${body}" pathLength="100" fill="none" stroke="#8A5A12" stroke-width="10" stroke-dasharray=".35 1.4" opacity=".55"/>
  <path d="${body}" pathLength="100" fill="none" stroke="#FBEFC4" stroke-width="2.4" stroke-dasharray="80 100" transform="translate(0 3)" opacity=".8"/>
  <path d="${body}" pathLength="100" fill="none" stroke="url(#${r})" stroke-width="5" stroke-dasharray="1 1.6" stroke-dashoffset="-2" transform="translate(0 -8)"/>
  <path d="M4 74 C-6 64 -18 70 -24 60 C-22 74 -12 84 0 82 C-10 92 -24 92 -32 86 C-24 100 -6 98 6 84 Z" fill="url(#${r})" stroke="#7A4E12" stroke-width="1.2"/>
  <g transform="translate(296 36)">
    <path d="M2 26 C-10 18 -20 26 -32 18 C-26 32 -12 38 2 36 C-10 44 -22 44 -30 40 C-20 52 -2 48 8 38 Z" fill="url(#${r})" stroke="#7A4E12" stroke-width="1.2"/>
    <path d="M14 10 C6 -6 -10 -14 -26 -12 C-14 -6 -6 2 2 14 Z" fill="url(#${g})" stroke="#7A4E12" stroke-width="1.4"/>
    <path d="M0 26 C4 10 22 2 40 6 C50 8 58 6 66 0 C66 10 58 16 50 18 L56 22 C48 26 42 26 36 27 C44 31 52 34 60 32 C56 41 44 44 34 40 C22 48 6 44 0 26 Z" fill="url(#${g})" stroke="#7A4E12" stroke-width="1.6"/>
    <path d="M38 27 C44 25 50 24 56 22" fill="none" stroke="#7A4E12" stroke-width="1.2"/>
    <circle cx="28" cy="15" r="3.6" fill="#B03A2E" stroke="#5A3608" stroke-width="1.2"/><circle cx="29" cy="14" r="1" fill="#fff"/>
    <path d="M60 14 C84 8 100 22 96 38 C94 48 84 50 80 44" fill="none" stroke="url(#${g})" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M44 38 C60 54 52 70 38 70" fill="none" stroke="url(#${g})" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M10 6 C8 -2 12 -8 18 -10 C16 -4 18 0 22 4" fill="url(#${r})" stroke="#7A4E12" stroke-width="1"/>
  </g></svg>`;
}

/** Ngọc (mặt trời lửa) ở giữa lưỡng long */
export function pearl(size = 46) {
  const g = id('pg');
  const flames = Array.from({ length: 10 }, (_, i) => `<path d="M0 -14 C4 -22 2 -28 0 -32 C-2 -28 -4 -22 0 -14" transform="rotate(${i * 36})" fill="#E67E22" stroke="#9C3A12" stroke-width=".8"/>`).join('');
  return `<svg viewBox="-34 -34 68 68" width="${size}" aria-hidden="true"><defs><radialGradient id="${g}"><stop offset="0" stop-color="#FFF6D0"/><stop offset=".6" stop-color="#F1C25B"/><stop offset="1" stop-color="#B5761C"/></radialGradient></defs>${flames}<circle r="14" fill="url(#${g})" stroke="#8A5A12" stroke-width="1.5"/><path d="M-6 -2 a6 6 0 1 1 6 6 a3 3 0 1 1 -3 -3" fill="none" stroke="#B03A2E" stroke-width="1.6"/></svg>`;
}

/** Phượng: đầu bên trái, đuôi dài uốn sang phải */
export function phoenix({ w = 240, flip = false, cls = '' } = {}) {
  const g = id('pg'), r = id('pr');
  const tail = (d, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#FBEFC4" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>`;
  return `<svg class="${cls}" viewBox="0 0 300 220" width="${w}" style="${flip ? 'transform:scaleX(-1)' : ''}" aria-hidden="true">
  <defs>${goldDefs(g)}<linearGradient id="${r}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E74C3C"/><stop offset=".6" stop-color="#C0392B"/><stop offset="1" stop-color="#F39C12"/></linearGradient></defs>
  ${tail('M150 118 C190 140 220 150 250 136 C272 126 282 142 270 154 C262 162 252 156 256 148', '#C0392B')}
  ${tail('M148 124 C182 162 214 186 246 184 C270 182 276 198 262 206 C252 210 246 200 252 196', '#D9A848')}
  ${tail('M144 128 C166 176 186 206 214 214 C232 219 238 208 230 202', '#E67E22')}
  ${tail('M152 112 C196 118 238 104 262 88 C278 78 292 88 284 100 C278 108 268 104 272 98', '#D9A848')}
  <circle cx="264" cy="148" r="5" fill="#1F6E8C" stroke="#F6DE9A" stroke-width="2"/><circle cx="256" cy="198" r="5" fill="#1F6E8C" stroke="#F6DE9A" stroke-width="2"/><circle cx="280" cy="94" r="5" fill="#1F6E8C" stroke="#F6DE9A" stroke-width="2"/>
  <path d="M96 64 C110 40 150 30 182 40 C216 50 236 30 252 10 C252 40 236 70 206 84 C190 92 176 96 162 98 Z" fill="url(#${g})" stroke="#7A4E12" stroke-width="1.6"/>
  <path d="M120 62 C150 52 186 58 214 66 M134 72 C160 66 186 72 206 80 M190 46 C206 40 222 28 236 18" fill="none" stroke="#9C6B1F" stroke-width="1.4"/>
  <path d="M80 92 C84 70 102 60 120 66 C150 76 166 98 160 118 C152 140 118 142 100 128 C88 118 80 106 80 92 Z" fill="url(#${r})" stroke="#7A4E12" stroke-width="1.6"/>
  <path d="M96 100 C110 96 126 100 140 110 M100 112 C112 110 124 114 134 122" fill="none" stroke="#F6DE9A" stroke-width="1.4"/>
  <path d="M84 90 C74 70 70 52 62 40 C56 30 44 28 36 34 C40 40 46 44 52 48 C56 58 64 72 76 86" fill="url(#${r})" stroke="#7A4E12" stroke-width="1.4"/>
  <path d="M36 34 L22 38 L34 42 Z" fill="#D9A848" stroke="#7A4E12" stroke-width="1"/>
  <circle cx="44" cy="35" r="2" fill="#2B1D14"/>
  <path d="M48 28 C46 16 52 8 60 6 M52 30 C54 18 62 12 70 12 M56 32 C62 22 72 20 78 22" fill="none" stroke="#C0392B" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="60" cy="6" r="2.6" fill="#D9A848"/><circle cx="70" cy="12" r="2.6" fill="#D9A848"/><circle cx="78" cy="22" r="2.6" fill="#D9A848"/>
  </svg>`;
}

/** Mây cuộn (tường vân) */
export function cloud({ w = 180, color = '#E9C77B', fill = '#FBF1DA', cls = '', opacity = 1 } = {}) {
  return `<svg class="${cls}" viewBox="0 0 200 90" width="${w}" style="opacity:${opacity}" aria-hidden="true">
  <path d="M18 70 C4 70 2 52 16 48 C12 32 30 22 44 30 C48 12 74 6 88 20 C98 4 128 6 134 26 C150 16 172 24 170 42 C186 42 194 58 182 68 C176 74 168 74 162 72 Z" fill="${fill}" stroke="${color}" stroke-width="2.4"/>
  <g fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round">
    <path d="M44 56 a10 10 0 1 1 10 10 a6 6 0 1 1 -6 -6 a2.5 2.5 0 1 1 2.5 2.5"/>
    <path d="M96 48 a12 12 0 1 0 -12 12 a7 7 0 1 0 7 -7 a3 3 0 1 0 -3 3"/>
    <path d="M140 54 a10 10 0 1 1 10 10 a6 6 0 1 1 -6 -6 a2.5 2.5 0 1 1 2.5 2.5"/>
    <path d="M10 82 C40 76 70 86 100 80 C130 74 160 86 196 78"/>
  </g></svg>`;
}

/** Hoa sen kèm lá */
export function lotus({ w = 150, cls = '' } = {}) {
  const p = id('lp'), l = id('ll');
  return `<svg class="${cls}" viewBox="0 0 200 150" width="${w}" aria-hidden="true">
  <defs><linearGradient id="${p}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4B6C2"/><stop offset="1" stop-color="#D96A86"/></linearGradient>
  <linearGradient id="${l}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9DB98A"/><stop offset="1" stop-color="#5E7F4E"/></linearGradient></defs>
  <path d="M100 140 C100 120 100 112 100 100" stroke="#5E7F4E" stroke-width="3"/>
  <path d="M10 132 C30 112 70 112 92 128 C70 140 30 142 10 132 Z" fill="url(#${l})" stroke="#4A6A3C" stroke-width="1.2"/>
  <path d="M190 128 C170 108 130 110 108 126 C130 138 170 140 190 128 Z" fill="url(#${l})" stroke="#4A6A3C" stroke-width="1.2"/>
  <path d="M100 100 C70 98 50 80 46 56 C70 58 90 74 100 100 Z" fill="url(#${p})" stroke="#A8456C" stroke-width="1.2"/>
  <path d="M100 100 C130 98 150 80 154 56 C130 58 110 74 100 100 Z" fill="url(#${p})" stroke="#A8456C" stroke-width="1.2"/>
  <path d="M100 100 C80 90 72 60 82 34 C96 50 104 74 100 100 Z" fill="url(#${p})" stroke="#A8456C" stroke-width="1.2"/>
  <path d="M100 100 C120 90 128 60 118 34 C104 50 96 74 100 100 Z" fill="url(#${p})" stroke="#A8456C" stroke-width="1.2"/>
  <path d="M100 100 C88 80 88 44 100 16 C112 44 112 80 100 100 Z" fill="url(#${p})" stroke="#A8456C" stroke-width="1.3"/>
  <path d="M100 96 L100 30 M92 92 C88 76 86 58 88 44 M108 92 C112 76 114 58 112 44" stroke="#FCE4EA" stroke-width="1" fill="none" opacity=".8"/>
  </svg>`;
}

/** Hồi văn (viền chữ vạn vuông) — trả về data URI để làm nền viền */
export function fretURI(stroke = '#E2B560', bg = '#8E1B1B', s = 22) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${s}' height='${s}' viewBox='0 0 22 22'><rect width='22' height='22' fill='${bg}'/><path d='M2 20 V2 H20 V16 H6 V6 H16 V12 H10' fill='none' stroke='${stroke}' stroke-width='1.6' stroke-linecap='square'/></svg>`;
  return dataUrl(svg);
}
const dataUrl = (svg) => `url(data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
/** Sóng nước dạng vảy — data URI */
export function waveURI(stroke = '#C9A66A', bg = 'transparent') {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='20' viewBox='0 0 40 20'><rect width='40' height='20' fill='${bg}'/><g fill='none' stroke='${stroke}' stroke-width='1.2'><path d='M0 20 a20 20 0 0 1 40 0'/><path d='M6 20 a14 14 0 0 1 28 0'/><path d='M12 20 a8 8 0 0 1 16 0'/><path d='M-20 10 a20 20 0 0 1 40 0'/><path d='M20 10 a20 20 0 0 1 40 0'/></g></svg>`;
  return dataUrl(svg);
}

/** Cuộn thư câu đối dọc: mỗi chữ một dòng */
export function scroll(text, { h = 520, w = 96, cls = '' } = {}) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  return `<div class="dc-scroll ${cls}" style="width:${w}px;height:${h}px">
    <span class="dc-roll top"></span>
    <div class="dc-paper"><div class="dc-words">${words.map((x) => `<span>${x.replace(/[<>&]/g, '')}</span>`).join('')}</div></div>
    <span class="dc-roll bot"></span></div>`;
}

/** Băng tiêu đề đỏ viền vàng, hai rồng chầu ngọc */
export function titleBanner(text, { dragons = true, cls = '' } = {}) {
  return `<div class="dc-title ${cls}">
    ${dragons ? `<div class="dc-twin">${dragon({ w: 260 })}${pearl(54)}${dragon({ w: 260, flip: true })}</div>` : ''}
    <div class="dc-ribbon"><span class="dc-tail l"></span><b>${String(text).replace(/[<>&]/g, '')}</b><span class="dc-tail r"></span></div></div>`;
}

/** Tờ phả đồ trang trí: viền hồi văn, rồng phượng các góc, lưỡng long chầu nguyệt, cuộn câu đối, sen, sóng nước.
 *  Trả về { html, area } — area là vùng trống ở giữa (px) để đặt cây. k = tỉ lệ họa tiết theo khổ giấy. */
export function decoratedSheet({ w, h, title, subtitle = '', left = '', right = '', body = '', footer = '' }) {
  const k = w / 1500;
  const px = (v) => Math.round(v * k);
  const fret = px(24), side = px(178), top = px(232), bottom = px(58);
  const area = { x: side, y: top, w: w - side * 2, h: h - top - bottom - fret };
  const sh = Math.min(px(600), h - px(330));
  const cl = (x, y, cw, o) => `<div class="dc-l" style="left:${px(x)}px;top:${px(y)}px">${cloud({ w: px(cw), opacity: o })}</div>`;
  const html = `<div class="dc-sheet" id="sheet" style="width:${w}px;height:${h}px;padding:${fret}px;background-image:${fretURI()};background-size:${fret}px ${fret}px">
  <div class="dc-sheet-in" style="--wave:${waveURI('#D8BC86')};--k:${k}">
    ${cl(330, 60, 200, 0.7)}${cl(980, 70, 170, 0.6)}${cl(180, 520, 160, 0.45)}${cl(1150, 600, 180, 0.45)}${cl(620, 880, 220, 0.35)}
    <div class="dc-l" style="left:${px(10)}px;top:${px(14)}px">${dragon({ w: px(300) })}</div>
    <div class="dc-l" style="right:${px(10)}px;top:${px(14)}px">${dragon({ w: px(300), flip: true })}</div>
    <div class="dc-l" style="left:${px(170)}px;top:${px(96)}px">${phoenix({ w: px(130) })}</div>
    <div class="dc-l" style="right:${px(170)}px;top:${px(96)}px">${phoenix({ w: px(130), flip: true })}</div>
    <div class="dc-l" style="left:${px(16)}px;bottom:${px(30)}px">${lotus({ w: px(150) })}</div>
    <div class="dc-l" style="right:${px(16)}px;bottom:${px(30)}px">${lotus({ w: px(150) })}</div>
    <div class="dc-waves" style="height:${px(70)}px;background-size:${px(40)}px ${px(20)}px"></div>
    <div class="dc-l dc-head" style="left:0;right:0;top:${px(6)}px;--dc-tfs:${px(40)}px">
      ${titleBanner(title).replace(/width="260"/g, `width="${px(250)}"`).replace(/width="54"/g, `width="${px(54)}"`)}
      <div class="dc-sub" style="font-size:${px(16)}px">${String(subtitle).replace(/[<>&]/g, '')}</div>
    </div>
    <div class="dc-l" style="left:${px(52)}px;top:${(h - fret * 2 - sh) / 2}px;--dc-fs:${px(34)}px">${scroll(left, { h: sh, w: px(96) })}</div>
    <div class="dc-l" style="right:${px(52)}px;top:${(h - fret * 2 - sh) / 2}px;--dc-fs:${px(34)}px">${scroll(right, { h: sh, w: px(96) })}</div>
    <div class="dc-body" style="left:${area.x - fret}px;top:${area.y - fret}px;width:${area.w}px;height:${area.h}px">${body}</div>
    <div class="dc-foot" style="bottom:${px(12)}px;font-size:${px(13)}px">${String(footer).replace(/[<>&]/g, '')}</div>
  </div></div>`;
  return { html, area };
}
