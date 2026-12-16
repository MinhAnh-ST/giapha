// Dựng màn hình chờ tĩnh (SVG nhúng thẳng) vào index.html để hiện ngay khi mở trang.
// Chạy: node tools/build-splash.mjs
import fs from 'fs';
import * as D from '../js/decor.js';
D.idPrefix('sp-');
const html = `<div id="splash" class="splash dc-anim" role="status" aria-label="Đang mở gia phả">
  <div class="sp-frame" style="background-image:${D.fretURI()}"><div class="sp-in" style="--wave:${D.waveURI('#D8BC86')}">
    <div class="sp-cloud c1">${D.cloud({ w: 220, opacity: .9 })}</div>
    <div class="sp-cloud c2">${D.cloud({ w: 170, opacity: .75 })}</div>
    <div class="sp-cloud c3">${D.cloud({ w: 200, opacity: .7 })}</div>
    <div class="sp-cloud c4">${D.cloud({ w: 150, opacity: .8 })}</div>
    <div class="sp-phx l">${D.phoenix({ w: 230 })}</div>
    <div class="sp-phx r">${D.phoenix({ w: 230, flip: true })}</div>
    <div class="sp-left">${D.scroll('Tổ tiên công đức thiên niên thịnh', { h: 470, w: 92 })}</div>
    <div class="sp-right">${D.scroll('Tử hiếu tôn hiền vạn đại vinh', { h: 470, w: 92 })}</div>
    <div class="sp-center">
      ${D.titleBanner('Gia Phả')}
      <div class="sp-place" id="sp-place">Uống nước nhớ nguồn</div>
      <div class="sp-lotus">${D.lotus({ w: 150 })}</div>
      <div class="sp-loading"><span>Đang mở gia phả</span><i></i></div>
    </div>
    <div class="sp-waves"></div>
  </div></div></div>`;
const file = new URL('../index.html', import.meta.url);
let s = fs.readFileSync(file, 'utf8');
s = s.replace(/<!-- SPLASH:BEGIN -->[\s\S]*<!-- SPLASH:END -->/, `<!-- SPLASH:BEGIN -->\n${html}\n<!-- SPLASH:END -->`);
fs.writeFileSync(file, s);
console.log('splash', html.length, 'bytes');
