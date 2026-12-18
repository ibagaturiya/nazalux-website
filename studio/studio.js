/* NAZALUX studio: see a logo or a name as a neon sign.
   The sign is drawn with the main page's neon recipe (room / spill / halo / body / core / rim, the warm wash on
   the wall, the pool and the reflection on the floor, vignette and grain), in Canvas 2D only: no ctx.filter and
   no CSS blur. Every glow layer is drawn small, blurred here in three box passes (a gaussian) on black, padded so
   it fades to nothing before any edge, and added with 'lighter'. The picture is drawn only when something changes;
   a weak laptop gets the same picture, a moment later. Nothing leaves the device. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tr = k => (window.nzI18n && nzI18n.look(k)) || k;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const EMBED = document.documentElement.classList.contains('embed');   // framed on the main page (?embed=1)
const fin = v => typeof v === 'number' && isFinite(v);

/* ---------- the catalogue: tubes and the colours printed for them ---------- */
const WHITES = [1800, 2100, 2200, 2300, 2400, 2500, 2700, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500];
const span = (lo, hi) => [...new Set([lo, ...WHITES.filter(k => k > lo && k < hi), hi])];
const C5 = ['red', 'green', 'blue', 'yellow', 'orange'];
// bendMm: the tightest bend (across); cutMm: the length the strip can be cut at (its single-colour version), both as
// printed in the catalogue. A separate lit piece cannot be shorter than one cut length.
const PROFILES = [
  { id: 's16', name: 'Standard, bends sideways', size: '16 x 17 mm', w: 16, bend: 'side', bendMm: 120, cutMm: 50, whites: span(2400, 6500), cols: C5, tunable: true, rgb: true },
  { id: 's12', name: 'Medium, bends sideways', size: '12 x 12 mm', w: 12, bend: 'side', bendMm: 60, cutMm: 83.3, whites: span(2300, 6500), cols: C5, tunable: true, rgb: true },
  { id: 's10', name: 'Slim, whites only, bends sideways', size: '10 x 10 mm', w: 10, bend: 'side', bendMm: 60, cutMm: 50, whites: [2700, 3000, 3500, 4000, 5000, 5500, 6000], cols: [] },
  { id: 's6', name: 'Fine, bends sideways', size: '6 x 12 mm', w: 6, bend: 'side', bendMm: 30, cutMm: 50, whites: span(2200, 5800), cols: ['red', 'green', 'blue', 'yellow'], tunable: true },
  { id: 's4', name: 'Extra-fine, bends sideways', size: '4 x 10 mm', w: 4, bend: 'side', bendMm: 25, cutMm: 50, whites: span(2100, 6000), cols: ['red', 'green', 'blue'] },
  { id: 's8', name: 'Narrow tall, bends sideways', size: '8 x 17 mm', w: 8, bend: 'side', bendMm: 60, cutMm: 50, whites: span(2400, 6000), cols: ['red', 'green', 'blue', 'yellow'], tunable: true, rgb: true },
  { id: 't10', name: 'Slim, bends over the top', size: '10 x 10 mm', w: 10, bend: 'top', bendMm: 60, cutMm: 50, whites: span(2300, 6000), cols: C5, rgb: true },
  { id: 't16', name: 'Standard, bends over the top', size: '16 x 17 mm', w: 16, bend: 'top', bendMm: 120, cutMm: 62.5, whites: span(2300, 6000), cols: C5, rgb: true },
  { id: 'd10', name: 'Slim 3D, bends both ways', size: '10 x 10.5 mm', w: 10, bend: '3d', bendMm: 60, cutMm: 50, whites: span(2300, 6200), cols: C5 },
  { id: 'r23', name: 'Round, glows all round', size: 'Ø 23 mm', w: 23, bend: '360', bendMm: 120, cutMm: 35.7, whites: span(2400, 6500), cols: C5, rgb: true },
];
const BEND = { side: 'Bends sideways, flat on the wall.', top: 'Bends over the top.', '3d': 'Bends both ways.', 360: 'Glows all the way round, for signs that hang free.' };
const NAMES = { red: 'Red', green: 'Green', blue: 'Blue', yellow: 'Yellow', orange: 'Orange' };
// how each colour looks lit (orange is exactly the main page's neon)
const NAMED = { red: [255, 58, 44], green: [60, 255, 110], blue: [64, 112, 255], yellow: [255, 216, 64], orange: [255, 154, 69] };
const SITE = { room: [255, 122, 48], spill: [255, 106, 32], halo: [255, 127, 48], body: [255, 154, 69], core: [255, 217, 168], rim: [110, 40, 8], wash: [255, 140, 60] };

/* the NAZALUX logo: the main page's hand-drawn neon line (its BODY, from the first letter on, without the cable),
   with the bender's loops where the line reverses. "nazalux" in the NAZALUX chip shows exactly this line; any other
   text in that chip is set in the NAZALUX handwriting (window.NZSCRIPT from nzscript.js, see scriptGeom) */
const LOGO_D = 'M82 140' +
  'C84 170 84 200 84 220C90 165 115 130 140 130C168 130 176 155 176 185C176 205 180 220 200 220' +
  'C204 160 238 116 272 138C250 124 214 140 210 178C208 212 238 228 258 210C270 198 274 168 275 138' +
  'C274 175 272 214 296 220C305 200 300 150 312 138C330 128 360 140 375 136' +
  'C360 160 330 200 312 220C335 205 360 228 390 218' +
  'C394 158 438 116 472 138C450 124 414 140 410 178C408 212 438 228 458 210C470 198 474 168 475 138' +
  'C474 175 472 214 496 220C520 210 548 140 552 80C555 45 535 35 528 60C518 100 520 180 530 210' +
  'C536 222 552 222 566 214C575 190 578 150 582 135C580 180 585 220 612 220C640 220 652 190 655 135' +
  'C652 180 655 218 675 220C700 205 705 140 730 138C750 160 770 200 795 222C820 228 830 150 800 135' +
  'C780 160 755 200 735 225';
const LOGO_WORD = 'nazalux';
// (a copy of the main page's loopCusps: a glass tube cannot fold back on itself, so wherever the line reverses
// sharper than ~100 degrees the bender makes a small loop)
function loopCusps(d, h = 26, w = 24) {
  const nums = d.match(/-?\d*\.?\d+/g).map(Number);
  const start = [nums[0], nums[1]], segs = [];
  let p = start;
  for (let i = 2; i + 5 < nums.length; i += 6) { const s = { p0: p, c1: [nums[i], nums[i + 1]], c2: [nums[i + 2], nums[i + 3]], p3: [nums[i + 4], nums[i + 5]] }; segs.push(s); p = s.p3; }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const out = [];
  segs.forEach((s, i) => {
    out.push(s);
    const n = segs[i + 1]; if (!n) return;
    const din = unit(Math.hypot(...sub(s.p3, s.c2)) > .01 ? sub(s.p3, s.c2) : sub(s.p3, s.c1));
    const dout = unit(Math.hypot(...sub(n.c1, n.p0)) > .01 ? sub(n.c1, n.p0) : sub(n.c2, n.p0));
    const turn = Math.acos(Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1]))) * 180 / Math.PI;
    if (turn < 100) return;
    const P = s.p3, ax = unit(sub(din, dout));
    let nv = [-ax[1], ax[0]];
    const ahead = sub(n.p3, P); if (nv[0] * ahead[0] + nv[1] * ahead[1] < 0) nv = mul(nv, -1);
    const A = add(add(P, mul(ax, h)), mul(nv, w * .5));
    out.push({ p0: P, c1: add(P, mul(din, h * .6)), c2: sub(A, mul(nv, w * .55)), p3: A, loop: true });
    out.push({ p0: A, c1: add(A, mul(nv, w * .55)), c2: sub(P, mul(dout, h * .6)), p3: P, loop: true });
  });
  const f = (v) => v.map((x) => +x.toFixed(2)).join(' ');
  return { d: `M${f(start)}` + out.map((s) => `C${f(s.c1)} ${f(s.c2)} ${f(s.p3)}`).join(''), segs: out, start };
}

const FONTS = [
  { id: 'nzx', fam: 'Tilt Neon', wt: 400, style: 'solid', label: 'NAZALUX', logo: true },   // the logo itself (see LOGO_D), any other text in its handwriting
  { id: 'tilt', fam: 'Tilt Neon', wt: 400, style: 'solid', mono: true },
  { id: 'neon', fam: 'Neonderthaw', wt: 400, style: 'solid', mono: true },
  { id: 'yell', fam: 'Yellowtail', wt: 400, style: 'solid' },
  { id: 'paci', fam: 'Pacifico', wt: 400, style: 'solid' },        // joined script: round each letter would cross its neighbours
  { id: 'jos', fam: 'Josefin Sans', wt: 600, style: 'outline', label: 'Josefin' },
];

/* ---------- colour ---------- */
function kelvin(K) {                                        // black-body colour of a white (Tanner Helland fit)
  const t = K / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  return [r, g, b].map(v => Math.round(clamp(v, 0, 255)));
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// a lit white LED looks much whiter than its raw black-body colour: halfway to neutral white, so 2300 K reads
// amber-white, 3000 K warm white, 6500 K cool white, and none of them looks like the orange tube
const white = (K, t = .5) => mix(kelvin(K), [255, 255, 255], t);
const rgbOf = id => id[0] === 'K' ? white(+id.slice(1)) : id[0] === '#' ? hex(id) : own(NAMED, id) ? NAMED[id] : NAMED.orange;
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
// every layer's colour comes from the tube colour the way the main page's orange set comes from its body colour
const PAL = new Map();
function pal(id) {
  if (PAL.has(id)) return PAL.get(id);
  let p;
  if (id === 'orange') p = SITE;
  else if (id[0] === 'K') {                                  // whites: the tube near neutral, only the light round it a little warmer
    const K = +id.slice(1), b = white(K), [h, s, l] = hsl(white(K, .3));
    p = { body: b, room: fromHsl(h, s, l * .93), spill: fromHsl(h - 2, s, l * .88), halo: fromHsl(h, s, l * .95),
      core: mix(b, [255, 253, 250], .7), rim: fromHsl(h - 4, s * .7, l * .42) };
    p.wash = mix(p.room, [255, 255, 255], .1);
  } else {
    const b = rgbOf(id), [h, s, l] = hsl(b);
    p = { body: b, room: fromHsl(h - 6, s, l * .93), spill: fromHsl(h - 8, s, l * .88), halo: fromHsl(h - 5, s, l * .93),
      core: mix(b, [255, 250, 244], .6), rim: fromHsl(h - 9, s * .86, l * .36) };
    p.wash = mix(p.room, [255, 255, 255], .1);
  }
  PAL.set(id, p);
  return p;
}
const colName = id => id[0] === 'K' ? id.slice(1) + ' K' : id[0] === '#' ? 'RGB' : tr(own(NAMES, id) ? NAMES[id] : id);
const validCol = id => typeof id === 'string' && (/^K\d{4}$/.test(id) || /^#[0-9a-f]{6}$/i.test(id) || own(NAMED, id));
const has = (P, id) => id[0] === 'K' ? P.whites.includes(+id.slice(1)) : id[0] === '#' ? !!P.rgb : P.cols.includes(id);
const nearWhite = (P, K) => 'K' + P.whites.reduce((a, b) => Math.abs(b - K) < Math.abs(a - K) ? b : a);
const HUE = { red: 2, orange: 28, yellow: 50, green: 130, blue: 226 };
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const defCol = P => P.cols.includes('orange') ? 'orange' : nearWhite(P, 3000);
function nearest(P, id) {                                    // the closest colour this tube is made in
  if (has(P, id)) return id;
  if (id[0] === 'K') return nearWhite(P, +id.slice(1));
  const [h, s] = hsl(rgbOf(id));
  if (s < .25) return nearWhite(P, 4000);
  if (P.cols.length) return P.cols.reduce((a, b) => hueDist(HUE[b], h) < hueDist(HUE[a], h) ? b : a);
  return nearWhite(P, 3000);
}
function fromElement(P, c) {                                 // an SVG element's own colour, as the nearest neon colour
  if (!c) return defCol(P);
  const [h, s, l] = hsl(c);
  if (s < .25 || l < .1 || l > .93 || !P.cols.length) return defCol(P);
  return P.cols.reduce((a, b) => hueDist(HUE[b], h) < hueDist(HUE[a], h) ? b : a);
}

/* ---------- state ---------- */
const S = {
  mode: 'text', text: LOGO_WORD, font: 'nzx', style: 'solid', profile: 's12', width: 120, wall: 'brick',
  tc: [], sc: [],                 // per curve: { c: colour id, s: strength 0-100, on }
  lp: [],                         // the NAZALUX logo: its one strip
  strip: true, lit: false, tl: [],   // the whole line as one strip (connections painted over, or lit); its parts per line
  mid: false,                     // SVG: filled shapes as a tube along their middle (else round their outline)
  nodots: false,                  // the NAZALUX handwriting without dot rings (i j: none, umlauts: one short bar)
  svg: null,                      // { items:[{path, box}], box, n, ras } (ras: a traced picture, see traceRaster)
  det: 50, ghost: false,          // a traced picture: its detail (0-100), and the original shown faintly behind
  own: null,                      // { fam, name, style }
  pendingSvg: null,               // colours from a shared link, waiting for the client's own file
  tube: 'auto',                   // 'auto' (NAZALUX picks, see autoTube) or a profile id; S.profile is the tube in use
  step: 1, sub: 0,                // the panel's step (1-5) and whether its "More options" page is open
  file: '',                       // the logo's file name
};
const sel = new Set();
const P = () => PROFILES.find(p => p.id === S.profile) || PROFILES[1];
// the logo is shown while the NAZALUX chip is picked and the text is the word itself
const logoOn = () => S.mode === 'text' && S.font === 'nzx' && S.text.trim().toLowerCase() === LOGO_WORD;
const props = () => S.mode === 'text' ? (logoOn() ? S.lp : stripOn() ? S.tl : S.tc) : S.sc;
const fontOf = id => id === 'own' && S.own ? { id: 'own', fam: S.own.fam, wt: 400, style: S.own.style } : FONTS.find(f => f.id === id) || FONTS[0];

/* ---------- geometry: the curves in design units ---------- */
const meas = document.createElement('canvas').getContext('2d');
const gCache = {};
function glyphThickness(fam, wt) {                         // the font's own stroke, from area / outline (2A/P)
  const key = wt + fam;
  if (gCache[key]) return gCache[key];
  const c = document.createElement('canvas'); c.width = 760; c.height = 170;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.font = `${wt} 100px "${fam}", sans-serif`; x.fillStyle = '#fff'; x.fillText('nazlux HET', 12, 125);
  const d = x.getImageData(0, 0, 760, 170).data, on = i => d[i * 4 + 3] > 127;
  let A = 0, Pm = 0;
  for (let y = 1; y < 169; y++) for (let k = 1; k < 759; k++) {
    const i = y * 760 + k; if (!on(i)) continue;
    A++; if (!on(i - 1) || !on(i + 1) || !on(i - 760) || !on(i + 760)) Pm++;
  }
  const g = Pm ? clamp(2 * A / Pm * .92, 1, 40) : 8;
  if (document.fonts.check(`${wt} 100px "${fam}"`)) gCache[key] = g;
  return g;
}
// letters as the eye sees them (an accent stays with its letter): [offset, text]
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
function graphemes(s) {
  if (SEG) return [...SEG.segment(s)].map(g => [g.index, g.segment]);
  const out = []; let i = 0; for (const c of s) { out.push([i, c]); i += c.length; } return out;
}
const letterCount = s => graphemes(s).filter(g => !/^\s+$/.test(g[1])).length;
// emoji are pictures, not letters: they cannot be bent as a tube
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu;
function cleanText(v) {
  v = v.replace(/\r/g, '').replace(/[\u{D800}-\u{DFFF}]/gu, '');
  const e = EMOJI.test(v); EMOJI.lastIndex = 0;
  if (e) v = v.replace(EMOJI, '');
  v = v.split('\n').slice(0, 3).join('\n');
  const g = graphemes(v); if (g.length > 40) v = v.slice(0, g[40][0]);
  return { v, emoji: e };
}
/* ---------- centrelines: the one line a real tube follows through each letter ----------
   Neon flex is a strip of one width that bends; it cannot fork. So "along each letter" never draws the filled
   letter: each letter is drawn once, small, thinned to its skeleton (Zhang-Suen), traced into lines, cleaned and
   smoothed. Where strokes meet (the H crossbar on its stem), the straightest pair runs through as one piece and
   every other stroke is a piece of its own that stops just short of it, with a small dark gap and a round end,
   the way a sign maker builds it. Sharp kinks are bent no tighter than the tube allows (scaled to the sign). */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const plen = p => { let s = 0; for (let k = 1; k < p.length; k++) s += dist(p[k], p[k - 1]); return s; };
// Zhang-Suen thinning of a 0/1 mask (its border is always empty), only over the pixels that are on
function thin(m, w, on) {
  let L = on.slice();
  const del = [];
  for (let guard = 0; guard < 400; guard++) {
    let any = false;
    for (let pass = 0; pass < 2; pass++) {
      del.length = 0;
      for (const i of L) {
        if (!m[i]) continue;
        const p2 = m[i - w], p3 = m[i - w + 1], p4 = m[i + 1], p5 = m[i + w + 1], p6 = m[i + w], p7 = m[i + w - 1], p8 = m[i - 1], p9 = m[i - w - 1];
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const A = (!p2 && p3 ? 1 : 0) + (!p3 && p4 ? 1 : 0) + (!p4 && p5 ? 1 : 0) + (!p5 && p6 ? 1 : 0) + (!p6 && p7 ? 1 : 0) + (!p7 && p8 ? 1 : 0) + (!p8 && p9 ? 1 : 0) + (!p9 && p2 ? 1 : 0);
        if (A !== 1) continue;
        if (pass === 0 ? (p2 && p4 && p6) || (p4 && p6 && p8) : (p2 && p4 && p8) || (p2 && p6 && p8)) continue;
        del.push(i);
      }
      for (const i of del) m[i] = 0;
      if (del.length) any = true;
    }
    if (!any) break;
    L = L.filter(i => m[i]);
  }
}
// how many separate groups the on-pixels round a pixel form (8-connected), ring clockwise from north
function ringParts(r) {
  const lab = [0, 0, 0, 0, 0, 0, 0, 0]; let n = 0;
  for (let k = 0; k < 8; k++) if (r[k] && !lab[k]) {
    n++; lab[k] = n; const st = [k];
    while (st.length) {
      const a = st.pop(), nb = a % 2 ? [(a + 1) & 7, (a + 7) & 7] : [(a + 1) & 7, (a + 7) & 7, (a + 2) & 7, (a + 6) & 7];
      for (const b of nb) if (r[b] && !lab[b]) { lab[b] = n; st.push(b); }
    }
  }
  return n;
}
function smoothPts(p, closed) {
  for (let pass = 0; pass < 2; pass++) {
    const n = p.length; if (n < 3) return p;
    const q = p.map(a => a.slice());
    for (let k = 0; k < n; k++) {
      if (!closed && (k === 0 || k === n - 1)) continue;
      const a = p[(k - 1 + n) % n], b = p[(k + 1) % n];
      q[k] = [(a[0] + 2 * p[k][0] + b[0]) / 4, (a[1] + 2 * p[k][1] + b[1]) / 4];
    }
    p = q;
  }
  return p;
}
function rdp(p, eps) {                                       // Ramer-Douglas-Peucker
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const st = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(), A = p[a], B = p[b], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
    let bi = -1, bd = eps;
    for (let k = a + 1; k < b; k++) {
      const d = L > 1e-9 ? Math.abs(dy * (p[k][0] - A[0]) - dx * (p[k][1] - A[1])) / L : dist(p[k], A);
      if (d > bd) { bd = d; bi = k; }
    }
    if (bi > 0) { keep[bi] = 1; st.push([a, bi], [bi, b]); }
  }
  return p.filter((_, k) => keep[k]);
}
/* the outline of a shape, from its soft edge (marching squares at half coverage): one closed line per contour,
   so letters drawn from overlapping parts still get one clean outline, never the lines inside */
function contours(al, w, h) {
  const iso = 128, N = w * h * 2, n1 = new Int32Array(N).fill(-1), n2 = new Int32Array(N).fill(-1);
  const link = (a, b) => { if (n1[a] < 0) n1[a] = b; else n2[a] = b; if (n1[b] < 0) n1[b] = a; else n2[b] = a; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x, v0 = al[i], v1 = al[i + 1], v2 = al[i + w + 1], v3 = al[i + w];
    const c = (v0 >= iso ? 8 : 0) | (v1 >= iso ? 4 : 0) | (v2 >= iso ? 2 : 0) | (v3 >= iso ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const T = i * 2, B = (i + w) * 2, L = i * 2 + 1, R = (i + 1) * 2 + 1, mid = (v0 + v1 + v2 + v3) / 4 >= iso;
    switch (c) {
      case 1: case 14: link(L, B); break;
      case 2: case 13: link(B, R); break;
      case 3: case 12: link(L, R); break;
      case 4: case 11: link(T, R); break;
      case 6: case 9: link(T, B); break;
      case 7: case 8: link(L, T); break;
      case 5: if (mid) { link(L, T); link(B, R); } else { link(T, R); link(L, B); } break;
      case 10: if (mid) { link(T, R); link(L, B); } else { link(L, T); link(B, R); } break;
    }
  }
  const pt = id => {
    const i = id >> 1, x = i % w, y = (i / w) | 0;
    if (id & 1) { const a = al[i], b = al[i + w], t = (iso - a) / ((b - a) || 1); return [x + .5, y + .5 + t]; }
    const a = al[i], b = al[i + 1], t = (iso - a) / ((b - a) || 1); return [x + .5 + t, y + .5];
  };
  const seen = new Uint8Array(N), loops = [];
  for (let s0 = 0; s0 < N; s0++) {
    if (n1[s0] < 0 || seen[s0]) continue;
    const loop = []; let prev = -1, cur = s0;
    for (let guard = 0; guard < N && !seen[cur]; guard++) { seen[cur] = 1; loop.push(pt(cur)); const nx = n1[cur] !== prev ? n1[cur] : n2[cur]; prev = cur; cur = nx; if (cur < 0) break; }
    if (loop.length > 5) loops.push(loop);
  }
  return loops;
}
/* a filled 0/1 mask (w x h, empty border) -> its centreline graph, in design units: x = (px - ox) / sc.
   sPx is the shape's own stroke in px, for the size of a spur worth keeping. */
function skeleton(mk, w, h, sPx, ox, oy, sc) {
  const m = mk.m, al = mk.a, m0 = m.slice();
  let pe = 0; const on = [];
  for (let i = w; i < w * (h - 1); i++) if (m[i]) { on.push(i); pe += (m[i - 1] ? 0 : 1) + (m[i + 1] ? 0 : 1) + (m[i - w] ? 0 : 1) + (m[i + w] ? 0 : 1); }
  thin(m, w, on);
  const R = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  // a staircase leaves corner pixels that are not needed for the line to hold together: take them out
  for (const i of on) {
    if (!m[i]) continue;
    const r = R.map(o => m[i + o]);
    if (!((r[0] && r[2]) || (r[2] && r[4]) || (r[4] && r[6]) || (r[6] && r[0]))) continue;
    if (r[0] + r[1] + r[2] + r[3] + r[4] + r[5] + r[6] + r[7] >= 2 && ringParts(r) === 1) m[i] = 0;
  }
  const px = on.filter(i => m[i]), deg = new Uint8Array(w * h), nid = new Int32Array(w * h).fill(-1), nodes = [];
  for (const i of px) { let d = 0; for (const o of R) d += m[i + o]; deg[i] = d; }
  // ends (one neighbour) and junctions (a cluster of pixels with three or more) are the nodes
  for (const i of px) {
    if (deg[i] === 2 || nid[i] >= 0) continue;
    const id = nodes.length, Q = [i]; nid[i] = id;
    if (deg[i] >= 3) for (let q = 0; q < Q.length; q++) for (const o of R) { const j = Q[q] + o; if (m[j] && deg[j] >= 3 && nid[j] < 0) { nid[j] = id; Q.push(j); } }
    let sx = 0, sy = 0; for (const j of Q) { sx += j % w; sy += (j / w) | 0; }
    nodes.push({ x: sx / Q.length + .5, y: sy / Q.length + .5, Q, d: deg[i] });
  }
  const xy = j => nid[j] >= 0 ? [nodes[nid[j]].x, nodes[nid[j]].y] : [j % w + .5, ((j / w) | 0) + .5];
  const vis = new Uint8Array(w * h); let E = [];
  nodes.forEach((n, id) => {
    for (const q of n.Q) for (const o of R) {
      const first = q + o; if (!m[first] || nid[first] >= 0 || vis[first]) continue;
      const pts = [q, first]; vis[first] = 1; let prev = q, cur = first, end = -1;
      for (let guard = 0; guard < w * h; guard++) {
        let nx = -1; for (const o2 of R) { const j = cur + o2; if (m[j] && j !== prev && (nid[j] >= 0 || !vis[j])) { nx = j; break; } }
        if (nx < 0) break;
        pts.push(nx);
        if (nid[nx] >= 0) { end = nid[nx]; break; }
        vis[nx] = 1; prev = cur; cur = nx;
      }
      if (end < 0 || (end === id && pts.length < 6)) continue;
      E.push({ p: pts.map(xy), a: id, b: end, closed: false });
    }
  });
  // rings with no end and no junction (an o)
  for (const i of px) {
    if (vis[i] || nid[i] >= 0) continue;
    const pts = [i]; vis[i] = 1; let prev = -1, cur = i;
    for (let guard = 0; guard < w * h; guard++) {
      let nx = -1; for (const o of R) { const j = cur + o; if (m[j] && j !== prev && !vis[j] && nid[j] < 0) { nx = j; break; } }
      if (nx < 0) break; vis[nx] = 1; pts.push(nx); prev = cur; cur = nx;
    }
    if (pts.length > 4) E.push({ p: pts.map(xy), a: -1, b: -1, closed: true });
  }
  // the thinned line is only good to a pixel: move each point to the middle of the stroke across it, read from
  // the shape's soft edge, so a straight stroke gives a straight line (no one-pixel steps)
  const cov = (x, y) => {
    x -= .5; y -= .5; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return 0;
    const i = y0 * w + x0;
    return (al[i] * (1 - fx) + al[i + 1] * fx) * (1 - fy) + (al[i + w] * (1 - fx) + al[i + w + 1] * fx) * fy;
  };
  const edge = (x, y, nx, ny) => {                              // distance to where the coverage drops below half
    let prev = cov(x, y); if (prev < 128) return 0;
    for (let t = .25; t < 2 * sPx; t += .25) { const c = cov(x + nx * t, y + ny * t); if (c < 128) return t - .25 + .25 * (prev - 128) / Math.max(prev - c, 1e-3); prev = c; }
    return -1;
  };
  // how wide the shape is across a line at a point along it (from the soft edge)
  const across = (p, d) => {
    const q = pointAt(p, d), t = unit(pointAt(p, Math.max(0, d - 2)), pointAt(p, d + 2)), a = edge(q[0], q[1], -t[1], t[0]), b = edge(q[0], q[1], t[1], -t[0]);
    return a < 0 || b < 0 ? 2 * sPx : a + b;
  };
  // little spurs off a junction are thinning noise: cut them, then join what runs straight through a node.
  // A spur into a sharp outer corner can be long, but the shape narrows to nothing along it: that is cut too.
  // where heavy strokes meet, the thinning can leave a little loop or triangle with no hole inside it (the
  // letter is filled there): such a knot is one junction
  const filled = pts => { let cx = 0, cy = 0; for (const q of pts) { cx += q[0]; cy += q[1]; } cx /= pts.length; cy /= pts.length; return !!m0[Math.floor(cy) * w + Math.floor(cx)]; };
  const contract = (keep, gone) => {
    const A = nodes[keep], B = nodes[gone];
    A.x = (A.x + B.x) / 2; A.y = (A.y + B.y) / 2;
    for (const f of E) {
      if (f.closed || f.dot) continue;
      if (f.a === gone) f.a = keep; if (f.b === gone) f.b = keep;
      if (f.a === keep) f.p[0] = [A.x, A.y]; if (f.b === keep) f.p[f.p.length - 1] = [A.x, A.y];
    }
  };
  for (let guard = 0; guard < 60; guard++) {
    const n0 = E.length;
    E = E.filter(e => e.closed || e.a !== e.b || plen(e.p) >= 4 * sPx || !filled(e.p));
    let did = E.length !== n0;
    knot: for (let k = 0; k < E.length && !did; k++) {
      const e = E[k]; if (e.closed || e.a === e.b) continue;
      const Le = plen(e.p); if (Le > 1.6 * sPx) continue;
      for (const f of E) {
        if (f === e || f.closed || f.a === f.b) continue;
        const Lf = plen(f.p);
        if (((f.a === e.a && f.b === e.b) || (f.a === e.b && f.b === e.a)) && Le + Lf < 4 * sPx && filled(e.p.concat(f.p))) { E.splice(k, 1); contract(e.a, e.b); did = true; break knot; }
        const sh = f.a === e.a || f.a === e.b ? f.a : f.b === e.a || f.b === e.b ? f.b : -1; if (sh < 0) continue;
        const c = f.a === sh ? f.b : f.a, o = sh === e.a ? e.b : e.a;
        const g = E.find(x => x !== e && x !== f && !x.closed && ((x.a === c && x.b === o) || (x.a === o && x.b === c)));
        if (g && Le + Lf + plen(g.p) < 4 * sPx && filled(e.p.concat(f.p, g.p))) { E.splice(k, 1); contract(e.a, e.b); did = true; break knot; }
      }
    }
    if (!did) break;
  }
  for (let pass = 0; pass < 10; pass++) {
    let changed = false;
    const dg = nodes.map(() => 0); for (const e of E) if (!e.closed && !e.dot) { dg[e.a]++; dg[e.b]++; }
    E = E.filter(e => {
      if (e.closed || e.dot || e.a === e.b) return true;
      const j = dg[e.a] === 1 && dg[e.b] >= 3 ? e.b : dg[e.b] === 1 && dg[e.a] >= 3 ? e.a : -1;
      const L = plen(e.p);
      if (j < 0 || L >= 6 * sPx) return true;
      const fromJ = j === e.a ? e.p : rev(e.p);
      const others = E.filter(f => f !== e && !f.closed && !f.dot && (f.a === j || f.b === j));
      // an apex (the top of an A, the foot of a V): two legs close together, both running away from this end
      let apex = false;
      if (others.length === 2) {
        const at = [nodes[j].x, nodes[j].y], sd = unit(at, fromJ[fromJ.length - 1]);
        const od = others.map(f => unit(at, pointAt(f.a === j ? f.p : rev(f.p), Math.min(1.5 * sPx, .5 * plen(f.p)))));
        // (close together, or the end narrows to the point the legs meet in)
        apex = od.every(o => o[0] * sd[0] + o[1] * sd[1] < -.6)
          && ((od[0][0] * od[1][0] + od[0][1] * od[1][1] > .45 && L < 3 * sPx)
            || (L < 4.5 * sPx && dist(at, fromJ[fromJ.length - 1]) > .9 * L && across(fromJ, L * .75) < .75 * across(fromJ, L * .3)));
      }
      if (L >= 3 * sPx && !apex) return true;
      // a stroke that runs straight on past the junction and ends there is real, however short (the stem of an a
      // or a u past its bowl): kept, so the stem stays a stem
      if (L >= .3 * sPx && !apex) {
        const at = [nodes[j].x, nodes[j].y], sd = unit(at, fromJ[fromJ.length - 1]);
        // (one stroke clearly more in line with it than the other: at an apex, where both run nearly in line, it is a corner)
        const dd = E.filter(f => f !== e && !f.closed && !f.dot && (f.a === j || f.b === j)).map(f => {
          const fp = f.a === j ? f.p : rev(f.p), od = unit(at, pointAt(fp, Math.min(1.5 * sPx, .5 * plen(fp))));
          return sd[0] * od[0] + sd[1] * od[1];
        });
        dd.sort((a, b) => a - b);
        if (dd[0] < -.75 && !(dd[1] < dd[0] + .18)) return true;
      }
      if (L >= .8 * sPx) {
        // a short end where two strokes meet at an angle is the corner they share (the top of an N, the stem
        // of an r above its arch): the two strokes then simply turn into each other
        let corner = false;
        const wide = across(fromJ, L * .6) > .62 * sPx;
        // the stem of a Y keeps its width to its end (an apex narrows from the two legs into it)
        if (!apex && wide && L >= 1.2 * sPx && across(fromJ, L * .75) >= .8 * across(fromJ, L * .3)) return true;
        if (dg[j] === 3 && others.length === 2 && L < 1.6 * sPx) {
          const at = [nodes[j].x, nodes[j].y], dd = others.map(f => unit(at, pointAt(f.a === j ? f.p : rev(f.p), 1.5 * sPx)));
          corner = dd[0][0] * dd[1][0] + dd[0][1] * dd[1][1] > -.85;
        }
        if (!corner && !apex && wide) return true;
      }
      dg[e.a]--; dg[e.b]--; changed = true; return false;
    });
    // two junctions a short stroke apart are one crossing (an X thins to two Ys): they become one node
    for (let k = 0; k < E.length; k++) {
      const e = E[k]; if (e.closed || e.dot || e.a === e.b || dg[e.a] < 3 || dg[e.b] < 3 || plen(e.p) > .9 * sPx) continue;
      E.splice(k, 1); contract(e.a, e.b);
      changed = true; break;                                           // degrees are counted again next pass
    }
    for (let id = 0; id < nodes.length; id++) {
      const ends = []; E.forEach((e, k) => { if (e.closed || e.dot) return; if (e.a === id) ends.push([k, 0]); if (e.b === id) ends.push([k, 1]); });
      if (ends.length !== 2) continue;
      const [[k1, s1], [k2, s2]] = ends;
      if (k1 === k2) { const e = E[k1]; e.closed = true; e.a = e.b = -1; e.p.pop(); changed = true; continue; }
      const e1 = E[k1], e2 = E[k2];
      const p1 = s1 === 1 ? e1.p : e1.p.slice().reverse(), p2 = s2 === 0 ? e2.p : e2.p.slice().reverse();
      E[k1] = { p: p1.concat(p2.slice(1)), a: s1 === 1 ? e1.a : e1.b, b: s2 === 0 ? e2.b : e2.a, closed: false };
      E.splice(k2, 1); changed = true;
    }
    if (!changed) break;
  }
  // every separate part of the letter gives at least one piece: a part whose line is too short to be a stroke
  // (the dot of an i, the two of a u-umlaut, whatever the thinning left of it) becomes a dot, kept round
  const comp = new Int32Array(w * h).fill(-1), parts = [];
  for (const i0 of on) {
    if (comp[i0] >= 0) continue;
    const id = parts.length, Q = [i0]; comp[i0] = id; let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let q = 0; q < Q.length; q++) {
      const i = Q[q], x = i % w, y = (i / w) | 0; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      for (const o of R) { const j = i + o; if (m0[j] && comp[j] < 0) { comp[j] = id; Q.push(j); } }
    }
    const n = Q.length, cx = sx / n, cy = sy / n;
    parts.push({ n, c: [cx + .5, cy + .5], cov: [sxx / n - cx * cx, syy / n - cy * cy, sxy / n - cx * cy], long: 0 });
  }
  const partOf = q => comp[(Math.min(h - 1, Math.max(0, Math.floor(q[1])))) * w + Math.min(w - 1, Math.max(0, Math.floor(q[0])))];
  for (const e of E) { const k = partOf(e.p[(e.p.length / 2) | 0]); if (k >= 0) parts[k].long = Math.max(parts[k].long, e.closed ? Infinity : plen(e.p)); }
  parts.forEach((pt, k) => {
    if (pt.long >= 1.2 * sPx || pt.n < .5 * sPx * sPx) return;
    E = E.filter(e => partOf(e.p[(e.p.length / 2) | 0]) !== k);
    const [vx, vy, vxy] = pt.cov, ang = .5 * Math.atan2(2 * vxy, vx - vy), tr = vx + vy, dt = Math.sqrt(Math.max(0, (vx - vy) * (vx - vy) / 4 + vxy * vxy));
    E.push({ dot: true, closed: true, a: -1, b: -1, p: [pt.c], c: pt.c, R: Math.sqrt(pt.n / Math.PI), ang, el: Math.sqrt(Math.max(0, tr / 2 + dt)) / Math.max(Math.sqrt(Math.max(0, tr / 2 - dt)), 1e-3) });
  });
  const centre = (p, closed) => p.map((q, k) => {
    const n = p.length;
    const a = p[closed ? (k - 2 + n) % n : Math.max(0, k - 2)], b = p[closed ? (k + 2) % n : Math.min(n - 1, k + 2)];
    const t = unit(a, b), nx = -t[1], ny = t[0], d1 = edge(q[0], q[1], nx, ny), d2 = edge(q[0], q[1], -nx, -ny);
    if (d1 < 0 || d2 < 0 || d1 + d2 > 1.6 * sPx) return q;          // not a plain stroke here (a junction or a blob)
    const o = (d1 - d2) / 2;
    return [q[0] + nx * o, q[1] + ny * o];
  });
  const U = q => [(q[0] - ox) / sc, (q[1] - oy) / sc];
  const outline = contours(al, w, h).map(l => rdp(gsmooth(l, true, .7), .2).map(U));
  return {
    outline,
    nodes: nodes.map(n => ({ x: (n.x - ox) / sc, y: (n.y - oy) / sc })),
    edges: E.map(e => e.dot ? { dot: true, closed: true, a: -1, b: -1, p: [U(e.c)], c: U(e.c), R: e.R / sc, ang: e.ang, el: e.el } : e).map(e => { if (e.dot) return e; let p = rdp(smoothPts(centre(e.p, e.closed), e.closed), .2); if (e.closed && p.length > 2 && dist(p[0], p[p.length - 1]) < 1e-6) p = p.slice(0, -1); return { p: p.map(U), a: e.a, b: e.b, closed: e.closed }; }),
    perim: outline.length ? outline.reduce((s, l) => s + plen(l) + dist(l[0], l[l.length - 1]), 0) : pe * Math.PI / 4 / sc, g: sPx / sc,
  };
}
const maskCtx = (() => { const c = document.createElement('canvas'); return { c, x: c.getContext('2d', { willReadFrequently: true }) }; })();
function readMask(w, h) {                                  // the shape's coverage (for the centre) and its 0/1 mask
  const d = maskCtx.x.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h), a = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; a[i] = d[i * 4 + 3]; m[i] = a[i] >= 128 ? 1 : 0; }
  return { m, a };
}
function maskSize(w, h) {
  const M = maskCtx;
  if (M.c.width < w || M.c.height < h) { M.c.width = Math.max(w, M.c.width); M.c.height = Math.max(h, M.c.height); }
  M.x.setTransform(1, 0, 0, 1, 0, 0); M.x.clearRect(0, 0, w, h); M.x.fillStyle = '#fff';
  return M.x;
}
/* a script a whose stem is fused into its bowl thins to a plain ring (an o), at most with a tail off it. It is
   drawn the way a sign maker bends the NAZALUX a: round the bowl from its top right corner, up its right side,
   back down a stem of its own just beside it and out into the tail, all one tube. Only an a that thinned to such a
   ring is changed; an a whose stem shows (it runs past the bowl) keeps its own line. */
function stemA(sk, ch) {
  if (!sk || ch.normalize('NFD')[0] !== 'a') return sk;
  const g = sk.g, E = sk.edges.filter(e => !e.dot);
  const rings = E.filter(e => e.closed || e.a === e.b);
  if (rings.length !== 1) return sk;
  const ring = rings[0], J = ring.closed ? -1 : ring.a;
  const att = E.filter(e => e !== ring && J >= 0 && (e.a === J || e.b === J));
  if (att.length > 1) return sk;
  let R = ring.p.slice(); if (!ring.closed && R.length > 2 && dist(R[0], R[R.length - 1]) < 1e-6) R.pop();
  const Lr = plen(R) + dist(R[0], R[R.length - 1]);
  if (R.length < 6 || Lr < 4 * g) return sk;
  R = resample(R, Lr / 160, true);
  const n = R.length;
  let y0 = Infinity, y1 = -Infinity, cx = 0, cy = 0;
  for (const q of R) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); cx += q[0] / n; cy += q[1] / n; }
  const H = y1 - y0;
  // (anything else must be apart from the bowl, above it: an accent)
  if (E.some(e => e !== ring && !att.includes(e) && ((J >= 0 && (e.a === J || e.b === J)) || Math.max(...e.p.map(q => q[1])) > y0 + .2 * H))) return sk;
  // the stem: from the bowl's top right corner down to where the tail leaves (or the bowl's bottom right)
  let iC = 0; R.forEach((q, i) => { if (q[0] - q[1] > R[iC][0] - R[iC][1]) iC = i; });
  let tail = att.length ? (att[0].a === J ? att[0].p.slice() : rev(att[0].p)) : null;
  let iB = 0;
  if (tail) { const at = tail[0]; R.forEach((q, i) => { if (dist(q, at) < dist(R[iB], at)) iB = i; }); }
  else { iB = -1; R.forEach((q, i) => { if (q[1] > R[iC][1] + .5 * H && (iB < 0 || q[0] + q[1] > R[iB][0] + R[iB][1])) iB = i; }); if (iB < 0) return sk; }
  const C = R[iC], B = R[iB];
  if (B[1] - C[1] < .4 * H) return sk;
  const d = unit(C, B);
  let nr = [-d[1], d[0]]; if (nr[0] * (C[0] - cx) + nr[1] * (C[1] - cy) < 0) nr = [-nr[0], -nr[1]];   // pointing out of the bowl
  // round the bowl the long way first (over its top), then up the short way, its right side, to the corner
  const fw = (iB - iC + n) % n, arcF = fw > n / 2;                    // going forward from C reaches B the long way
  const loop = []; for (let k = 0; k <= n; k++) loop.push(R[((arcF ? iC + k : iC - k) % n + n) % n]);
  const off = .85 * g, oIn = .4 * off, oOut = off - oIn, LB = dist(C, B);
  const moved = loop.map(q => {
    const t = ((q[0] - C[0]) * d[0] + (q[1] - C[1]) * d[1]) / LB, s = (q[0] - C[0]) * nr[0] + (q[1] - C[1]) * nr[1];
    const wt = clamp(t < 0 ? 1 + t / .3 : t > .8 ? 1 - (t - .8) / .35 : 1, 0, 1), ws = s >= 0 ? 1 : clamp(1 + s / (.8 * g), 0, 1);
    const o = oIn * wt * ws; return [q[0] - nr[0] * o, q[1] - nr[1] * o];
  });
  const st = trimStart(moved, .6 * g); if (!st) return sk;
  // the stem down beside it, to the baseline of the bowl, then out into the tail
  const P = st.slice(), top = [C[0] + nr[0] * oOut, C[1] + nr[1] * oOut];
  let bot = [B[0] + nr[0] * oOut, B[1] + nr[1] * oOut];
  if (!tail) { const ex = Math.max(0, y1 - B[1]) / Math.max(d[1], .3); bot = [bot[0] + d[0] * ex, bot[1] + d[1] * ex]; }
  for (let k = 0; k <= 8; k++) { const t = k / 8; P.push([top[0] + (bot[0] - top[0]) * t, top[1] + (bot[1] - top[1]) * t]); }
  if (tail) { const r = trimStart(tail, 1.2 * oOut); if (r) P.push(...r); }
  else {
    // (a short flick to the right, the way the a leaves for the next letter)
    const p1 = [bot[0] + d[0] * .12 * H, bot[1] + d[1] * .12 * H], p2 = [p1[0] + .28 * H, p1[1] - .06 * H];
    for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; P.push([u * u * bot[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * bot[1] + 2 * u * t * p1[1] + t * t * p2[1]]); }
  }
  const nodes = sk.nodes.concat([{ x: P[0][0], y: P[0][1] }, { x: P[P.length - 1][0], y: P[P.length - 1][1] }]);
  const keep = sk.edges.filter(e => e !== ring && !att.includes(e));
  return Object.assign({}, sk, { nodes, edges: keep.concat([{ p: P, a: nodes.length - 2, b: nodes.length - 1, closed: false, own: true }]) });
}
// one letter's centreline, kept per font and letter (the font drawn so its stroke is about 11 px)
const SKC = new Map(), STEM_A = new Set(['Pacifico', 'Yellowtail']);
function glyphSk(fam, wt, ch, g) {
  const key = wt + '|' + fam + '|' + ch;
  if (SKC.has(key)) return SKC.get(key);
  const fsz = clamp(100 * 11 / g, 50, 400), sc = fsz / 100, font = `${wt} ${fsz}px "${fam}", sans-serif`;
  const x = maskCtx.x; x.font = font;
  const mt = x.measureText(ch);
  const L = Math.ceil(fin(mt.actualBoundingBoxLeft) ? mt.actualBoundingBoxLeft : 0), Rr = Math.ceil(fin(mt.actualBoundingBoxRight) ? mt.actualBoundingBoxRight : mt.width);
  const A = Math.ceil(fin(mt.actualBoundingBoxAscent) ? mt.actualBoundingBoxAscent : fsz), D = Math.ceil(fin(mt.actualBoundingBoxDescent) ? mt.actualBoundingBoxDescent : 0);
  const pad = 4, w = Math.max(3, L + Rr + 2 * pad), h = Math.max(3, A + D + 2 * pad);
  if (w * h > 4e6) return null;
  const c = maskSize(w, h); c.font = font; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillText(ch, pad + L, pad + A);
  let sk = skeleton(readMask(w, h), w, h, g * sc, pad + L, pad + A, sc);
  // (the joined scripts only: their a thins to an o)
  if (STEM_A.has(fam)) try { sk = stemA(sk, ch); } catch (_) { }
  if (document.fonts.check(`${wt} 100px "${fam}"`)) SKC.set(key, sk);
  return sk;
}
// a filled SVG shape's centreline: drawn once to find its own stroke, then again at about 11 px a stroke
function svgSk(it) {
  const b = it.box, bw = Math.max(b.x1 - b.x0, 1e-6), bh = Math.max(b.y1 - b.y0, 1e-6), side = Math.max(bw, bh), pad = 4;
  const draw = sc => {
    const w = Math.ceil(bw * sc) + 2 * pad, h = Math.ceil(bh * sc) + 2 * pad, c = maskSize(w, h);
    c.setTransform(sc, 0, 0, sc, pad - b.x0 * sc, pad - b.y0 * sc); c.fill(it.src, it.rule);
    return { mk: readMask(w, h), w, h, sc };
  };
  let r = draw(200 / side), A = 0, Pm = 0;
  const mm = r.mk.m;
  for (let i = r.w; i < r.w * (r.h - 1); i++) if (mm[i]) { A++; if (!mm[i - 1] || !mm[i + 1] || !mm[i - r.w] || !mm[i + r.w]) Pm++; }
  if (!A) return null;
  const g0 = Math.max(1, 2 * A / Math.max(Pm, 1)), sc = clamp(r.sc * 11 / g0, 1 / side, 1100 / side);
  if (Math.abs(sc / r.sc - 1) > .15) r = draw(sc);
  return skeleton(r.mk, r.w, r.h, g0 * r.sc / (200 / side), pad - b.x0 * r.sc, pad - b.y0 * r.sc, r.sc);
}

/* ---------- a picture of a logo (PNG, JPG, WEBP) -> the same shapes as a filled SVG ----------
   The background is the commonest colour round the border (or the picture's own transparency); the foreground is
   everything far enough from it (Lab distance, threshold by Otsu, moved by the Detail slider). Its colours are
   grouped (k-means, near colours merged), each group becomes one soft mask, specks and pinholes are cleaned
   away, and each mask goes through the same skeleton as a letter: its outline and its middle line.
   Pixels in, plain arrays out: this runs in a worker (its source is this function's own text, see tracer()). */
function traceRaster(px, w, h, detail) {
  const n = w * h, fac = Math.pow(2, (50 - detail) / 50), cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const lin = new Float32Array(256);
  for (let v = 0; v < 256; v++) { const c = v / 255; lin[v] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
  const fl = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const Lab = new Float32Array(n * 3);
  let clear = 0;
  for (let i = 0; i < n; i++) {
    const j = i * 4, R = lin[px[j]], G = lin[px[j + 1]], B = lin[px[j + 2]];
    const fx = fl((R * .4124 + G * .3576 + B * .1805) / .95047), fy = fl(R * .2126 + G * .7152 + B * .0722), fz = fl((R * .0193 + G * .1192 + B * .9505) / 1.08883);
    Lab[i * 3] = 116 * fy - 16; Lab[i * 3 + 1] = 500 * (fx - fy); Lab[i * 3 + 2] = 200 * (fy - fz);
    if (px[j + 3] < 128) clear++;
  }
  const dE = (i, c) => { const a = Lab[i * 3] - c[0], b = Lab[i * 3 + 1] - c[1], d = Lab[i * 3 + 2] - c[2]; return Math.sqrt(a * a + b * b + d * d); };
  const useA = clear > n * .02;                                   // real transparency: the alpha is the mask
  const soft = new Uint8Array(n);                                  // how much of each pixel is foreground, 0-255
  let bg = null, share = 1;
  if (useA) {
    const t = cl(128 * fac, 24, 232);
    for (let i = 0; i < n; i++) soft[i] = cl(px[i * 4 + 3] + 128 - t, 0, 255);
  } else {
    const bw = Math.max(1, Math.round(Math.min(w, h) * .01)), ring = [];
    for (let y = 0; y < h; y++) {
      if (y < bw || y >= h - bw) { for (let x = 0; x < w; x++) ring.push(y * w + x); continue; }
      for (let x = 0; x < bw; x++) ring.push(y * w + x, y * w + w - 1 - x);
    }
    const key = i => (px[i * 4] >> 4) << 8 | (px[i * 4 + 1] >> 4) << 4 | (px[i * 4 + 2] >> 4);
    const cnt = new Map(); let best = -1, bc = 0;
    for (const i of ring) { const k = key(i), c = (cnt.get(k) || 0) + 1; cnt.set(k, c); if (c > bc) { bc = c; best = k; } }
    bg = [0, 0, 0]; let m = 0;
    for (const i of ring) if (key(i) === best) { bg[0] += Lab[i * 3]; bg[1] += Lab[i * 3 + 1]; bg[2] += Lab[i * 3 + 2]; m++; }
    bg = bg.map(v => v / m);
    const near = ring.map(i => dE(i, bg)).filter(d => d < 10).sort((a, b) => a - b);
    share = near.length / ring.length;
    const noise = near.length ? near[Math.floor(near.length * .95)] : 0;
    const D = new Float32Array(n); let mx = 1;
    for (let i = 0; i < n; i++) { D[i] = dE(i, bg); if (D[i] > mx) mx = D[i]; }
    const H = new Float64Array(256);
    for (let i = 0; i < n; i++) H[Math.min(255, (D[i] / mx * 255) | 0)]++;
    let sAll = 0; for (let b = 0; b < 256; b++) sAll += b * H[b];
    let wB = 0, sB = 0, bv = -1, tb = 0;
    for (let b = 0; b < 256; b++) {
      wB += H[b]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sB += b * H[b]; const mB = sB / wB, mF = (sAll - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > bv) { bv = v; tb = b; }
    }
    // (a light colour on white is far less far than black: the cut never goes above a clear difference)
    let t = Math.max(noise + 3, Math.min((tb + 1) / 256 * mx, 25)) * fac;
    t = Math.max(t, noise + 1.5, 3);
    const s = .8 * t;
    for (let i = 0; i < n; i++) soft[i] = cl(Math.round(128 + (D[i] - t) * 128 / s), 0, 255);
  }
  // connected parts of a 0/1 mask (8 or 4 neighbours): their sizes and whether they touch the border
  const st = new Int32Array(n);
  const comps = (mk, val, eight) => {
    const id = new Int32Array(n).fill(-1), size = [], edge = [];
    for (let s0 = 0; s0 < n; s0++) {
      if (mk[s0] !== val || id[s0] >= 0) continue;
      const c = size.length; let sp = 0, cnt = 0, e = false; st[sp++] = s0; id[s0] = c;
      while (sp) {
        const i = st[--sp], x = i % w, y = (i / w) | 0; cnt++;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) e = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (!eight && dx && dy)) continue;
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X; if (mk[j] === val && id[j] < 0) { id[j] = c; st[sp++] = j; }
        }
      }
      size.push(cnt); edge.push(e);
    }
    return { id, size, edge };
  };
  // specks go (never the dot of an i next to a large shape: small against the largest part too), pinholes fill
  const clean = (mk, a) => {
    const C = comps(mk, 1, true); let big = 0; for (const s of C.size) if (s > big) big = s;
    const minA = Math.min(n * .0005, Math.max(12, big * .004));
    let kept = 0; for (const s of C.size) if (s >= minA) kept++;
    for (let i = 0; i < n; i++) if (mk[i] && C.size[C.id[i]] < minA) { mk[i] = 0; a[i] = 0; }
    const Hh = comps(mk, 0, false), minH = Math.max(4, n * .00005);
    for (let i = 0; i < n; i++) if (!mk[i] && !Hh.edge[Hh.id[i]] && Hh.size[Hh.id[i]] < minH) { mk[i] = 1; a[i] = 255; }
    // the soft edge of a speck that went: nothing left beside it
    for (let i = 0; i < n; i++) {
      if (mk[i] || !a[i]) continue;
      const x = i % w, y = (i / w) | 0; let any = false;
      for (let dy = -1; dy <= 1 && !any; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && mk[Y * w + X]) { any = true; break; } }
      if (!any) a[i] = 0;
    }
    return kept;
  };
  const fg = new Uint8Array(n);
  for (let i = 0; i < n; i++) fg[i] = soft[i] >= 128 ? 1 : 0;
  const parts = clean(fg, soft);
  let fgN = 0; for (let i = 0; i < n; i++) fgN += fg[i];
  if (fgN < 20) return { err: 'empty' };
  if ((!useA && (share < .45 || fgN > n * .6)) || parts > 400) return { err: 'photo' };
  // the colours: k-means on pixels well inside the shapes (an edge pixel is half background)
  // (two pixels in from every edge: a JPG smears colour across its edges)
  const deep = i => { const x = i % w, y = (i / w) | 0; if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) return false; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (soft[i + dy * w + dx] < 255) return false; return true; };
  let cand = [];
  for (let i = 0; i < n; i++) if (fg[i] && soft[i] === 255 && (!useA || px[i * 4 + 3] > 245) && deep(i)) cand.push(i);
  if (cand.length < 50) for (let i = 0; i < n; i++) if (fg[i] && soft[i] === 255) cand.push(i);
  if (cand.length < 50) { cand = []; for (let i = 0; i < n; i++) if (fg[i]) cand.push(i); }
  const step = Math.max(1, Math.floor(cand.length / 12000)), smp = [];
  for (let k = 0; k < cand.length; k += step) smp.push(cand[k]);
  let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const C = [[Lab[smp[0] * 3], Lab[smp[0] * 3 + 1], Lab[smp[0] * 3 + 2]]], d2 = new Float64Array(smp.length);
  while (C.length < Math.min(4, smp.length)) {
    let sum = 0;
    smp.forEach((i, k) => { let m = Infinity; for (const c of C) { const d = dE(i, c); if (d < m) m = d; } d2[k] = m * m; sum += d2[k]; });
    if (sum < 1) break;
    let r = rnd() * sum, k = 0; for (; k < smp.length - 1; k++) { r -= d2[k]; if (r <= 0) break; }
    C.push([Lab[smp[k] * 3], Lab[smp[k] * 3 + 1], Lab[smp[k] * 3 + 2]]);
  }
  const asg = new Uint8Array(smp.length); let cnts = [];
  for (let it = 0; it < 16; it++) {
    const acc = C.map(() => [0, 0, 0, 0]);
    smp.forEach((i, k) => { let bk = 0, bd = Infinity; C.forEach((c, q) => { const d = dE(i, c); if (d < bd) { bd = d; bk = q; } }); asg[k] = bk; const a = acc[bk]; a[0] += Lab[i * 3]; a[1] += Lab[i * 3 + 1]; a[2] += Lab[i * 3 + 2]; a[3]++; });
    C.forEach((c, q) => { const a = acc[q]; if (a[3]) { c[0] = a[0] / a[3]; c[1] = a[1] / a[3]; c[2] = a[2] / a[3]; } });
    cnts = acc.map(a => a[3]);
  }
  let K = C.map((c, q) => ({ c, n: cnts[q] })).filter(k => k.n > 0);
  const cd = (a, b) => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]);
  const merge = (a, b) => { const t = a.n + b.n; a.c = a.c.map((v, j) => (v * a.n + b.c[j] * b.n) / t); a.n = t; K.splice(K.indexOf(b), 1); };
  for (let g = 0; g < 8; g++) {                                   // near colours are one colour (shades, noise)
    let bi = null, bj = null, bd = 16;
    for (const a of K) for (const b of K) if (a !== b && cd(a, b) < bd) { bd = cd(a, b); bi = a; bj = b; }
    if (!bi) break; merge(bi, bj);
  }
  for (let g = 0; g < 8 && K.length > 1; g++) {                   // a colour on very few pixels joins its nearest
    const tot = K.reduce((s, k) => s + k.n, 0), sm = K.reduce((a, b) => b.n < a.n ? b : a);
    if (sm.n >= tot * .03) break;
    merge(K.filter(k => k !== sm).reduce((a, b) => cd(b, sm) < cd(a, sm) ? b : a), sm);
  }
  // every foreground pixel to its colour (against the background, an edge pixel is read as part colour, part background)
  const lab = new Uint8Array(n), nK = K.length;
  for (let i = 0; i < n; i++) {
    if (!fg[i]) continue;
    if (nK === 1) { lab[i] = 1; continue; }
    let bk = 0, bd = Infinity;
    for (let q = 0; q < nK; q++) {
      const c = K[q].c; let d;
      if (bg) {
        const v0 = c[0] - bg[0], v1 = c[1] - bg[1], v2 = c[2] - bg[2], vv = v0 * v0 + v1 * v1 + v2 * v2 || 1;
        const p0 = Lab[i * 3] - bg[0], p1 = Lab[i * 3 + 1] - bg[1], p2 = Lab[i * 3 + 2] - bg[2], t = cl((p0 * v0 + p1 * v1 + p2 * v2) / vv, 0, 1);
        d = Math.hypot(p0 - t * v0, p1 - t * v1, p2 - t * v2) + (1 - t) * 4;
      } else d = dE(i, c);
      if (d < bd) { bd = d; bk = q; }
    }
    lab[i] = bk + 1;
  }
  // a colour that only lines the edge of another (a JPG's fringe, a soft edge) is that colour: it joins it.
  // (a real outline in another colour is far from it in colour, and stays)
  for (let g = 0; g < 6; g++) {
    const area = new Array(nK + 1).fill(0), touch = K.map(() => new Array(nK + 1).fill(0));
    for (let i = 0; i < n; i++) {
      const l = lab[i]; if (!l) continue; area[l]++;
      const x = i % w, y = (i / w) | 0, seen = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const o = lab[Y * w + X]; if (o && o !== l && !seen.includes(o)) seen.push(o);
      }
      for (const o of seen) touch[l - 1][o]++;
    }
    let done = true;
    for (let a = 1; a <= nK && done; a++) for (let b = 1; b <= nK; b++) {
      if (a === b || !area[a] || area[a] > area[b] || touch[a - 1][b] < .45 * area[a] || cd(K[a - 1], K[b - 1]) > 40) continue;
      for (let i = 0; i < n; i++) if (lab[i] === a) lab[i] = b;
      done = false; break;
    }
    if (done) break;
  }
  const groups = [], fgA = new Uint8Array(n);
  for (let g = 1; g <= nK; g++) {
    // (a colour that has joined another has no pixels left, and is skipped below)
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < n; i++) if (lab[i] === g) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) continue;
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
    // its soft mask: the coverage, shared out where two colours meet (by their neighbours' colours)
    const mk = new Uint8Array(n), a = new Uint8Array(n);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x; if (!soft[i]) continue;
      let mine = 0, any = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const l = lab[Y * w + X]; if (l) { any++; if (l === g) mine++; } }
      if (!any) continue;
      a[i] = Math.round(soft[i] * mine / any); mk[i] = a[i] >= 128 ? 1 : 0;
    }
    clean(mk, a);
    let A = 0, Pm = 0, rs = 0, gs = 0, bs = 0, cn = 0; x0 = w; y0 = h; x1 = -1; y1 = -1;
    for (let i = 0; i < n; i++) {
      if (a[i] > fgA[i]) fgA[i] = a[i];
      if (!mk[i]) continue;
      const x = i % w, y = (i / w) | 0; A++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mk[i - 1] || !mk[i + 1] || !mk[i - w] || !mk[i + w]) Pm++;
      else if (lab[i] === g && soft[i] === 255) { rs += px[i * 4]; gs += px[i * 4 + 1]; bs += px[i * 4 + 2]; cn++; }
    }
    if (A < 12) continue;
    const g0 = Math.max(1, 2 * A / Math.max(Pm, 1));
    // each separate part on its own: its own stroke, drawn again at its own scale (a thin line beside a heavy
    // shape keeps its detail), and whether it is a line (a signature) or a filled shape (a bold letter, an icon)
    const PC = comps(mk, 1, true), np = PC.size.length;
    if (np > 300) return { err: 'photo' };                         // confetti, dithering: no logo
    const own = PC.id, X0 = Math.max(0, x0 - 2), Y0 = Math.max(0, y0 - 2), X1 = Math.min(w - 1, x1 + 2), Y1 = Math.min(h - 1, y1 + 2);
    // (the soft edge round a part is that part's)
    for (let ring = 0; ring < 2; ring++) {
      const nxt = own.slice();
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = y * w + x; if (own[i] >= 0 || !a[i]) continue;
        for (let dy = -1; dy <= 1 && nxt[i] < 0; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && own[Y * w + X] >= 0) { nxt[i] = own[Y * w + X]; break; } }
      }
      own.set(nxt);
    }
    const PT = PC.size.map(() => ({ A: 0, P: 0, x0: w, y0: h, x1: -1, y1: -1 }));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const i = y * w + x, k = own[i]; if (k < 0) continue;
      const p = PT[k]; if (x < p.x0) p.x0 = x; if (x > p.x1) p.x1 = x; if (y < p.y0) p.y0 = y; if (y > p.y1) p.y1 = y;
      if (!mk[i]) continue; p.A++;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mk[i - 1] || !mk[i + 1] || !mk[i - w] || !mk[i + w]) p.P++;
    }
    // drawn again so a stroke is about 11 px across (as a letter is), a large shape never coarser than about 160 px
    // (or its round edge turns into flat facets), within a fixed budget of pixels for the colour
    const pad = 4;
    for (const p of PT) { p.g = Math.max(1, 2 * p.A / Math.max(p.P, 1)); p.bw = p.x1 - p.x0 + 1; p.bh = p.y1 - p.y0 + 1; p.sc = Math.max(cl(11 / p.g, .08, 4), Math.min(1, 160 / Math.max(p.bw, p.bh))); }
    const cost = () => PT.reduce((s, p) => s + (p.A ? (Math.ceil(p.bw * p.sc) + 2 * pad) * (Math.ceil(p.bh * p.sc) + 2 * pad) : 0), 0);
    for (let k = 0; k < 40 && cost() > 2e6; k++) for (const p of PT) if (p.sc > .02) p.sc *= .9;
    const sks = []; let thinA = 0, gA = 0, kA = 0;
    PT.forEach((p, k) => {
      if (!p.A) return;
      // a line: thin against its own length (a stroke of a signature), not a bold letter or a filled icon
      if (p.g < .09 * Math.max(p.bw, p.bh)) thinA += p.A;
      const sc = p.sc, bw = p.bw, bh = p.bh, px0 = p.x0, py0 = p.y0;
      const r = sc < .7 ? Math.round(.5 / sc) : 0, M = r + 2, lw = bw + 2 * M, lh = bh + 2 * M;
      const loc = new Float32Array(lw * lh);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const i = (y + py0) * w + x + px0; if (own[i] === k) loc[(y + M) * lw + x + M] = a[i]; }
      if (r > 0) {                                                 // made smaller: an area mean first, so no step is lost
        const tmp = new Float32Array(lw * lh);
        for (let pass = 0; pass < 2; pass++) {
          for (let y = 0; y < lh; y++) { let s = 0; for (let x = -r; x <= r; x++) if (x >= 0 && x < lw) s += loc[y * lw + x]; for (let x = 0; x < lw; x++) { tmp[y * lw + x] = s / (2 * r + 1); const xa = x + r + 1, xb = x - r; if (xa < lw) s += loc[y * lw + xa]; if (xb >= 0) s -= loc[y * lw + xb]; } }
          for (let x = 0; x < lw; x++) { let s = 0; for (let y = -r; y <= r; y++) if (y >= 0 && y < lh) s += tmp[y * lw + x]; for (let y = 0; y < lh; y++) { loc[y * lw + x] = s / (2 * r + 1); const ya = y + r + 1, yb = y - r; if (ya < lh) s += tmp[ya * lw + x]; if (yb >= 0) s -= tmp[yb * lw + x]; } }
        }
      }
      const W2 = Math.ceil(bw * sc) + 2 * pad, H2 = Math.ceil(bh * sc) + 2 * pad, al = new Uint8Array(W2 * H2), m = new Uint8Array(W2 * H2);
      for (let Y = 1; Y < H2 - 1; Y++) for (let X = 1; X < W2 - 1; X++) {
        const u = cl((X + .5 - pad) / sc - .5 + M, 0, lw - 1.001), v = cl((Y + .5 - pad) / sc - .5 + M, 0, lh - 1.001);
        const xi = u | 0, yi = v | 0, fx = u - xi, fy = v - yi, i0 = yi * lw + xi;
        const val = (loc[i0] * (1 - fx) + loc[i0 + 1] * fx) * (1 - fy) + (loc[i0 + lw] * (1 - fx) + loc[i0 + lw + 1] * fx) * fy;
        const q = Y * W2 + X; al[q] = Math.round(val); m[q] = al[q] >= 128 ? 1 : 0;
      }
      let sk = null;
      try { sk = skeleton({ m, a: al }, W2, H2, p.g * sc, pad - px0 * sc, pad - py0 * sc, sc); } catch (_) { sk = null; }
      if (!sk || (!sk.outline.length && !sk.edges.length)) return;
      sks.push(sk); gA += p.g * p.A; kA += p.A;
    });
    if (!sks.length) continue;
    // the colour as one skeleton (its outline, all parts), each part kept as well for the middle line at its own stroke
    const sk = { outline: [], nodes: [], edges: [], perim: 0, g: gA / Math.max(1, kA), parts: sks };
    for (const q of sks) {
      const o = sk.nodes.length;
      sk.outline.push(...q.outline); sk.nodes.push(...q.nodes); sk.perim += q.perim;
      for (const e of q.edges) sk.edges.push(e.dot ? e : { p: e.p, a: e.a < 0 ? e.a : e.a + o, b: e.b < 0 ? e.b : e.b + o, closed: e.closed });
    }
    const col = cn ? [rs / cn, gs / cn, bs / cn] : (() => { let r2 = 0, g2 = 0, b2 = 0, c2 = 0; for (let i = 0; i < n; i++) if (lab[i] === g) { r2 += px[i * 4]; g2 += px[i * 4 + 1]; b2 += px[i * 4 + 2]; c2++; } return [r2 / c2, g2 / c2, b2 / c2]; })();
    groups.push({ col, box: { x0, y0, x1: x1 + 1, y1: y1 + 1 }, sk, area: A, g: g0, thin: thinA / A });
  }
  if (!groups.length) return { err: 'empty' };
  groups.sort((p, q) => (p.box.x0 + p.box.x1) - (q.box.x0 + q.box.x1));
  return { groups, fgA, busy: !useA && share < .7 };
}

/* one letter (or shape) as tube pieces, from its skeleton, for a tube tU wide (design units) */
function pointAt(p, d) {                                      // the point d along a line from its start
  if (p.length < 2) return p[0] || [0, 0];
  for (let k = 1; k < p.length; k++) { const L = dist(p[k], p[k - 1]); if (L >= d) { const t = L > 1e-9 ? d / L : 0; return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t]; } d -= L; }
  return p[p.length - 1];
}
function trimStart(p, d) {
  for (let k = 1; k < p.length; k++) {
    const L = dist(p[k], p[k - 1]);
    if (L > d) { const t = d / L; return [[p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t], ...p.slice(k)]; }
    d -= L;
  }
  return null;
}
const rev = p => p.slice().reverse();
const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
function extendStart(p, e) {
  if (!(e > 0) || p.length < 2) return p;
  const u = unit(pointAt(p, Math.min(plen(p) * .5, e * 3 + 1e-3)), p[0]);
  return [[p[0][0] + u[0] * e, p[0][1] + u[1] * e], ...p];
}
// a free end: the thinned line hooks into the sharp corner of a slanted cut (the foot of an A, the arm of a K);
// the last stretch is laid straight on along the way the stroke runs, then lengthened to where the letter ends
function freeEnd(p, e, gD) {
  const L = plen(p), d0 = Math.min(1.4 * gD, .3 * L), q = d0 > 0 ? trimStart(p, d0) : null;
  if (!q || q.length < 2 || plen(q) < 2 * gD) return extendStart(p, e);
  // (only where the stroke runs straight before it: a curved end, the tail of an e or a c, keeps its curve)
  const u = unit(pointAt(q, gD), q[0]), u2 = unit(pointAt(q, 2 * gD), pointAt(q, gD)), d = d0 + Math.max(0, e);
  if (u[0] * u2[0] + u[1] * u2[1] < .97) return extendStart(p, e);
  return [[q[0][0] + u[0] * d, q[0][1] + u[1] * d], ...q];
}
/* a line smoothed along its length (a gaussian of sigma s, in design units), its ends held where they are */
function resample(p, h, closed) {
  const q = closed ? p.concat([p[0]]) : p, out = [q[0]];
  let carry = 0;
  for (let k = 1; k < q.length; k++) {
    const a = q[k - 1], b = q[k], L = dist(a, b);
    let t = h - carry;
    while (t <= L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += h; }
    carry = L - (t - h);
  }
  if (!closed && dist(out[out.length - 1], q[q.length - 1]) > 1e-6) out.push(q[q.length - 1]);
  if (closed && out.length > 2 && dist(out[out.length - 1], out[0]) < h * .5) out.pop();
  return out;
}
function gsmooth(p, closed, s) {
  const L = plen(p) + (closed ? dist(p[0], p[p.length - 1]) : 0);
  if (p.length < 2 || !(s > 0) || L < s) return p;
  const h = s / 3, q = resample(p, h, closed), n = q.length, K = Math.ceil(2.5 * s / h);
  if (n < 3) return p;
  const wt = []; let ws = 0; for (let j = -K; j <= K; j++) { const v = Math.exp(-(j * h) * (j * h) / (2 * s * s)); wt.push(v); ws += v; }
  // past an open end the line is mirrored through its end point, so the end stays put and a straight line stays straight
  const at = j => {
    if (closed) return q[((j % n) + n) % n];
    if (j < 0) { const r = q[Math.min(-j, n - 1)]; return [2 * q[0][0] - r[0], 2 * q[0][1] - r[1]]; }
    if (j >= n) { const r = q[Math.max(2 * (n - 1) - j, 0)]; return [2 * q[n - 1][0] - r[0], 2 * q[n - 1][1] - r[1]]; }
    return q[j];
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0;
    for (let j = -K; j <= K; j++) { const a = at(i + j), w = wt[j + K]; x += a[0] * w; y += a[1] * w; }
    out.push([x / ws, y / ws]);
  }
  if (!closed) { out[0] = q[0]; out[n - 1] = q[n - 1]; }
  return out;
}
function pieces(sk, dx, dy, tU, gD, rB) {
  const N = sk.nodes.map(n => ({ x: n.x + dx, y: n.y + dy, ends: [] }));
  const E = sk.edges.map(e => ({ p: e.p.map(q => [q[0] + dx, q[1] + dy]), a: e.a, b: e.b, closed: e.closed, dot: e.dot ? e : null, own: e.own, cut: [0, 0], ext: [false, false], link: [null, null] }));
  E.forEach((e, k) => { if (e.closed) return; N[e.a].ends.push([k, 0]); N[e.b].ends.push([k, 1]); });
  const lnk = (A, B) => { E[A[0]].link[A[1]] = B; E[B[0]].link[B[1]] = A; };
  const Rj = 1.5 * gD, ext = Math.max(0, .5 * gD - .5 * tU);
  for (const n of N) {
    const ends = n.ends, at = [n.x, n.y];
    if (ends.length === 1) { E[ends[0][0]].ext[ends[0][1]] = true; continue; }
    if (ends.length === 2) { lnk(ends[0], ends[1]); continue; }
    if (ends.length < 3) continue;
    // near a junction the thinned line is pulled toward the other strokes: that part of every stroke is dropped
    const ops = ends.map(([k, s]) => {
      // (cut at that distance along the line, not at the next point: a straight stroke has few points left)
      const p = s === 0 ? E[k].p : rev(E[k].p), Rk = Math.min(Rj, .45 * plen(p));
      const q = p.length > 1 ? trimStart(p, Rk) || [p[p.length - 1]] : [p[0] || at];
      return { k, s, Rk, q, p, head: [], cut: 0, d: unit(at, pointAt(q, .3 * gD)) };   // the way it leaves, just past the junction
    });
    const free = ops.map((_, i) => i); let axis = null, S0 = at;
    while (free.length >= 2) {
      let bi = -1, bj = -1, bd = 2;
      for (const a of free) for (const c of free) if (a < c) { const d = ops[a].d[0] * ops[c].d[0] + ops[a].d[1] * ops[c].d[1]; if (d < bd) { bd = d; bi = a; bj = c; } }
      if (axis && bd > -.5) break;                                      // a second pair only if it crosses straight over
      // the straightest pair runs through as one tube: across the junction on a smooth curve that keeps the
      // direction each side comes in with (a straight stem stays straight, a round bowl stays round)
      const A = ops[bi], B = ops[bj], a0 = A.q[0], b0 = B.q[0], m = dist(a0, b0);
      const tA = unit(pointAt(A.q, Math.min(gD, plen(A.q) * .5)), a0), tB = unit(b0, pointAt(B.q, Math.min(gD, plen(B.q) * .5)));
      const H = t => { const t2 = t * t, t3 = t2 * t, h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2;
        return [h1 * a0[0] + h2 * m * tA[0] + h3 * b0[0] + h4 * m * tB[0], h1 * a0[1] + h2 * m * tA[1] + h3 * b0[1] + h4 * m * tB[1]]; };
      const mid = H(.5);
      if (bd > -.9) { A.head = B.head = [at]; }                          // a turn (the waist of a B): through the junction itself, so the bend stays where the letter has it
      else { A.head = [mid, H(1 / 3), H(1 / 6)]; B.head = [mid, H(2 / 3), H(5 / 6)]; }
      lnk(ends[bi], ends[bj]);
      if (!axis) { axis = unit(B.q[0], A.q[0]); S0 = mid; }
      free.splice(free.indexOf(bi), 1); free.splice(free.indexOf(bj), 1);
    }
    // every other stroke runs straight on along its own line and stops short of the one running through:
    // its round end sits half a tube clear of that tube's side
    for (const i of free) {
      // (the thinned line bends toward the junction for about a stroke and a half: its direction is read beyond that)
      const o = ops[i], Lp = plen(o.p), R2 = Math.min(1.5 * gD, .45 * Lp), far = Math.min(3 * R2, Math.max(R2 + .1 * Lp, Lp - R2));
      const q = trimStart(o.p, R2) || [o.p[o.p.length - 1]], tin = unit(pointAt(o.p, Math.min(far, R2 + gD)), q[0]);
      o.R2 = R2;
      const dp = Math.abs(axis[0] * (q[0][1] - S0[1]) - axis[1] * (q[0][0] - S0[0])), sn = Math.max(Math.abs(axis[0] * tin[1] - axis[1] * tin[0]), .35);
      // (never past the junction: a stroke that meets the through tube at a slant stops where it would reach it)
      const dl = Math.min((dp - 1.5 * tU) / sn, Math.max(0, dist(q[0], at) - .5 * tU));
      if (dl > 0) o.head = [[q[0][0] + tin[0] * dl, q[0][1] + tin[1] * dl]]; else o.cut = Math.min(-dl, 2 * tU, .4 * Math.max(0, Lp - R2));   // (never so far that the stroke is lost)
    }
    for (const o of ops) {
      let p = o.s === 0 ? E[o.k].p : rev(E[o.k].p);
      p = trimStart(p, o.R2 || o.Rk) || [p[p.length - 1]];
      p = o.head.concat(p);
      if (o.cut) p = trimStart(p, o.cut) || [p[p.length - 1]];
      E[o.k].p = o.s === 0 ? p : rev(p);
    }
  }
  const used = new Uint8Array(E.length), out = [];
  const sig = clamp(.5 * rB, .3 * gD, .6 * gD);
  const add = (p, closed) => {
    p = rdp(gsmooth(p, closed, sig), .025 * gD);
    const q = []; for (const a of p) if (!q.length || dist(a, q[q.length - 1]) > 1e-4) q.push(a);
    if (closed && q.length > 2 && dist(q[0], q[q.length - 1]) < 1e-4) q.pop();
    if (q.length >= 2) out.push({ p: q, closed: closed && q.length > 2, len: plen(q) + (closed ? dist(q[0], q[q.length - 1]) : 0) });
  };
  for (let k0 = 0; k0 < E.length; k0++) {
    if (used[k0]) continue;
    if (E[k0].dot) { used[k0] = 1; out.push(dotPiece(E[k0].dot, dx, dy, tU)); continue; }
    if (E[k0].closed) { used[k0] = 1; add(E[k0].p, true); continue; }
    let k = k0, dir = 0, cyc = false;
    for (let g = 0; g <= E.length; g++) {                             // back to where this chain starts
      const l = E[k].link[dir === 0 ? 0 : 1]; if (!l) break;
      const d2 = l[1] === 1 ? 0 : 1;
      if (l[0] === k0 && d2 === 0) { cyc = true; break; }
      k = l[0]; dir = d2;
    }
    if (cyc) { k = k0; dir = 0; }
    const s0 = dir === 0 ? 0 : 1, sCut = E[k].cut[s0], sExt = E[k].ext[s0];
    let pts = [], eCut = 0, eExt = false;
    for (let g = 0; g <= E.length; g++) {
      used[k] = 1;
      const q = dir === 0 ? E[k].p : rev(E[k].p);
      pts = pts.length ? pts.concat(q.slice(1)) : q.slice();
      const oe = dir === 0 ? 1 : 0, l = E[k].link[oe];
      if (!l) { eCut = E[k].cut[oe]; eExt = E[k].ext[oe]; break; }
      if (used[l[0]]) break;
      k = l[0]; dir = l[1] === 0 ? 0 : 1;
    }
    if (cyc) { add(pts, true); continue; }
    let p = pts;
    // (a line drawn here, not thinned from the letter, has no slanted cut to follow at its ends)
    const fe = E[k0].own ? (q, e) => extendStart(q, e) : (q, e) => freeEnd(q, e, gD);
    if (sCut) p = trimStart(p, sCut); else if (sExt) p = fe(p, ext);
    if (p) { if (eCut) { const r = trimStart(rev(p), eCut); p = r && rev(r); } else if (eExt) p = rev(fe(rev(p), ext)); }
    if (p && plen(p) > .25 * tU) add(p, false);
  }
  return out;
}
/* a dot (the dot of an i, the two of an umlaut): a small ring as big as the dot where the tube leaves a hole in
   it, else a short piece along the dot's own length (a round dot: just the tube's round end, as big as the dot) */
function dotPiece(d, dx, dy, tU) {
  const c = [d.c[0] + dx, d.c[1] + dy], rr = d.R - .5 * tU;
  if (d.el < 1.6 && rr >= .45 * tU) {
    // (a large ring gets more points: no flat facets on a big round)
    const N = Math.min(120, Math.max(20, Math.ceil(2 * Math.PI * rr / (.6 * tU)))), p = [];
    for (let k = 0; k < N; k++) { const a = k / N * 2 * Math.PI; p.push([c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a)]); }
    return { p, closed: true, len: 2 * Math.PI * rr, dot: true };
  }
  const L = Math.max(.25 * tU, Math.min(2 * d.R * Math.sqrt(Math.max(d.el, 1)) - tU, 4 * d.R)), u = [Math.cos(d.ang) * L / 2, Math.sin(d.ang) * L / 2];
  return { p: [[c[0] - u[0], c[1] - u[1]], [c[0] + u[0], c[1] + u[1]]], closed: false, len: L, dot: true };
}
/* a line through points as a smooth tube path: each corner is rounded with radius r where the
   straight parts allow it (a quadratic arc from t before the corner to t after) */
function addLine(path, p, closed, r) {
  const n = p.length; if (n < 2) return;
  if (n === 2) { path.moveTo(p[0][0], p[0][1]); path.lineTo(p[1][0], p[1][1]); return; }
  const cn = i => {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], l1 = dist(a, b), l2 = dist(b, c);
    if (l1 < 1e-9 || l2 < 1e-9) return [b, b];
    const u = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], v = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const phi = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1));
    const t = Math.min(r * Math.tan(Math.min(phi, 3.1) / 2), l1 * (closed || i > 1 ? .5 : 1), l2 * (closed || i < n - 2 ? .5 : 1));
    return [[b[0] - u[0] * t, b[1] - u[1] * t], [b[0] + v[0] * t, b[1] + v[1] * t]];
  };
  if (closed) {
    const c0 = cn(0); path.moveTo(c0[1][0], c0[1][1]);
    for (let i = 1; i < n; i++) { const c = cn(i); path.lineTo(c[0][0], c[0][1]); path.quadraticCurveTo(p[i][0], p[i][1], c[1][0], c[1][1]); }
    path.lineTo(c0[0][0], c0[0][1]); path.quadraticCurveTo(p[0][0], p[0][1], c0[1][0], c0[1][1]); path.closePath();
    return;
  }
  path.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < n - 1; i++) { const c = cn(i); path.lineTo(c[0][0], c[0][1]); path.quadraticCurveTo(p[i][0], p[i][1], c[1][0], c[1][1]); }
  path.lineTo(p[n - 1][0], p[n - 1][1]);
}
function pathOf(pcs, r, conns) {
  const path = new Path2D();
  for (const pc of pcs) addLine(path, pc.p, pc.closed, r);
  if (conns) for (const c of conns) { path.moveTo(c[0][0], c[0][1]); path.bezierCurveTo(c[1][0], c[1][1], c[2][0], c[2][1], c[3][0], c[3][1]); }
  return path;
}
// the pieces the short-piece check looks at: its length and, for a closed ring, its size (design units)
const extP = p => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return Math.max(x1 - x0, y1 - y0); };
const chkOf = (pc, label) => ({ len: fin(pc.len) ? pc.len : plen(pc.closed ? pc.p.concat([pc.p[0]]) : pc.p), ring: pc.closed ? extP(pc.p) : null, pc, label });
// a piece's name in the short-piece note: kept as its English key and translated when the note is written,
// so it follows a language switch
const lab = (k, ch) => ({ k, ch, toString() { return tr(this.k) + (this.ch != null ? ' ' + this.ch : ''); } });
const bezLen = c => { let s = 0, q = c[0]; for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; const p = [0, 1].map(j => u * u * u * c[0][j] + 3 * u * u * t * c[1][j] + 3 * u * t * t * c[2][j] + t * t * t * c[3][j]); s += dist(p, q); q = p; } return s; };

/* the whole line as one strip: every piece in turn from left to right, each entered from its nearer end, the
   gaps bridged by the same tube (painted over, as a sign maker does, unless the connections are shown lit) */
function oneStrip(letters, tU, r, gD) {
  const seq = [], conns = [], dots = [];
  if (!letters.length) return { seq, conns, dots };
  // every lit line of the row, to keep the connections off them (a tube laid over a tube cannot lie flat)
  const segs = [];
  for (const lt of letters) for (const pc of lt.pcs) { const q = pc.closed ? pc.p.concat([pc.p[0]]) : pc.p; for (let k = 1; k < q.length; k++) segs.push([q[k - 1], q[k]]); }
  const segD = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2, 0, 1) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
  const bez = (c, t) => { const u = 1 - t; return [0, 1].map(j => u * u * u * c[0][j] + 3 * u * u * t * c[1][j] + 3 * u * t * t * c[2][j] + t * t * t * c[3][j]); };
  // how much of a connection runs on or along a lit line (its own two ends aside)
  const clash = c => {
    let bad = 0;
    for (let k = 1; k < 24; k++) {
      const q = bez(c, k / 24); if (dist(q, c[0]) < 1.6 * tU || dist(q, c[3]) < 1.6 * tU) continue;
      let m = Infinity; for (const [a, b] of segs) { const d = segD(q, a, b); if (d < m) m = d; }
      if (m < 1.6 * tU) bad += 1.6 * tU - m;
    }
    return bad;
  };
  const yTop = Math.min(...letters.map(l => l.box.y0)), yBot = Math.max(...letters.map(l => l.box.y1));
  let cur = null;
  const tail = (p, back) => { const L = plen(p), d = Math.min(L * .5, Math.max(.6 * gD, tU)); return back ? unit(pointAt(rev(p), d), p[p.length - 1]) : unit(p[0], pointAt(p, d)); };   // the way the tube runs
  letters.forEach((lt, li) => {
    const nx = letters[li + 1], target = nx ? [nx.box.x0, nx.y] : null, base = lt.y;
    if (!cur) cur = [lt.box.x0 - gD, base];
    // the order and direction of this letter's pieces with the least jumping: every order is tried for a few
    // pieces (a letter rarely has more), the last one should leave low and toward the next letter
    // (the dot of an i or an umlaut stays a little piece of its own: the strip does not climb up to it)
    for (const pc of lt.pcs) if (pc.dot) dots.push(pc);
    const pcs = lt.pcs.filter(pc => !pc.dot), n = pcs.length, endCost = ex => (target ? .5 * dist(ex, target) : 0) + .25 * Math.max(0, base - ex[1]);
    // a jump: its length, more for one that has to climb into the letter or cross a lit line on the way
    const jump = (f, t) => {
      if (f === cur && !seq.length) return dist(f, t);
      const c = [f, [f[0] + (t[0] - f[0]) / 3, f[1] + (t[1] - f[1]) / 3], [f[0] + 2 * (t[0] - f[0]) / 3, f[1] + 2 * (t[1] - f[1]) / 3], t];
      return dist(f, t) + .5 * (Math.max(0, base - gD - f[1]) + Math.max(0, base - gD - t[1])) + 6 * clash(c);
    };
    const ring = (pc, from, last) => { let bj = 0, bc = Infinity; pc.p.forEach((q, j) => { const c = dist(from, q) + (last ? endCost(q) : 0); if (c < bc) { bc = c; bj = j; } }); return bj; };
    let order = null;
    if (n <= 5) {
      let bestC = Infinity;
      const rec = (used, from, cost, sq) => {
        if (cost >= bestC) return;
        if (sq.length === n) { const c = cost + endCost(from); if (c < bestC) { bestC = c; order = sq.slice(); } return; }
        for (let k = 0; k < n; k++) {
          if (used & (1 << k)) continue;
          const pc = pcs[k];
          if (pc.closed) { const j = ring(pc, from, sq.length === n - 1); sq.push({ k, j }); rec(used | (1 << k), pc.p[j], cost + jump(from, pc.p[j]), sq); sq.pop(); }
          else for (const flip of [false, true]) {
            const en = flip ? pc.p[pc.p.length - 1] : pc.p[0], ex = flip ? pc.p[0] : pc.p[pc.p.length - 1];
            sq.push({ k, flip }); rec(used | (1 << k), ex, cost + jump(from, en), sq); sq.pop();
          }
        }
      };
      rec(0, cur, 0, []);
    } else {                                                           // many pieces: the nearest next, each time
      order = []; const left = pcs.map((_, k) => k); let from = cur;
      while (left.length) {
        let best = null;
        for (const k of left) {
          const pc = pcs[k];
          if (pc.closed) { const j = ring(pc, from, left.length === 1); const c = jump(from, pc.p[j]); if (!best || c < best.c) best = { c, k, j }; }
          else { const a = pc.p[0], b = pc.p[pc.p.length - 1], ca = jump(from, a), cb = jump(from, b); if (!best || Math.min(ca, cb) < best.c) best = { c: Math.min(ca, cb), k, flip: cb < ca }; }
        }
        left.splice(left.indexOf(best.k), 1); order.push(best);
        const pc = pcs[best.k]; from = pc.closed ? pc.p[best.j] : best.flip ? pc.p[0] : pc.p[pc.p.length - 1];
      }
    }
    for (const best of order || []) {
      const pc = pcs[best.k];
      let p;
      if (pc.closed) {
        // a ring is opened where it is entered: in, once round, and out just before the start
        p = pc.p.slice(best.j).concat(pc.p.slice(0, best.j + 1));
        const t = unit(p[0], p[1]), toIt = unit(cur, p[0]);
        if (t[0] * toIt[0] + t[1] * toIt[1] < 0) p = rev(p);
        const tr0 = trimStart(rev(p), .9 * tU); if (tr0) p = rev(tr0);
      } else p = best.flip ? rev(pc.p) : pc.p.slice();
      if (seq.length) {
        const prev = seq[seq.length - 1], a = prev[prev.length - 1], b = p[0], d = dist(a, b);
        if (d > .2 * tU) {
          // the plain curve, or one led round below the letters (or over them) when that keeps it off the lit lines
          const u = tail(prev, true), v = tail(p, false), h = clamp(.4 * d, .3 * gD, Math.max(.3 * gD, 3 * r));
          const cands = [[a, [a[0] + u[0] * h, a[1] + u[1] * h], [b[0] - v[0] * h, b[1] - v[1] * h], b]];
          for (const y of [base + .5 * gD, base + 1.2 * gD, yBot + .5 * gD, yTop - .6 * gD]) {
            const ya = y + (y > a[1] ? 1 : -1) * .3 * gD;
            cands.push([a, [a[0] + .15 * (b[0] - a[0]), ya], [b[0] - .15 * (b[0] - a[0]), ya], b]);
          }
          let best = null;
          for (const c of cands) { const sc = bezLen(c) + 12 * clash(c); if (!best || sc < best.sc) best = { c, sc }; }
          best.c.bad = clash(best.c) > .5 * tU;              // still on a lit line: kept painted over, even when lit
          conns.push(best.c);
        }
      }
      seq.push(p); cur = p[p.length - 1];
    }
  });
  return { seq, conns, dots };
}

let GEO = null, geoKey = '', TUBE = null, tubeKey = '';
const stripOn = () => S.mode === 'text' && S.style === 'solid' && !!S.strip && !logoOn() && !scriptOn();
// the logo as one strip: one part, at its own proportions, its length from the line itself
let LOGO = null;
function logoBase() {
  if (LOGO) return LOGO;
  const T = loopCusps(LOGO_D), cs = T.segs.map(s => [s.p0, s.c1, s.c2, s.p3]);
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  let lenU = 0;
  for (const c of cs) {
    lenU += bezLen(c);
    for (let k = 0; k <= 24; k++) {
      const t = k / 24, u = 1 - t;
      const x = u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0];
      const y = u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1];
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
    }
  }
  return (LOGO = { d: T.d, path: new Path2D(T.d), box: b, lenU });
}
let logoG = null;
function logoGeom() {
  const L = logoBase(), u = Math.max(L.box.x1 - L.box.x0, 1e-3) / S.width;
  if (!logoG) logoG = { kind: 'text', logo: true, items: [{ ch: LOGO_WORD, x: L.box.x0, y: L.box.y1, box: L.box, path: L.path, all: L.path, line: true }],
    box: L.box, font: '400 100px "Tilt Neon", sans-serif', style: 'solid', g: 7.4 };
  logoG.len = L.lenU / u / 100;
  return logoG;
}
/* ---------- the NAZALUX handwriting as a font (window.NZSCRIPT, studio/nzscript.js) ----------
   A faithful port of the font's reference renderer (see the font's meta.note): letters joined exit -> entry
   (merged when close, else one smooth cubic), the glyph forms (dMid, variants, high entries, dInit at a word's
   start, tube-ending variants), pair kerning, the bender's loops at sharp reversals, the dark lead-in at a word's
   start and the dark electrode at every tube's end. Font units: y down, baseline 0. */
const NZS = (() => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1], hyp = v => Math.hypot(v[0], v[1]);
  const unit = v => { const l = hyp(v) || 1; return [v[0] / l, v[1] / l]; };
  const bez = (s, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * s.p0[k] + 3 * u * u * t * s.c1[k] + 3 * u * t * t * s.c2[k] + t * t * t * s.p3[k]); };
  const tanStart = s => unit(hyp(sub(s.c1, s.p0)) > .01 ? sub(s.c1, s.p0) : hyp(sub(s.c2, s.p0)) > .01 ? sub(s.c2, s.p0) : sub(s.p3, s.p0));
  const tanEnd = s => unit(hyp(sub(s.p3, s.c2)) > .01 ? sub(s.p3, s.c2) : hyp(sub(s.p3, s.c1)) > .01 ? sub(s.p3, s.c1) : sub(s.p3, s.p0));
  const FONT = () => window.NZSCRIPT;
  // SVG path (M C L Q Z H V, absolute or relative) -> [{ start, segs: [{ p0, c1, c2, p3 }] }]
  function parse(d) {
    const tk = d.match(/[MCLQZHVmclqzhv]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
    const out = []; let i = 0, cmd = '', cur = [0, 0], sp = null;
    const num = () => +tk[i++];
    while (i < tk.length) {
      if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      const pt = () => { const p = [num(), num()]; return rel ? add(p, cur) : p; };
      if (C === 'M') { const p = pt(); sp = { start: p, segs: [] }; out.push(sp); cur = p; cmd = rel ? 'l' : 'L'; continue; }
      if (C === 'Z') { if (sp && hyp(sub(cur, sp.start)) > .01) { const a = cur, b = sp.start; sp.segs.push({ p0: a, c1: add(a, mul(sub(b, a), 1 / 3)), c2: add(a, mul(sub(b, a), 2 / 3)), p3: b }); cur = b; } continue; }
      if (!sp) { i++; continue; }
      if (C === 'C') { const c1 = pt(), c2 = pt(), p3 = pt(); sp.segs.push({ p0: cur, c1, c2, p3 }); cur = p3; continue; }
      if (C === 'Q') { const q = pt(), p3 = pt(); sp.segs.push({ p0: cur, c1: add(cur, mul(sub(q, cur), 2 / 3)), c2: add(p3, mul(sub(q, p3), 2 / 3)), p3 }); cur = p3; continue; }
      if (C === 'L' || C === 'H' || C === 'V') {
        let p; if (C === 'L') p = pt(); else if (C === 'H') { const v = num(); p = [rel ? cur[0] + v : v, cur[1]]; } else { const v = num(); p = [cur[0], rel ? cur[1] + v : v]; }
        sp.segs.push({ p0: cur, c1: add(cur, mul(sub(p, cur), 1 / 3)), c2: add(cur, mul(sub(p, cur), 2 / 3)), p3: p }); cur = p; continue;
      }
      i++;
    }
    return out.filter(s => s.segs.length);
  }
  // the bender's loops (as the font's renderer: tips by tipLoop, feet by footLoop, a junction by its own loopK)
  function loops(segs, h = 26, w = 24) {
    const MM = FONT().meta || {}, fk = MM.footLoop || 1, tk = MM.tipLoop || 1, fA = MM.footAxis ?? .8, out = [];
    segs.forEach((s, i) => {
      out.push(s);
      const n = segs[i + 1]; if (!n) return;
      const din = tanEnd(s), dout = tanStart(n);
      const turn = Math.acos(Math.max(-1, Math.min(1, dot(din, dout)))) * 180 / Math.PI;
      if (turn < 100) return;
      const P = s.p3, ax = unit(sub(din, dout));
      const k = n.loopK ?? (ax[1] > fA ? fk : ax[1] < -.6 ? tk : 1), hh = h * k, ww = w * k;
      let nv = [-ax[1], ax[0]];
      if (dot(nv, sub(n.p3, P)) < 0) nv = mul(nv, -1);
      const A = add(add(P, mul(ax, hh)), mul(nv, ww * .5));
      out.push({ p0: P, c1: add(P, mul(din, hh * .6)), c2: sub(A, mul(nv, ww * .55)), p3: A, loop: true });
      out.push({ p0: A, c1: add(A, mul(nv, ww * .55)), c2: sub(P, mul(dout, hh * .6)), p3: P, loop: true });
    });
    return out;
  }
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  function splitSeg(s, t) {
    const a = lerp(s.p0, s.c1, t), b = lerp(s.c1, s.c2, t), c = lerp(s.c2, s.p3, t), e = lerp(a, b, t), f = lerp(b, c, t), m = lerp(e, f, t);
    return [{ p0: s.p0, c1: a, c2: e, p3: m }, { p0: m, c1: f, c2: c, p3: s.p3 }];
  }
  function segLen(s, t1 = 1) { let L = 0, p = s.p0; for (let i = 1; i <= 24; i++) { const q = bez(s, t1 * i / 24); L += hyp(sub(q, p)); p = q; } return L; }
  function tAtLen(s, len, fromEnd) {
    let lo = 0, hi = 1;
    for (let j = 0; j < 30; j++) { const m = (lo + hi) / 2; const L = fromEnd ? segLen(s) - segLen(s, m) : segLen(s, m); if ((L < len) !== !!fromEnd) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function trimHead(segs, len) {
    const dark = []; segs = segs.slice();
    while (segs.length > 1 && segLen(segs[0]) <= len) { len -= segLen(segs[0]); dark.push(segs.shift()); }
    const [a, b] = splitSeg(segs[0], tAtLen(segs[0], len, false)); dark.push(a); segs[0] = b; return [dark, segs];
  }
  function trimTail(segs, len) {
    const dark = [];
    while (segs.length > 1 && segLen(segs[segs.length - 1]) <= len) { len -= segLen(segs[segs.length - 1]); dark.unshift(segs.pop()); }
    const s = segs[segs.length - 1], [a, b] = splitSeg(s, tAtLen(s, len, true)); segs[segs.length - 1] = a; dark.unshift(b); return dark;
  }
  const cache = {};
  const glyphPaths = (ch, g) => { const key = ch + (g.__mid ? '#mid' : '') + (g.__var ? '#' + g.__var : ''); return cache[key] || (cache[key] = parse(g.d || '')); };
  const isLetter = ch => /\p{L}/u.test(ch);
  const extent = segs => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const s of segs) for (let t = 0; t <= 1; t += .125) { const p = bez(s, t); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return { x0, y0, x1, y1 }; };
  const closedRun = segs => segs.length > 1 && hyp(sub(segs[0].p0, segs[segs.length - 1].p3)) < 1;
  /* one line of text, from pen x0 at height oy. W = { n } counts the words over all lines.
     -> chains (main strips) / extras (bars, accents, dot rings; an umlaut pair is one tube with a dark bridge) /
        cable (dark lead-ins and tube ends) / bars (nodots: where an umlaut's two rings were) */
  function line(text, oy, x0, W, opt) {
    const FT = FONT(), M = FT.meta, G = FT.glyphs, track = M.tracking || 0, snap = 14;
    const wordStart = M.wordStart !== false, trimS = M.trimStart ?? 0, trimE = M.trimEnd ?? 0, joinMin = M.joinMin ?? .15;
    const chains = [], extras = [], cable = [], bars = [], words = [], missing = new Set(), ends = [];
    const T = (p, ox, o2) => [p[0] + ox, p[1] + o2];
    const TS = (s, ox, o2) => ({ p0: T(s.p0, ox, o2), c1: T(s.c1, ox, o2), c2: T(s.c2, ox, o2), p3: T(s.p3, ox, o2) });
    let pen = x0, cur = null, prevEnd = null, lastG = null, wi = -1, fresh = true;
    const closeChain = () => { if (cur && lastG) ends.push({ chain: cur, trim: lastG.endTrim ?? trimE }); };
    const brk = () => { closeChain(); cur = null; prevEnd = null; lastG = null; };
    const chars = [...text];
    for (let ci = 0; ci < chars.length; ci++) {
      const ch = chars[ci];
      if (/\s/.test(ch)) { brk(); pen += (G[' '] ? G[' '].adv : (M.space || 60)) + track; fresh = true; continue; }
      if (fresh) { wi = W.n++; words.push({ w: wi, text: '' }); fresh = false; }
      words[words.length - 1].text += ch;
      let g = G[ch];
      const nc = chars[ci + 1], nx = nc != null ? G[nc] : null;
      if (g && g.dMid && nx && nx.entry) g = { ...g, d: g.dMid, exit: g.exitMid || g.exit, adv: g.advMid || g.adv, entryHigh: g.entryHighMid || g.entryHigh, __mid: true };
      if (g && g.variants && nx) { const v = g.variants.find(v => v.next.includes(nc)); if (v && (nx.entry || v.exit === null)) g = { ...g, ...v, __var: v.key || v.next }; }
      if (g && cur && prevEnd && M.kern && M.kern[chars[ci - 1] + ch]) pen += M.kern[chars[ci - 1] + ch];
      const P = g && glyphPaths(ch, g);
      // a letter the font does not have: left out (the tube breaks there; a small gap only inside a word)
      if (!g || !P) { brk(); missing.add(ch); if (nc != null && !/\s/.test(nc) && ci > 0 && !/\s/.test(chars[ci - 1])) pen += 30 + track; continue; }
      let hiTin = null, hiK = -1, hiMain = null, lead = null;
      const joined = g.entry && cur && prevEnd;
      const high = joined && (prevEnd.p[1] - oy) < -45 && (g.entryHigh || g.dHigh);
      const findK = pt => P[0] ? P[0].segs.findIndex(s => hyp(sub(s.p3, pt)) < .6) : -1;
      if (high) {
        let loc;
        if (g.dHigh) loc = parse(g.dHigh)[0].segs;
        else { const m0 = P[0].segs; hiK = findK(g.entryHigh); if (hiK >= 0 && hiK < m0.length - 1) loc = m0.slice(hiK + 1); }
        if (loc) {
          hiMain = loc;
          let bl = 1e9; for (const s of loc) for (let t = 0; t <= 1; t += .1) bl = Math.min(bl, bez(s, t)[0]);
          const p0 = loc[0].p0, dy = Math.abs(p0[1] - (prevEnd.p[1] - oy)), gap = (g.hxGap ?? 18) + .5 * dy;
          pen = prevEnd.p[0] + gap + (p0[0] - bl) - p0[0];
        }
      } else if (!joined && wordStart && g.entry && P[0]) {
        const m0 = P[0].segs, pt = g.entryInit || g.entryHigh;
        if (g.dInit) hiMain = parse(g.dInit)[0].segs;
        else if (pt && findK(pt) >= 0 && findK(pt) < m0.length - 1) { const k = findK(pt); hiMain = m0.slice(k + 1); lead = m0.slice(0, k + 1); }
        else if (g.dHigh) hiMain = parse(g.dHigh)[0].segs;
        else if (trimS) { const [d, l] = trimHead(m0, trimS); lead = d; hiMain = l; }
      }
      const subs = P.map(sp => sp.segs.map(s => TS(s, pen, oy)));
      let main = subs[0];
      const rest = subs.slice(1);
      if (!main || !main.length) { brk(); pen += g.adv + track; continue; }
      main = main.map(s => ({ ...s }));
      if (hiMain) {
        main = hiMain.map(s => TS(s, pen, oy));
        if (high && !g.dHigh && g.entryHighTan !== 'out') hiTin = tanEnd(TS(P[0].segs[hiK], pen, oy));
      }
      if (lead) cable.push(Object.assign(lead.map(s => TS(s, pen, oy)), { w: wi }));
      if (g.loopAt) for (const [lx, ly, lk] of g.loopAt) { const q = T([lx, ly], pen, oy); for (const s of main) if (hyp(sub(s.p0, q)) < .6) s.loopK = lk; }
      if (joined) {
        const gap = sub(main[0].p0, prevEnd.p);
        if (hyp(gap) <= snap) { main[0].p0 = prevEnd.p; main[0].c1 = sub(main[0].c1, gap); }
        else {
          const P0 = prevEnd.p, P3 = main[0].p0, dir = unit(sub(P3, P0)), dd = hyp(sub(P3, P0));
          const t0 = prevEnd.t; let t1 = hiTin || tanStart(main[0]);
          if (high && g.entryHighIn) t1 = unit(g.entryHighIn);
          if (hiTin && dot(t1, dir) < .5) t1 = unit(add(t1, dir));
          const k0 = dd * Math.max(joinMin, .15 + .3 * Math.max(0, dot(t0, dir))), k1 = dd * Math.max(joinMin, (high && g.entryHighK) || 0, .15 + .3 * Math.max(0, dot(t1, dir)));
          cur.push({ p0: P0, c1: add(P0, mul(t0, k0)), c2: sub(P3, mul(t1, k1)), p3: P3, join: true });
        }
        if (high && g.hiLoop != null) main[0].loopK = g.hiLoop;
        cur.push(...main); cur.ch += ch;
      } else { closeChain(); cur = Object.assign([...main], { w: wi, ch }); chains.push(cur); }
      lastG = g;
      if (g.exit) { const last = main[main.length - 1]; prevEnd = { p: last.p3, t: tanEnd(last) }; }
      else brk();
      rest.forEach((r, ri) => {
        const dk = g.darkSegs && g.darkSegs[ri + 1], letter = isLetter(ch);
        if (opt.nodots && letter) {
          // without dots: an umlaut's two rings become one short bar (built once the sign's size is known),
          // the ring dot of an i or a j goes
          const e = extent(r);
          if (dk && dk.length) { bars.push({ w: wi, ch, cx: (e.x0 + e.x1) / 2, cy: (e.y0 + e.y1) / 2, span: Math.max(10, (e.x1 - e.x0) - (e.y1 - e.y0)), adv: g.adv }); return; }
          if (closedRun(r) && Math.max(e.x1 - e.x0, e.y1 - e.y0) < 30) return;
        }
        const x = { w: wi, ch, kind: dk && dk.length ? 'pair' : closedRun(r) ? 'ring' : 'stroke', lit: [], glass: [] };
        if (!dk) x.lit.push(r);
        else { let run = []; r.forEach((s, si) => { if (dk.includes(si)) { if (run.length) x.lit.push(run); run = []; x.glass.push(s); } else run.push(s); }); if (run.length) x.lit.push(run); }
        extras.push(x);
      });
      pen += g.adv + track;
    }
    closeChain();
    for (const e of ends) if (e.trim > 0) cable.push(Object.assign(trimTail(e.chain, e.trim), { w: e.chain.w }));
    return { chains, extras, cable, bars, words, missing };
  }
  return { line, loops, parse, segLen, bez, extent, closedRun };
})();

/* the NAZALUX handwriting for any text: one part per word (its strip and its pieces), every line centred, the
   dark lead-ins and tube ends as thin unlit cable, an umlaut's dark bridge as blacked-out glass */
let SCR = null, scrKey = '';
const scriptOn = () => S.mode === 'text' && S.font === 'nzx' && !logoOn() && !!(window.NZSCRIPT && NZSCRIPT.glyphs);
function scriptGeom() {
  if (!scriptOn()) return null;
  const FT = window.NZSCRIPT, M = FT.meta, Pp = P();
  const text = S.text.normalize ? S.text.normalize('NFC') : S.text;
  const lines = text.split('\n').slice(0, 3), lineH = Math.round(((M.ascender || 174) - (M.descender || -70)) * 1.12);
  const nd = !!S.nodots;
  const key = [text, nd ? 1 : 0, nd ? Pp.id + '|' + S.width : ''].join('|');
  if (SCR && scrKey === key) return SCR;
  const box = segsList => { let b = null; for (const segs of segsList) { const e = NZS.extent(segs); b = b ? union([b, e]) : e; } return b; };
  const L = [], missing = new Set(), W = { n: 0 };
  lines.forEach((ln, li) => {
    // twice: once to measure the line, then from the pen that centres it
    const a = NZS.line(ln, li * lineH, 0, { n: 0 }, { nodots: nd });
    const b = box([...a.chains, ...a.extras.flatMap(x => x.glass.length ? [...x.lit, x.glass] : x.lit)]);
    const r = NZS.line(ln, li * lineH, b ? -(b.x0 + b.x1) / 2 : 0, W, { nodots: nd });
    r.missing.forEach(c => missing.add(c)); L.push(r);
  });
  const all = L.flatMap(r => [...r.chains, ...r.extras.flatMap(x => x.glass.length ? [...x.lit, x.glass] : x.lit)]);
  const B0 = box(all);
  if (!B0) { SCR = { kind: 'text', script: true, items: [], box: null, len: 0, missing: [...missing] }; scrKey = key; return SCR; }
  // the bars that stand for an umlaut's two rings: at least the shortest piece this tube allows at this size (never wider
  // than the letter; a smaller one is flagged by the check like any short piece)
  const words = L.flatMap(r => r.words), byW = new Map(words.map(w => [w.w, { text: w.text, lit: [], glass: [], cable: [], chk: [] }]));
  const lenOf = segs => segs.reduce((s, q) => s + NZS.segLen(q), 0);
  const ext = segs => { const e = NZS.extent(segs); return Math.max(e.x1 - e.x0, e.y1 - e.y0); };
  for (const r of L) {
    for (const c of r.chains) {
      const o = byW.get(c.w), lp = NZS.loops(c); o.lit.push(lp);
      o.chk.push({ len: lenOf(lp), ring: NZS.closedRun(c) ? ext(c) : null, segs: [lp], label: `“${c.ch}”` });
    }
    for (const x of r.extras) {
      const o = byW.get(x.w), runs = x.lit.map(s => NZS.loops(s));
      o.lit.push(...runs); if (x.glass.length) o.glass.push(x.glass);
      const rings = x.lit.filter(NZS.closedRun).map(ext);
      o.chk.push({ len: runs.reduce((s, q) => s + lenOf(q), 0) + lenOf(x.glass), ring: rings.length ? Math.min(...rings) : null, segs: [...runs, x.glass],
        label: x.kind === 'pair' ? lab('the dots on', x.ch) : x.kind === 'ring' ? lab(isLetterCh(x.ch) ? 'the dot on' : 'the ring of', x.ch) : lab(/[^\x00-\x7f]/.test(x.ch) ? 'the accent on' : 'the stroke of', x.ch) });
    }
    for (const c of r.cable) byW.get(c.w).cable.push(c);
  }
  // the bars are sized from the same box and the same minimum the short-piece check uses (box with the bender loops;
  // minimum = the larger of one cut length and twice the tube's width)
  const BL = box([...byW.values()].flatMap(o => [...o.lit, ...o.glass])) || B0;
  const u = Math.max(BL.x1 - BL.x0, 1e-3) / S.width, cutU = Math.max(Pp.cutMm || 0, 2 * Pp.w) / 10 * u;
  for (const r of L) {
    for (const b of r.bars) {
      const Lb = Math.max(b.span, Math.min(cutU * 1.02, .9 * b.adv)), h = Lb / 2;
      const seg = { p0: [b.cx - h, b.cy + .025 * Lb], c1: [b.cx - h / 3, b.cy + .01 * Lb], c2: [b.cx + h / 3, b.cy - .01 * Lb], p3: [b.cx + h, b.cy - .025 * Lb] };
      const o = byW.get(b.w); o.lit.push([seg]);
      o.chk.push({ len: NZS.segLen(seg), ring: null, segs: [[seg]], label: lab('the bar on', b.ch) });
    }
  }
  const toPath = list => { const p = new Path2D(); for (const segs of list) { if (!segs.length) continue; p.moveTo(segs[0].p0[0], segs[0].p0[1]); for (const s of segs) p.bezierCurveTo(s.c1[0], s.c1[1], s.c2[0], s.c2[1], s.p3[0], s.p3[1]); } return p; };
  const items = []; let lenU = 0, cab = [];
  for (const w of words) {
    const o = byW.get(w.w); if (!o.lit.length) continue;
    const bx = box([...o.lit, ...o.glass]);
    for (const ch of o.chk) ch.path = toPath(ch.segs);
    lenU += o.lit.reduce((s, q) => s + lenOf(q), 0) + o.glass.reduce((s, q) => s + lenOf(q), 0);
    if (o.cable.length) cab.push(box(o.cable));
    items.push({ ch: o.text, x: bx.x0, y: bx.y1, box: bx, path: toPath(o.lit), dark: o.glass.length ? toPath(o.glass) : null,
      cable: o.cable.length ? toPath(o.cable) : null, all: toPath([...o.lit, ...o.glass]), line: true, chk: o.chk });
  }
  const G = union(items.map(i => i.box));
  SCR = { kind: 'text', script: true, items, box: G, pbox: union([G, ...cab]), font: '400 100px "Tilt Neon", sans-serif', style: 'solid', g: 7,
    hasDark: items.some(i => i.dark), hasCable: items.some(i => i.cable), lenU, missing: [...missing] };
  scrKey = key;
  return SCR;
}
const isLetterCh = ch => /\p{L}/u.test(ch);
// design units per cm of the real sign, the tube's width and its tightest bend radius in design units
function tubeParams(G) {
  const Pp = P(), u = Math.max(G.box.x1 - G.box.x0, 1e-3) / S.width;
  return { u, tU: Pp.w / 10 * u, rB: Pp.bendMm / 20 * u };
}
function geom() {
  if (S.mode === 'svg') {
    const sv = S.svg; if (!sv) return null;
    const tp = tubeParams(sv);
    const key = [S.mid ? 1 : 0, tp.tU.toPrecision(4), tp.rB.toPrecision(4)].join('|');
    if (sv.tk !== key) {
      let len = 0;
      for (const it of sv.items) {
        if (it.ras) { it.nm = tr('part') + ' ' + (sv.items.indexOf(it) + 1); rasPath(it, tp); len += it.len; continue; }
        it.path = it.src; it.len = it.len0 || 0;
        it.chk = [{ len: it.len, ring: it.closed ? Math.max(it.box.x1 - it.box.x0, it.box.y1 - it.box.y0) : null, path: it.src, label: lab('part', sv.items.indexOf(it) + 1) }];
        if (S.mid && it.fill) {
          if (it.sk === undefined) { try { it.sk = svgSk(it); } catch (_) { it.sk = null; } }
          const rS = it.sk ? clamp(tp.rB, .25 * it.sk.g, it.sk.g) : 0;          // the tube's own bend, as for letters (at most about a stroke)
          const pcs = it.sk ? pieces(it.sk, 0, 0, tp.tU, it.sk.g, rS) : [];
          if (pcs.length) { it.path = pathOf(pcs, rS); it.len = pcs.reduce((s, q) => s + q.len, 0); const nm = tr('part') + ' ' + (sv.items.indexOf(it) + 1); it.chk = pcs.map(pc => chkOf(pc, nm)); }
        }
        it.all = it.path; len += it.len;
      }
      sv.len = len / tp.u / 100; sv.tk = key;
    }
    return { kind: 'svg', items: sv.items, box: sv.box, len: sv.len };
  }
  if (logoOn()) return logoGeom();
  if (S.font === 'nzx') {
    const sg = scriptGeom();
    if (sg) { sg.len = sg.box ? sg.lenU / (Math.max(sg.box.x1 - sg.box.x0, 1e-3) / S.width) / 100 : 0; return sg; }
  }
  const f = fontOf(S.font), key = [S.text, f.fam, f.wt, S.style].join('|');
  if (!GEO || geoKey !== key) {
    const font = `${f.wt} 100px "${f.fam}", sans-serif`;
    meas.font = font;
    const m0 = meas.measureText('Hg');
    const asc = fin(m0.fontBoundingBoxAscent) ? m0.fontBoundingBoxAscent : 92, dsc = fin(m0.fontBoundingBoxDescent) ? m0.fontBoundingBoxDescent : 26;
    const lh = (asc + dsc) * 1.02;
    const lines = S.text.split('\n').slice(0, 3), items = [], rows = [];
    lines.forEach((line, li) => {
      const w = meas.measureText(line).width, x0 = -w / 2, y = li * lh, row = [];
      for (const [j, ch] of graphemes(line)) {
        if (/^\s+$/.test(ch)) continue;
        const x = x0 + meas.measureText(line.slice(0, j)).width, m = meas.measureText(ch);
        const box = { x0: x - (m.actualBoundingBoxLeft || 0), x1: x + (fin(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : m.width),
          y0: y - (fin(m.actualBoundingBoxAscent) ? m.actualBoundingBoxAscent : asc), y1: y + (m.actualBoundingBoxDescent || 0) };
        if (!(box.x1 > box.x0) || !(box.y1 > box.y0)) continue;                    // a character the font cannot draw
        row.push(items.length); items.push({ ch, x, y, box, li });
      }
      if (row.length) rows.push({ idx: row, text: line.trim(), y });
    });
    const box = union(items.map(i => i.box));
    GEO = { kind: 'text', items, rows, box, font, fam: f.fam, wt: f.wt, style: S.style, g: glyphThickness(f.fam, f.wt) };
    geoKey = key; TUBE = null;
  }
  const G0 = GEO; if (!G0.box) return G0;
  const tp = tubeParams(G0), g = G0.g, rB = clamp(tp.rB, .25 * g, Math.max(.25 * g, 10));
  if (G0.style !== 'solid') {                                         // round each letter: the outline, at one width
    const ok = ['o', rB.toPrecision(4)].join('|');
    if (G0.ok !== ok) {
      let s = 0;
      for (const it of G0.items) {
        const sk = glyphSk(G0.fam, G0.wt, it.ch, g), loops = sk && sk.outline ? sk.outline.map(l => l.map(q => [q[0] + it.x, q[1] + it.y])) : null;
        it.path = it.all = loops && loops.length ? pathOf(loops.map(p => ({ p, closed: true })), Math.min(rB, .5 * g)) : null;
        it.chk = loops ? loops.map(p => chkOf({ p, closed: true }, lab('a piece of', it.ch))) : [];
        s += sk ? sk.perim : 0;
      }
      G0.lenU = s; G0.ok = ok;
    }
    G0.len = G0.lenU / tp.u / 100;
    return G0;
  }
  const tk = [tp.tU.toPrecision(4), rB.toPrecision(4), stripOn() ? 1 : 0, S.lit ? 1 : 0].join('|');
  if (TUBE && TUBE.src === G0 && tubeKey === tk) return TUBE;
  let len = 0;
  for (const it of G0.items) {
    const sk = glyphSk(G0.fam, G0.wt, it.ch, g);
    it.pcs = sk ? pieces(sk, it.x, it.y, tp.tU, g, rB) : [];
    it.path = it.all = pathOf(it.pcs, rB); it.dark = null;
    it.chk = it.pcs.map(pc => chkOf(pc, lab(pc.dot ? 'the dot on' : 'a piece of', it.ch)));
    it.len = it.pcs.reduce((s, q) => s + q.len, 0); len += it.len;
  }
  if (!stripOn()) { TUBE = Object.assign({}, G0, { src: G0, len: len / tp.u / 100 }); tubeKey = tk; return TUBE; }
  // one strip per line: the line is one part (one colour, one strength)
  const items = [], ext = [];
  for (const row of G0.rows) {
    const letters = row.idx.map(i => G0.items[i]);
    const { seq, conns, dots } = oneStrip(letters, tp.tU, rB, g);
    const pcs = seq.map(p => ({ p, closed: false })).concat(dots);
    const cl = conns.reduce((s, c) => s + bezLen(c), 0);
    len += cl;
    for (const c of conns) for (const q of c) ext.push({ x0: q[0], x1: q[0], y0: q[1], y1: q[1] });
    // (a connection that has to run on a lit line stays painted over even when the connections are lit)
    const litC = S.lit ? conns.filter(c => !c.bad) : [], darkC = conns.filter(c => !litC.includes(c));
    const lit = pathOf(pcs, rB, litC), dark = darkC.length ? pathOf([], rB, darkC) : null;
    const chk = [{ len: seq.reduce((s, p) => s + plen(p), 0) + cl, ring: null, path: lit, label: `“${row.text}”` }].concat(dots.map(pc => chkOf(pc, lab('a dot'))));
    items.push({ ch: row.text, x: letters[0].x, y: row.y, box: union(letters.map(l => l.box)), path: lit, dark, all: dark ? pathOf(pcs, rB, conns) : lit, line: true, chk });
  }
  TUBE = { kind: 'text', items, box: G0.box, pbox: union([G0.box, ...ext]), font: G0.font, style: 'solid', g, src: G0, strip: true, hasDark: items.some(i => i.dark), len: len / tp.u / 100 };
  tubeKey = tk;
  return TUBE;
}
/* one colour of a traced picture as tubes: along the middle (its skeleton, as a filled SVG shape) or round its
   outline (the contours of its soft mask), with the same tube, bends and junction gaps */
function rasPath(it, tp) {
  const sk = it.sk, g = sk.g, loops = sk.outline.map(p => ({ p, closed: true }));
  if (!it.src) it.src = pathOf(loops, 0);                          // (for picking: the shape itself)
  if (S.mid) {
    // (each part at its own stroke: a thin line beside a heavy shape keeps its own bends)
    const path = new Path2D(); let len = 0; const chk = [];
    for (const q of sk.parts || [sk]) {
      const rS = clamp(tp.rB, .25 * q.g, q.g);
      let pcs = []; try { pcs = pieces(q, 0, 0, tp.tU, q.g, rS); } catch (_) { pcs = []; }
      for (const pc of pcs) { addLine(path, pc.p, pc.closed, rS); len += pc.len; chk.push(chkOf(pc, it.nm)); }
    }
    if (len > 0) { it.path = it.all = path; it.len = len; it.chk = chk; return; }
  }
  it.path = it.all = pathOf(loops, Math.min(tp.rB, .5 * g)); it.len = sk.perim;
  it.chk = loops.map(l => chkOf(l, it.nm));
}
function union(bs) {
  if (!bs.length) return null;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const o of bs) { b.x0 = Math.min(b.x0, o.x0); b.y0 = Math.min(b.y0, o.y0); b.x1 = Math.max(b.x1, o.x1); b.y1 = Math.max(b.y1, o.y1); }
  return b;
}
const unGeo = () => { GEO = null; geoKey = ''; TUBE = null; tubeKey = ''; };
const BX = G => G.pbox || G.box;

/* the sign inside its area: design units -> css px, and the tube in px from the real width */
function fit(G, area) {
  if (!G || !G.box || !G.items.length) return null;
  const b = G.box, dw = Math.max(b.x1 - b.x0, 1e-3), dh = Math.max(b.y1 - b.y0, 1e-3);
  let s = Math.min(area.w * .82 / dw, area.h * .56 / dh), cy = area.y + area.h * .45, hz = null;
  const cx = area.x + area.w / 2;
  // the size step: the room at true scale beside a 175 cm person (the floor low, the sign hung at about eye height)
  if (area.person && fin(s) && s > 0) {
    const cmU = dw / S.width, hcm = dh / cmU, mid = Math.max(150, hcm / 2 + 25);
    hz = area.y + area.h * .9;
    const room = hz - (area.y + area.h * .05);
    s = Math.min(s, room / Math.max(195, mid + hcm / 2) / cmU, area.w * .7 / dw);
    cy = hz - mid * s * cmU;
  }
  if (!fin(s) || s <= 0) return null;
  const signW = Math.max(dw, dh * 1e-3) * s, signH = dh * s;
  const T = Math.max(.7, P().w / 10 * signW / S.width);           // the width the client set is the sign's width
  return { s, ox: cx - (b.x0 + b.x1) / 2 * s, oy: cy - (b.y0 + b.y1) / 2 * s, T, U: Math.sqrt(T * signW / 123), signW, signH, cx, cy, top: cy - signH / 2, bottom: cy + signH / 2, hz, pc: signW / S.width };
}

/* ---------- canvases ---------- */
const POOL = new Map();
function pooled(key, w, h, read) {
  let e = POOL.get(key);
  if (!e) {
    const c = document.createElement('canvas'), x = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
    if (!x) throw new Error('no canvas');                     // the browser's canvas memory is full
    e = { c, x }; POOL.set(key, e);
  }
  if (e.c.width !== w || e.c.height !== h) { e.c.width = w; e.c.height = h; } else { e.x.setTransform(1, 0, 0, 1, 0, 0); e.x.clearRect(0, 0, w, h); }
  e.x.setTransform(1, 0, 0, 1, 0, 0); e.x.globalAlpha = 1; e.x.globalCompositeOperation = 'source-over';
  return e;
}
// give layers back (Safari keeps a tight budget of canvas memory): every key that starts with the prefix
function freePool(pre) {
  for (const [key, e] of [...POOL]) if (key.startsWith(pre)) { e.c.width = e.c.height = 0; POOL.delete(key); }
  freeBrick(pre);
}

// design units -> device px of a layer canvas: device = k * (css + pad); optional mirror about the floor line
function mat(F, k, px, dx = 0, dy = 0, hz = null, py = px) {
  if (hz == null) return { a: k * F.s, d: k * F.s, e: k * (F.ox + px + dx), f: k * (F.oy + py + dy), s: F.s };
  return { a: k * F.s, d: -1.35 * k * F.s, e: k * (F.ox + px + dx), f: k * (-1.35 * (F.oy + dy) + 2.35 * hz + py), s: F.s };
}

/* draw every curve as a tube of width w (css px). fn(i) -> [css colour, alpha] or null.
   which: 'lit' the glowing tube, 'dark' the painted-over connections of a one-strip line, 'all' both (glass, shadow).
   "Along each letter" and SVG shapes are vector centrelines (see geom), "round each letter" is the letter's outline. */
function paint(ctx, G, M, w, fn, which = 'lit') {
  const wU = w / M.s;
  if (!(wU > 0) || !fin(M.a) || !fin(M.d) || !fin(M.e) || !fin(M.f)) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setTransform(M.a, 0, 0, M.d, M.e, M.f); ctx.lineWidth = wU;
  if (G.kind === 'text') { ctx.font = G.font; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; }
  for (let i = 0; i < G.items.length; i++) {
    const it = G.items[i], p = which === 'dark' ? it.dark : which === 'cable' ? it.cable : which === 'all' ? (it.all || it.path) : it.path;
    if (!p && (which === 'dark' || which === 'cable' || G.kind !== 'text' || G.style === 'solid')) continue;
    const st = fn(i); if (!st || !(st[1] > 0)) continue;
    ctx.globalAlpha = Math.min(1, st[1]); ctx.strokeStyle = st[0];
    if (p) ctx.stroke(p); else ctx.strokeText(it.ch, it.x, it.y);
  }
  ctx.restore();
}

/* gaussian = three box blurs (zero outside, so nothing smears in from an edge) */
function boxes(sigma) {
  const n = 3, wI = Math.sqrt(12 * sigma * sigma / n + 1);
  let wl = Math.floor(wI); if (wl % 2 === 0) wl--;
  const wu = wl + 2, m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  return [0, 1, 2].map(i => (i < m ? wl : wu));
}
function boxH(s, d, w, h, r) {
  const iv = 1 / (r + r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w; let acc = 0;
    for (let x = 0; x <= r && x < w; x++) acc += s[o + x];
    for (let x = 0; x < w; x++) {
      d[o + x] = acc * iv;
      if (x + r + 1 < w) acc += s[o + x + r + 1];
      if (x - r >= 0) acc -= s[o + x - r];
    }
  }
}
function boxV(s, d, w, h, r) {
  const iv = 1 / (r + r + 1);
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = 0; y <= r && y < h; y++) acc += s[y * w + x];
    for (let y = 0; y < h; y++) {
      d[y * w + x] = acc * iv;
      if (y + r + 1 < h) acc += s[(y + r + 1) * w + x];
      if (y - r >= 0) acc -= s[(y - r) * w + x];
    }
  }
}
function blur(x, W, H, sigma, mask, shadow) {
  const img = x.getImageData(0, 0, W, H), d = img.data, n = W * H, chs = shadow ? 1 : 3, A = [];
  const tmpA = new Float32Array(n);
  for (let c = 0; c < chs; c++) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + c]; A.push(a); }
  if (sigma >= .5) for (const a of A) for (const bw of boxes(sigma)) { const r = (bw - 1) >> 1; if (r < 1) continue; boxH(a, tmpA, W, H, r); boxV(tmpA, a, W, H, r); }
  for (let y = 0; y < H; y++) {
    const m = mask ? mask(y) : 1;
    for (let k = 0; k < W; k++) {
      const i = y * W + k, j = i * 4;
      if (shadow) { d[j] = d[j + 1] = d[j + 2] = 0; d[j + 3] = A[0][i] * m; }
      else { d[j] = A[0][i] * m; d[j + 1] = A[1][i] * m; d[j + 2] = A[2][i] * m; d[j + 3] = 255; }
    }
  }
  x.putImageData(img, 0, 0);
}
/* one glow layer: drawn small on black (no dark fringes), blurred, and padded by 3 sigma + half the stroke
   round the sign, so it has faded to nothing long before the edge of its canvas */
function low(key, G, F, fr, w, sigma, fn, o = {}) {
  sigma = Math.max(sigma, .4);
  const k = Math.min(fr.k, (fr.quick ? 2 : 4) / sigma), pad = Math.ceil(3 * sigma + w / 2 + 2);   // a drag preview samples coarser
  const b = BX(G), dx = o.dx || 0, dy = o.dy || 0;
  let x0 = F.ox + b.x0 * F.s + dx, x1 = F.ox + b.x1 * F.s + dx, y0 = F.oy + b.y0 * F.s + dy, y1 = F.oy + b.y1 * F.s + dy;
  if (o.hz != null) { const m0 = -1.35 * y1 + 2.35 * o.hz, m1 = -1.35 * y0 + 2.35 * o.hz; y0 = m0; y1 = m1; }
  // only the part of the screen the glow can reach (never beyond the frame plus the fade)
  x0 = Math.max(x0 - pad, -pad); y0 = Math.max(y0 - pad, -pad); x1 = Math.min(x1 + pad, fr.W + pad); y1 = Math.min(y1 + pad, fr.H + pad);
  if (!(x1 > x0) || !(y1 > y0)) return null;
  const W = Math.max(2, Math.ceil((x1 - x0) * k)), H = Math.max(2, Math.ceil((y1 - y0) * k));
  const e = pooled((fr.pre || '') + key, W, H, true);
  e.x.fillStyle = '#000'; e.x.fillRect(0, 0, W, H);
  paint(e.x, G, mat(F, k, -x0, dx, dy, o.hz, -y0), w, fn, o.which || 'lit');
  blur(e.x, W, H, sigma * k, o.mask ? y => o.mask((y + .5) / k + y0) : null, o.shadow);
  return { c: e.c, k, x: x0, y: y0 };
}
function drawLow(ctx, L, k, alpha) {
  if (!L || !(alpha > 0)) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(L.c, L.x * k, L.y * k, L.c.width / L.k * k, L.c.height / L.k * k);
}

/* ---------- walls ---------- */
const WALLS = Object.freeze({
  dark: { room: 1, spill: 1, halo: 1, wash: 1, refl: 1, blend: 'lighter', glass: 'dark', vig: [.35, .78] },
  concrete: { room: .95, spill: 1, halo: 1, wash: .95, refl: .8, blend: 'lighter', glass: 'dark', vig: [.3, .7] },
  day: { room: .25, spill: .4, halo: .6, wash: .22, refl: 0, blend: 'screen', glass: 'day', vig: [.08, .26] },
  // a real brick wall at night: the neon is the light, see brickBase()
  brick: { room: 1, spill: 1, halo: .55, wash: 1, refl: .7, blend: 'lighter', glass: 'dark', vig: [.3, .72], lit: 1 },
});
const wallOf = () => own(WALLS, S.wall) ? WALLS[S.wall] : WALLS.dark;
let concreteTex = null;
function concrete() {                                      // a fixed, quiet concrete texture (seeded, the same every time)
  if (concreteTex) return concreteTex;
  const w = 160, h = 100, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const img = x.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = 128 + (rnd() - .5) * 120; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); blur(x, w, h, 2.2);
  const img2 = x.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) { const v = img2.data[i * 4] + (rnd() - .5) * 26; img2.data[i * 4] = img2.data[i * 4 + 1] = img2.data[i * 4 + 2] = v; }
  x.putImageData(img2, 0, 0);
  return (concreteTex = c);
}
// a radial gradient squeezed to an ellipse, filling x0..x1 / y0..y1; 'tight' (the gradient ends transparent)
// fills only the ellipse's own box, which saves a whole-screen pass on a big screen
function ellipse(ctx, cx, cy, rx, ry, stops, x0, y0, x1, y1, tight) {
  if (!(rx > 0) || !(ry > 0)) return;
  if (tight) { x0 = Math.max(x0, cx - rx); x1 = Math.min(x1, cx + rx); y0 = Math.max(y0, cy - ry); y1 = Math.min(y1, cy + ry); if (!(x1 > x0) || !(y1 > y0)) return; }
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect((x0 - cx), (y0 - cy) * rx / ry, x1 - x0, (y1 - y0) * rx / ry);
  ctx.restore();
}
function wallBg(ctx, fr, wl) {
  const W = fr.W * fr.k, H = fr.H * fr.k;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  const BG = { dark: ['#1a130d', '#0d0a07', '#050403'], concrete: ['#2c2a27', '#181715', '#080807'], day: ['#ece7df', '#d8d1c6', '#b4ab9f'], brick: ['#24150f', '#110a07', '#060403'] };
  const g = own(BG, S.wall) ? BG[S.wall] : BG.dark;
  ctx.fillStyle = g[2]; ctx.fillRect(0, 0, W, H);
  ellipse(ctx, W * .5, H * .4, W * 1.2, H * .9, [[0, g[0]], [.58, g[1]], [1, g[2]]], 0, 0, W, H);
  if (S.wall === 'concrete') {
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = .55; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(concrete(), 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  // the floor
  const fy = fr.floor * fr.k, lg = ctx.createLinearGradient(0, fy, 0, H);
  if (S.wall === 'day') { lg.addColorStop(0, 'rgba(70,60,48,0)'); lg.addColorStop(.45, 'rgba(70,60,48,.12)'); lg.addColorStop(1, 'rgba(60,50,40,.3)'); }
  else { lg.addColorStop(0, 'rgba(5,4,3,0)'); lg.addColorStop(.45, 'rgba(5,4,3,.55)'); lg.addColorStop(1, 'rgba(4,3,2,.9)'); }
  ctx.fillStyle = lg; ctx.fillRect(0, fy, W, H - fy);
}

// the wall is only smooth gradients (and the soft concrete): kept at half density and scaled up, one pass a frame
const BASE = { key: '', c: null, x: null };
function drawWall(ctx, fr, wl, F) {
  if (wl.lit && BRICK.ok) return drawBrick(ctx, fr, F);
  if (wl.lit) brickLoad();
  const kb = fr.k * .5, w = Math.max(2, Math.round(fr.W * kb)), h = Math.max(2, Math.round(fr.H * kb));
  const key = [w, h, S.wall, Math.round(fr.floor * kb)].join('|');
  if (BASE.key !== key) {
    if (!BASE.c) { BASE.c = document.createElement('canvas'); BASE.x = BASE.c.getContext('2d', { alpha: false }); }
    if (BASE.c.width !== w || BASE.c.height !== h) { BASE.c.width = w; BASE.c.height = h; }
    BASE.x.setTransform(1, 0, 0, 1, 0, 0);
    wallBg(BASE.x, { W: fr.W, H: fr.H, k: kb, floor: fr.floor }, wl);
    BASE.key = key;
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(BASE.c, 0, 0, fr.W * fr.k, fr.H * fr.k);
}

/* ---------- the brick wall (Poly Haven "Red Brick 03", CC0: brick/LICENSE.txt) ----------
   Lit like a real wall at night: a dim warm ambient, and the sign as the light. Once per change (size, sign, floor)
   brickBase() works out, per pixel at half density, how much of the sign's light each spot of brick sends back:
   albedo x (normal . direction to the nearest part of the sign) / (that of a flat wall), plus a little rough
   specular. The joints are darker (albedo x AO) and turn away from the light; the brick edges that face the tube
   catch a grazing highlight. Every frame the existing light layers (wash, room, spill) are added into one small
   light buffer, multiplied by that reflectance and added to the wall, so the brick takes the sign's colour and falloff. */
const BRICK = { a: null, n: null, ok: false, cmW: 120, cmH: 98 };        // one tile = 5 bricks x 14 courses, 24 x 7 cm
function brickLoad() {
  if (BRICK.a) return BRICK.p;
  BRICK.a = 1;
  const ld = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  return (BRICK.p = Promise.all([ld('brick/brick-albedo.webp?v=1'), ld('brick/brick-nrm-rough.webp?v=1')])
    // (while the sign strikes on, its next frame picks the brick up: a redraw now would cut the strike short)
    .then(([a, n]) => { BRICK.a = a; BRICK.n = n; BRICK.ok = true; if (!anim) invalidate(); })
    .catch(() => { BRICK.a = null; }));
}
// the tile scaled down (well filtered) to about its size on screen in base px; the last two sizes are kept
function brickTile(tw, th) {
  const L = BRICK.tiles || (BRICK.tiles = []), T = L.find(t => t.w === tw && t.h === th);
  if (T) return T;
  const one = img => { const c = document.createElement('canvas'); c.width = tw; c.height = th; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, tw, th); return c; };
  const t = { w: tw, h: th, a: one(BRICK.a), n: one(BRICK.n) }; L.unshift(t); L.length = Math.min(L.length, 2);
  return t;
}
// the tile repeated over the whole base, placed at sub-pixel precision (the canvas filters it), as pixel data
function brickLay(B, k, T, w, h, a, e, d, f) {
  B.tmp = B.tmp || document.createElement('canvas'); if (B.tmp.width !== w || B.tmp.height !== h) { B.tmp.width = w; B.tmp.height = h; }
  const x = B.tmp.getContext('2d', { willReadFrequently: true });
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.setTransform(a, 0, 0, d, e, f); x.fillStyle = x.createPattern(T[k], 'repeat');
  x.fillRect(-e / a - 1, -f / d - 1, w / a + 2, h / d + 2);
  return x.getImageData(0, 0, w, h).data;
}
/* One base per use, each at its own fixed density: 'f' the picture on screen (and the strike, which draws the same
   wall), 'q' the drag preview at half that, 'x' the saved picture. A base never follows the frame's own density, so
   the strike's lighter frames and the full picture show the very same wall, and nothing is rebuilt between them. */
const BRS = {}, BR = { cur: null };
function brickCanvas(c, w, h) { if (!c) { c = document.createElement('canvas'); c.getContext('2d', { alpha: false }); } if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; }
function brickBase(B, fr, F, kb, w, h) {
  // the scale: the sign's own cm (else a 3 m wide view); the courses sit on the floor line
  const pcss = F && fin(F.pc) && F.pc > 0 ? F.pc : fr.W / 300, pc = pcss * kb;
  const tw = Math.max(8, Math.round(BRICK.cmW * pc)), th = Math.max(8, Math.round(BRICK.cmH * pc));
  const T = brickTile(tw, th), fy = fr.floor * kb;
  // the tile is placed in css px (centred on the sign, a course on the floor line), never by rounded base pixels,
  // so a base at another density lies exactly on this one
  const twC = BRICK.cmW * pcss, thC = BRICK.cmH * pcss, ox = (F ? F.cx : fr.W / 2) - twC / 2, oy = fr.floor;
  const sa = twC * kb / tw, sd = thC * kb / th, se = ox * kb, sf = oy * kb;     // tile px -> base px
  // the light: the nearest point of the sign's core, a few cm off the wall
  const sx0 = F ? (F.cx - F.signW * .42) * kb : w * .5, sx1 = F ? (F.cx + F.signW * .42) * kb : w * .5;
  const sy0 = F ? (F.cy - F.signH * .3) * kb : h * .4, sy1 = F ? (F.cy + F.signH * .3) * kb : h * .4;
  const hz = 7 * pc, cx = (sx0 + sx1) / 2, cy = (sy0 + sy1) / 2, rr = Math.max(w, h) * .75;
  B.amb = brickCanvas(B.amb, w, h); B.ref = brickCanvas(B.ref, w, h);
  const ax = B.amb.getContext('2d'), rx = B.ref.getContext('2d');
  const A = brickLay(B, 'a', T, w, h, sa, se, sd, sf), N = brickLay(B, 'n', T, w, h, sa, se, sd, sf);
  B.tmp.width = B.tmp.height = 0; B.tmp = null;
  const IA = ax.createImageData(w, h), IR = rx.createImageData(w, h), da = IA.data, dr = IR.data;
  const fl = Math.max(2, fr.H * kb * .05);
  for (let y = 0; y < h; y++) {
    const py = y + .5, ly = Math.min(Math.max(py, sy0), sy1) - py;           // (each base pixel at its centre)
    const below = Math.min(1, Math.max(0, (py - fy) / fl)), flo = below * below * (3 - 2 * below);
    for (let x = 0; x < w; x++) {
      const px = x + .5, o = (y * w + x) * 4, t = o;
      const nx = N[t] / 127.5 - 1, ny = N[t + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), ro = N[t + 2] / 255;
      const lx = Math.min(Math.max(px, sx0), sx1) - px, il = 1 / Math.sqrt(lx * lx + ly * ly + hz * hz);
      const Lx = lx * il, Ly = -ly * il, Lz = hz * il;                 // (the normal map is OpenGL: y up)
      const ndl = nx * Lx + ny * Ly + nz * Lz;
      let rel = ndl > 0 ? ndl / Math.max(Lz, .3) : 0; if (rel > 2.6) rel = 2.6;
      const hx = Lx, hy = Ly, hzz = Lz + 1, ih = 1 / Math.sqrt(hx * hx + hy * hy + hzz * hzz);
      let ndh = (nx * hx + ny * hy + nz * hzz) * ih; ndh = ndh > 0 ? ndh * ndh : 0; ndh *= ndh; ndh *= ndh; ndh *= ndh;   // ^16
      const sp = (1 - ro) * (1 - ro) * ndh * .5 * (ndl > 0 ? 1 : 0);
      // the room: a dim warm ambient from above, brighter toward the middle
      const dx = (px - cx) / rr, dy = (py - cy) / rr, amb = (.12 + .16 * Math.max(0, 1 - dx * dx - dy * dy * 1.6)) * (.7 + .3 * nz + .25 * ny);
      for (let c = 0; c < 3; c++) {
        const al = A[t + c] / 255, tint = c === 0 ? 1 : c === 1 ? .8 : .62;
        const wa = al * amb * tint * (1 - flo * .75), wr = (al * rel + sp) * (1 - flo) + .32 * flo;
        da[o + c] = wa * 255; dr[o + c] = Math.min(255, wr * .5 * 255);
      }
      da[o + 3] = dr[o + 3] = 255;
    }
  }
  ax.putImageData(IA, 0, 0); rx.putImageData(IR, 0, 0);
  // the floor, as on the other walls
  const lg = ax.createLinearGradient(0, fy, 0, h);
  lg.addColorStop(0, 'rgba(5,4,3,0)'); lg.addColorStop(.45, 'rgba(5,4,3,.5)'); lg.addColorStop(1, 'rgba(4,3,2,.85)');
  ax.fillStyle = lg; ax.fillRect(0, fy, w, h - fy);
}
const BRICK_GAIN = 5;                                           // the light buffer x reflectance (stored at half) x this
function drawBrick(ctx, fr, F) {
  const slot = fr.quick ? 'q' : fr.pre === 'x:' ? 'x' : 'f', B = BRS[slot] || (BRS[slot] = { key: '' });
  // (whole base pixels, drawn at exactly 1/kb css px each: never stretched to fit, so every density lines up)
  const kb = Math.min((fr.kf || fr.k) * .5, 1) * (fr.quick ? .5 : 1), w = Math.max(2, Math.ceil(fr.W * kb)), h = Math.max(2, Math.ceil(fr.H * kb));
  const r = v => F ? Math.round(v * kb) : 0;
  const key = [w, h, Math.round(fr.floor * kb), F ? Math.round(F.pc * 400) : 0, r(F && F.cx), r(F && F.cy), r(F && F.signW), r(F && F.signH)].join('|');
  if (B.key !== key) { brickBase(B, fr, F, kb, w, h); B.key = key; }
  B.kb = kb; BR.cur = B;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(B.amb, 0, 0, w / kb * fr.k, h / kb * fr.k);
}
function freeBrick(pre) { for (const s of pre === '' ? ['f', 'q', 'x'] : pre === 'q:' ? ['q'] : pre === 'x:' ? ['x'] : []) delete BRS[s]; }
// the sign's light on the brick: wash, room and spill into one light buffer, times the reflectance, added to the wall
function lightBrick(ctx, sc, levels) {
  const { fr } = sc, B = BR.cur, kb = B.kb, w = B.ref.width, h = B.ref.height, k = fr.k;
  B.lb = brickCanvas(B.lb, w, h); const x = B.lb.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'lighter'; x.imageSmoothingEnabled = true;
  sc.groups.forEach((g, i) => {
    if (!g) return; const v = clamp(levels[i], 0, 1); if (!(v > 0)) return;
    const L = g.washL; if (L) { x.globalAlpha = v; x.drawImage(L.c, L.x * kb, L.y * kb, L.w * kb, L.h * kb); }
    drawLow(x, g.room, kb, v * 1.15); drawLow(x, g.spill, kb, v);
  });
  x.globalAlpha = 1; x.globalCompositeOperation = 'multiply'; x.drawImage(B.ref, 0, 0);
  // the gain is added up at base size (cheap), then the wall gets one full-size pass instead of five
  B.lg = brickCanvas(B.lg, w, h); const xg = B.lg.getContext('2d');
  xg.setTransform(1, 0, 0, 1, 0, 0); xg.globalCompositeOperation = 'source-over'; xg.globalAlpha = 1; xg.fillStyle = '#000'; xg.fillRect(0, 0, w, h);
  xg.globalCompositeOperation = 'lighter';
  for (let g = BRICK_GAIN; g > 0; g--) { xg.globalAlpha = Math.min(1, g); xg.drawImage(B.lb, 0, 0); }
  xg.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 1; ctx.drawImage(B.lg, 0, 0, w / kb * k, h / kb * k);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* ---------- the scene: everything that does not change while the sign strikes on ---------- */
function buildScene(fr, groups) {
  const G = geom(), F = fit(G, fr.area), wl = wallOf(), pre = fr.pre || '';
  const sc = { fr, F, G, wl, groups: [] };
  const hz = F && F.hz != null ? F.hz : F ? Math.min(fr.H * .95, Math.max(fr.area.y + fr.area.h * .76, F.bottom + fr.H * .05)) : fr.H * .7;
  fr.floor = F ? Math.min(hz - fr.H * .08, Math.max(fr.area.y + fr.area.h * .62, F.cy)) : fr.H * .56;
  sc.hz = hz;
  if (!F) return sc;
  // every tube is drawn at its real width: the catalogue width of the profile, at the width the client set
  const T = F.T, GB = BX(G);
  const U = Math.max(Math.sqrt(T * F.signW / 123), T * .6), pr = props();
  const str = i => { const c = pr[i]; return c && c.on ? clamp(c.s, 0, 100) / 100 : 0; };
  const W = Math.round(fr.W * fr.k), H = Math.round(fr.H * fr.k), k = fr.k;
  const reflMask = y => { const t = (y - hz) / Math.max(1, fr.H - hz); if (t <= 0 || t >= .55) return 0; return t < .1 ? t / .1 * .9 : t < .24 ? .9 - (t - .1) / .14 * .55 : .35 * (1 - (t - .24) / .31); };
  // the part of the frame the tube itself can touch (device px), so the small passes skip the empty wall
  const m = T * 1.2 + 6, R = {
    x0: Math.max(0, Math.floor((F.ox + GB.x0 * F.s - m) * k)), y0: Math.max(0, Math.floor((F.oy + GB.y0 * F.s - m) * k)),
    x1: Math.min(W, Math.ceil((F.ox + GB.x1 * F.s + m) * k)), y1: Math.min(H, Math.ceil((F.oy + GB.y1 * F.s + m) * k)) };

  // the full-frame layers (shadow, glass, tube) hold something only round the sign: composite copies just that box
  const m2 = T * 2.6 + 10;
  sc.box = { x: Math.max(0, Math.floor((F.ox + GB.x0 * F.s - m2) * k)), y: Math.max(0, Math.floor((F.oy + GB.y0 * F.s - m2) * k)) };
  sc.box.w = Math.min(W, Math.ceil((F.ox + GB.x1 * F.s + m2) * k)) - sc.box.x; sc.box.h = Math.min(H, Math.ceil((F.oy + GB.y1 * F.s + m2) * k)) - sc.box.y;

  // under the tube: its soft shadow and the dark lower edge (always there, lit or not)
  const under = pooled(pre + 'under', W, H);
  // the handwriting's umlaut glass is faint, unlit glass: no shadow and no dark lower edge under it
  const UW = G.script ? 'lit' : 'all';
  const shadow = low('shadow', G, F, fr, 5 / 7.2 * T, Math.max(.28 * T, .6), () => ['#fff', S.wall === 'day' ? .32 : .5], { dx: 2.5 / 7.2 * T, dy: 5 / 7.2 * T, shadow: true, which: UW });
  drawLow(under.x, shadow, k, 1);
  const jobs = [], job = (ctx, M2, w, fn, which) => jobs.push(() => paint(ctx, G, M2, w, fn, which));
  job(under.x, mat(F, k, 0, .9 / 7.2 * T, 1.5 / 7.2 * T), 7.6 / 7.2 * T, () => ['#000', S.wall === 'day' ? .14 : .4], UW);
  sc.under = under.c;

  // the glass: faint and clear on a dark wall, milky white in daylight
  const glass = pooled(pre + 'glass', W, H), M = mat(F, k, 0), hl = mat(F, k, 0, -.8 / 7.2 * T, -1.4 / 7.2 * T);
  if (wl.glass === 'day') {
    job(glass.x, M, T * 1.08, () => ['#6b6258', .35], 'all');
    job(glass.x, M, T, () => ['rgb(247,243,237)', .96], 'all');
    job(glass.x, hl, Math.max(.6 / 7.2 * T, .5), () => ['#fff', .8], 'all');
  } else {
    job(glass.x, M, T, () => ['rgb(255,236,214)', .07], 'all');
    job(glass.x, hl, Math.max(.6 / 7.2 * T, .4), () => ['rgb(255,245,230)', .33], UW);
  }
  sc.glass = glass.c;
  // one strip: the connections between the letters are painted over, unlit and matte, near the wall's colour,
  // with only a faint glass edge. They lie over the glow on the wall, under the lit tube.
  sc.conn = null;
  if (G.hasDark || G.hasCable) {
    const cn = pooled(pre + 'conn', W, H);
    const DK = { dark: ['rgb(24,18,13)', 'rgba(255,236,214,.13)'], concrete: ['rgb(30,29,27)', 'rgba(240,236,230,.13)'], day: ['rgb(58,53,47)', 'rgba(255,255,255,.3)'], brick: ['rgb(38,23,18)', 'rgba(255,236,214,.13)'] }[S.wall] || ['rgb(24,18,13)', 'rgba(255,236,214,.13)'];
    // the handwriting's umlaut glass is not painted over: a soft, faint band of unlit glass with a faint edge
    if (G.script && wl.glass !== 'day') {
      const GL = S.wall === 'concrete' ? ['rgb(240,236,230)', 'rgb(250,248,244)'] : ['rgb(255,236,214)', 'rgb(255,245,230)'];
      job(cn.x, M, T, () => [GL[0], .1], 'dark');
      job(cn.x, hl, Math.max(.6 / 7.2 * T, .4), () => [GL[1], .1], 'dark');
    }
    if (!G.script) {
      job(cn.x, M, T * 1.04, () => [DK[0], .55], 'dark');
      job(cn.x, M, T * .9, () => [DK[0], .9], 'dark');
      job(cn.x, hl, Math.max(.6 / 7.2 * T, .4), () => [DK[1], 1], 'dark');
    }
    // the NAZALUX handwriting: the dark lead-in at a word's start and the electrode at a tube's end, a thin unlit cable
    // (soft, not black: in the glow it reads as a cable, never as a crack or a dark dot)
    const CB = { dark: ['rgb(70,56,44)', .7], concrete: ['rgb(74,70,64)', .7], day: ['rgb(96,88,79)', .8], brick: ['rgb(86,60,48)', .7] }[S.wall] || ['rgb(70,56,44)', .7];
    job(cn.x, M, Math.max(.26 * T, .8), () => CB, 'cable');
    sc.conn = cn.c;
  }

  // the gas column, from the edge in: rim, body, core, with in-between steps so a thick tube shades evenly.
  // In daylight the lit tube keeps its full colour (a narrower white core), so lit and unlit stay clearly apart.
  const BANDS = wl.glass === 'day'
    ? [[7.2, p => mix(p.rim, p.body, .55), .7], [6.6, p => p.body, .97], [5.2, p => mix(p.body, p.core, .2), .97], [3.8, p => mix(p.body, p.core, .45), .95], [2.4, p => mix(p.body, p.core, .7), .9]]
    : [[7.4, p => p.rim, .45], [6.9, p => mix(p.rim, p.body, .55), .75], [6.4, p => p.body, .95], [5.5, p => mix(p.body, p.core, .3), .97], [4.5, p => mix(p.body, p.core, .65), 1], [3.4, p => p.core, 1]];
  groups.forEach((idx, gi) => {
    const inG = new Set(idx);
    const lit = idx.filter(i => str(i) > 0);
    if (!lit.length) { sc.groups.push(null); return; }
    const f = (key, a) => i => { if (!inG.has(i)) return null; const s = str(i); return s > 0 ? [rgba(pal(pr[i].c)[key]), a * s] : null; };
    const g = {};
    g.room = low('room' + gi, G, F, fr, 80 / 7.2 * U, 80 / 7.2 * U, f('room', .16));
    g.spill = low('spill' + gi, G, F, fr, 22 / 7.2 * U, 24 / 7.2 * U, f('spill', .3));
    g.halo = low('halo' + gi, G, F, fr, 11 / 7.2 * T, Math.max(6 / 7.2 * T, .6), f('halo', .48));
    if (wl.refl && !fr.quick) {
      g.refl = low('refl' + gi, G, F, fr, 10 / 7.2 * T, Math.max(13 / 7.2 * T, 2), f('body', .9), { hz, mask: reflMask });
      g.reflW = low('reflw' + gi, G, F, fr, 16 / 7.2 * T, Math.max(28 / 7.2 * T, 4), f('halo', .5), { hz, mask: reflMask });
    }
    const raw = pooled(pre + 'bodyraw' + gi, W, H), Mb = mat(F, k, 0);
    for (const [bw, col, a] of BANDS) job(raw.x, Mb, bw / 7.2 * T, i => { if (!inG.has(i)) return null; const s = str(i); return s > 0 ? [rgba(col(pal(pr[i].c))), a * s] : null; });
    g.raw = raw.c;
    sc.groups.push(finish(g, lit, idx, gi));
  });
  for (const j of jobs) j();                                       // each layer's strokes in order, widest first
  sc.groups.forEach((g, gi) => {
    if (!g) return;
    const raw = { c: g.raw }; delete g.raw;
    if (fr.quick) { g.body = raw.c; return; }
    // soften: the main page blurs the gas column by .6px; a thick tube needs more. Sixteen faint copies on two
    // rings round the point are a small, even blur, so no step between rim, body and core stays a hard line.
    const body = pooled(pre + 'body' + gi, W, H), o = Math.max(.3, .09 * T) * k;
    body.x.globalCompositeOperation = 'lighter'; body.x.globalAlpha = 1 / 16;
    const rw = R.x1 - R.x0, rh = R.y1 - R.y0;
    if (rw > 0 && rh > 0) for (const rr of [o * .5, o]) for (let j = 0; j < 8; j++) {
      const a = (j + (rr === o ? .5 : 0)) / 8 * 2 * Math.PI;
      body.x.drawImage(raw.c, R.x0, R.y0, rw, rh, R.x0 + rr * Math.cos(a), R.y0 + rr * Math.sin(a), rw, rh);
    }
    body.x.globalCompositeOperation = 'source-over'; body.x.globalAlpha = 1;
    g.body = body.c;
  });
  if (!fr.quick) for (let gi = 1; gi < groups.length; gi++) freePool(pre + 'bodyraw' + gi);   // only group 0's scratch stays
  function finish(g, lit, idx, gi) {                             // wash and pool: the strength-weighted colour of the group
    let sum = 0; const wc = [0, 0, 0];
    for (const i of lit) { const s = str(i), c = pal(pr[i].c).wash; sum += s; wc[0] += c[0] * s; wc[1] += c[1] * s; wc[2] += c[2] * s; }
    g.wash = wc.map(v => v / sum); g.int = sum / idx.length;
    // both are wide, smooth gradients: drawn here at a quarter of a css pixel and scaled up in composite
    const c = g.wash, a = Math.min(1, g.int * wl.wash / (groups.length || 1)), q = .25;
    const E = [[F.cx, F.cy + .3 * F.signH, .86 * F.signW, clamp(1.15 * F.signH, .25 * F.signW, .9 * F.signW),
      [[0, rgba(c, .42)], [.4, rgba(c, .14)], [.65, rgba(c, .04)], [.85, rgba(c, 0)], [1, rgba(c, 0)]]]];
    if (wl.refl) E.push([F.cx, hz + fr.H * .1, .66 * F.signW, fr.H * .26, [[0, rgba(c, .24)], [.5, rgba(c, .07)], [1, rgba(c, 0)]]]);
    const x0 = Math.max(0, Math.min(...E.map(e => e[0] - e[2]))), x1 = Math.min(fr.W, Math.max(...E.map(e => e[0] + e[2])));
    const y0 = Math.max(0, Math.min(...E.map(e => e[1] - e[3]))), y1 = Math.min(fr.H, Math.max(...E.map(e => e[1] + e[3])));
    if (a > 0 && x1 > x0 && y1 > y0) {
      const w = Math.ceil((x1 - x0) * q) + 2, h = Math.ceil((y1 - y0) * q) + 2, ox = x0 - 1 / q, oy = y0 - 1 / q;
      const e = pooled(pre + 'wash' + gi, w, h);
      e.x.setTransform(q, 0, 0, q, -ox * q, -oy * q); e.x.globalCompositeOperation = 'lighter'; e.x.globalAlpha = a;
      for (const [cx, cy, rx, ry, st] of E) ellipse(e.x, cx, cy, rx, ry, st, ox, oy, ox + w / q, oy + h / q, true);
      g.washL = { c: e.c, x: ox, y: oy, w: w / q, h: h / q };
    }
    return g;
  }
  return sc;
}

const grainPats = new WeakMap();
let grainImg = null;
function composite(ctx, sc, levels, opt = {}) {
  const { fr, F, wl } = sc, k = fr.k, W = fr.W * k, H = fr.H * k;
  // on screen the tube (gas column, glass, connections) goes to its own layer opt.front, which stands 7 cm off the
  // wall when the view is tilted; the saved picture draws everything into one canvas, in the same order
  const fc = opt.front || ctx;
  if (opt.front) { fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-over'; fc.globalAlpha = 1; fc.clearRect(0, 0, fc.canvas.width, fc.canvas.height); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWall(ctx, fr, wl, F);
  const brick = !!(wl.lit && BRICK.ok);
  // a traced picture: the original, faint and grey, behind the sign (on screen only, never in the saved picture)
  if (F && opt.ghost && S.ghost && S.mode === 'svg' && S.svg && S.svg.ras && S.svg.ras.fgA) {
    const R = S.svg.ras, day = S.wall === 'day';
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = day ? .2 : .25;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(ghostOf(R, day), F.ox * k, F.oy * k, R.w * F.s * k, R.h * F.s * k);
    ctx.globalAlpha = 1;
  }
  if (F) {
    const n = sc.groups.length || 1;
    // the warm wash on the wall and the pool on the floor
    ctx.globalCompositeOperation = wl.blend;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (brick) lightBrick(ctx, sc, levels);
    else sc.groups.forEach((g, i) => {
      const L = g && g.washL, v = clamp(levels[i], 0, 1); if (!L || !(v > 0)) return;
      ctx.globalAlpha = v; ctx.drawImage(L.c, L.x * k, L.y * k, L.w * k, L.h * k);
    });
    ctx.globalCompositeOperation = wl.blend;
    // the reflection on the floor
    sc.groups.forEach((g, i) => { if (!g) return; drawLow(ctx, g.refl, k, levels[i] * .15 * wl.refl); drawLow(ctx, g.reflW, k, levels[i] * .1 * wl.refl); });
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const bx = sc.box, blit = (c, to = ctx) => { if (bx.w > 0 && bx.h > 0) to.drawImage(c, bx.x, bx.y, bx.w, bx.h, bx.x, bx.y, bx.w, bx.h); };
    blit(sc.under);
    if (wl.glass === 'day') blit(sc.glass, fc);
    // the light: room, spill, halo
    ctx.globalCompositeOperation = wl.blend;
    sc.groups.forEach((g, i) => {
      if (!g) return; const v = levels[i];
      if (!brick) { drawLow(ctx, g.room, k, v * wl.room); drawLow(ctx, g.spill, k, v * wl.spill); }
      drawLow(ctx, g.halo, k, v * wl.halo);
    });
    if (sc.conn) { fc.globalCompositeOperation = 'source-over'; fc.globalAlpha = 1; blit(sc.conn, fc); }
    // the gas column in the tube
    fc.globalCompositeOperation = 'source-over';
    sc.groups.forEach((g, i) => { if (!g || !(levels[i] > 0)) return; fc.globalAlpha = Math.min(1, levels[i]); blit(g.body, fc); });
    fc.globalAlpha = 1;
    if (wl.glass !== 'day') blit(sc.glass, fc);
  }
  // vignette, and the grain for the saved picture (on screen the grain is the main page's CSS layer over the canvas)
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // framed on the main page (?embed=1) the main page's own mask fades the frame into the page at every edge: a
  // lighter vignette there, so the fade runs from the wall to the page with no dark ring (the saved picture keeps it)
  const vk = EMBED && !opt.mark ? .4 : 1;
  ellipse(ctx, W * .5, H * .48, W * .7, H * .65, [[0, 'rgba(0,0,0,0)'], [.45, 'rgba(0,0,0,0)'], [.75, `rgba(0,0,0,${wl.vig[0] * vk})`], [1, `rgba(0,0,0,${wl.vig[1] * vk})`]], 0, 0, W, H);
  if (opt.grain && grainImg && grainImg.complete && grainImg.naturalWidth) {
    let pat = grainPats.get(ctx);
    if (!pat) { pat = ctx.createPattern(grainImg, 'repeat'); grainPats.set(ctx, pat); }
    // a whole-number scale: the pattern then repeats pixel for pixel, much cheaper than a fractional one
    const z = Math.max(1, Math.round(256 / grainImg.naturalWidth * Math.max(1, k * .75)));
    ctx.save();
    ctx.scale(z, z); ctx.fillStyle = pat;
    ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .07; ctx.fillRect(0, 0, W / z, H / z);
    ctx.translate(37, 61); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = .38; ctx.fillRect(-37, -61, W / z, H / z);
    ctx.restore();
  }
  if (opt.mark) {
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.font = `500 ${13 * k}px Geist, system-ui, sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = S.wall === 'day' ? 'rgba(40,34,28,.45)' : 'rgba(236,228,218,.4)';
    ctx.fillText('n a z a l u x   s t u d i o', W - 26 * k, H - 22 * k);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* ---------- the short-piece check ----------
   Neon flex is cut only at its cut marks and bent no tighter than its bend (the catalogue's numbers in PROFILES):
   a separate lit piece shorter than one cut length (or than twice the tube's width) cannot be made, nor a closed
   ring smaller than the tightest bend. Every mode lists its pieces in item.chk ({ len, ring } in design units). */
let SHORT = [], shortOn = false;
function shortCheck(G, Pp = P()) {
  if (!G || !G.box || !G.items || !G.items.length) return [];
  const mmU = 10 * S.width / Math.max(G.box.x1 - G.box.x0, 1e-3);      // mm of the real sign per design unit
  const minMm = Math.max(Pp.cutMm || 0, 2 * Pp.w), out = [];
  G.items.forEach((it, i) => {
    for (const c of it.chk || []) {
      if (!fin(c.len) || !(c.len > 0)) continue;
      const short = c.len * mmU < minMm - .5, tight = c.ring != null && c.ring * mmU < Pp.bendMm - .5;
      if (short || tight) out.push(Object.assign({ i, short, tight }, c));
    }
  });
  return out;
}

/* ---------- on screen ---------- */
const stage = $('#stage'), sctx = stage.getContext('2d', { alpha: false });
const over = $('#over'), octx = over.getContext('2d');
const tubeC = $('#tube'), tctx = tubeC.getContext('2d');
const panel = $('#panel');
let FR = null, SCENE = null, anim = 0, fullT = 0, rafQ = 0, quickQ = false;

function signArea(W, H) {
  const top = $('.top').getBoundingClientRect(), pr = panel.getBoundingClientRect();
  if (innerWidth <= 720) { const y = top.bottom + 4; return { x: 0, y, w: W, h: Math.max(120, pr.top - y) }; }
  const right = pr.left > W * .4 ? pr.left - 6 : W, y = Math.min(top.bottom, H * .2);
  return { x: 0, y, w: right, h: H - y };
}
let kCap = 2;                                                     // lowered if the browser runs out of canvas memory
function frameNow(kq = 1) {
  const W = innerWidth, H = innerHeight;
  let k = Math.min(window.devicePixelRatio || 1, kCap);
  k = Math.min(k, Math.sqrt(6e6 / (W * H)));                     // a sane ceiling for huge screens
  const area = signArea(W, H); area.person = S.step === 4;          // (only on screen: the saved picture has its own area)
  return { W, H, k: k * kq, kf: k, area };
}
function sizeCanvases(fr) {
  const w = Math.round(fr.W * fr.k), h = Math.round(fr.H * fr.k);
  if (stage.width !== w || stage.height !== h) { stage.width = w; stage.height = h; }
  if (over.width !== w || over.height !== h) { over.width = w; over.height = h; }
  if (tubeC.width !== w || tubeC.height !== h) { tubeC.width = w; tubeC.height = h; }
}
const allIdx = () => { const G = geom(); return G ? G.items.map((_, i) => i) : []; };
// if a canvas cannot be made (Safari's canvas memory is full), give every layer back and draw at a lower density
function safely(fn) {
  try { fn(); }
  catch (err) {
    if (kCap <= .75) throw err;
    freePool(''); kCap = Math.max(.75, Math.min(kCap, window.devicePixelRatio || 1) * .7);
    fn();
  }
}

function renderFull() {
  stopAnim(); freePool('q:');
  safely(() => {
    FR = frameNow(); sizeCanvases(FR);
    SCENE = buildScene(FR, [allIdx()]);
    composite(sctx, SCENE, [1], { ghost: true, front: tctx });
  });
  drawOver();
}
const PREV = { c: document.createElement('canvas'), t: document.createElement('canvas') }; PREV.x = PREV.c.getContext('2d', { alpha: false }); PREV.tx = PREV.t.getContext('2d');
// draw a scene at a lower density into PREV, then scale it up onto the stage
function viaPrev(sc, levels) {
  const w = Math.round(sc.fr.W * sc.fr.k), h = Math.round(sc.fr.H * sc.fr.k);
  if (PREV.c.width !== w || PREV.c.height !== h) { PREV.c.width = PREV.t.width = w; PREV.c.height = PREV.t.height = h; }
  composite(PREV.x, sc, levels, { ghost: true, front: PREV.tx });
  for (const [x, c] of [[sctx, PREV.c], [tctx, PREV.t]]) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (x === tctx) x.clearRect(0, 0, tubeC.width, tubeC.height);
    x.drawImage(c, 0, 0, x.canvas.width, x.canvas.height);
  }
}
function renderQuick() {                                      // while a slider moves: half the pixels, then the full picture
  stopAnim();
  safely(() => {
    FR = frameNow(); sizeCanvases(FR);
    const fq = Object.assign({}, FR, { k: Math.max(.35, FR.k * .5), pre: 'q:', quick: true });
    const sc = buildScene(fq, [allIdx()]);
    viaPrev(sc, [1]);
    SCENE = Object.assign({}, sc, { fr: FR });                   // geometry for picking is in css px either way
  });
  drawOver();
}
function invalidate(quick) {
  quickQ = quickQ || !!quick;
  if (!quick) quickQ = false;
  if (!rafQ) rafQ = requestAnimationFrame(() => { rafQ = 0; if (quickQ) renderQuick(); else renderFull(); quickQ = false; });
  clearTimeout(fullT);
  if (quick) fullT = setTimeout(() => invalidate(false), 120);
  saveHash();
}

/* switching on: blink, blink, on (the main page's timings), then a short warm-up.
   The frames are drawn at a lower density (about one layer pixel per css pixel) so even a slow machine keeps up,
   and every dark dip between two frames is shown, however short; the full picture follows at the end. */
const FLICK = [
  [[0, 0], [180, .9], [215, 0], [300, .25], [340, .5], [370, .3], [410, .6], [450, 1]],
  [[650, .85], [680, 0], [820, .35], [855, .12], [900, .6], [940, .2], [1060, 1]],
  [[1250, .85], [1280, 0], [1560, .3], [1595, .15], [1630, .4], [1670, .2], [1720, .75], [1760, 0], [2180, .9], [2220, 0], [2290, 1]],
];
const stepAt = (steps, t) => { let v = 0; for (const [at, l] of steps) if (t >= at) v = l; return v; };
// the darkest state between the last frame and this one, so a 30 ms dip is never skipped on a slow frame
const stepMin = (steps, t0, t1) => { let v = stepAt(steps, t1); for (const [at, l] of steps) if (at > t0 && at <= t1) v = Math.min(v, l); return v; };
const ease = t => 1 - Math.pow(1 - t, 3);
function stopAnim() { if (anim) { cancelAnimationFrame(anim); anim = 0; freePool('a:'); } }
function strike() {
  clearTimeout(fullT); if (rafQ) { cancelAnimationFrame(rafQ); rafQ = 0; }
  stopAnim();
  FR = frameNow(); sizeCanvases(FR);
  const G = geom(); if (!G || !G.items.length) { renderFull(); return; }
  // three sections left to right, like na · za · lux
  const order = G.items.map((it, i) => [i, (it.box.x0 + it.box.x1) / 2]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
  const n = Math.min(3, order.length), groups = [];
  for (let g = 0; g < n; g++) groups.push(order.slice(Math.round(g * order.length / n), Math.round((g + 1) * order.length / n)));
  const fa = Object.assign({}, FR, { k: Math.min(FR.k, Math.max(.75, FR.k * .5)), pre: 'a:' });
  let sc;
  try { sc = buildScene(fa, groups); } catch (_) { freePool('a:'); renderFull(); return; }
  SCENE = Object.assign({}, sc, { fr: FR });
  drawOver();
  const flick = n === 1 ? [FLICK[0]] : n === 2 ? [FLICK[0], FLICK[2]] : FLICK;
  const end = Math.max(...flick.map(f => f[f.length - 1][0])), WARM = 1600, t0 = performance.now();
  let last = -1;
  const frame = now => {
    const t = now - t0;
    let lv;
    if (RM.matches) lv = groups.map(() => ease(Math.min(1, t / 700)));
    else { const w = t > end ? .78 + .22 * ease(Math.min(1, (t - end) / WARM)) : .78; lv = flick.map(f => { const v = stepMin(f, last, t); return v * (v >= 1 ? w : 1); }); }
    last = t;
    if (t < (RM.matches ? 700 : end + WARM)) { viaPrev(sc, lv); anim = requestAnimationFrame(frame); }
    else { anim = 0; freePool('a:'); renderFull(); }
  };
  anim = requestAnimationFrame(frame);
}

/* ---------- picking a curve on the sign ---------- */
const pick = document.createElement('canvas').getContext('2d');
function hit(x, y) {
  const sc = SCENE; if (!sc || !sc.F || !sc.G) return -1;
  const { F, G } = sc, tol = F.T / 2 + 12;
  let best = -1, bestD = Infinity;
  if (G.kind === 'svg') {
    pick.setTransform(F.s, 0, 0, F.s, F.ox, F.oy); pick.lineWidth = (F.T + 24) / F.s; pick.lineCap = pick.lineJoin = 'round';
    for (let i = G.items.length - 1; i >= 0; i--) if (pick.isPointInStroke(G.items[i].path, x, y)) return i;
    for (let i = G.items.length - 1; i >= 0; i--) if (pick.isPointInPath(G.items[i].src || G.items[i].path, x, y)) return i;
    return -1;
  }
  G.items.forEach((it, i) => {
    const b = it.box, x0 = F.ox + b.x0 * F.s - tol, x1 = F.ox + b.x1 * F.s + tol, y0 = F.oy + b.y0 * F.s - tol, y1 = F.oy + b.y1 * F.s + tol;
    if (x < x0 || x > x1 || y < y0 || y > y1) return;
    const d = Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
// a part's name, as on its chip and its tag on the sign
const nameOf = i => { const G = geom(), it = G && G.items[i]; return !it ? '' : G.kind === 'text' ? it.ch.replace(/\s*\n\s*/g, ' ') : String(i + 1); };
function rrect(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
let HL = [];                                                       // the pieces the check line points at
/* ---------- the size step: a 175 cm person beside the sign, at true scale (a DOM SVG, never in the saved picture) ---------- */
const PER = { el: $('#person'), on: false, fx: null, h: 0, w: 0, x: 0, y: 0, hint: false, ok: false, VW: 269 };
fetch('person.svg?v=1').then(r => r.text()).then(t => {
  const vb = /viewBox="0 0 ([\d.]+) 1000"/.exec(t), d = /\sd="([^"]+)"/.exec(t); if (!d) return;
  if (vb) PER.VW = +vb[1];
  const W = PER.VW;
  PER.el.insertAdjacentHTML('afterbegin', `<svg viewBox="-20 -10 ${W + 40} 1040" preserveAspectRatio="none" aria-hidden="true">
<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5e554d"/><stop offset=".55" stop-color="#47403a"/><stop offset="1" stop-color="#36312d"/></linearGradient>
<radialGradient id="pf"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<filter id="ph" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="ps" x="-10%" y="-5%" width="120%" height="110%"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
<ellipse cx="${W / 2}" cy="996" rx="${W * .62}" ry="22" fill="url(#pf)"/>
<path class="rim" fill="none" stroke="#ffc48c" stroke-opacity=".22" stroke-width="10" filter="url(#ph)" d="${d[1]}"/>
<path fill="url(#pg)" filter="url(#ps)" d="${d[1]}"/>
<path fill="none" stroke="#a89a8c" stroke-opacity=".45" stroke-width="3" d="${d[1]}"/>
<path class="hit" fill="transparent" d="${d[1]}"/></svg>`);
  PER.ok = true; placePerson();
}).catch(() => {});
function placePerson() {
  const sc = SCENE, F = sc && sc.F, on = PER.ok && S.step === 4 && !!F && F.hz != null;
  if (on !== PER.on) {
    PER.on = on; PER.el.classList.toggle('on', on);
    if (on && !PER.hint) { PER.hint = true; PER.el.classList.add('hint'); setTimeout(() => PER.el.classList.remove('hint'), 5000); }
  }
  if (!on) return;
  const A = sc.fr.area, h = 175 * F.pc, w = h * (PER.VW + 40) / 1000, hh = h * 1040 / 1000;
  let fx = PER.fx;
  if (fx == null) {                                               // first: beside the sign, on its left if there is room
    let x = F.cx - F.signW / 2 - w * .7;
    if (x < A.x + w * .55) x = F.cx + F.signW / 2 + w * .7;
    if (x > A.x + A.w - w * .55) x = A.x + A.w * .14;
    fx = (x - A.x) / A.w;
  }
  const x = A.x + clamp(fx, 0, 1) * A.w;
  PER.x = clamp(x, A.x + w * .3, A.x + A.w - w * .3); PER.A = A;
  if (Math.abs(h - PER.h) > .2) { PER.h = h; PER.w = w; PER.el.style.width = w.toFixed(1) + 'px'; PER.el.style.height = hh.toFixed(1) + 'px'; }
  PER.y = F.hz - h * 1010 / 1000;
  PER.el.style.transform = `translate3d(${(PER.x - w / 2).toFixed(1)}px,${PER.y.toFixed(1)}px,0)`;
  PER.el.classList.toggle('day', S.wall === 'day');
  const t = PER.el.querySelector('.phint');
  if (t) {                                                        // the hint stays inside the screen
    const m = tr('Drag the person to compare'); if (t.textContent !== m) t.textContent = m;
    const hw = t.offsetWidth / 2, sh = clamp(PER.x, 10 + hw, innerWidth - 10 - hw) - PER.x;
    t.style.transform = `translateX(calc(-50% + ${sh.toFixed(1)}px))`;
  }
}
{
  let d0 = null;
  PER.el.addEventListener('pointerdown', e => {
    if (!e.target.closest('.hit')) return;
    e.preventDefault(); d0 = { x: e.clientX, px: PER.x };
    PER.el.classList.add('drag'); PER.el.classList.remove('hint');
    try { PER.el.setPointerCapture(e.pointerId); } catch (_) { /* old browser */ }
  });
  PER.el.addEventListener('pointermove', e => {
    if (!d0 || !PER.A) return;
    PER.fx = (d0.px + e.clientX - d0.x - PER.A.x) / PER.A.w; placePerson();
  });
  const up = () => { d0 = null; PER.el.classList.remove('drag'); };
  PER.el.addEventListener('pointerup', up); PER.el.addEventListener('pointercancel', up);
}
function drawOver() {
  placePerson();
  const k = FR ? FR.k : 1;
  octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, over.width, over.height);
  const sc = SCENE; if (!sc || !sc.F) return;
  const { F, G } = sc, pad = F.T / 2 + 10;
  // the pieces the check line means (while it is hovered, or after "Show"): a soft orange band round each
  if (shortOn && HL.length) {
    octx.save(); octx.setTransform(k * F.s, 0, 0, k * F.s, k * F.ox, k * F.oy); octx.lineCap = octx.lineJoin = 'round';
    const ps = HL.map(c => c.path || (c.pc && (c.pp || (c.pp = pathOf([c.pc], 0))))).filter(Boolean);
    octx.shadowColor = 'rgba(255,140,50,.9)'; octx.shadowBlur = 12 * k; octx.strokeStyle = 'rgba(255,164,92,.8)'; octx.lineWidth = (F.T + 16) / F.s;
    for (const p of ps) octx.stroke(p);
    octx.shadowBlur = 0; octx.globalCompositeOperation = 'destination-out'; octx.strokeStyle = '#000'; octx.lineWidth = (F.T + 5) / F.s;
    for (const p of ps) octx.stroke(p);
    octx.restore();
  }
  if (!sel.size || S.step !== 3) return;                         // (the halo belongs to the colour step)
  // the picked part: a soft dashed gold halo, with its name on a small tag
  octx.save(); octx.setTransform(k, 0, 0, k, 0, 0);
  const one = sel.size === 1;
  for (const i of sel) {
    const it = G.items[i]; if (!it) continue;
    const b = it.box, x0 = F.ox + b.x0 * F.s - pad, x1 = F.ox + b.x1 * F.s + pad, y0 = F.oy + b.y0 * F.s - pad, y1 = F.oy + b.y1 * F.s + pad;
    rrect(octx, x0, y0, x1 - x0, y1 - y0, Math.min(28, (y1 - y0) / 3));
    octx.setLineDash([]); octx.lineWidth = 7; octx.strokeStyle = 'rgba(255,190,120,.06)'; octx.stroke();
    octx.setLineDash([6, 5]); octx.lineWidth = 1.5; octx.strokeStyle = 'rgba(255,214,160,.72)';
    octx.shadowColor = 'rgba(255,160,80,.35)'; octx.shadowBlur = 14; octx.stroke(); octx.shadowBlur = 0;
    if (!one) continue;
    const name = nameOf(i); if (!name) continue;
    octx.setLineDash([]);
    octx.font = '500 11.5px Geist, system-ui, sans-serif'; octx.textAlign = 'center'; octx.textBaseline = 'middle';
    const tw = Math.min(octx.measureText(name).width, 220) + 20, cx = (x0 + x1) / 2, ty = Math.max(14, y0);
    rrect(octx, cx - tw / 2, ty - 11, tw, 22, 11);
    octx.fillStyle = '#2a2016'; octx.fill(); octx.lineWidth = 1; octx.strokeStyle = 'rgba(255,197,138,.4)'; octx.stroke();
    octx.fillStyle = '#ffe2c4'; octx.fillText(name.length > 26 ? name.slice(0, 25) + '…' : name, cx, ty + .5);
  }
  octx.restore();
}
/* ---------- the tilt: drag the wall and the view turns a little round the sign (up to 18° sideways, 8° up and
   down), then eases back after a short rest. Only CSS transforms on the layers already drawn (no redraw per frame):
   #plane turns the wall, the tube layer and its pick layer stand 7 cm in front of it (translateZ, scaled back so the
   front view is unchanged), so the tube shifts against its shadow and its light on the wall. ---------- */
const VIEW = $('#view'), PLANE = $('#plane'), TMAX = { y: 18, x: 8 }, DEG = Math.PI / 180;
const TL = { ux: 0, uy: 0, ry: 0, rx: 0, on: false, raf: 0, backT: 0, dev: null, used: false };
const soft = (u, m) => m * Math.tanh(u / m);                        // a soft end stop, never a hard one
// the smallest zoom that keeps the visible screen (V: not what the panel covers) filled by the turned wall:
// no frame and no gap at the edges
function tiltCover(W, H, ox, oy, P, ry, rx, V) {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
  const C = [[-ox, -oy], [W - ox, -oy], [W - ox, H - oy], [-ox, H - oy]];
  const quad = s => C.map(([x, y]) => { x *= s; y *= s; const z1 = -x * sy, x1 = x * cy, y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx, f = P / Math.max(1, P - z2); return [x1 * f, y2 * f]; });
  const inside = (q, [px, py]) => { let sg = 0; for (let i = 0; i < 4; i++) { const [ax, ay] = q[i], [bx, by] = q[(i + 1) % 4], c = (bx - ax) * (py - ay) - (by - ay) * (px - ax); if (c * sg < 0) return false; if (c) sg = Math.sign(c); } return true; };
  const T = [[V.x0 - ox, V.y0 - oy], [V.x1 - ox, V.y0 - oy], [V.x1 - ox, V.y1 - oy], [V.x0 - ox, V.y1 - oy]], ok = s => { const q = quad(s); return T.every(p => inside(q, p)); };
  let lo = 1, hi = 2;
  if (ok(1)) return 1;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return hi * 1.004;
}
function tiltApply() {
  TL.ry = soft(TL.uy, TMAX.y); TL.rx = soft(TL.ux, TMAX.x);
  const on = Math.abs(TL.ry) > .03 || Math.abs(TL.rx) > .03;
  if (!on) {
    if (TL.on) { TL.on = false; VIEW.classList.remove('tilt'); for (const el of [VIEW, PLANE, tubeC, over]) el.removeAttribute('style'); }
    return;
  }
  const W = innerWidth, H = innerHeight, F = SCENE && SCENE.F;
  const ox = F ? F.cx : W / 2, oy = F ? F.cy : H / 2, P = Math.max(W, H) * 1.6;
  const pr = panel.getBoundingClientRect(), V = { x0: 0, y0: 0, x1: W, y1: H };   // (the panel is near opaque: no need to fill behind it)
  if (W > 720) { if (pr.left > W * .4 && pr.top < H * .2 && pr.bottom > H * .8) V.x1 = Math.min(W, pr.left + 24); }
  else if (!panel.classList.contains('closed') && pr.top > H * .25) V.y1 = Math.min(H, pr.top + 24);
  const d = F && F.pc > 0 ? clamp(7 * F.pc, 4, 90) : 24;            // the tube's 7 cm stand-off, at the sign's scale
  const s = tiltCover(W, H, ox, oy, P, TL.ry * DEG, TL.rx * DEG, V), o = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
  if (!TL.on) { TL.on = true; VIEW.classList.add('tilt'); }
  VIEW.style.perspective = P.toFixed(0) + 'px'; VIEW.style.perspectiveOrigin = o;
  PLANE.style.transformOrigin = o;
  PLANE.style.transform = `rotateX(${TL.rx.toFixed(3)}deg) rotateY(${TL.ry.toFixed(3)}deg) scale(${s.toFixed(4)})`;
  const f = `translateZ(${d.toFixed(1)}px) scale(${((P - d) / P).toFixed(5)})`;
  for (const el of [tubeC, over]) { el.style.transformOrigin = o; el.style.transform = f; }
}
function tiltBack(delay) {                                         // let go: after a short rest it eases back
  clearTimeout(TL.backT); cancelAnimationFrame(TL.raf);
  TL.backT = setTimeout(() => {
    let t0 = performance.now();
    const step = now => {
      const k = Math.exp(-(now - t0) / (RM.matches ? 60 : 420)); t0 = now;
      TL.ux *= k; TL.uy *= k;
      if (Math.abs(TL.ux) < .02 && Math.abs(TL.uy) < .02) { TL.ux = TL.uy = 0; tiltApply(); TL.raf = 0; TL.backT = 0; if (TL.dev) TL.dev.x = TL.dev.y = 0; return; }
      tiltApply(); TL.raf = requestAnimationFrame(step);
    };
    TL.raf = requestAnimationFrame(step);
  }, delay);
}
const tiltSet = (ux, uy) => {
  TL.ux = ux; TL.uy = uy;
  if (!TL.raf) TL.raf = requestAnimationFrame(() => { TL.raf = 0; tiltApply(); });
};
addEventListener('resize', () => { if (TL.on) tiltApply(); });
// a small hint, once: shown a few seconds in, if the toast is free and the wall was never dragged
try { TL.used = localStorage.getItem('nzx-tilt') === '1'; } catch (_) { /* storage blocked */ }
setTimeout(() => {
  if (TL.used || $('#status').classList.contains('on')) return;
  TL.used = true; try { localStorage.setItem('nzx-tilt', '1'); } catch (_) { /* blocked */ }
  status('Drag the wall to tilt');
}, 4500);
/* phones: a small tilt with the phone itself, only where it needs no permission (not on iOS, which would ask) */
if (matchMedia('(pointer:coarse)').matches && !RM.matches && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function') {
  addEventListener('deviceorientation', e => {
    if (e.beta == null || e.gamma == null || down) return;
    if (!TL.dev) { TL.dev = { b: e.beta, g: e.gamma, x: 0, y: 0 }; return; }
    const D = TL.dev, ty = clamp((e.gamma - D.g) * .35, -7, 7), tx = clamp(-(e.beta - D.b) * .25, -3.5, 3.5);
    D.y += (ty - D.y) * .12; D.x += (tx - D.x) * .12;               // smooth out the sensor's jitter
    D.g += (e.gamma - D.g) * .004; D.b += (e.beta - D.b) * .004;     // and slowly take a new resting hold
    if (TL.backT || Math.abs(D.y - TL.uy) + Math.abs(D.x - TL.ux) < .05) return;
    tiltSet(D.x, D.y);
  });
}

/* tap on the sign = a shortcut, never the only way: it picks that part and opens the colours with it.
   Tap on the empty wall = the whole sign again. A drag (more than a few px) turns the view instead. */
let down = null;
over.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  down = { x: e.clientX, y: e.clientY, ux: TL.ux, uy: TL.uy, id: e.pointerId, drag: false };
  clearTimeout(TL.backT); TL.backT = 0; cancelAnimationFrame(TL.raf); TL.raf = 0;
});
over.addEventListener('pointermove', e => {
  if (!down || e.pointerId !== down.id) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (!down.drag) {
    if (Math.hypot(dx, dy) < 8) return;
    down.drag = true; over.classList.add('grabbing');
    try { over.setPointerCapture(e.pointerId); } catch (_) { /* old browser */ }
    if (!TL.used) { TL.used = true; try { localStorage.setItem('nzx-tilt', '1'); } catch (_) { /* blocked */ } }
  }
  const u = 26 / Math.max(260, Math.min(innerWidth, 900));         // degrees per px: half a screen is about the full turn
  tiltSet(down.ux - dy * u * .7, down.uy + dx * u);
});
const tiltEnd = e => {
  if (!down || e.pointerId !== down.id) return false;
  const was = down.drag; down = null; over.classList.remove('grabbing');
  if (was || TL.on) tiltBack(was ? 1500 : 2500);
  return was;
};
over.addEventListener('pointercancel', tiltEnd);
over.addEventListener('pointerup', e => {
  if (!down) return;
  if (tiltEnd(e)) return;
  // while tilted, offsetX/Y are the point on the (turned) sign layer itself
  const px = TL.on ? e.offsetX : e.clientX, py = TL.on ? e.offsetY : e.clientY;
  const i = hit(px, py), multi = e.shiftKey || e.ctrlKey || e.metaKey;
  if (i < 0) { if (!multi && sel.size) { sel.clear(); drawOver(); ui(); } return; }
  if (multi) { sel.has(i) ? sel.delete(i) : sel.add(i); }
  else { sel.clear(); sel.add(i); }
  tipDone();
  if (panel.classList.contains('closed')) setSheet(true);
  drawOver();
  if (S.step !== 3 || S.sub) go(3, false, false); else ui();
  if (!multi) status(tf('“{n}” selected · now tap a colour', { n: nameOf(i) }), null, true);
});

/* ---------- controls ---------- */
const targets = () => { const n = (geom() || { items: [] }).items.length; return sel.size ? [...sel].filter(i => i < n) : [...Array(n).keys()]; };
function ensureProps() {
  const G = geom(), n = G ? G.items.length : 0, pr = props(), Pp = P();
  while (pr.length < n) {                                          // a new strip starts with its first letter's colour
    const row = G.strip && G.src.rows[pr.length], from = row && S.tc[row.idx[0]];
    const last = from || (pr.length ? pr[pr.length - 1] : null);
    pr.push({ c: last ? last.c : defCol(Pp), s: last ? last.s : 100, on: true });
  }
  for (const i of [...sel]) if (i >= n) sel.delete(i);
}
function setProp(key, v, quick) {
  ensureProps();
  const pr = props();
  for (const i of targets()) pr[i][key] = v;
  ui(); invalidate(quick);
}
// a template from the dictionaries: tf('Next: {step}', { step: … })
const tf = (k, v) => tr(k).replace(/\{(\w+)\}/g, (_, x) => v[x] != null ? v[x] : '');

/* ---------- messages: toasts over the stage (never in the panel, so nothing in it moves) ---------- */
let statusT = 0;
function toast(text, act) {
  const el = $('#status'), sp = el.querySelector('span'), b = el.querySelector('button');
  clearTimeout(statusT);
  if (!text) { el.classList.remove('on'); return; }
  sp.textContent = text;
  b.hidden = !act;
  if (act) { b.textContent = act.label; b.onclick = () => { toast(''); act.fn(); }; }
  const pr = panel.getBoundingClientRect();
  if (innerWidth <= 720) { el.style.left = '50%'; el.style.top = 'auto'; el.style.bottom = Math.round(innerHeight - pr.top + 12) + 'px'; }
  else { const right = pr.left > innerWidth * .4 ? pr.left : innerWidth; el.style.left = Math.round(right / 2) + 'px'; el.style.top = ''; el.style.bottom = ''; }
  el.classList.add('on');
  statusT = setTimeout(() => el.classList.remove('on'), 6000);
}
function status(msg, act, done) { toast(msg ? (done ? msg : tr(msg)) : '', act); }

/* ---------- step 2: the font tiles, each with the client's own text ---------- */
const FNAME = { nzx: 'NAZALUX handwriting', tilt: 'Tilt Neon', neon: 'Neonderthaw', yell: 'Yellowtail', paci: 'Pacifico', jos: 'Josefin' };
const fontLabel = () => S.font === 'own' && S.own ? S.own.name : S.font === 'nzx' ? tr(FNAME.nzx) : FNAME[S.font] || S.font;
const sampleText = () => {
  const l = (S.text.split('\n').find(x => x.trim()) || '').trim(), g = graphemes(l).map(x => x[1]);
  return g.length ? g.slice(0, 12).join('') + (g.length > 12 ? '…' : '') : 'Café Luna';
};
// the client's text in the NAZALUX handwriting, as a little line (the logo itself for "nazalux")
function nzSample() {
  const L = logoBase(), logo = { d: L.d, box: L.box };
  const t = sampleText().replace('…', '');
  if (t.toLowerCase() === LOGO_WORD || !(window.NZSCRIPT && NZSCRIPT.glyphs)) return logo;
  try {
    const r = NZS.line(t, 0, 0, { n: 0 }, {}), f = v => v.map(x => +x.toFixed(1)).join(' ');
    let d = '', b = null;
    for (const segs of [...r.chains, ...r.extras.flatMap(x => x.lit)]) {
      if (!segs || !segs.length) continue;
      const e = NZS.extent(segs); b = b ? union([b, e]) : e;
      d += `M${f(segs[0].p0)}` + segs.map(s => `C${f(s.c1)} ${f(s.c2)} ${f(s.p3)}`).join('');
    }
    return d && b ? { d, box: b } : logo;
  } catch (_) { return logo; }
}
function fontButtons() {
  const box = $('#fonts'); box.textContent = '';
  const mk = f => {
    const b = document.createElement('button'), n = document.createElement('span');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.font = f.id;
    n.className = 'n';
    if (f.logo) {
      b.className = 'nz';
      b.innerHTML = '<svg class="s" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><path/></svg>';
      n.textContent = FNAME.nzx;
      b.setAttribute('aria-label', FNAME.nzx);
    } else {
      const s = document.createElement('span');
      s.className = 's'; s.setAttribute('data-noi18n', ''); s.setAttribute('aria-hidden', 'true');
      s.style.fontFamily = `"${f.fam}", sans-serif`; s.style.fontWeight = f.wt;
      b.appendChild(s);
      n.textContent = f.id === 'own' ? f.label : FNAME[f.id] || f.fam; n.setAttribute('data-noi18n', '');
      b.setAttribute('aria-label', n.textContent); b.setAttribute('data-noi18n', '');
    }
    b.appendChild(n);
    b.addEventListener('click', () => chooseFont(f.id));
    return b;
  };
  for (const f of FONTS) box.appendChild(mk(f));
  if (S.own) box.appendChild(mk({ id: 'own', fam: S.own.fam, wt: 400, label: S.own.name }));
  else {                                                           // "+ Your own font": opens the file picker
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'add';
    b.innerHTML = '<span class="s" aria-hidden="true" data-noi18n>+</span><span class="n">Your own font</span>';
    b.addEventListener('click', () => $('#fontfile').click());
    box.appendChild(b);
  }
  tilesText();
}
function tilesText() {
  const t = sampleText();
  for (const s of $$('#fonts [data-font] span.s')) s.textContent = t;
  const svg = $('#fonts .nz svg');
  if (svg) {
    const L = nzSample(), b = L.box, h = Math.max(b.y1 - b.y0, 40), p = h * .12;
    svg.setAttribute('viewBox', `${b.x0 - p} ${b.y0 - p} ${b.x1 - b.x0 + 2 * p} ${b.y1 - b.y0 + 2 * p}`);
    svg.style.strokeWidth = (h * .075).toFixed(2);
    svg.firstChild.setAttribute('d', L.d);
  }
  fitFonts();
}
// every sample fits its tile: a long one is set smaller (once its font is in, and when the step opens)
function fitFonts() {
  for (const s of $$('#fonts [data-font] span.s')) {
    s.style.fontSize = '';
    const b = s.parentElement; if (!b.clientWidth) continue;
    const cs = getComputedStyle(s), room = b.clientWidth - 16;
    let px = parseFloat(cs.fontSize); const base = px;
    const wide = () => { meas.font = `${cs.fontWeight} ${px}px ${cs.fontFamily}`; return meas.measureText(s.textContent).width > room; };
    for (let g = 0; g < 24 && px > 9 && wide(); g++) px -= 1;
    if (px !== base) s.style.fontSize = px + 'px';
  }
}
let tileT = 0;
async function loadFont(f) {
  if (f.id === 'own') return;
  try { await Promise.race([document.fonts.load(`${f.wt} 100px "${f.fam}"`, S.text || 'Hello'), new Promise(r => setTimeout(r, 3000))]); } catch (_) { /* fallback font */ }
}
// fonts that are only built one way: the other line style stays in place, greyed, with the reason
function lineFix() {
  if (S.mode !== 'text') return null;
  if (S.font === 'nzx') return { style: 'solid', why: 'The NAZALUX handwriting is always one line.' };
  if (S.font === 'jos') return { style: 'outline', why: 'We always build this font outlined.' };
  if (S.font === 'paci') return { style: 'solid', why: 'We always build this font as one line.' };
  return null;
}
let userStyle = 'solid';
// each word of the text as [first letter index, letters] (the lettering's parts are letters, the handwriting's are words)
const wordSpans = () => { const at = []; let li = 0; for (const l of S.text.split('\n').slice(0, 3)) for (const w of l.split(/\s+/).filter(Boolean)) { const n = letterCount(w); if (n) { at.push([li, n]); li += n; } } return at; };
async function chooseFont(id) {
  const f = fontOf(id), was = logoOn(), wasScript = S.font === 'nzx';
  if (f.id !== S.font) sel.clear();                              // the parts change (words, letters)
  S.font = f.id;
  // the colours go along: a word's colour onto its letters, or a word takes its first letter's colour
  if (!was && !logoOn() && S.tc.length && wasScript !== (S.font === 'nzx')) {
    const ws = wordSpans(), tc = S.tc, at = i => Object.assign({}, tc[Math.min(i, tc.length - 1)]);
    if (wasScript) { const out = []; ws.forEach(([s, n], wi) => { for (let k = 0; k < n; k++) out[s + k] = at(wi); }); if (out.length) S.tc = out.slice(0, 40); }
    else if (ws.length) S.tc = ws.map(([s]) => at(s));
  }
  const fx = lineFix();
  S.style = fx ? fx.style : f.id === 'own' ? (S.own && S.own.style) || 'solid' : userStyle;
  presetSwitch(was);
  await loadFont(f); unGeo(); ensureProps(); ui(); invalidate(); scriptNote();
}
// letters the handwriting does not have yet are left out, with a short note
function scriptNote() {
  if (!scriptOn()) return;
  const G = geom(); if (G && G.missing && G.missing.length) status(tr('Not in our handwriting yet, left out:') + ' ' + G.missing.join(' '), null, true);
}
// in and out of the logo: its colour and strength go along (the logo is one part; text starts with it on every letter)
function presetSwitch(was) {
  const now = logoOn(); if (now === was) return;
  sel.clear();
  if (now) { const c = (S.strip && S.style === 'solid' ? S.tl : S.tc)[0]; S.lp = c ? [Object.assign({}, c)] : []; }
  else { const c = S.lp[0]; S.tc = c ? [Object.assign({}, c)] : []; S.tl = c ? [Object.assign({}, c)] : []; }
}

const langNow = () => (window.nzI18n && nzI18n.lang) || '';
// "About 4.8 m of neon." (a decimal comma in French and Italian), for the panel and the message alike
const fmtLen = m => tr(`About ${m < 10 ? m.toFixed(1) : Math.round(m)} m of neon.`).replace(/(\d)\.(\d)/, ['fr', 'it'].includes(langNow()) ? '$1,$2' : '$1.$2');

/* ---------- step 3: applies to, the 7 named colours, the white tone ---------- */
function chips() {
  const G = geom(), box = $('#chips'), pr = props();
  const sig = [S.mode, G ? G.kind : '', G && G.strip ? 'strip' : '', G ? G.items.map(it => it.ch || '').join('\u0001') : '', G ? G.items.length : 0].join('|');
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig; box.textContent = '';
    const all = document.createElement('button');
    all.type = 'button'; all.className = 'all'; all.textContent = S.mode === 'svg' ? 'Whole logo' : 'Whole sign';
    all.addEventListener('click', () => { sel.clear(); drawOver(); ui(); });
    box.appendChild(all);
    if (G) G.items.forEach((it, i) => {
      const b = document.createElement('button'), lb = nameOf(i);
      b.type = 'button'; b.setAttribute('data-noi18n', ''); b.dataset.i = i;
      b.append(document.createElement('i'), document.createTextNode(lb.length > 16 ? lb.slice(0, 15) + '…' : lb));
      b.addEventListener('click', e => {
        if (e.shiftKey || e.ctrlKey || e.metaKey) { sel.has(i) ? sel.delete(i) : sel.add(i); }
        else if (sel.size === 1 && sel.has(i)) sel.clear();
        else { sel.clear(); sel.add(i); }
        drawOver(); ui();
      });
      box.appendChild(b);
    });
  }
  const all = box.querySelector('.all'); if (all) all.setAttribute('aria-pressed', String(!sel.size));
  if (!G) return;
  for (const b of box.querySelectorAll('[data-i]')) {
    const i = +b.dataset.i, it = G.items[i], c = pr[i]; if (!it) continue;
    b.setAttribute('aria-label', nameOf(i) + ' · ' + (c ? colName(c.c) : ''));
    b.setAttribute('aria-pressed', String(sel.has(i)));
    if (c) { b.style.setProperty('--c', toHex(rgbOf(c.c))); b.style.setProperty('--o', c.on ? .35 + .65 * c.s / 100 : .15); }
  }
}
const COLS = [['white', 'White'], ['yellow', 'Yellow'], ['orange', 'Orange'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue'], ['rgb', 'Any colour']];
const TONES = [2700, 4000, 6000];
const famOf = id => !id ? null : id[0] === 'K' ? 'white' : id[0] === '#' ? 'rgb' : id;
const S12 = PROFILES.find(p => p.id === 's12');
// the tube the colours are offered for: with "NAZALUX picks" every colour of the standard tube
const availP = () => S.tube === 'auto' ? S12 : P();
const canMake = (Pp, fam) => fam === 'white' ? Pp.whites.length > 0 : fam === 'rgb' ? !!Pp.rgb : Pp.cols.includes(fam);
const canMakeId = (Pp, id) => canMake(Pp, famOf(id));
let lastK = 2700;
function buildSwatches() {
  const box = $('#swatches'); if (box.childElementCount) return;
  for (const [id, name] of COLS) {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.c = id; if (id === 'rgb') b.className = 'rgb';
    b.innerHTML = `<span class="d" aria-hidden="true"></span><span class="t">${name}</span>`;
    if (own(NAMED, id)) b.style.setProperty('--c', toHex(NAMED[id]));
    b.addEventListener('click', () => pickColour(id));
    box.appendChild(b);
  }
  const inp = document.createElement('input');
  inp.type = 'color'; inp.id = 'rgbpick'; inp.value = '#ff4fa0'; inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true');
  inp.addEventListener('input', () => setProp('c', inp.value.toLowerCase(), true));
  inp.addEventListener('change', () => invalidate(false));
  box.appendChild(inp);
  $$('#tones [data-k]').forEach(b => { b.style.setProperty('--c', toHex(white(+b.dataset.k))); b.addEventListener('click', () => pickTone(+b.dataset.k)); });
}
function pickColour(id) {
  const b = $(`#swatches [data-c="${id}"]`);
  if (b && b.getAttribute('aria-disabled') === 'true') { status('Crossed out: not made in this tube.'); return; }
  const Pp = availP();
  if (id === 'white') setProp('c', nearWhite(Pp, lastK));
  else if (id === 'rgb') {
    const inp = $('#rgbpick');
    setProp('c', inp.value.toLowerCase());
    try { if (inp.showPicker) inp.showPicker(); else inp.click(); } catch (_) { try { inp.click(); } catch (e) { /* no picker */ } }
  } else setProp('c', id);
}
function pickTone(K) {
  if ($('#tones').getAttribute('aria-disabled') === 'true') return;
  lastK = K; setProp('c', nearWhite(availP(), K));
}
function swatches(cur) {
  const Pp = availP(), fam = famOf(cur);
  let crossed = false;
  for (const b of $$('#swatches [data-c]')) {
    const id = b.dataset.c, ok = canMake(Pp, id), on = fam === id;
    b.setAttribute('aria-checked', String(on)); b.tabIndex = on || (!fam && id === 'white') ? 0 : -1;
    if (ok) b.removeAttribute('aria-disabled'); else { b.setAttribute('aria-disabled', 'true'); crossed = true; }
    b.title = ok ? '' : tr('Crossed out: not made in this tube.');
    if (id === 'white') b.style.setProperty('--c', toHex(white(fam === 'white' ? +cur.slice(1) : lastK)));
  }
  const inp = $('#rgbpick');
  if (fam === 'rgb' && document.activeElement !== inp && inp.value.toLowerCase() !== cur) inp.value = cur;
  const hint = $('#colhint');
  hint.textContent = crossed ? tr('Crossed out: not made in this tube.') : fam === 'rgb' ? tr('RGB tube: changes colour by remote, pink and purple too.') : '';
  // the white tone: Warm / Neutral / Cool, only while white is picked
  const tones = $('#tones'), isW = fam === 'white';
  if (isW) { tones.removeAttribute('aria-disabled'); lastK = +cur.slice(1); } else tones.setAttribute('aria-disabled', 'true');
  const k = isW ? TONES.reduce((a, t) => Math.abs(t - lastK) < Math.abs(a - lastK) ? t : a) : TONES.reduce((a, t) => Math.abs(t - lastK) < Math.abs(a - lastK) ? t : a);
  $$('#tones [data-k]').forEach(b => { const c = +b.dataset.k === k; b.setAttribute('aria-checked', String(c)); b.tabIndex = c && isW ? 0 : -1; });
}

/* ---------- step 4: the tube (NAZALUX picks by default; the client can choose on the "More options" page) ---------- */
const TUBE_MAIN = [['s6', 'Fine · 6 mm', 'for small signs and fine lettering', 1.6], ['s12', 'Standard · 12 mm', 'right for almost everything', 3.2],
  ['s16', 'Bold · 16 mm', 'for big signs, seen from far', 4.4], ['r23', 'Round · Ø 23 mm', 'glows all round, e.g. hanging in a window', 6]];
function buildTubes() {
  const box = $('#tubes'); if (box.childElementCount) return;
  const add = (id, title, sub, w, extra) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.tube = id;
    if (extra) { b.hidden = true; b.dataset.extra = '1'; }
    b.innerHTML = (id === 'auto' ? '<svg viewBox="0 0 54 24" aria-hidden="true"><text x="2" y="17">auto</text></svg>'
      : `<svg viewBox="0 0 54 24" aria-hidden="true"><path d="M3 16c10-12 20-12 26-4s14 8 22-4" stroke-width="${w}" style="filter:drop-shadow(0 0 ${(2 + w / 2).toFixed(1)}px rgba(255,140,60,.8))"/></svg>`) +
      '<div><span class="tt"></span><small></small></div>' + (id === 'auto' ? '<em>recommended</em>' : '');
    b.querySelector('.tt').textContent = title;
    if (sub) b.querySelector('small').textContent = sub; else b.querySelector('small').remove();
    b.addEventListener('click', () => setTube(id));
    box.appendChild(b);
  };
  add('auto', 'NAZALUX picks the right one', '', 0);
  for (const t of TUBE_MAIN) add(...t);
  for (const p of PROFILES) if (!TUBE_MAIN.some(t => t[0] === p.id)) add(p.id, p.name + ' · ' + p.size, BEND[p.bend], Math.max(1, p.w / 4), true);
}
const snapCols = Pp => { let moved = false; for (const arr of [S.tc, S.sc, S.tl, S.lp]) for (const c of arr) { const n = nearest(Pp, c.c); if (n !== c.c) { c.c = n; moved = true; } } return moved; };
function setTube(id) {
  S.tube = id;
  if (id !== 'auto') { S.profile = id; if (snapCols(P())) status('Some colours are not made in this tube. They now show the closest one.'); }
  ui(); invalidate();
}
$('#tall').addEventListener('click', () => { $$('#tubes [data-extra]').forEach(b => { b.hidden = false; }); $('#tall').hidden = true; });
/* "NAZALUX picks the right one": the standard tube, unless pieces are shorter than its cut length; then the finest
   tube that clears them and still makes every colour used. None: the standard tube, and the check line says so. */
let autoFix = 0, autoShort = [];
function autoTube() {
  autoFix = 0; autoShort = [];
  if (S.tube !== 'auto') { if (S.profile !== S.tube && PROFILES.some(p => p.id === S.tube)) S.profile = S.tube; return; }
  const G = geom();
  let pickP = S12;
  if (G && G.items && G.items.length) {
    // (only real letter strokes count: dots, accents and short end pieces we adjust at the bench, the tube stays)
    const s0 = shortCheck(G, S12);
    if (hardOf(G, s0).length) {
      const used = props().slice(0, G.items.length).map(c => c.c);
      const cands = PROFILES.filter(p => p.id !== 's12' && p.id !== 'r23' && used.every(c => canMakeId(p, c)))
        .sort((a, b) => a.w - b.w || (a.bend === 'side' ? -1 : 1) - (b.bend === 'side' ? -1 : 1));
      const ok = cands.find(p => !hardOf(G, shortCheck(G, p)).length);
      if (ok) { pickP = ok; autoFix = s0.length; autoShort = s0; }
    }
  }
  if (S.profile !== pickP.id) { S.profile = pickP.id; snapCols(pickP); }
}

/* ---------- the check line (footer): ok / we adjust small details / too small ---------- */
const MINOR = /^(the dots? on|the accent on|the bar on|a dot|the ring of|the stroke of)$/;
const isMinor = c => !!((c.pc && c.pc.dot) || (c.label && typeof c.label === 'object' && MINOR.test(c.label.k)));
// the real letter strokes among the short pieces: in a font's letters, a short piece beside a long one (an accent, a
// dot, an end) is a small detail; a letter made only of short pieces is not. Logos and the handwriting: by their labels.
function hardOf(G, list) {
  if (!list.length) return [];
  const letters = !!(G && G.kind === 'text' && !G.script && !G.strip && !G.logo), cnt = new Map();
  for (const c of list) cnt.set(c.i, (cnt.get(c.i) || 0) + 1);
  return list.filter(c => !isMinor(c) && !(letters && G.items[c.i] && (G.items[c.i].chk || []).length > cnt.get(c.i)));
}
let checkSt = 'ok';
function checkLine() {
  const el = $('#check'), t = $('#checkt'), b = $('#checkb'), G = geom();
  let st = 'ok', txt = '', btn = '';
  HL = [];
  if (S.step === 5 && S.mode === 'svg' && S.svg) { st = 'attach'; txt = tr('Please attach your logo file to the message.'); }
  else if (!G || !G.items || !G.items.length) st = 'none';
  else if (!SHORT.length && !autoFix) txt = tr('Can be made as shown.');
  else {
    const hard = hardOf(G, SHORT);
    if (hard.length) {
      st = 'block'; HL = hard; btn = tr('Make it bigger');
      txt = tf(hard.length === 1 ? '{n} part too small for neon at {w} cm' : '{n} parts too small for neon at {w} cm', { n: hard.length, w: S.width });
    } else {
      const n = SHORT.length || autoFix;
      st = 'adj'; HL = SHORT.length ? SHORT : autoShort; btn = tr('Show');
      txt = tf(n === 1 ? 'Can be made · we adjust {n} small detail' : 'Can be made · we adjust {n} small details', { n });
    }
  }
  if (!HL.length && shortOn) shortOn = false;
  el.className = 'check ' + st + (shortOn ? ' on' : '');
  t.textContent = txt; b.hidden = !btn; b.textContent = btn; checkSt = st;
}
const hlNames = () => { const names = [...new Set(HL.map(c => String(c.label)))]; return names.slice(0, 4).join(', ') + (names.length > 4 ? ', …' : ''); };
function setShort(v) { if (shortOn === v) return; shortOn = v && HL.length > 0; $('#check').classList.toggle('on', shortOn); drawOver(); }
// the smallest width (in 5 cm steps) at which the real letter strokes clear the tube's cut length and bend
function bigger() {
  const G = geom(); if (!G || !G.box) return;
  const Pp = P(), mmU = 10 * S.width / Math.max(G.box.x1 - G.box.x0, 1e-3), minMm = Math.max(Pp.cutMm || 0, 2 * Pp.w);
  let need = S.width;
  for (const c of hardOf(G, SHORT)) {
    if (c.short && c.len > 0) need = Math.max(need, S.width * minMm / (c.len * mmU));
    if (c.tight && c.ring > 0) need = Math.max(need, S.width * Pp.bendMm / (c.ring * mmU));
  }
  const w = clamp(Math.ceil(need * 1.03 / 5) * 5, 30, 300);
  S.width = w === S.width ? clamp(w + 5, 30, 300) : w;
  setShort(false); ui(); invalidate();
}
{
  const ck = $('#check');
  ck.addEventListener('mouseenter', () => { if (checkSt === 'adj' || checkSt === 'block') setShort(true); });
  ck.addEventListener('mouseleave', () => setShort(false));
  $('#checkb').addEventListener('click', () => {
    if (checkSt === 'block') { bigger(); return; }
    if (checkSt === 'adj') { setShort(true); status(tr('We adjust these small details:') + ' ' + hlNames(), null, true); }
  });
}

/* ---------- the steps ---------- */
const STEPN = ['Text', 'Style', 'Colour', 'Size', 'Send'];
let visited = new Set([1]);
function showStep(focus) {
  let cur = null;
  for (const sec of $$('#steps .step')) {
    const on = +sec.dataset.step === S.step && sec.hasAttribute('data-sub') === !!S.sub;
    sec.hidden = !on; if (on) cur = sec;
  }
  if (cur && focus) { const h = cur.querySelector('h2'); if (h) try { h.focus({ preventScroll: true }); } catch (_) { h.focus(); } }
  return cur;
}
function go(n, sub, focus = true) {
  n = clamp(n | 0, 1, 5);
  const changed = n !== S.step || !!sub !== !!S.sub, prevStep = S.step;
  S.step = n; S.sub = sub ? 1 : 0; visited.add(n);
  if (changed && shortOn) shortOn = false;
  const cur = showStep(focus && changed);
  if (changed) { if ((n === 4) !== (prevStep === 4)) invalidate(); else drawOver(); }
  if (changed && cur) { const pb = cur.querySelector('.pbody'); if (pb) pb.scrollTop = 0; }
  if (n === 2) requestAnimationFrame(fitFonts);
  ui(); saveHash();
}
$$('#prog [data-go], .sum [data-go]').forEach(b => b.addEventListener('click', () => { if (panel.classList.contains('closed')) setSheet(true); go(+b.dataset.go); }));
$$('.more[data-sub]').forEach(b => b.addEventListener('click', () => go(+b.dataset.sub, true)));
$$('.subback').forEach(b => b.addEventListener('click', () => go(+b.dataset.back)));
$('#back').addEventListener('click', () => { if (S.sub) go(S.step); else if (S.step > 1) go(S.step - 1); });
$('#next').addEventListener('click', () => go(S.step >= 4 ? 5 : S.step + 1));
$('#sendnow').addEventListener('click', () => go(5));

/* ---------- the panel, brought up to date (nothing is inserted or removed: things are greyed, with a reason) ---------- */
function setRange(el) { const p = (el.value - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', p + '%'); }
const radio = (q, d, v) => {
  const bs = $$(q); let any = false;
  bs.forEach(b => { const c = b.dataset[d] === v; b.setAttribute('aria-checked', String(c)); b.tabIndex = c ? 0 : -1; any = any || c; });
  if (!any && bs[0]) bs[0].tabIndex = 0;
};
const dis = (el, on) => { if (on) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled'); };
const sizeH = G => G && G.box ? Math.round(S.width * (G.box.y1 - G.box.y0) / Math.max(1e-3, G.box.x1 - G.box.x0)) : 0;
const WALLN = { dark: 'Dark wall', concrete: 'Concrete', day: 'Daylight', brick: 'Brick' };
const colLabel = id => id[0] === 'K' ? tr('White') + ' ' + id.slice(1) + ' K' : id[0] === '#' ? tr('Any colour') + ' (RGB ' + id + ')' : tr(NAMES[id] || id);
function colourText(G) {
  const pr = props().slice(0, G ? G.items.length : 0); if (!pr.length) return '';
  const lit = pr.filter(c => c.on && c.s > 0);
  const all = [...new Set(lit.map(c => colLabel(c.c)))];
  if (all.length <= 1) return all[0] || tr('off');
  const lab = c => c.on && c.s > 0 ? colLabel(c.c) : tr('off');
  if (G.kind !== 'text') return pr.map((c, i) => nameOf(i) + ': ' + lab(c)).join(', ');
  // lettering: neighbours in the same colour go together ("Café: Green, Luna: Blue", not letter by letter)
  const perLetter = !scriptOn() && !stripOn(), wb = new Set(perLetter ? wordSpans().map(w => w[0]) : []), runs = [];
  pr.forEach((c, i) => { const l = lab(c), r = runs[runs.length - 1]; if (r && r.l === l) r.n += (!perLetter || wb.has(i) ? ' ' : '') + nameOf(i); else runs.push({ l, n: nameOf(i) }); });
  return runs.map(r => r.n + ': ' + r.l).join(', ');
}
let thumbOf = null;
function drawThumb(G) {
  if (!G || !G.box || thumbOf === S.svg && thumbOf.tm === S.mid) return;
  thumbOf = S.svg; if (S.svg) S.svg.tm = S.mid;
  const c = $('#thumb'), x = c.getContext('2d'), b = G.box, s = 74 / Math.max(b.x1 - b.x0, b.y1 - b.y0, 1e-3);
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#f4efe6'; x.fillRect(0, 0, c.width, c.height);
  x.setTransform(s, 0, 0, s, 46 - s * (b.x0 + b.x1) / 2, 46 - s * (b.y0 + b.y1) / 2);
  x.lineWidth = 2.6 / s; x.strokeStyle = '#3a2a1c'; x.lineCap = x.lineJoin = 'round';
  for (const it of G.items) { const p = it.all || it.path; if (p) try { x.stroke(p); } catch (_) { /* odd path */ } }
}
let tipSeen = false;
try { tipSeen = localStorage.getItem('nzx-tip') === '1'; } catch (_) { /* storage blocked */ }
function tipDone() { if (tipSeen) return; tipSeen = true; try { localStorage.setItem('nzx-tip', '1'); } catch (_) { /* blocked */ } $('#tapnote').hidden = true; }

function ui() {
  ensureProps();
  const prof0 = S.profile;
  autoTube();
  if (S.profile !== prof0) { ensureProps(); invalidate(); }
  const pr = props(), tg = targets(), f = tg.length ? pr[tg[0]] : null, G = geom(), svgMode = S.mode === 'svg', ras = !!(S.svg && S.svg.ras);
  panel.dataset.mode = S.mode;
  panel.classList.toggle('nologo', svgMode && !S.svg);
  panel.classList.toggle('haslogo', !!S.svg);
  radio('#modes [data-mode]', 'mode', S.mode);
  // step 1
  const n = txt.value.length; $('#cnt').textContent = n + ' / 40';
  if (S.svg) {
    const k = S.svg.items.length;
    $('#fname').textContent = S.file || tr('Your logo');
    $('#fstat').textContent = ras ? tf(k === 1 ? 'Traced · {n} colour' : 'Traced · {n} colours', { n: k }) : tf(k === 1 ? 'Loaded · {n} line' : 'Loaded · {n} lines', { n: k });
    drawThumb(G);
  }
  const det = $('#det'); det.value = S.det; setRange(det); det.disabled = !ras; dis(det, !ras);
  const dh = $('#dethint'); dh.textContent = tr(ras ? 'For production we will need your original file later.' : 'SVG is taken over exactly.'); dh.classList.toggle('why', !ras);
  for (const [id, row] of [['#ghost', '#ghostrow'], ['#ghost2', '#ghostrow2']]) { $(id).setAttribute('aria-checked', String(!!S.ghost)); dis($(id), !ras); dis($(row), !ras); }
  // step 2
  radio('#fonts [data-font]', 'font', S.font); radio('#fills [data-fill]', 'fill', S.mid ? 'middle' : 'outline');
  const fx = lineFix(), lh = $('#linehint');
  if (fx && S.style !== fx.style) S.style = fx.style;
  radio('#styles [data-style]', 'style', S.style);
  $$('#styles [data-style]').forEach(b => dis(b, !!fx && b.dataset.style !== fx.style));
  lh.textContent = tr(fx ? fx.why : 'One line looks light, outlined looks bold.'); lh.classList.toggle('why', !!fx);
  $('#fillhint').textContent = tr(S.mid ? 'Filled shapes get one tube through their middle.' : 'Filled shapes get a tube round their edge.');
  const jv = !S.strip ? 'sep' : S.lit ? 'lit' : 'dark', jWhy = S.font === 'nzx' ? 'The NAZALUX handwriting joins each word by itself.' : S.style !== 'solid' ? 'Only with One line.' : '';
  radio('#join [data-join]', 'join', jv);
  $$('#join [data-join]').forEach(b => dis(b, !!jWhy));
  const jh = $('#joinhint'); jh.textContent = tr(jWhy || 'Joined means one piece per word, in one colour.'); jh.classList.toggle('why', !!jWhy);
  // step 3
  const cur = tg.length && tg.every(i => pr[i] && pr[i].c === pr[tg[0]].c) ? pr[tg[0]].c : null;
  chips(); swatches(cur);
  $('#colfor').textContent = sel.size ? tg.map(nameOf).join(', ') : tr(svgMode ? 'Whole logo' : 'Whole sign');
  const str = $('#str'), off = $('#off');
  if (f) str.value = f.s;
  str.disabled = !f; dis(off, !f);
  off.setAttribute('aria-checked', String(!!f && !tg.some(i => pr[i].on)));
  $('#strv').textContent = (f ? f.s : 0) + '%'; setRange(str);
  // step 4
  const wid = $('#wid'); wid.value = S.width; setRange(wid);
  $('#widv').textContent = S.width + ' cm';
  const h = sizeH(G); $('#hgt').textContent = h ? tf('wide · {h} cm high', { h }) : '';
  radio('#presets [data-w]', 'w', String(S.width)); radio('#walls [data-wall]', 'wall', S.wall); radio('#tubes [data-tube]', 'tube', S.tube);
  const xt = $(`#tubes [data-tube="${S.tube}"][data-extra]`); if (xt) { $$('#tubes [data-extra]').forEach(b => { b.hidden = false; }); $('#tall').hidden = true; }
  const m = G && fin(G.len) && G.len > 0 ? G.len : 0;
  $('#neonm').textContent = (m ? fmtLen(m) + ' ' + tr('Also goes into your message to us.') + ' ' : '') +
    (S.tube === 'auto' ? tr('Now:') + ' ' + tr(P().name) + ' · ' + P().size + '.' : '');
  // More options: how many things differ from the default there
  const badge = (k, v) => { const b = $(`.more[data-sub="${k}"] .badge`); b.hidden = !v; if (v) b.textContent = tf('{n} changed', { n: v }); };
  badge(1, S.ghost ? 1 : 0);
  badge(2, svgMode ? (S.ghost ? 1 : 0) : (S.strip ? 1 : 0) + (S.font === 'own' ? 1 : 0));
  const prn = pr.slice(0, G ? G.items.length : 0);
  badge(3, (prn.some(c => c.s !== 100) ? 1 : 0) + (prn.some(c => !c.on) ? 1 : 0));
  badge(4, S.tube !== 'auto' ? 1 : 0);
  // step 5 and the draft line
  const what = svgMode ? (S.svg ? S.file || tr('Your logo') : tr('My logo')) : (S.text.trim() ? S.text.trim().replace(/\s*\n\s*/g, ' / ') : '–');
  const sizeT = h ? `${S.width} × ${h} cm` : `${S.width} cm`;
  $('#sum1').textContent = what;
  $('#sum2').textContent = svgMode ? tr(S.mid ? 'As middle line' : 'As outline') : fontLabel() + ' · ' + tr(S.style === 'outline' ? 'Outlined' : 'One line') + (stripOn() ? ' · ' + tr(S.lit ? 'Joined, all lit' : 'Joined, links dark') : '');
  $('#sum3').textContent = colourText(G) || '–';
  $('#sum4').textContent = sizeT + ' · ' + tr(WALLN[S.wall]);
  $('#draft').textContent = [what, svgMode ? '' : fontLabel(), sizeT].filter(Boolean).join(' · ');
  const c0 = prn.find(c => c.on && c.s > 0); $('#draftdot').style.setProperty('--c', toHex(c0 ? rgbOf(c0.c) : [90, 80, 70]));
  // the short-piece check, then the progress line and the footer
  SHORT = shortCheck(G);
  checkLine();
  const def = JSON.parse(DEFAULTS), hasC = svgMode ? !!S.svg : !!S.text.trim();
  const differs = { 2: S.font !== def.font || S.style !== 'solid' || !!S.strip || !!S.mid, 3: prn.some(c => c.c !== defCol(P()) || c.s !== 100 || !c.on), 4: S.width !== def.width || S.wall !== def.wall || S.tube !== 'auto', 5: false };
  $$('#prog [data-go]').forEach(b => {
    const k = +b.dataset.go, isCur = k === S.step, done = !isCur && (k === 1 ? hasC : visited.has(k) || differs[k]);
    b.classList.toggle('cur', isCur); b.classList.toggle('done', done);
    if (isCur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('#prog .fill').style.width = ((S.step - 1) / 4 * 80) + '%';
  const back = $('#back'), next = $('#next'), send = $('#sendnow');
  back.disabled = S.step === 1 && !S.sub;
  next.classList.toggle('gone', S.step === 5); next.classList.toggle('wide', S.step === 4);
  send.classList.toggle('out', S.step >= 4);
  $('#nextt').textContent = S.step < 5 ? tf('Next: {step}', { step: tr(STEPN[S.step]) }) : '';
  $('#tapnote').hidden = tipSeen || S.mode !== 'text';
  document.body.dataset.wall = S.wall;
  stage.setAttribute('aria-label', tr('Preview of your neon sign'));
}

/* ---------- step 1: what lights up ---------- */
function setMode(m, quiet) {
  S.mode = m; sel.clear();
  ui(); if (!quiet) invalidate();
}
$$('#modes [data-mode]').forEach(b => b.addEventListener('click', () => { if (S.mode !== b.dataset.mode) setMode(b.dataset.mode); }));
$('#other').addEventListener('click', () => $('#svgfile').click());

const txt = $('#txt');
txt.value = S.text;
txt.addEventListener('input', () => {
  const { v, emoji } = cleanText(txt.value);
  if (v !== txt.value) txt.value = v;
  if (emoji) status('Emoji cannot be made as a neon tube. Please use letters, numbers and signs.');
  const was = logoOn();
  S.text = v; presetSwitch(was); unGeo(); ensureProps();
  if (!emoji) scriptNote();
  // (a letter the font has not loaded yet is measured again once it arrives; otherwise typing stays on the quick picture)
  const f = fontOf(S.font), fs = `${f.wt} 100px "${f.fam}"`;
  if (f.id !== 'own' && !document.fonts.check(fs, v)) document.fonts.load(fs, v).then(() => { unGeo(); invalidate(true); }).catch(() => {});
  clearTimeout(tileT); tileT = setTimeout(tilesText, 150);
  ui(); invalidate(true);
});
$$('#quick [data-ex]').forEach(b => b.addEventListener('click', () => { txt.value = b.dataset.ex === 'Welcome' ? tr('Welcome') : b.dataset.ex; txt.dispatchEvent(new Event('input', { bubbles: true })); if (b.dataset.font) chooseFont(b.dataset.font); }));   // each example in the font that reads best for it

/* ---------- step 2 ---------- */
$$('#styles [data-style]').forEach(b => b.addEventListener('click', () => {
  if (b.getAttribute('aria-disabled') === 'true') return;
  S.style = userStyle = b.dataset.style; sel.clear(); unGeo(); ui(); invalidate();
}));
$$('#fills [data-fill]').forEach(b => b.addEventListener('click', () => { S.mid = b.dataset.fill === 'middle'; ui(); invalidate(); }));
$$('#join [data-join]').forEach(b => b.addEventListener('click', () => {
  if (b.getAttribute('aria-disabled') === 'true') return;
  S.strip = b.dataset.join !== 'sep'; S.lit = b.dataset.join === 'lit'; sel.clear(); ensureProps(); ui(); invalidate();
}));
for (const id of ['#ghost', '#ghost2']) $(id).addEventListener('click', e => { if (e.currentTarget.getAttribute('aria-disabled') === 'true') return; S.ghost = !S.ghost; ui(); invalidate(); });

/* ---------- step 3 ---------- */
$('#str').addEventListener('input', e => { const v = +e.target.value; setRange(e.target); $('#strv').textContent = v + '%'; setProp('s', v, true); });
$('#str').addEventListener('change', () => invalidate(false));
$('#off').addEventListener('click', e => { if (e.currentTarget.getAttribute('aria-disabled') === 'true') return; setProp('on', e.currentTarget.getAttribute('aria-checked') === 'true'); });

/* ---------- step 4 ---------- */
$('#wid').addEventListener('input', e => { S.width = clamp(+e.target.value, 30, 300); ui(); invalidate(true); });
$('#wid').addEventListener('change', () => invalidate(false));
$$('#presets [data-w]').forEach(b => b.addEventListener('click', () => { S.width = +b.dataset.w; ui(); invalidate(); }));
$$('#walls [data-wall]').forEach(b => b.addEventListener('click', () => { S.wall = b.dataset.wall; ui(); invalidate(); }));

// radio groups: the checked one is the single tab stop, arrow keys move inside the group (past greyed ones)
panel.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const g = e.target.closest && e.target.closest('[role=radiogroup]'); if (!g || e.target.getAttribute('role') !== 'radio') return;
  const bs = $$('[role=radio]', g).filter(b => !b.hidden && b.getAttribute('aria-disabled') !== 'true'), i = bs.indexOf(e.target); if (i < 0) return;
  e.preventDefault(); const nx = bs[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? bs.length - 1 : 1)) % bs.length]; nx.focus(); nx.click();
});

// the panel folds (header chevron; on a phone the handle: tap it, or drag it down and up)
function setSheet(open) {
  panel.classList.toggle('closed', !open);
  for (const b of [$('#sheet'), $('#grab')]) { b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', open ? 'Collapse' : 'Expand'); }
  if (open) requestAnimationFrame(fitFonts);
  invalidate();
}
$('#sheet').addEventListener('click', () => setSheet(panel.classList.contains('closed')));
{
  const g = $('#grab'); let y0 = null, dragged = false;
  g.addEventListener('pointerdown', e => { y0 = e.clientY; dragged = false; try { g.setPointerCapture(e.pointerId); } catch (_) { /* old browser */ } });
  g.addEventListener('pointerup', e => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; if (Math.abs(dy) > 30) { dragged = true; setSheet(dy < 0); } });
  g.addEventListener('click', () => { if (dragged) { dragged = false; return; } setSheet(panel.classList.contains('closed')); });
}

/* ---------- start over (with Undo for a few seconds) ---------- */
$('#restart').addEventListener('click', () => {
  const snap = Object.assign({}, S, { tc: S.tc.map(c => Object.assign({}, c)), sc: S.sc.map(c => Object.assign({}, c)), tl: S.tl.map(c => Object.assign({}, c)), lp: S.lp.map(c => Object.assign({}, c)) });
  const vis = new Set(visited), us = userStyle;
  Object.assign(S, JSON.parse(DEFAULTS), { tc: [], sc: [], tl: [], lp: [], pendingSvg: null, det: 50, ghost: false });
  userStyle = 'solid'; sel.clear(); visited = new Set([1]);
  txt.value = S.text; unGeo(); tilesText(); go(1); strike();
  status('Started over.', { label: tr('Undo'), fn: () => {
    Object.assign(S, snap); visited = vis; userStyle = us; sel.clear();
    txt.value = S.text; unGeo(); tilesText(); go(S.step, false); invalidate();
  } });
});

/* ---------- your own font ---------- */
let ownN = 0;
$('#fontfile').addEventListener('change', e => { const f = e.target.files[0]; if (f) ownFont(f); e.target.value = ''; });
async function ownFont(file) {
  if (file.size > 15 * 1024 * 1024) { status('This font file is too large.'); return; }
  try {
    const fam = 'nzOwn' + (++ownN), face = new FontFace(fam, await file.arrayBuffer());
    await face.load(); document.fonts.add(face);
    const g = glyphThickness(fam, 400);
    S.own = { fam, name: file.name.replace(/\.(ttf|otf|woff2?)$/i, '').slice(0, 28), style: g > 9 ? 'outline' : 'solid' };
    fontButtons(); setMode('text'); chooseFont('own');
    status('Your font is in. It stays on this device.');
  } catch (_) { status('This font could not be read. Try a .ttf, .otf or .woff file.'); }
}

/* ---------- your own logo (SVG) ---------- */
const SVGNS = 'http://www.w3.org/2000/svg', XLINK = 'http://www.w3.org/1999/xlink';
/* An allowlist: only plain SVG drawing elements stay (in the SVG namespace), only drawing attributes stay, and
   no value may point anywhere (no url() other than to a part of the same file, no image-set(), no CSS escapes).
   Class styles from a <style> block (how Illustrator and Figma write colours) are copied onto the elements as
   plain attributes first, then the block itself is removed, so no CSS from the file ever reaches the page. */
const KEEP = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'symbol', 'use', 'clippath', 'mask', 'title', 'desc', 'lineargradient', 'radialgradient', 'stop']);
const DRAW = ['fill', 'stroke', 'stroke-width', 'display', 'visibility', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'stop-color', 'stop-opacity'];
const ATTRS = new Set(['id', 'class', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points',
  'transform', 'viewbox', 'preserveaspectratio', 'href', 'xlink:href', 'offset', 'gradientunits', 'gradienttransform', 'fx', 'fy',
  'clip-path', 'clip-rule', 'mask', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'vector-effect', 'version', ...DRAW]);
const unsafe = v => /\\|image-set|image\s*\(|cross-fade|element\s*\(|expression\s*\(|javascript:|@import/i.test(v) || (/url\s*\(/i.test(v) && !/^\s*url\(\s*['"]?#[\w.:-]*['"]?\s*\)\s*$/i.test(v));
function cssDecls(text) {                                        // 'fill:red; stroke:#000' -> [[prop, value]] (only the drawing ones, only safe values)
  const out = [];
  for (const part of String(text).split(';')) {
    const i = part.indexOf(':'); if (i < 0) continue;
    const pn = part.slice(0, i).trim().toLowerCase(), v = part.slice(i + 1).replace(/!important/i, '').trim();
    if (DRAW.includes(pn) && v && !unsafe(v)) out.push([pn, v]);
  }
  return out;
}
function inlineClassStyles(root, el) {
  let sheet = null;
  try { sheet = new CSSStyleSheet(); sheet.replaceSync(el.textContent || ''); } catch (_) { return; }  // replaceSync never loads @import
  const walk = rules => {
    for (const r of rules) {
      if (r.cssRules && !r.selectorText) continue;               // @media and the like: left out
      if (!r.selectorText || !r.style) continue;
      let hits; try { hits = root.querySelectorAll(r.selectorText); } catch (_) { continue; }
      const decls = cssDecls(r.style.cssText); if (!decls.length) continue;
      for (const h of hits) for (const [pn, v] of decls) h.setAttribute(pn, v);
    }
  };
  walk(sheet.cssRules);
}
function sanitize(root) {
  for (const st of [...root.getElementsByTagNameNS('*', 'style')]) { if (st.namespaceURI === SVGNS) inlineClassStyles(root, st); }
  // the inline style attribute beats class styles: turn it into attributes too (safe drawing values only)
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!el.hasAttribute || !el.hasAttribute('style')) continue;
    const decls = cssDecls(el.getAttribute('style')); el.removeAttribute('style');
    for (const [pn, v] of decls) el.setAttribute(pn, v);
  }
  for (const el of [...root.querySelectorAll('*')]) {
    if (!root.contains(el)) continue;                           // already gone with a removed parent
    const n = (el.localName || '').toLowerCase();
    if (el.namespaceURI === SVGNS && n === 'a') { el.replaceWith(...el.childNodes); continue; }
    if (el.namespaceURI !== SVGNS || !KEEP.has(n)) el.remove();
  }
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const a of [...el.attributes]) {
      const nm = a.name.toLowerCase(), v = a.value;
      if (nm === 'xmlns' || nm.startsWith('xmlns:')) continue;
      const isHref = nm === 'href' || (a.localName === 'href' && a.namespaceURI === XLINK);
      if (!(ATTRS.has(nm) || isHref) || unsafe(v) || (isHref && !v.trim().startsWith('#'))) el.removeAttributeNode(a);
    }
  }
}
function expandUse(root) {
  for (let pass = 0; pass < 4; pass++) {
    const uses = [...root.querySelectorAll('use')]; if (!uses.length) return;
    for (const u of uses) {
      const id = (u.getAttribute('href') || u.getAttribute('xlink:href') || '').slice(1);
      const ref = id && root.querySelector(`[id="${CSS.escape(id)}"]`);
      if (!ref || ref.contains(u)) { u.remove(); continue; }
      const g = root.ownerDocument.createElementNS(SVGNS, 'g');
      const t = (u.getAttribute('transform') || '') + ` translate(${parseFloat(u.getAttribute('x')) || 0} ${parseFloat(u.getAttribute('y')) || 0})`;
      g.setAttribute('transform', t.trim());
      for (const a of ['fill', 'stroke', 'style', 'class']) if (u.hasAttribute(a)) g.setAttribute(a, u.getAttribute(a));
      if (ref.localName === 'symbol') for (const c of ref.childNodes) g.appendChild(c.cloneNode(true));
      else { const c = ref.cloneNode(true); c.removeAttribute('id'); g.appendChild(c); }
      u.replaceWith(g);
    }
  }
  for (const u of [...root.querySelectorAll('use')]) u.remove();
}
const num = (el, a) => { const v = parseFloat(el.getAttribute(a)); return fin(v) ? v : 0; };
function shapeD(el) {
  switch (el.localName) {
    case 'path': return el.getAttribute('d') || '';
    case 'rect': {
      const x = num(el, 'x'), y = num(el, 'y'), w = num(el, 'width'), h = num(el, 'height');
      if (!(w > 0 && h > 0)) return '';
      let rx = el.hasAttribute('rx') ? num(el, 'rx') : num(el, 'ry'), ry = el.hasAttribute('ry') ? num(el, 'ry') : rx;
      rx = clamp(rx, 0, w / 2); ry = clamp(ry, 0, h / 2);
      if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case 'circle': { const cx = num(el, 'cx'), cy = num(el, 'cy'), r = num(el, 'r'); return r > 0 ? `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z` : ''; }
    case 'ellipse': { const cx = num(el, 'cx'), cy = num(el, 'cy'), rx = num(el, 'rx'), ry = num(el, 'ry'); return rx > 0 && ry > 0 ? `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z` : ''; }
    case 'line': return `M${num(el, 'x1')} ${num(el, 'y1')}L${num(el, 'x2')} ${num(el, 'y2')}`;
    case 'polyline': case 'polygon': {
      const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(fin);
      if (p.length < 4) return '';
      let d = `M${p[0]} ${p[1]}`; for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
      return el.localName === 'polygon' ? d + 'Z' : d;
    }
  }
  return '';
}
function cssColour(v) {
  if (!v || v === 'none' || v.startsWith('url')) return null;
  const m = v.match(/rgba?\(([^)]+)\)/); if (!m) return null;
  const p = m[1].split(/[\s,/]+/).map(parseFloat);
  if (p.length > 3 && p[3] === 0) return null;
  return p.slice(0, 3);
}
// a message about the logo coming in: in the status line, and right under the drop zone where the eye is
let noteT = 0;
function note(msg) {
  status(msg);
  const el = $('#logonote'); el.textContent = msg ? tr(msg) : ''; clearTimeout(noteT);
  if (msg && !/\.\.\.$/.test(msg)) noteT = setTimeout(() => { el.textContent = ''; }, 8000);
}
// how a logo came in, for the status line
const CAME = { paste: 'SVG pasted from the clipboard.', drop: 'SVG dropped in.' };
async function importSvg(file, how) {
  if (!file) return;
  if (S.mode !== 'svg') { setMode('svg', true); if (!S.svg) invalidate(); }
  if (file.size > 2 * 1024 * 1024) { note('This file is larger than 2 MB. Please use a simpler SVG.'); return; }
  importSvgText(await file.text(), how, file.name);
}
function importSvgText(text, how, name) {
  if (S.mode !== 'svg') { setMode('svg', true); if (!S.svg) invalidate(); }
  if (text.length > 2 * 1024 * 1024) { note('This file is larger than 2 MB. Please use a simpler SVG.'); return; }
  if (!/<svg[\s>]/i.test(text)) { note('This is not an SVG file. Please export your logo as SVG.'); return; }
  const parse = t => { try { return new DOMParser().parseFromString(t, 'image/svg+xml'); } catch (_) { return null; } };
  let doc = parse(text);
  // copied from web code an <svg> often has no xmlns: it then parses as no SVG at all, so add it and read again
  if (doc && doc.documentElement && doc.documentElement.localName === 'svg' && doc.documentElement.namespaceURI !== SVGNS)
    doc = parse(text.replace(/<svg(?=[\s>])/i, `<svg xmlns="${SVGNS}"`));
  if (!doc || doc.getElementsByTagName('parsererror').length || doc.documentElement.localName !== 'svg' || doc.documentElement.namespaceURI !== SVGNS) { note('This SVG could not be read. Please export it again as plain SVG.'); return; }
  const root = doc.documentElement;
  sanitize(root); expandUse(root);
  const host = $('#svghost'); host.textContent = '';
  const svg = document.importNode(root, true);
  host.appendChild(svg);
  try {
    const items = [], Pp = P(), base = svg.getScreenCTM();
    const baseInv = base ? base.inverse() : null;
    for (const el of svg.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon')) {
      if (el.closest('defs,symbol,clipPath,mask,pattern,marker')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (cs.fill === 'none' && cs.stroke === 'none') continue;
      const d = shapeD(el); if (!d || !/[0-9]/.test(d)) continue;
      let m = null;
      try { const sm = el.getScreenCTM(); m = sm && baseInv ? baseInv.multiply(sm) : el.getCTM(); } catch (_) { m = null; }
      if (!m) m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
      if (![m.a, m.b, m.c, m.d, m.e, m.f].every(fin)) continue;
      let bb; try { bb = el.getBBox(); } catch (_) { continue; }
      if (!bb || !(bb.width > 0 || bb.height > 0) || ![bb.x, bb.y, bb.width, bb.height].every(fin)) continue;
      const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
      const box = { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) };
      if (!(box.x1 - box.x0 > 0 || box.y1 - box.y0 > 0)) continue;
      const path = new Path2D(); path.addPath(new Path2D(d), new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]));
      // the length of its outline (for the metres of neon): the shape's own length, scaled by its transform
      let len0 = 0; try { const pe = document.createElementNS(SVGNS, 'path'); pe.setAttribute('d', d); svg.appendChild(pe); len0 = pe.getTotalLength() * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)); pe.remove(); } catch (_) { len0 = 0; }
      items.push({ path, src: path, box, len0: fin(len0) ? len0 : 0, closed: /^(rect|circle|ellipse|polygon)$/i.test(el.localName) || /zs*$/i.test(d), fill: cs.fill !== 'none' && cs.stroke === 'none', rule: cs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
        col: fromElement(Pp, cssColour(cs.stroke !== 'none' ? cs.stroke : cs.fill)) });
      if (items.length >= 400) break;
    }
    host.textContent = '';
    if (!items.length) { note('No lines or shapes found in this SVG. Text in an SVG must be converted to paths first.'); return; }
    traceSeq++; RAS = null;                                         // a picture still tracing is no longer wanted
    S.svg = { items, box: union(items.map(i => i.box)), n: items.length };
    S.sc = items.map(it => ({ c: it.col, s: 100, on: true }));
    if (S.pendingSvg && S.pendingSvg.n === items.length && !S.pendingSvg.img) { S.sc = S.pendingSvg.props; note('Your file matches the shared design. Its colours are back.'); }
    else note(items.length >= 400 ? 'Your logo has many parts. The first 400 are shown.' : CAME[how] || '');
    S.pendingSvg = null; S.file = name || tr('Pasted logo') + '.svg'; thumbOf = null;
    sel.clear(); setMode('svg', true); strike();
  } catch (err) {
    host.textContent = '';
    note('This SVG could not be read. Please export it again as plain SVG.');
  }
}

/* ---------- your own logo as a picture (PNG, JPG, WEBP, GIF): traced in the browser ---------- */
const IMG = /^image\/(png|jpe?g|webp|gif)$/i, IMGX = /\.(png|jpe?g|webp|gif)$/i;
const isImg = f => IMG.test(f.type || '') || IMGX.test(f.name || '');
const isSvgFile = f => /svg/i.test(f.type || '') || /\.svg$/i.test(f.name || '');
const PHOTO = 'This looks like a photo or has no clear background. Tubes work best from a clear, flat logo.';
let RAS = null, traceSeq = 0, detT = 0;
const TRC = new Map();                                              // traced results, per picture and detail
// the picture's size in pixels from its first bytes (PNG, GIF, JPG, WEBP), before anything is decoded
async function imgDims(file) {
  let b; try { b = new Uint8Array(await file.slice(0, 262144).arrayBuffer()); } catch (_) { return null; }
  const u16 = (i, le) => le ? b[i] | b[i + 1] << 8 : b[i] << 8 | b[i + 1], u32 = i => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0, tag = i => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  if (b.length < 30) return null;
  if (b[0] === 0x89 && tag(12) === 'IHDR') return { w: u32(16), h: u32(20), png: 1 };
  if (tag(0) === 'GIF8') return { w: u16(6, 1), h: u16(8, 1), png: 1 };
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const t = tag(12);
    if (t === 'VP8X') return { w: 1 + (b[24] | b[25] << 8 | b[26] << 16), h: 1 + (b[27] | b[28] << 8 | b[29] << 16), png: 1 };
    if (t === 'VP8L') { const v = b[21] | b[22] << 8 | b[23] << 16 | b[24] << 24; return { w: 1 + (v & 0x3fff), h: 1 + ((v >>> 14) & 0x3fff), png: 1 }; }
    if (t === 'VP8 ') return { w: u16(26, 1) & 0x3fff, h: u16(28, 1) & 0x3fff, png: 1 };
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const mk = b[i + 1];
      if (mk === 0xff) { i++; continue; }
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { w: u16(i + 7), h: u16(i + 5) };
      if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
      i += 2 + u16(i + 2);
    }
  }
  return null;
}
async function decodeImg(file, dims) {
  // (a large picture is decoded straight to the size it is traced at: a small file can hold a huge picture)
  const s = dims && dims.png ? Math.min(1, 1600 / Math.max(dims.w, dims.h)) : 1;
  if (window.createImageBitmap) {
    if (s < 1) { try { return await createImageBitmap(file, { resizeWidth: Math.max(1, Math.round(dims.w * s)), resizeHeight: Math.max(1, Math.round(dims.h * s)), resizeQuality: 'high' }); } catch (_) { /* below */ } }
    try { return await createImageBitmap(file); } catch (_) { /* below */ }
  }
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.decoding = 'async';
    await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = u; });
    return im;
  } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
}
async function importImage(file, how) {
  if (!file) return;
  if (S.mode !== 'svg') { setMode('svg', true); if (!S.svg) invalidate(); }
  if (file.size > 8 * 1024 * 1024) { note('This picture is larger than 8 MB. Please use a smaller one.'); return; }
  note(how === 'paste' ? 'Picture pasted. Tracing it...' : 'Tracing your picture...');
  const dims = await imgDims(file);
  if (dims && dims.w * dims.h > 40e6) { note('This picture has too many pixels. Please use a smaller one.'); return; }
  let im;
  try { im = await decodeImg(file, dims); } catch (_) { im = null; }
  const done = () => { if (im && im.close) { im.close(); im = null; } };
  const iw = im ? im.width || im.naturalWidth : 0, ih = im ? im.height || im.naturalHeight : 0;
  if (!iw || !ih) { done(); note('This picture could not be read. Try a PNG or JPG file.'); return; }
  // at most about 1600 px on the long side: enough for any logo, and quick to trace
  const s = Math.min(1, 1600 / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * s)), h = Math.max(1, Math.round(ih * s));
  if (w * h < 24 * 24) { done(); note('This picture is too small. Please use a larger one.'); return; }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  try { x.drawImage(im, 0, 0, w, h); } finally { done(); }
  let px; try { px = x.getImageData(0, 0, w, h).data; } catch (_) { note('This picture could not be read. Try a PNG or JPG file.'); return; }
  c.width = c.height = 0;
  let hsh = 2166136261; for (let i = 0; i < px.length; i += 7) hsh = Math.imul(hsh ^ px[i], 16777619);
  runTrace({ px, w, h, key: w + 'x' + h + ':' + (hsh >>> 0), fgA: null, ghost: null, name: file.name && file.name !== 'image.png' ? file.name : tr('Pasted picture') }, how);
}
// the worker: its source is the tracer's own text and the skeleton's helpers, so both sides run the same code
let TW = null, twFail = false, twSeq = 0;
const twWait = new Map();
function tracer() {
  if (TW || twFail || !window.Worker || !window.Blob || !window.URL) return TW;
  try {
    const src = ["'use strict';", `const clamp = ${clamp};`, `const dist = ${dist};`, `const plen = ${plen};`, `const rev = ${rev};`, `const unit = ${unit};`,
      thin, ringParts, smoothPts, rdp, contours, skeleton, pointAt, trimStart, resample, gsmooth, traceRaster].map(String).join('\n') +
      `\nonmessage = e => { const d = e.data; let r; try { r = traceRaster(d.px, d.w, d.h, d.det); } catch (err) { r = { err: 'fail' }; } postMessage({ id: d.id, r }, r && r.fgA ? [r.fgA.buffer] : []); };`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    try { TW = new Worker(url); } finally { URL.revokeObjectURL(url); }
    TW.onmessage = e => { const f = twWait.get(e.data.id); if (f) { twWait.delete(e.data.id); f(e.data.r); } };
    TW.onerror = () => { twFail = true; TW = null; const fs = [...twWait.values()]; twWait.clear(); fs.forEach(f => f(null)); };
  } catch (_) { twFail = true; TW = null; }
  return TW;
}
// a newer picture or detail stops the trace still running: the worker is ended and a fresh one starts
function traceStop() {
  if (!TW || !twWait.size) return;
  try { TW.terminate(); } catch (_) { /* gone */ }
  TW = null;
  const fs = [...twWait.values()]; twWait.clear(); fs.forEach(f => f({ err: 'cancel' }));
}
// (no worker: the same work here, after the status line has been drawn)
const traceHere = (R, det) => new Promise(res => setTimeout(() => { try { res(traceRaster(R.px, R.w, R.h, det)); } catch (_) { res({ err: 'fail' }); } }, 60));
function traceAsync(R, det) {
  const wk = tracer();
  if (!wk) return traceHere(R, det);
  return new Promise(res => {
    const id = ++twSeq;
    twWait.set(id, r => res(r || (twFail ? traceHere(R, det) : { err: 'fail' })));
    try { wk.postMessage({ id, px: R.px, w: R.w, h: R.h, det }); } catch (_) { twWait.delete(id); res(traceHere(R, det)); }
  });
}
async function runTrace(R, how) {
  const seq = ++traceSeq, det = S.det, key = R.key + '|' + det;
  let res = TRC.get(key);
  if (!res) {
    if (how === 'detail') note('Tracing your picture...');
    traceStop();
    res = await traceAsync(R, det);
    if (res && !res.err) { TRC.set(key, res); if (TRC.size > 12) TRC.delete(TRC.keys().next().value); }
  }
  if (seq !== traceSeq || (res && res.err === 'cancel')) return;    // a newer picture or detail came in meanwhile
  if (!res || res.err) {
    note(!res || res.err === 'fail' ? 'This picture could not be traced. Please try another file.'
      : res.err === 'photo' ? PHOTO : how === 'detail' ? 'Nothing is left at this detail. Move the slider the other way.' : 'No clear shapes found in this picture. Try another file.');
    return;
  }
  const Pp = P(), again = !!(S.svg && S.svg.ras && S.svg.ras.key === R.key);
  if (again) R = S.svg.ras;
  R.fgA = res.fgA; R.ghost = null;
  const items = res.groups.map(g => ({ ras: true, sk: g.sk, box: g.box, col: fromElement(Pp, g.col), fill: false, len0: 0, path: null, src: null }));
  const keep = again && S.sc.length === items.length;               // the same picture at another detail: its colours stay
  RAS = R;
  S.svg = { items, box: union(items.map(i => i.box)), n: items.length, ras: R };
  if (!keep) {
    S.sc = items.map(it => ({ c: it.col, s: 100, on: true }));
    // thin lines (a signature, a line drawing) run along their middle, filled shapes round their outline
    // (decided per part, by area: a word in bold letters or a filled icon with a few thin strokes is filled)
    // (a shared link keeps the way it was made)
    if (!again && !(S.pendingSvg && S.pendingSvg.img)) { const A = res.groups.reduce((s, g) => s + g.area, 0); S.mid = res.groups.reduce((s, g) => s + g.area * (g.thin || 0), 0) >= .85 * A; }
  }
  let msg = items.length === 1 ? 'Your picture is traced: 1 colour.' : `Your picture is traced: ${items.length} colours.`;
  if (S.pendingSvg && S.pendingSvg.img && S.pendingSvg.n === items.length) { S.sc = S.pendingSvg.props; msg = 'Your file matches the shared design. Its colours are back.'; }
  else if (res.busy) msg = PHOTO;
  S.pendingSvg = null; S.file = R.name || S.file; thumbOf = null;
  note(msg);
  sel.clear();
  if (again) { ui(); invalidate(); } else { setMode('svg', true); strike(); }
}
// the original, faint: the shapes only (the background left out), grey with a hint of their own colour
function ghostOf(R, day) {
  const key = day ? 'day' : 'dark'; R.ghost = R.ghost || {};
  if (R.ghost[key]) return R.ghost[key];
  const c = document.createElement('canvas'); c.width = R.w; c.height = R.h;
  const x = c.getContext('2d'), img = x.createImageData(R.w, R.h), d = img.data, px = R.px, A = R.fgA, tone = day ? [64, 57, 50] : [228, 218, 204];
  for (let i = 0, n = R.w * R.h; i < n; i++) {
    const a = A[i]; if (!a) continue;
    const j = i * 4; d[j] = tone[0] * .7 + px[j] * .3; d[j + 1] = tone[1] * .7 + px[j + 1] * .3; d[j + 2] = tone[2] * .7 + px[j + 2] * .3; d[j + 3] = a;
  }
  x.putImageData(img, 0, 0);
  return (R.ghost[key] = c);
}
$('#det').addEventListener('input', e => {
  S.det = clamp(+e.target.value, 0, 100); setRange(e.target);
  clearTimeout(detT); detT = setTimeout(() => { if (RAS) runTrace(RAS, 'detail'); }, 350);
  saveHash();
});

/* ---------- a logo in: chosen, dropped or pasted ---------- */
// an SVG in text: as written by Figma's "Copy as SVG", Illustrator or a code editor
// (read in steps, never one pattern over all of it: a long text of comments must not hold the page)
function svgText(t) {
  if (!t || t.length > 2e6) return null;
  let i = 0;
  for (let k = 0; k < 200; k++) {
    while (i < t.length && /\s/.test(t[i])) i++;
    if (t.startsWith('<?xml', i)) { const e = t.indexOf('?>', i); if (e < 0) return null; i = e + 2; continue; }
    if (t.startsWith('<!--', i)) { const e = t.indexOf('-->', i + 4); if (e < 0) return null; i = e + 3; continue; }
    if (/^<!DOCTYPE/i.test(t.slice(i, i + 9))) { const e = t.indexOf('>', i); if (e < 0) return null; i = e + 1; continue; }
    break;
  }
  return /^<svg[\s>]/i.test(t.slice(i, i + 5)) && /<\/svg>\s*$/i.test(t.slice(-4096)) ? t.slice(i) : null;
}
function svgFromHtml(html) {
  if (!html || !/<svg[\s>]/i.test(html)) return null;
  try { const el = new DOMParser().parseFromString(html, 'text/html').querySelector('svg'); return el ? el.outerHTML : null; } catch (_) { return null; }
}
const isFont = f => /\.(ttf|otf|woff2?)$/i.test(f.name);
function takeFile(f, how) {
  if (isFont(f)) { ownFont(f); return true; }
  if (isSvgFile(f)) { importSvg(f, how); return true; }
  if (isImg(f)) { importImage(f, how); return true; }
  return false;
}
// whatever a clipboard or a drop holds: an SVG file, SVG markup (as text, as SVG or inside HTML), then a picture
function takeData(dt, how) {
  if (!dt) return false;
  const files = [...(dt.files || [])];
  if (!files.length && dt.items) for (const it of dt.items) if (it.kind === 'file') { const f = it.getAsFile(); if (f) files.push(f); }
  const svgF = files.find(isSvgFile); if (svgF) { importSvg(svgF, how); return true; }
  const get = t => { try { return dt.getData(t) || ''; } catch (_) { return ''; } };
  const asSvg = get('image/svg+xml'), plain = get('text/plain'), html = get('text/html');
  if (asSvg && /<svg[\s>]/i.test(asSvg)) { importSvgText(asSvg, how); return true; }
  const fromText = svgText(plain); if (fromText) { importSvgText(fromText, how); return true; }
  const fromHtml = svgFromHtml(html); if (fromHtml) { importSvgText(fromHtml, how); return true; }
  for (const f of files) if (takeFile(f, how)) return true;
  return false;
}
$('#svgfile').addEventListener('change', e => { const f = e.target.files[0]; if (f && !takeFile(f, 'file')) note('This file cannot be used. Please use an SVG, PNG or JPG file.'); e.target.value = ''; });
// typing in a field keeps its own paste and drop
const editable = el => !!el && el.nodeType === 1 && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|file|color)$/i.test(el.type)));
document.addEventListener('paste', e => {
  if (editable(document.activeElement) || editable(e.target)) return;
  if (takeData(e.clipboardData, 'paste')) { e.preventDefault(); return; }
  if (S.mode === 'svg') note('There is no SVG or picture in the clipboard.');
});
const drop = $('#drop');
let dragT = 0;
const dragOn = on => { clearTimeout(dragT); document.body.classList.toggle('dragging', on); drop.classList.toggle('over', on); if (on) dragT = setTimeout(() => dragOn(false), 260); };
// (text cannot be read before the drop: it may be SVG markup, so it can be dropped, but only a file or an SVG lights the wall)
const dragKinds = e => { const t = e.dataTransfer ? [...e.dataTransfer.types] : []; const files = t.includes('Files'), svg = t.includes('image/svg+xml'); return { files, glow: files || svg, any: files || svg || t.includes('text/plain') || t.includes('text/html') }; };
document.addEventListener('dragover', e => {
  const k = dragKinds(e); if (!k.any || (!k.files && editable(e.target))) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (k.glow) dragOn(true);
});
document.addEventListener('drop', e => {
  dragOn(false);
  const k = dragKinds(e); if (!k.any || (!k.files && editable(e.target))) return;
  e.preventDefault();
  if (!takeData(e.dataTransfer, 'drop') && k.glow) note('This cannot be used here. Drop an SVG, PNG or JPG file.');
});
document.addEventListener('dragend', () => dragOn(false));
// the paste key as this device writes it (no hint at all on a touch screen, see the CSS)
if (/Mac|iPhone|iPad/.test(navigator.platform || '')) $$('.drop kbd').forEach(k => { k.textContent = '\u2318V'; });

/* ---------- the design in the link ---------- */
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const packArr = a => a.every(v => v === a[0]) ? a[0] : a;
function designState() {
  const G = geom(), n = G ? G.items.length : 0, pr = props().slice(0, n);
  const o = { v: 1, m: S.mode === 'svg' ? 's' : 't', p: S.profile, u: S.tube, st: S.step, w: S.width, l: S.wall,
    c: packArr(pr.map(c => c.c)), s: packArr(pr.map(c => c.s)), o: packArr(pr.map(c => c.on ? 1 : 0)) };
  if (S.mode === 'text') { o.t = S.text; o.f = S.font; o.y = S.style; if (stripOn()) { o.j = 1; if (S.lit) o.k = 1; } else o.j = 0; }   // with j, c/s/o are per line
  if (scriptOn()) o.q = S.nodots ? 1 : 0;                       // the NAZALUX handwriting (c/s/o are per word)
  if (logoOn()) o.r = 'logo';                                   // the preset: the NAZALUX logo, one part
  else { o.n = n; if (S.mid) o.x = 1; }
  // a traced picture is not in the link (as an SVG is not): only that it was one, and its detail
  if (S.mode === 'svg' && ((S.svg && S.svg.ras) || (!S.svg && S.pendingSvg && S.pendingSvg.img))) { o.i = 1; if (S.det !== 50) o.e = S.det; }
  return o;
}
// the shared link never carries ?embed=1 (the studio framed on the main page): it opens the full studio
const pageUrl = () => { try { const u = new URL(location.href); u.hash = ''; u.searchParams.delete('embed'); u.searchParams.delete('home'); return u.href; } catch (_) { return location.href.split('#')[0]; } };
const link = () => pageUrl() + '#d=' + b64(JSON.stringify(designState()));
let hashT = 0;
function saveHash() { clearTimeout(hashT); hashT = setTimeout(() => { try { history.replaceState(null, '', '#d=' + b64(JSON.stringify(designState()))); } catch (_) { /* file:// or blocked */ } }, 400); }
// a damaged or hand-made link never breaks the page: anything odd falls back to the default design
const DEFAULTS = JSON.stringify({ mode: S.mode, text: S.text, font: S.font, style: S.style, profile: S.profile, tube: 'auto', step: 1, sub: 0, width: S.width, wall: S.wall, strip: true, lit: false, mid: false, nodots: false });
function restore() {
  try { return restoreFrom(); }
  catch (_) { Object.assign(S, JSON.parse(DEFAULTS), { tc: [], sc: [], tl: [], lp: [], pendingSvg: null }); return false; }
}
function restoreFrom() {
  const m = location.hash.match(/#d=([A-Za-z0-9_-]+)/); if (!m) return false;
  let o; try { o = JSON.parse(unb64(m[1])); } catch (_) { return false; }
  if (!o || o.v !== 1) return false;
  if (PROFILES.some(p => p.id === o.p)) S.profile = o.p;
  // the tube: new links say whether NAZALUX picks it ('auto'); an older link named one, which stays (the standard one = auto)
  if (typeof o.u === 'string') S.tube = o.u === 'auto' || PROFILES.some(p => p.id === o.u) ? o.u : 'auto';
  else S.tube = PROFILES.some(p => p.id === o.p) && o.p !== 's12' ? o.p : 'auto';
  if (S.tube !== 'auto') S.profile = S.tube;
  if (fin(o.st)) S.step = clamp(Math.round(o.st), 1, 5);
  if (fin(o.w)) S.width = clamp(Math.round(o.w / 5) * 5, 30, 300);
  if (own(WALLS, o.l)) S.wall = o.l;
  const Pp = P(), arr = (v, n) => Array.isArray(v) ? v.slice(0, n) : Array(n).fill(v);
  const mk = n => { const c = arr(o.c, n), s = arr(o.s, n), on = arr(o.o, n); return [...Array(n).keys()].map(i => ({ c: validCol(c[i]) ? nearest(Pp, c[i]) : defCol(Pp), s: fin(s[i]) ? clamp(Math.round(s[i]), 0, 100) : 100, on: on[i] !== 0 })); };
  if (o.m === 't') {
    if (o.r === 'logo') { S.text = LOGO_WORD; S.font = 'nzx'; }
    else {
      if (typeof o.t === 'string') S.text = cleanText(o.t).v;
      if (o.f === 'own') { S.font = 'tilt'; status('This design used its own font. It shows in Tilt Neon here.'); }
      else S.font = FONTS.some(f => f.id === o.f) ? o.f : 'tilt';   // (links from before the logo have no NAZALUX chip)
    }
    S.style = o.y === 'outline' && !logoOn() ? 'outline' : 'solid';
    S.strip = o.j === 1; S.lit = S.strip && o.k === 1; S.nodots = false;   // (the handwriting has no dots any more: no switch)
    { const fx = lineFix(); if (fx) S.style = fx.style; }
    if (logoOn()) S.lp = mk(1);
    else if (scriptOn() && o.q == null && (o.j === 1 || o.n === Math.min(letterCount(S.text), 40))) {
      // a link from before the handwriting: NAZALUX text was then drawn per letter (or per line, as one strip).
      // The handwriting has one part per word, so each word takes the colour of its first letter (or of its line).
      const lines = S.text.split('\n').slice(0, 3), per = o.j === 1 ? mk(lines.filter(l => letterCount(l) > 0).length) : mk(o.n), at = [];
      let li = 0, ln = 0;
      for (const l of lines) {
        const ws = l.split(/\s+/).filter(Boolean); if (!ws.length) continue;
        for (const w of ws) { at.push(o.j === 1 ? ln : li); li += letterCount(w); }
        ln++;
      }
      S.tc = at.map(i => Object.assign({}, per[Math.min(i, per.length - 1)]));
    }
    else if (S.strip && S.style === 'solid') S.tl = mk(S.text.split('\n').slice(0, 3).filter(l => letterCount(l) > 0).length);
    else S.tc = mk(Math.min(letterCount(S.text), 40));
  } else if (o.m === 's' && fin(o.n) && o.n > 0 && o.n <= 400) {
    S.mode = 'svg'; S.mid = o.x === 1;
    S.pendingSvg = { n: o.n, props: mk(o.n), img: o.i === 1 };
    if (o.i === 1 && fin(o.e)) S.det = clamp(Math.round(o.e / 5) * 5, 0, 100);
  }
  return true;
}

/* ---------- send, save, switch on ---------- */
const MSG = {
  en: { hi: 'Hi NAZALUX,', intro: 'I made a neon sign in your studio and would like to talk about it.', subj: 'Neon sign from the studio', where: 'Where it will hang:', bye: 'Best regards' },
  de: { hi: 'Hallo NAZALUX', intro: 'Ich habe in Ihrem Studio ein Neonschild gestaltet und würde gerne darüber sprechen.', subj: 'Neonschild aus dem Studio', where: 'Wo es hängen wird:', bye: 'Freundliche Grüsse' },
  fr: { hi: 'Bonjour NAZALUX,', intro: 'J’ai créé une enseigne néon dans votre studio et j’aimerais en parler.', subj: 'Enseigne néon du studio', where: 'Où elle sera installée :', bye: 'Meilleures salutations' },
  it: { hi: 'Buongiorno NAZALUX,', intro: 'ho creato un’insegna al neon nel vostro studio e vorrei parlarne.', subj: 'Insegna al neon dallo studio', where: 'Dove sarà appesa:', bye: 'Cordiali saluti' },
};
const curLang = () => { let l = window.nzI18n && nzI18n.lang; if (!l) { try { l = localStorage.getItem('nzx-lang'); } catch (e) { /* blocked */ } } return MSG[l] ? l : 'en'; };
function summary() {
  const Pp = P(), G = geom(), h = sizeH(G);
  const lines = [];
  if (S.mode === 'text') {
    lines.push(tr('Text') + ': ' + S.text.replace(/\n/g, ' / '));
    lines.push(tr('Font') + ': ' + fontLabel());
    lines.push(tr('Light line') + ': ' + tr(S.style === 'outline' ? 'Outlined' : 'One line') + (stripOn() ? ' · ' + tr(S.lit ? 'Joined, all lit' : 'Joined, links dark') : ''));
  } else {
    lines.push(tr(S.svg && S.svg.ras ? 'Logo: my picture file, attached to this message.' : 'Logo: my SVG file, attached to this message.') + (S.file ? ' (' + S.file + ')' : ''));
    lines.push(tr('Please attach your logo file to the message.'));
    lines.push(tr('Filled areas in the logo') + ': ' + tr(S.mid ? 'As middle line' : 'As outline'));
  }
  const cols = colourText(G); if (cols) lines.push(tr('Colour') + ': ' + cols);
  lines.push(tr('Size') + ': ' + (h ? `${S.width} × ${h} cm` : `${S.width} cm`));
  lines.push(tr('Wall') + ': ' + tr(WALLN[S.wall]));
  lines.push(tr('Neon tube') + ': ' + (S.tube === 'auto' ? tr('NAZALUX picks the right one') + ' (' + tr(Pp.name) + ' · ' + Pp.size + ')' : tr(Pp.name) + ' · ' + Pp.size));
  if (G && G.len > 0) lines.push(fmtLen(G.len));
  return lines.join('\n');
}
function fillSend() {
  const m = MSG[curLang()], enc = encodeURIComponent, sum = summary(), l = link();
  const wa = `${m.hi} ${m.intro}\n\n${sum}\n\n${l}`;
  const body = `${m.hi}\n\n${m.intro}\n\n${sum}\n${l}\n\n${m.where}\n\n${m.bye}\n`;
  $$('[data-ct="wa"]').forEach(a => { a.href = 'https://wa.me/41774381807?text=' + enc(wa); });
  $$('[data-ct="mail"]').forEach(a => { a.href = 'mailto:info@nazalux.com?subject=' + enc(m.subj) + '&body=' + enc(body); });
}
for (const a of $$('[data-ct]')) { a.addEventListener('pointerdown', fillSend); a.addEventListener('focus', fillSend); a.addEventListener('click', fillSend); }
$$('[data-copy]').forEach(b => b.addEventListener('click', async () => {
  const l = link();
  try { await navigator.clipboard.writeText(l); status('Link copied.'); }
  catch (_) { status(tr('Copy this link: ') + l, null, true); }
}));
$('#strike').addEventListener('click', strike);
$$('[data-dl]').forEach(b => b.addEventListener('click', () => {
  const G = geom(); if (!G || !G.items.length) { status('There is nothing to save yet.'); return; }
  const fr = { W: 1600, H: 1000, k: 1.5, area: { x: 0, y: 40, w: 1600, h: 940 } };
  const c = document.createElement('canvas'); c.width = fr.W * fr.k; c.height = fr.H * fr.k;
  const x = c.getContext('2d', { alpha: false });
  try { composite(x, buildScene(Object.assign(fr, { pre: 'x:' }), [allIdx()]), [1], { mark: true, grain: true }); }
  catch (_) { freePool('x:'); status('The picture could not be made on this device.'); return; }
  freePool('x:');                                               // the picture's own layers, given back at once
  const done = blob => {
    if (!blob) { status('The picture could not be made on this device.'); return; }
    const a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = 'nazalux-studio.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    status('Picture saved.');
  };
  if (c.toBlob) c.toBlob(done, 'image/png'); else done(null);
}));

/* ---------- the language button: one tap, the next language ---------- */
$('.lang').addEventListener('click', e => {
  e.preventDefault();
  if (!window.nzI18n) return;
  const L = ['en', 'de', 'fr', 'it'], l = L[(L.indexOf(nzI18n.lang) + 1) % L.length];
  nzI18n.set(l);
});
addEventListener('nz-lang', () => { ui(); fillSend(); requestAnimationFrame(fitFonts); });

let rsT = 0;
addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => invalidate(), 150); });
RM.addEventListener && RM.addEventListener('change', () => invalidate());

/* ---------- start ---------- */
(async () => {
  const fromLink = restore();
  txt.value = S.text;
  if (!lineFix()) userStyle = S.style;
  buildSwatches(); buildTubes(); fontButtons();
  visited.add(S.step); showStep(false);
  grainImg = new Image(); grainImg.src = '../assets/grain.png';
  const g = new Promise(r => { grainImg.onload = grainImg.onerror = r; setTimeout(r, 2500); });
  // the brick's own pictures too: the first strike then shows the real wall, not a plain one that swaps mid-way
  const bk = wallOf().lit ? Promise.race([brickLoad(), new Promise(r => setTimeout(r, 2500))]) : null;
  await Promise.all([loadFont(fontOf(S.font)), g, bk, document.fonts.load('500 13px Geist').catch(() => {})]);
  unGeo();
  if (S.mode === 'svg') { setMode('svg'); note(S.pendingSvg && S.pendingSvg.img ? 'Open your logo picture to see this design.' : 'Open your SVG file to see this design.'); }
  else { ensureProps(); ui(); }
  if (fromLink && S.mode === 'text') { ui(); scriptNote(); }
  // on the main page the sign is drawn once and switches on only when the page says the frame is in view
  if (document.documentElement.classList.contains('home')) {
    renderFull();
    let shown = false;
    addEventListener('message', e => { if (shown || e.origin !== location.origin || !e.data || e.data.type !== 'nz-show') return; shown = true; strike(); });
  } else strike();
  // a font arriving later (slow network) re-measures the letters (and the chips' names)
  if (document.fonts.ready) document.fonts.ready.then(() => { tilesText(); }).catch(() => {});
  document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', e => {
    fitFonts();
    const fam = fontOf(S.font).fam;
    if (S.mode !== 'text' || !(e.fontfaces || []).some(f => f.family.replace(/["']/g, '') === fam)) return;
    unGeo(); for (const k in gCache) delete gCache[k]; for (const k of [...SKC.keys()]) if (k.includes('|' + fam + '|')) SKC.delete(k); ui(); invalidate(); });
})();
})();
