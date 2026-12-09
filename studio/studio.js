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
const fin = v => typeof v === 'number' && isFinite(v);

/* ---------- the catalogue: tubes and the colours printed for them ---------- */
const WHITES = [1800, 2100, 2200, 2300, 2400, 2500, 2700, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500];
const span = (lo, hi) => [...new Set([lo, ...WHITES.filter(k => k > lo && k < hi), hi])];
const C5 = ['red', 'green', 'blue', 'yellow', 'orange'];
const PROFILES = [
  { id: 's16', name: 'Standard, bends sideways', size: '16 x 17 mm', w: 16, bend: 'side', bendMm: 120, whites: span(2400, 6500), cols: C5, tunable: true, rgb: true },
  { id: 's12', name: 'Medium, bends sideways', size: '12 x 12 mm', w: 12, bend: 'side', bendMm: 60, whites: span(2300, 6500), cols: C5, tunable: true, rgb: true },
  { id: 's10', name: 'Slim, whites only, bends sideways', size: '10 x 10 mm', w: 10, bend: 'side', bendMm: 60, whites: [2700, 3000, 3500, 4000, 5000, 5500, 6000], cols: [] },
  { id: 's6', name: 'Fine, bends sideways', size: '6 x 12 mm', w: 6, bend: 'side', bendMm: 30, whites: span(2200, 5800), cols: ['red', 'green', 'blue', 'yellow'], tunable: true },
  { id: 's4', name: 'Extra-fine, bends sideways', size: '4 x 10 mm', w: 4, bend: 'side', bendMm: 25, whites: span(2100, 6000), cols: ['red', 'green', 'blue'] },
  { id: 's8', name: 'Narrow tall, bends sideways', size: '8 x 17 mm', w: 8, bend: 'side', bendMm: 60, whites: span(2400, 6000), cols: ['red', 'green', 'blue', 'yellow'], tunable: true, rgb: true },
  { id: 't10', name: 'Slim, bends over the top', size: '10 x 10 mm', w: 10, bend: 'top', bendMm: 60, whites: span(2300, 6000), cols: C5, rgb: true },
  { id: 't16', name: 'Standard, bends over the top', size: '16 x 17 mm', w: 16, bend: 'top', bendMm: 120, whites: span(2300, 6000), cols: C5, rgb: true },
  { id: 'd10', name: 'Slim 3D, bends both ways', size: '10 x 10.5 mm', w: 10, bend: '3d', bendMm: 60, whites: span(2300, 6200), cols: C5 },
  { id: 'r23', name: 'Round, glows all round', size: 'Ø 23 mm', w: 23, bend: '360', bendMm: 120, whites: span(2400, 6500), cols: C5, rgb: true },
];
const BEND = { side: 'Bends sideways, flat on the wall.', top: 'Bends over the top.', '3d': 'Bends both ways.', 360: 'Glows all the way round, for signs that hang free.' };
const NAMES = { red: 'Red', green: 'Green', blue: 'Blue', yellow: 'Yellow', orange: 'Orange' };
// how each colour looks lit (orange is exactly the main page's neon)
const NAMED = { red: [255, 58, 44], green: [60, 255, 110], blue: [64, 112, 255], yellow: [255, 216, 64], orange: [255, 154, 69] };
const SITE = { room: [255, 122, 48], spill: [255, 106, 32], halo: [255, 127, 48], body: [255, 154, 69], core: [255, 217, 168], rim: [110, 40, 8], wash: [255, 140, 60] };

const FONTS = [
  { id: 'tilt', fam: 'Tilt Neon', wt: 400, style: 'solid', mono: true },
  { id: 'quick', fam: 'Quicksand', wt: 500, style: 'solid', mono: true },
  { id: 'neon', fam: 'Neonderthaw', wt: 400, style: 'solid', mono: true },
  { id: 'yell', fam: 'Yellowtail', wt: 400, style: 'solid' },
  { id: 'paci', fam: 'Pacifico', wt: 400, style: 'solid' },        // joined script: round each letter would cross its neighbours
  { id: 'jos', fam: 'Josefin Sans', wt: 600, style: 'outline' },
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
  mode: 'text', text: 'Hello', font: 'tilt', style: 'solid', profile: 's12', width: 100, wall: 'dark',
  tc: [], sc: [],                 // per curve: { c: colour id, s: strength 0-100, on }
  svg: null,                      // { items:[{path, box}], box, n }
  own: null,                      // { fam, name, style }
  pendingSvg: null,               // colours from a shared link, waiting for the client's own file
};
const sel = new Set();
const P = () => PROFILES.find(p => p.id === S.profile) || PROFILES[1];
const props = () => S.mode === 'text' ? S.tc : S.sc;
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
let GEO = null, geoKey = '';
function geom() {
  if (S.mode === 'svg') {
    const sv = S.svg; if (!sv) return null;
    return { kind: 'svg', items: sv.items, box: sv.box };
  }
  const f = fontOf(S.font), key = [S.text, f.fam, f.wt, S.style].join('|');
  if (GEO && geoKey === key) return GEO;
  const font = `${f.wt} 100px "${f.fam}", sans-serif`;
  meas.font = font;
  const m0 = meas.measureText('Hg');
  const asc = fin(m0.fontBoundingBoxAscent) ? m0.fontBoundingBoxAscent : 92, dsc = fin(m0.fontBoundingBoxDescent) ? m0.fontBoundingBoxDescent : 26;
  const lh = (asc + dsc) * 1.02;
  const lines = S.text.split('\n').slice(0, 3), items = [];
  lines.forEach((line, li) => {
    const w = meas.measureText(line).width, x0 = -w / 2, y = li * lh;
    for (const [j, ch] of graphemes(line)) {
      if (/^\s+$/.test(ch)) continue;
      const x = x0 + meas.measureText(line.slice(0, j)).width, m = meas.measureText(ch);
      const box = { x0: x - (m.actualBoundingBoxLeft || 0), x1: x + (fin(m.actualBoundingBoxRight) ? m.actualBoundingBoxRight : m.width),
        y0: y - (fin(m.actualBoundingBoxAscent) ? m.actualBoundingBoxAscent : asc), y1: y + (m.actualBoundingBoxDescent || 0) };
      if (!(box.x1 > box.x0) || !(box.y1 > box.y0)) continue;                    // a character the font cannot draw
      items.push({ ch, x, y, box });
    }
  });
  const box = union(items.map(i => i.box));
  GEO = { kind: 'text', items, box, font, style: S.style, mono: !!f.mono, g: glyphThickness(f.fam, f.wt) };
  geoKey = key;
  return GEO;
}
function union(bs) {
  if (!bs.length) return null;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const o of bs) { b.x0 = Math.min(b.x0, o.x0); b.y0 = Math.min(b.y0, o.y0); b.x1 = Math.max(b.x1, o.x1); b.y1 = Math.max(b.y1, o.y1); }
  return b;
}
const unGeo = () => { GEO = null; geoKey = ''; };

/* the sign inside its area: design units -> css px, and the tube in px from the real width */
function fit(G, area) {
  if (!G || !G.box || !G.items.length) return null;
  const b = G.box, dw = Math.max(b.x1 - b.x0, 1e-3), dh = Math.max(b.y1 - b.y0, 1e-3);
  const s = Math.min(area.w * .82 / dw, area.h * .56 / dh);
  if (!fin(s) || s <= 0) return null;
  const cx = area.x + area.w / 2, cy = area.y + area.h * .45;
  const signW = Math.max(dw, dh * 1e-3) * s, signH = dh * s;
  const T = Math.max(.7, P().w / 10 * signW / S.width);           // the width the client set is the sign's width
  return { s, ox: cx - (b.x0 + b.x1) / 2 * s, oy: cy - (b.y0 + b.y1) / 2 * s, T, U: Math.sqrt(T * signW / 123), signW, signH, cx, cy, top: cy - signH / 2, bottom: cy + signH / 2 };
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
}
// two small scratch canvases, the size of one letter
const scratch = () => { const c = document.createElement('canvas'); return { c, x: c.getContext('2d') }; };
const SCR = [scratch(), scratch(), scratch()];
function tmp(T, w, h) {
  if (T.c.width < w || T.c.height < h) { T.c.width = Math.max(w, T.c.width); T.c.height = Math.max(h, T.c.height); }
  T.x.setTransform(1, 0, 0, 1, 0, 0); T.x.globalCompositeOperation = 'source-over'; T.x.globalAlpha = 1; T.x.clearRect(0, 0, w, h);
  return T;
}

// design units -> device px of a layer canvas: device = k * (css + pad); optional mirror about the floor line
function mat(F, k, px, dx = 0, dy = 0, hz = null, py = px) {
  if (hz == null) return { a: k * F.s, d: k * F.s, e: k * (F.ox + px + dx), f: k * (F.oy + py + dy), s: F.s };
  return { a: k * F.s, d: -1.35 * k * F.s, e: k * (F.ox + px + dx), f: k * (-1.35 * (F.oy + dy) + 2.35 * hz + py), s: F.s };
}

/* draw every curve as a tube of width w (css px). fn(i) -> [css colour, alpha] or null.
   Text "along each letter": the glyph itself is the tube, grown or thinned to w (fill, then a stroke added or cut away). */
function paint(ctx, G, M, w, fn, small) {
  const wU = w / M.s;
  if (!(wU > 0) || !fin(M.a) || !fin(M.d) || !fin(M.e) || !fin(M.f)) return;
  const solid = G.kind === 'text' && G.style === 'solid', ms = !small && Math.max(Math.abs(M.a), Math.abs(M.d)) / Math.max(M.s, 1e-6) >= 1.5 ? .5 : 1;
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (G.kind === 'text') { ctx.font = G.font; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; }
  for (let i = 0; i < G.items.length; i++) {
    const st = fn(i); if (!st || !(st[1] > 0)) continue;
    const it = G.items[i];
    if (!solid) {
      ctx.setTransform(M.a, 0, 0, M.d, M.e, M.f);
      ctx.globalAlpha = Math.min(1, st[1]); ctx.strokeStyle = st[0]; ctx.lineWidth = wU;
      if (G.kind === 'text') ctx.strokeText(it.ch, it.x, it.y); else ctx.stroke(it.path);
      continue;
    }
    const sc = Math.max(Math.abs(M.a), Math.abs(M.d)), pad = Math.max(wU, G.g) * sc / 2 + 3;
    const xa = M.a * it.box.x0 + M.e, xb = M.a * it.box.x1 + M.e, ya = M.d * it.box.y0 + M.f, yb = M.d * it.box.y1 + M.f;
    const L = Math.max(0, Math.floor(Math.min(xa, xb) - pad)), Tp = Math.max(0, Math.floor(Math.min(ya, yb) - pad));
    const R = Math.min(cw, Math.ceil(Math.max(xa, xb) + pad)), B = Math.min(ch, Math.ceil(Math.max(ya, yb) + pad));
    if (R <= L || B <= Tp) continue;
    const w0 = R - L, h0 = B - Tp;
    let mk, dx = L, dy = Tp, dw = w0, dh = h0;
    if (!small && wU <= G.g + 1e-3) { mk = chainMask(G, it, i, M, wU, sc, ms); dx = M.e - mk.tx / ms; dy = M.f - mk.ty / ms; dw = mk.w / ms; dh = mk.h / ms; }
    else mk = glyphMask(G, it, M, wU, sc, L, Tp, w0, h0, ms);
    const t = tmp(SCR[0], mk.w, mk.h), tx = t.x;                   // the white shape, coloured
    tx.drawImage(mk.c, 0, 0, mk.w, mk.h, 0, 0, mk.w, mk.h); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = st[0]; tx.fillRect(0, 0, mk.w, mk.h);
    tx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = Math.min(1, st[1]); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(t.c, 0, 0, mk.w, mk.h, dx, dy, dw, dh);
  }
  ctx.restore();
}

/* one letter as a white tube of width wU, in a scratch canvas at ms times the layer's density. On a sharp screen
   the full-size layers make it at half density (the tube is softened afterwards anyway), a quarter of the work. */
function glyphMask(G, it, M, wU, sc, L, Tp, w0, h0, ms) {
  const w = Math.max(1, Math.ceil(w0 * ms)), h = Math.max(1, Math.ceil(h0 * ms)), t = tmp(SCR[1], w, h), x = t.x;
  x.setTransform(M.a * ms, 0, 0, M.d * ms, (M.e - L) * ms, (M.f - Tp) * ms);
  x.font = G.font; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.lineCap = 'round'; x.lineJoin = 'round';
  x.fillStyle = x.strokeStyle = '#fff';
  x.fillText(it.ch, it.x, it.y);
  if (wU > G.g + 1e-3) { x.lineWidth = wU - G.g; x.strokeText(it.ch, it.x, it.y); }
  else if (wU < G.g - 1e-3) {
    // thinner than the font: keep only what the glyph covers in every direction round it (an erosion of the
    // filled shape). Cutting the outline away instead would also cut the font's overlapping inner contours.
    const r = (G.g - wU) / 2 * sc * ms;
    if (r > .25) erode(t.c, x, w, h, r, 0);
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  return { c: t.c, w, h };
}
// erode a white shape in place by r px: keep what the shape covers at n points round each pixel. 'turn' rotates
// the points, so several small steps add up to a round erosion rather than an octagon.
function erode(c, x, w, h, r, turn) {
  const u = tmp(SCR[2], w, h); u.x.drawImage(c, 0, 0, w, h, 0, 0, w, h);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in';
  const n = clamp(Math.ceil(2 * Math.PI * r / 1.6), 8, 64);
  for (let j = 0; j < n; j++) { const a = (j + turn) / n * 2 * Math.PI; x.drawImage(u.c, 0, 0, w, h, r * Math.cos(a), r * Math.sin(a), w, h); }
  x.globalCompositeOperation = 'source-over';
}
/* The tube strokes of one build come widest first (under, rim, glass, body ... core, highlight). Each letter is
   thinned once from the font's outline to the widest stroke ('base'); every narrower stroke starts from that base
   and is only thinned by the difference, which is a small, cheap step. (Thinning step on step would eat the soft
   edge a little more each time, so it is never more than two steps.) Lives for one build only. */
const CHAIN = new Map();
function chainMask(G, it, i, M, wU, sc, ms) {
  const key = [i, M.a.toFixed(5), M.d.toFixed(5), ms].join('|');
  let ch = CHAIN.get(key);
  const mk = () => { const c = document.createElement('canvas'), x = c.getContext('2d'); if (!x) throw new Error('no canvas'); return { c, x }; };
  if (!ch || ch.wU < wU - 1e-6) {
    const pad = G.g * sc / 2 + 3;
    const bx = [M.a * it.box.x0, M.a * it.box.x1], by = [M.d * it.box.y0, M.d * it.box.y1];
    const x0 = Math.min(...bx), y0 = Math.min(...by);
    const w = Math.max(1, Math.ceil(ms * (Math.max(...bx) - x0 + 2 * pad))), h = Math.max(1, Math.ceil(ms * (Math.max(...by) - y0 + 2 * pad)));
    if (!ch) { ch = { base: mk(), work: mk() }; CHAIN.set(key, ch); }
    for (const o of [ch.base, ch.work]) { o.c.width = w; o.c.height = h; }
    Object.assign(ch, { w, h, tx: ms * (pad - x0), ty: ms * (pad - y0), wU, c: ch.base.c });
    const x = ch.base.x;
    x.setTransform(ms * M.a, 0, 0, ms * M.d, ch.tx, ch.ty);
    x.font = G.font; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = '#fff';
    x.fillText(it.ch, it.x, it.y);
    x.setTransform(1, 0, 0, 1, 0, 0);
    const r = (G.g - wU) / 2 * sc * ms;
    if (r > .25) erode(ch.base.c, ch.base.x, w, h, r, 0);
    return ch;
  }
  const r = (ch.wU - wU) / 2 * sc * ms - .3;                      // .3 px: the soft edge the second step takes off
  if (r <= .15) { ch.c = ch.base.c; return ch; }
  const x = ch.work.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(ch.base.c, 0, 0); x.globalCompositeOperation = 'source-over';
  erode(ch.work.c, x, ch.w, ch.h, r, .5);
  ch.c = ch.work.c;
  return ch;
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
  const b = G.box, dx = o.dx || 0, dy = o.dy || 0;
  let x0 = F.ox + b.x0 * F.s + dx, x1 = F.ox + b.x1 * F.s + dx, y0 = F.oy + b.y0 * F.s + dy, y1 = F.oy + b.y1 * F.s + dy;
  if (o.hz != null) { const m0 = -1.35 * y1 + 2.35 * o.hz, m1 = -1.35 * y0 + 2.35 * o.hz; y0 = m0; y1 = m1; }
  // only the part of the screen the glow can reach (never beyond the frame plus the fade)
  x0 = Math.max(x0 - pad, -pad); y0 = Math.max(y0 - pad, -pad); x1 = Math.min(x1 + pad, fr.W + pad); y1 = Math.min(y1 + pad, fr.H + pad);
  if (!(x1 > x0) || !(y1 > y0)) return null;
  const W = Math.max(2, Math.ceil((x1 - x0) * k)), H = Math.max(2, Math.ceil((y1 - y0) * k));
  const e = pooled((fr.pre || '') + key, W, H, true);
  e.x.fillStyle = '#000'; e.x.fillRect(0, 0, W, H);
  paint(e.x, G, mat(F, k, -x0, dx, dy, o.hz, -y0), w, fn, true);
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
  const BG = { dark: ['#1a130d', '#0d0a07', '#050403'], concrete: ['#2c2a27', '#181715', '#080807'], day: ['#ece7df', '#d8d1c6', '#b4ab9f'] };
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
function drawWall(ctx, fr, wl) {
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

/* ---------- the scene: everything that does not change while the sign strikes on ---------- */
function buildScene(fr, groups) {
  const G = geom(), F = fit(G, fr.area), wl = wallOf(), pre = fr.pre || '';
  const sc = { fr, F, G, wl, groups: [] };
  const hz = F ? Math.min(fr.H * .95, Math.max(fr.area.y + fr.area.h * .76, F.bottom + fr.H * .05)) : fr.H * .7;
  fr.floor = F ? Math.min(hz - fr.H * .08, Math.max(fr.area.y + fr.area.h * .62, F.cy)) : fr.H * .56;
  sc.hz = hz;
  if (!F) return sc;
  // "along each letter": the glyph itself is the tube. Even-stroke fonts are drawn at the real tube width;
  // fonts with thick and thin strokes are never cut thinner than drawn (a uniform cut would erase their hairlines)
  const T = G.kind === 'text' && G.style === 'solid' && !G.mono ? Math.max(F.T, G.g * F.s) : F.T;
  const U = Math.max(Math.sqrt(T * F.signW / 123), T * .6), pr = props();
  const str = i => { const c = pr[i]; return c && c.on ? clamp(c.s, 0, 100) / 100 : 0; };
  const W = Math.round(fr.W * fr.k), H = Math.round(fr.H * fr.k), k = fr.k;
  const reflMask = y => { const t = (y - hz) / Math.max(1, fr.H - hz); if (t <= 0 || t >= .55) return 0; return t < .1 ? t / .1 * .9 : t < .24 ? .9 - (t - .1) / .14 * .55 : .35 * (1 - (t - .24) / .31); };
  // the part of the frame the tube itself can touch (device px), so the small passes skip the empty wall
  const m = T * 1.2 + 6, R = {
    x0: Math.max(0, Math.floor((F.ox + G.box.x0 * F.s - m) * k)), y0: Math.max(0, Math.floor((F.oy + G.box.y0 * F.s - m) * k)),
    x1: Math.min(W, Math.ceil((F.ox + G.box.x1 * F.s + m) * k)), y1: Math.min(H, Math.ceil((F.oy + G.box.y1 * F.s + m) * k)) };

  // the full-frame layers (shadow, glass, tube) hold something only round the sign: composite copies just that box
  const m2 = T * 2.6 + 10;
  sc.box = { x: Math.max(0, Math.floor((F.ox + G.box.x0 * F.s - m2) * k)), y: Math.max(0, Math.floor((F.oy + G.box.y0 * F.s - m2) * k)) };
  sc.box.w = Math.min(W, Math.ceil((F.ox + G.box.x1 * F.s + m2) * k)) - sc.box.x; sc.box.h = Math.min(H, Math.ceil((F.oy + G.box.y1 * F.s + m2) * k)) - sc.box.y;

  // under the tube: its soft shadow and the dark lower edge (always there, lit or not)
  const under = pooled(pre + 'under', W, H);
  const shadow = low('shadow', G, F, fr, 5 / 7.2 * T, Math.max(.28 * T, .6), () => ['#fff', S.wall === 'day' ? .32 : .5], { dx: 2.5 / 7.2 * T, dy: 5 / 7.2 * T, shadow: true });
  drawLow(under.x, shadow, k, 1);
  // every full-size stroke is queued and drawn widest first: each letter is then thinned step by step (chainMask)
  const jobs = [], job = (ctx, M2, w, fn) => jobs.push({ w, run: () => paint(ctx, G, M2, w, fn) });
  job(under.x, mat(F, k, 0, .9 / 7.2 * T, 1.5 / 7.2 * T), 7.6 / 7.2 * T, () => ['#000', S.wall === 'day' ? .14 : .4]);
  sc.under = under.c;

  // the glass: faint and clear on a dark wall, milky white in daylight
  const glass = pooled(pre + 'glass', W, H), M = mat(F, k, 0), hl = mat(F, k, 0, -.8 / 7.2 * T, -1.4 / 7.2 * T);
  if (wl.glass === 'day') {
    job(glass.x, M, T * 1.08, () => ['#6b6258', .35]);
    job(glass.x, M, T, () => ['rgb(247,243,237)', .96]);
    job(glass.x, hl, Math.max(.6 / 7.2 * T, .5), () => ['#fff', .8]);
  } else {
    job(glass.x, M, T, () => ['rgb(255,236,214)', .07]);
    job(glass.x, hl, Math.max(.6 / 7.2 * T, .4), () => ['rgb(255,245,230)', .33]);
  }
  sc.glass = glass.c;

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
  CHAIN.clear();
  jobs.sort((a, b) => b.w - a.w).forEach(j => j.run());           // a stable sort: equal widths keep their order
  for (const [, ch] of CHAIN) for (const o of [ch.base, ch.work]) o.c.width = o.c.height = 0;
  CHAIN.clear();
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
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWall(ctx, fr, wl);
  if (F) {
    const n = sc.groups.length || 1;
    // the warm wash on the wall and the pool on the floor
    ctx.globalCompositeOperation = wl.blend;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    sc.groups.forEach((g, i) => {
      const L = g && g.washL, v = clamp(levels[i], 0, 1); if (!L || !(v > 0)) return;
      ctx.globalAlpha = v; ctx.drawImage(L.c, L.x * k, L.y * k, L.w * k, L.h * k);
    });
    // the reflection on the floor
    sc.groups.forEach((g, i) => { if (!g) return; drawLow(ctx, g.refl, k, levels[i] * .15 * wl.refl); drawLow(ctx, g.reflW, k, levels[i] * .1 * wl.refl); });
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const bx = sc.box, blit = c => { if (bx.w > 0 && bx.h > 0) ctx.drawImage(c, bx.x, bx.y, bx.w, bx.h, bx.x, bx.y, bx.w, bx.h); };
    blit(sc.under);
    if (wl.glass === 'day') blit(sc.glass);
    // the light: room, spill, halo
    ctx.globalCompositeOperation = wl.blend;
    sc.groups.forEach((g, i) => {
      if (!g) return; const v = levels[i];
      drawLow(ctx, g.room, k, v * wl.room); drawLow(ctx, g.spill, k, v * wl.spill); drawLow(ctx, g.halo, k, v * wl.halo);
    });
    // the gas column in the tube
    ctx.globalCompositeOperation = 'source-over';
    sc.groups.forEach((g, i) => { if (!g || !(levels[i] > 0)) return; ctx.globalAlpha = Math.min(1, levels[i]); blit(g.body); });
    ctx.globalAlpha = 1;
    if (wl.glass !== 'day') blit(sc.glass);
  }
  // vignette, and the grain for the saved picture (on screen the grain is the main page's CSS layer over the canvas)
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ellipse(ctx, W * .5, H * .48, W * .7, H * .65, [[0, 'rgba(0,0,0,0)'], [.45, 'rgba(0,0,0,0)'], [.75, `rgba(0,0,0,${wl.vig[0]})`], [1, `rgba(0,0,0,${wl.vig[1]})`]], 0, 0, W, H);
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

/* ---------- on screen ---------- */
const stage = $('#stage'), sctx = stage.getContext('2d', { alpha: false });
const over = $('#over'), octx = over.getContext('2d');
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
  return { W, H, k: k * kq, area: signArea(W, H) };
}
function sizeCanvases(fr) {
  const w = Math.round(fr.W * fr.k), h = Math.round(fr.H * fr.k);
  if (stage.width !== w || stage.height !== h) { stage.width = w; stage.height = h; }
  if (over.width !== w || over.height !== h) { over.width = w; over.height = h; }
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
    composite(sctx, SCENE, [1]);
  });
  drawOver();
}
const PREV = { c: document.createElement('canvas') }; PREV.x = PREV.c.getContext('2d', { alpha: false });
// draw a scene at a lower density into PREV, then scale it up onto the stage
function viaPrev(sc, levels) {
  const w = Math.round(sc.fr.W * sc.fr.k), h = Math.round(sc.fr.H * sc.fr.k);
  if (PREV.c.width !== w || PREV.c.height !== h) { PREV.c.width = w; PREV.c.height = h; }
  composite(PREV.x, sc, levels);
  sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
  sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(PREV.c, 0, 0, stage.width, stage.height);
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
    for (let i = G.items.length - 1; i >= 0; i--) if (pick.isPointInPath(G.items[i].path, x, y)) return i;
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
function drawOver() {
  const k = FR ? FR.k : 1;
  octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, over.width, over.height);
  const sc = SCENE; if (!sc || !sc.F || !sel.size) return;
  const { F, G } = sc, pad = F.T / 2 + 7;
  octx.setTransform(k, 0, 0, k, 0, 0);
  octx.strokeStyle = 'rgba(255,226,196,.75)'; octx.lineWidth = 1.25; octx.lineCap = 'round';
  octx.shadowColor = 'rgba(0,0,0,.7)'; octx.shadowBlur = 3;
  for (const i of sel) {
    const it = G.items[i]; if (!it) continue;
    const b = it.box, x0 = F.ox + b.x0 * F.s - pad, x1 = F.ox + b.x1 * F.s + pad, y0 = F.oy + b.y0 * F.s - pad, y1 = F.oy + b.y1 * F.s + pad;
    const l = Math.min(10, (x1 - x0) / 3, (y1 - y0) / 3);
    octx.beginPath();
    octx.moveTo(x0, y0 + l); octx.lineTo(x0, y0); octx.lineTo(x0 + l, y0);
    octx.moveTo(x1 - l, y0); octx.lineTo(x1, y0); octx.lineTo(x1, y0 + l);
    octx.moveTo(x1, y1 - l); octx.lineTo(x1, y1); octx.lineTo(x1 - l, y1);
    octx.moveTo(x0 + l, y1); octx.lineTo(x0, y1); octx.lineTo(x0, y1 - l);
    octx.stroke();
  }
}
let down = null;
over.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
over.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { down = null; return; }
  down = null;
  const i = hit(e.clientX, e.clientY), multi = e.shiftKey || e.ctrlKey || e.metaKey;
  if (i < 0) { if (!multi) sel.clear(); }
  else if (multi) { sel.has(i) ? sel.delete(i) : sel.add(i); }
  else if (sel.size === 1 && sel.has(i)) sel.clear();
  else { sel.clear(); sel.add(i); }
  drawOver(); ui();
});

/* ---------- controls ---------- */
const targets = () => { const n = (geom() || { items: [] }).items.length; return sel.size ? [...sel].filter(i => i < n) : [...Array(n).keys()]; };
function ensureProps() {
  const G = geom(), n = G ? G.items.length : 0, pr = props(), Pp = P();
  const last = pr.length ? pr[pr.length - 1] : null;
  while (pr.length < n) pr.push({ c: last ? last.c : defCol(Pp), s: last ? last.s : 100, on: true });
  for (const i of [...sel]) if (i >= n) sel.delete(i);
}
function setProp(key, v, quick) {
  ensureProps();
  const pr = props();
  for (const i of targets()) pr[i][key] = v;
  ui(); invalidate(quick);
}
let statusT = 0;
function status(msg) { const el = $('#status'); el.textContent = msg ? tr(msg) : ''; clearTimeout(statusT); if (msg) statusT = setTimeout(() => { el.textContent = ''; }, 6000); }

function fontButtons() {
  const box = $('#fonts'); box.textContent = '';
  const list = FONTS.slice(); if (S.own) list.push({ id: 'own', fam: S.own.fam, wt: 400, label: S.own.name });
  for (const f of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.font = f.id; b.setAttribute('data-noi18n', '');
    b.textContent = f.label || f.fam; b.title = f.label || f.fam;
    b.style.fontFamily = `"${f.fam}", sans-serif`; b.style.fontWeight = f.wt;
    if (f.id === 'own') b.className = 'own';
    b.addEventListener('click', () => chooseFont(f.id));
    box.appendChild(b);
  }
}
async function loadFont(f) {
  if (f.id === 'own') return;
  try { await Promise.race([document.fonts.load(`${f.wt} 100px "${f.fam}"`, S.text || 'Hello'), new Promise(r => setTimeout(r, 3000))]); } catch (_) { /* fallback font */ }
}
async function chooseFont(id) {
  const f = fontOf(id);
  S.font = f.id; S.style = f.style || 'solid';
  await loadFont(f); unGeo(); ensureProps(); ui(); invalidate();
}

const langNow = () => (window.nzI18n && nzI18n.lang) || '';
/* chips and swatches are built once per layout and then only updated in place: rebuilding them on every
   change would destroy the open colour picker (its popup closes) and cost work on every slider tick */
function chips() {
  const G = geom(), box = $('#chips'), pr = props();
  const sig = [langNow(), G ? G.kind : '', G ? G.items.map(it => it.ch || '').join('\u0001') : '', G ? G.items.length : 0].join('|');
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig; box.textContent = '';
    const all = document.createElement('button');
    all.type = 'button'; all.className = 'all'; all.textContent = 'All';
    all.addEventListener('click', () => { sel.clear(); drawOver(); ui(); });
    box.appendChild(all);
    if (G) G.items.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('data-noi18n', ''); b.dataset.i = i;
      b.textContent = G.kind === 'text' ? it.ch : String(i + 1);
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
    b.setAttribute('aria-label', (G.kind === 'text' ? it.ch : '#' + (i + 1)) + ' · ' + (c ? colName(c.c) : ''));
    b.setAttribute('aria-pressed', String(sel.has(i)));
    if (c) { b.style.setProperty('--c', toHex(rgbOf(c.c))); b.style.setProperty('--o', c.on ? .3 + .7 * c.s / 100 : .12); }
  }
}
function swatches() {
  const Pp = P(), box = $('#swatches'), pr = props(), tg = targets();
  const cur = tg.length && tg.every(i => pr[i] && pr[i].c === pr[tg[0]].c) ? pr[tg[0]].c : null;
  const sig = Pp.id + '|' + langNow();
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig; box.textContent = '';
    const row = (title, ids) => {
      const r = document.createElement('div'); r.className = 'swrow';
      if (title) { const s = document.createElement('small'); s.textContent = title; r.appendChild(s); }
      for (const id of ids) {
        const b = document.createElement('button'), c = rgbOf(id);
        b.type = 'button'; b.className = 'sw'; b.setAttribute('data-noi18n', ''); b.dataset.c = id;
        b.style.setProperty('--c', toHex(c)); b.style.setProperty('--g', rgba(c, .55));
        b.title = colName(id); b.setAttribute('aria-label', colName(id));
        b.addEventListener('click', () => setProp('c', id));
        r.appendChild(b);
      }
      box.appendChild(r);
    };
    if (Pp.cols.length) row('', Pp.cols);
    row(tr(Pp.tunable ? 'White · tunable white also made' : 'White'), Pp.whites.map(k => 'K' + k));
    if (Pp.rgb) {
      const r = document.createElement('div'); r.className = 'swrow';
      const l = document.createElement('label'); l.className = 'rgb';
      const inp = document.createElement('input'); inp.type = 'color'; inp.value = '#ff4fa0';
      inp.setAttribute('aria-label', 'RGB');
      inp.addEventListener('input', () => setProp('c', inp.value.toLowerCase(), true));
      inp.addEventListener('change', () => invalidate(false));
      const t = document.createElement('span'); t.textContent = 'RGB'; t.setAttribute('data-noi18n', '');
      l.append(inp, t); r.appendChild(l); box.appendChild(r);
    }
  }
  for (const b of box.querySelectorAll('.sw')) b.setAttribute('aria-pressed', String(cur === b.dataset.c));
  const l = box.querySelector('.rgb');
  if (l) {
    const isRgb = !!(cur && cur[0] === '#'); l.classList.toggle('on', isRgb);
    const inp = l.querySelector('input');
    if (isRgb && document.activeElement !== inp && inp.value.toLowerCase() !== cur) inp.value = cur;
  }
}
function setRange(el) { const p = (el.value - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', p + '%'); }
function ui() {
  ensureProps();
  const pr = props(), tg = targets(), f = tg.length ? pr[tg[0]] : null, Pp = P();
  // radio groups: the checked one is the single tab stop, arrow keys move inside the group
  const radio = (q, d, v) => $$(q).forEach(b => { const c = b.dataset[d] === v; b.setAttribute('aria-checked', String(c)); b.tabIndex = c ? 0 : -1; });
  radio('#fonts [data-font]', 'font', S.font); radio('#styles [data-style]', 'style', S.style); radio('#walls [data-wall]', 'wall', S.wall);
  const str = $('#str'), on = $('#on');
  if (f) { str.value = f.s; on.checked = tg.some(i => pr[i].on); }
  str.disabled = on.disabled = !f;
  $('#strv').textContent = (f ? f.s : 0) + '%'; setRange(str);
  $('#prof').value = S.profile;
  $('#profinfo').textContent = tr(BEND[Pp.bend]) + ' ' + tr(`Tightest bend: ${Pp.bendMm} mm across.`);
  const wid = $('#wid'); wid.value = S.width; setRange(wid);
  $('#widv').textContent = S.width + ' cm';
  const G = geom();
  if (G && G.box) {
    const h = Math.round(S.width * (G.box.y1 - G.box.y0) / Math.max(1e-3, G.box.x1 - G.box.x0));
    $('#size').textContent = tr(`About ${S.width} x ${h} cm (outer size).`);
  } else $('#size').textContent = '';
  $('#svgsend').hidden = S.mode !== 'svg';
  document.body.dataset.wall = S.wall;
  stage.setAttribute('aria-label', tr('Preview of your neon sign'));
  chips(); swatches();
}

// tabs
function setMode(m) {
  S.mode = m; sel.clear();
  $('#tab-text').setAttribute('aria-selected', String(m === 'text')); $('#tab-svg').setAttribute('aria-selected', String(m === 'svg'));
  $('#tab-text').tabIndex = m === 'text' ? 0 : -1; $('#tab-svg').tabIndex = m === 'svg' ? 0 : -1;
  $('#p-text').hidden = m !== 'text'; $('#p-svg').hidden = m !== 'svg';
  if (m === 'svg' && !S.svg) status('Choose an SVG file to start.');
  ui(); invalidate();
}
$('#tab-text').addEventListener('click', () => setMode('text'));
$('#tab-svg').addEventListener('click', () => setMode('svg'));
$('.tabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const m = S.mode === 'text' ? 'svg' : 'text'; setMode(m); $('#tab-' + m).focus();
});

const txt = $('#txt');
txt.value = S.text;
txt.addEventListener('input', () => {
  const { v, emoji } = cleanText(txt.value);
  if (v !== txt.value) txt.value = v;
  if (emoji) status('Emoji cannot be made as a neon tube. Please use letters, numbers and signs.');
  S.text = v; unGeo(); ensureProps();
  const f = fontOf(S.font); if (f.id !== 'own') document.fonts.load(`${f.wt} 100px "${f.fam}"`, v).then(() => { unGeo(); invalidate(); }).catch(() => {});
  ui(); invalidate(true);
});
$$('#styles [data-style]').forEach(b => b.addEventListener('click', () => { S.style = b.dataset.style; unGeo(); ui(); invalidate(); }));
$$('#walls [data-wall]').forEach(b => b.addEventListener('click', () => { S.wall = b.dataset.wall; ui(); invalidate(); }));
for (const g of ['#fonts', '#styles', '#walls']) $(g).addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const bs = $$(g + ' button'), i = bs.indexOf(document.activeElement); if (i < 0) return;
  e.preventDefault(); const n = bs[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? bs.length - 1 : 1)) % bs.length]; n.focus(); n.click();
});
$('#str').addEventListener('input', e => { const v = +e.target.value; setRange(e.target); $('#strv').textContent = v + '%'; setProp('s', v, true); });
$('#str').addEventListener('change', () => invalidate(false));
$('#on').addEventListener('change', e => setProp('on', e.target.checked));
$('#wid').addEventListener('input', e => { S.width = clamp(+e.target.value, 30, 300); ui(); invalidate(true); });
$('#wid').addEventListener('change', () => invalidate(false));
const prof = $('#prof');
for (const p of PROFILES) { const o = document.createElement('option'); o.value = p.id; o.textContent = `${p.name} · ${p.size}`; prof.appendChild(o); }
prof.addEventListener('change', () => {
  S.profile = prof.value; const Pp = P(); let moved = false;
  for (const arr of [S.tc, S.sc]) for (const c of arr) { const n = nearest(Pp, c.c); if (n !== c.c) { c.c = n; moved = true; } }
  if (moved) status('Some colours are not made in this tube. They now show the closest one.');
  ui(); invalidate();
});

// the panel opens and closes
$('#sheet').addEventListener('click', () => {
  const closed = panel.classList.toggle('closed');
  $('#sheet').setAttribute('aria-expanded', String(!closed));
  invalidate();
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
async function importSvg(file) {
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { status('This file is larger than 2 MB. Please use a simpler SVG.'); return; }
  const text = await file.text();
  if (!/<svg[\s>]/i.test(text)) { status('This is not an SVG file. Please export your logo as SVG.'); return; }
  const parse = t => { try { return new DOMParser().parseFromString(t, 'image/svg+xml'); } catch (_) { return null; } };
  let doc = parse(text);
  // copied from web code an <svg> often has no xmlns: it then parses as no SVG at all, so add it and read again
  if (doc && doc.documentElement && doc.documentElement.localName === 'svg' && doc.documentElement.namespaceURI !== SVGNS)
    doc = parse(text.replace(/<svg(?=[\s>])/i, `<svg xmlns="${SVGNS}"`));
  if (!doc || doc.getElementsByTagName('parsererror').length || doc.documentElement.localName !== 'svg' || doc.documentElement.namespaceURI !== SVGNS) { status('This SVG could not be read. Please export it again as plain SVG.'); return; }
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
      items.push({ path, box, col: fromElement(Pp, cssColour(cs.stroke !== 'none' ? cs.stroke : cs.fill)) });
      if (items.length >= 400) break;
    }
    host.textContent = '';
    if (!items.length) { status('No lines or shapes found in this SVG. Text in an SVG must be converted to paths first.'); return; }
    S.svg = { items, box: union(items.map(i => i.box)), n: items.length };
    S.sc = items.map(it => ({ c: it.col, s: 100, on: true }));
    if (S.pendingSvg && S.pendingSvg.n === items.length) { S.sc = S.pendingSvg.props; status('Your file matches the shared design. Its colours are back.'); }
    else status(items.length >= 400 ? 'Your logo has many parts. The first 400 are shown.' : '');
    S.pendingSvg = null;
    $('#svginfo').textContent = items.length === 1 ? tr('1 tube in this logo.') : tr(`${items.length} tubes in this logo.`);
    sel.clear(); setMode('svg'); strike();
  } catch (err) {
    host.textContent = '';
    status('This SVG could not be read. Please export it again as plain SVG.');
  }
}
$('#svgfile').addEventListener('change', e => { importSvg(e.target.files[0]); e.target.value = ''; });
const drop = $('#drop');
const isFont = f => /\.(ttf|otf|woff2?)$/i.test(f.name);
for (const t of [drop, document.body]) {
  t.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  t.addEventListener('dragleave', () => drop.classList.remove('over'));
  t.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation(); drop.classList.remove('over');
    const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return;
    if (isFont(f)) ownFont(f); else importSvg(f);
  });
}

/* ---------- the design in the link ---------- */
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const packArr = a => a.every(v => v === a[0]) ? a[0] : a;
function designState() {
  const G = geom(), n = G ? G.items.length : 0, pr = props().slice(0, n);
  const o = { v: 1, m: S.mode === 'svg' ? 's' : 't', p: S.profile, w: S.width, l: S.wall,
    c: packArr(pr.map(c => c.c)), s: packArr(pr.map(c => c.s)), o: packArr(pr.map(c => c.on ? 1 : 0)) };
  if (S.mode === 'text') { o.t = S.text; o.f = S.font; o.y = S.style; } else o.n = n;
  return o;
}
const link = () => location.href.split('#')[0] + '#d=' + b64(JSON.stringify(designState()));
let hashT = 0;
function saveHash() { clearTimeout(hashT); hashT = setTimeout(() => { try { history.replaceState(null, '', '#d=' + b64(JSON.stringify(designState()))); } catch (_) { /* file:// or blocked */ } }, 400); }
// a damaged or hand-made link never breaks the page: anything odd falls back to the default design
const DEFAULTS = JSON.stringify({ mode: S.mode, text: S.text, font: S.font, style: S.style, profile: S.profile, width: S.width, wall: S.wall });
function restore() {
  try { return restoreFrom(); }
  catch (_) { Object.assign(S, JSON.parse(DEFAULTS), { tc: [], sc: [], pendingSvg: null }); return false; }
}
function restoreFrom() {
  const m = location.hash.match(/#d=([A-Za-z0-9_-]+)/); if (!m) return false;
  let o; try { o = JSON.parse(unb64(m[1])); } catch (_) { return false; }
  if (!o || o.v !== 1) return false;
  if (PROFILES.some(p => p.id === o.p)) S.profile = o.p;
  if (fin(o.w)) S.width = clamp(Math.round(o.w / 5) * 5, 30, 300);
  if (own(WALLS, o.l)) S.wall = o.l;
  const Pp = P(), arr = (v, n) => Array.isArray(v) ? v.slice(0, n) : Array(n).fill(v);
  const mk = n => { const c = arr(o.c, n), s = arr(o.s, n), on = arr(o.o, n); return [...Array(n).keys()].map(i => ({ c: validCol(c[i]) ? nearest(Pp, c[i]) : defCol(Pp), s: fin(s[i]) ? clamp(Math.round(s[i]), 0, 100) : 100, on: on[i] !== 0 })); };
  if (o.m === 't') {
    if (typeof o.t === 'string') S.text = cleanText(o.t).v;
    if (o.f === 'own') { S.font = 'tilt'; status('This design used its own font. It shows in Tilt Neon here.'); }
    else if (FONTS.some(f => f.id === o.f)) S.font = o.f;
    S.style = o.y === 'outline' ? 'outline' : 'solid';
    const n = letterCount(S.text);
    S.tc = mk(Math.min(n, 40));
  } else if (o.m === 's' && fin(o.n) && o.n > 0 && o.n <= 400) {
    S.mode = 'svg';
    S.pendingSvg = { n: o.n, props: mk(o.n) };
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
  const Pp = P(), G = geom(), pr = props().slice(0, G ? G.items.length : 0);
  const cols = [...new Set(pr.filter(c => c.on && c.s > 0).map(c => c.c[0] === '#' ? 'RGB ' + c.c : colName(c.c)))].join(', ');
  const lines = [];
  if (S.mode === 'text') lines.push(tr('Text') + ': ' + S.text.replace(/\n/g, ' / '));
  else lines.push(tr('Logo: my SVG file, attached to this message.'));
  lines.push(tr('Width') + ': ' + S.width + ' cm');
  lines.push(tr('Neon tube') + ': ' + tr(Pp.name) + ' · ' + Pp.size);
  if (cols) lines.push(tr('Colour') + ': ' + cols);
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
$('#copy').addEventListener('click', async () => {
  const l = link();
  try { await navigator.clipboard.writeText(l); status('Link copied.'); }
  catch (_) { status('Copy this link: ') ; $('#status').textContent += l; }
});
$('#strike').addEventListener('click', strike);
$('#dl').addEventListener('click', () => {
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
});

/* ---------- the language button: one tap, the next language ---------- */
$('.lang').addEventListener('click', e => {
  e.preventDefault();
  if (!window.nzI18n) return;
  const L = ['en', 'de', 'fr', 'it'], l = L[(L.indexOf(nzI18n.lang) + 1) % L.length];
  nzI18n.set(l);
});
addEventListener('nz-lang', () => { ui(); fillSend(); });

let rsT = 0;
addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => invalidate(), 150); });
RM.addEventListener && RM.addEventListener('change', () => invalidate());

/* ---------- start ---------- */
(async () => {
  const fromLink = restore();
  txt.value = S.text;
  fontButtons();
  grainImg = new Image(); grainImg.src = '../assets/grain.png';
  const g = new Promise(r => { grainImg.onload = grainImg.onerror = r; setTimeout(r, 2500); });
  await Promise.all([loadFont(fontOf(S.font)), g, document.fonts.load('500 13px Geist').catch(() => {})]);
  unGeo();
  if (S.mode === 'svg') { setMode('svg'); status('Open your SVG file to see this design.'); }
  else { ensureProps(); ui(); }
  if (fromLink && S.mode === 'text') ui();
  strike();
  // a font arriving later (slow network) re-measures the letters
  document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', e => {
    const fam = fontOf(S.font).fam;
    if (S.mode !== 'text' || !(e.fontfaces || []).some(f => f.family.replace(/["']/g, '') === fam)) return;
    unGeo(); for (const k in gCache) delete gCache[k]; ui(); invalidate(); });
})();
})();
