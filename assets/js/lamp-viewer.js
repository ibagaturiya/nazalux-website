/*
  NAZALUX lamp viewer
  -------------------
  The host page needs this importmap ONCE in <head>, before any module script:

  <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>

  Then:
    <link rel="stylesheet" href="assets/css/lamp-viewer.css">
    <script type="module" src="assets/js/lamp-viewer.js"></script>
    <div class="lamp-viewer" data-src="assets/lamps.json"></div>

  Every .lamp-viewer[data-src] on the page mounts automatically.
  mountLampViewer(el) is exported for elements added later.
  three.js is loaded with a dynamic import, so a missing importmap, a CDN
  failure or no WebGL ends in a quiet text fallback (lamp list with specs).
*/

const DPR_CAP = 1.75;
// at most this many pixels drawn per frame: a big window on a sharp screen does not multiply the work
const PIXEL_BUDGET = 2.4e6;
// adaptive quality: when frames come too slowly, the window draws fewer pixels (steps of this list)
const QUALITY_STEPS = [1, 0.82, 0.68, 0.55, 0.42];   // the last step also drops the glow pass
// the opening run through the lamps (landing on ORA)
const TOUR = ['hexagon', 'free', 'line', 'oval', 'round', 'square'];   // looks, landing on the ring
const PRESETS = [2700, 3000, 4000];
// RGB: a few ready colours, the same on every computer (the browser's own picker differs per system); "Custom" still opens it
const RGB_PRESETS = [['Blue', '#2f6bff'], ['Ice blue', '#5cc8ff'], ['Turquoise', '#16d9c4'], ['Green', '#3bdc5f'],
  ['Amber', '#ffa126'], ['Red', '#ff3434'], ['Magenta', '#ff3bd4'], ['Violet', '#9050ff']];
// overview pictures: drawn at this size (about twice their size on screen, so they stay sharp)
const THUMB_W = 480, THUMB_H = 300;
const reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const prefersReducedMotion = () => !!(reduceMotionQuery && reduceMotionQuery.matches);

let threePromise = null;
function loadThree() {
  if (!threePromise) {
    threePromise = Promise.all([
      import('three'),
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/lights/RectAreaLightUniformsLib.js'),
    ]).then(([THREE, ec, rp, bp, op, ra]) => {
      ra.RectAreaLightUniformsLib.init();
      return {
        THREE,
        EffectComposer: ec.EffectComposer,
        RenderPass: rp.RenderPass,
        UnrealBloomPass: bp.UnrealBloomPass,
        OutputPass: op.OutputPass,
      };
    });
  }
  return threePromise;
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- small helpers ---------- */

function el(tag, cls, attrs) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (attrs) for (const k in attrs) {
    if (k === 'text') n.textContent = attrs[k];
    else n.setAttribute(k, attrs[k]);
  }
  return n;
}

function kelvinToSRGB(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v) => Math.min(255, Math.max(0, v)) / 255;
  return [c(r), c(g), c(b)];
}

function srgbToHex([r, g, b]) {
  const h = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

function fmt(n) {
  if (n === null || n === undefined) return '';
  return Number(n).toLocaleString('en-US');
}

function lampSpecs(l) {
  const rows = [];
  rows.push(['Section', `${l.wMm} × ${l.hMm} mm`]);
  if (l.shape === 'ring') rows.push(['Diameter', `Ø ${fmt(l.ringDiameterMm)} mm`]);
  else if (l.hexDiaMm) rows.push(['Outline', `Ø ${fmt(l.hexDiaMm)} mm corner to corner`]);
  else if (l.outlineMm) rows.push(['Outline', `${fmt(l.outlineMm[0])} × ${fmt(l.outlineMm[1])} mm`]);
  else if (l.shape === 'freeform') rows.push(['Length', 'Free length, bends to Ø ' + (l.minBendDiaMm || 450) + ' mm']);
  else rows.push(['Length', `${fmt(l.lengthMm)} mm`]);
  const d = l.down, u = l.up;
  if (l.cover) rows.push(['Cover', coverLabel(l.cover) + (l.coverOnRequest ? ', on request' : '')]);
  rows.push(['Light', /360/.test(l.diffuser || '') ? 'All round (360°)' : d && u ? 'Down and up' : u ? 'Up' : 'Down']);
  const lm = (x) => (x.lm ? `${fmt(x.lm)} lm` : `${fmt(x.lmPerM)} lm per m`);
  if (d && u && u.option) rows.push(['Lumen', `${lm(d)} down, up on request`]);
  else if (d && u) rows.push(['Lumen', `${lm(d)} down, ${lm(u)} up`]);
  else if (d || u) rows.push(['Lumen', lm(d || u)]);
  // beam as the catalogue prints it: every angle the optic comes in, asymmetric optics by name
  const coverBeams = l.beamByCover && l.cover ? l.beamByCover[l.cover] : null;
  const beamOf = (x) => coverBeams === 'asym' ? 'wall washer, asymmetric'
    : coverBeams ? coverBeams.join(', ')
    : x.asym ? x.asym
    : x.beamOptions ? x.beamOptions.join(', ') : `${x.beamDeg}°`;
  if (d && u && u.option) rows.push(['Beam', `${beamOf(d)} down`]);
  else if (d && u) rows.push(['Beam', `${beamOf(d)} down, ${u.beamDeg}° up`]);
  else if (d || u) rows.push(['Beam', beamOf(d || u)]);
  const ccts = l.cctOptions || [...new Set([d, u].filter(Boolean).map((x) => x.cct))];
  const wide = l.cctTunable && ccts.length > 3;     // a long list inside one tunable range reads as the range
  rows.push(['Colour temp.', wide ? `${l.cctTunable}, tunable white` : ccts.join(', ') + ' K' + (l.cctTunable ? `, or tunable ${l.cctTunable}` : '')]);
  if (l.cri && l.cri.length) rows.push(['CRI', l.cri.map((c) => c + '+').join(', ')]);   // as the catalogue prints it, none if it prints none
  rows.push(['Mounting', l.mountingOptions || l.mounting]);
  rows.push(['Finish', l.finish]);
  rows.push(['Diffuser', l.diffuser]);
  return rows;
}

/* ---------- models: one per lamp body, with its covers and an optional up light ---------- */

// the cover that faces down, as the catalogue writes it ("down: X; up: Y" -> X)
function downCoverOf(l) {
  const d = (l.diffuser || '').trim();
  const m = /down:\s*([^;]+)/i.exec(d);
  return (m ? m[1] : d).trim();
}
function coverLabel(c) {
  const t = c.replace(/^PC diffuser/i, 'diffuser');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function modelKey(l) {
  return [l.series, l.shape, l.mounting, l.wMm, l.hMm, l.ringDiameterMm || '', l.outline || '', JSON.stringify(l.outlineMm || ''), l.profile || ''].join('|');
}
const LENS_KINDS = ['dots', 'dots2', 'cells'];
const BODY_FINISH = {
  white: { name: 'White', hex: '#ecebe6' },
  silver: { name: 'Silver', hex: '#b8bab9' },
  black: { name: 'Matt Black', hex: '#1c1b19' },
};
// body finishes each series is offered in, as the 2026 catalogue prints them (checked 03.12.2026);
// LINK and CLOUD print no finish, so they keep the one finish of the spec sheet
const SERIES_FINISHES = {
  ORA: ['black', 'white', 'silver'], OLA: ['black', 'white', 'silver'],
  LUZX: ['black', 'white'], FIREFLY: ['white', 'black', 'silver'],
  ZOLI: ['black', 'white', 'silver'], SLIM: ['black', 'white', 'silver'], HAO: ['black', 'white', 'silver'],
  LUZ: ['black', 'white', 'silver'], HONG: ['black', 'white', 'silver'], OLI: ['black', 'white', 'silver'],
  BVG: ['black', 'white', 'silver'], SLX1517: ['silver', 'black', 'white'], SLX2613: ['silver', 'black', 'white'],
};
// does the catalogue offer this colour temperature for the lamp (fixed, or inside its tunable range)
function cctOffered(l, k) {
  if (!l || !l.cctOptions) return true;
  if (l.cctOptions.includes(k)) return true;
  const m = /(\d{4})\D+(\d{4})/.exec(l.cctTunable || '');
  return !!m && k >= +m[1] && k <= +m[2];
}
function buildModels(lamps) {
  const map = new Map();
  for (const l of lamps) {
    const k = modelKey(l);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(l);
  }
  return [...map.values()].map((variants) => {
    const covers = [];
    for (const v of variants) {
      for (const part of downCoverOf(v).split(' / ')) {
        const c = part.trim();
        if (c && !covers.includes(c)) covers.push(c);
      }
    }
    const own = covers.length;
    // only the covers the catalogue lists for this model (chef: show only what we have)
    const is360 = variants.some((v) => /360/.test(v.diffuser || ''));
    // name: the parts every variant shares (the cover part differs, so it drops out)
    const segs = variants.map((v) => v.displayName.split(' · '));
    let name = variants[0].displayName;
    if (variants.length > 1) {
      const n = Math.min(...segs.map((x) => x.length));
      const keep = [];
      for (let i = 0; i < n; i++) if (segs.every((x) => x[i] === segs[0][i])) keep.push(segs[0][i]);
      if (keep.length) name = keep.join(' · ');
    } else {
      name = name.replace(/,\s*up and down$/i, '');
    }
    // up light: an option on every lamp (on surface and recessed lamps it washes the ceiling round the body)
    // up light only where the catalogue has it (a 360° diffuser already glows all round)
    const canUp = !is360 && variants.some((v) => v.up);
    const up = canUp;                                  // standard: up light on where there is one
    const fin = variants[0].finish || '';
    const body = /white/i.test(fin) ? 'white' : /silver/i.test(fin) ? 'silver' : 'black';
    const bodies = SERIES_FINISHES[variants[0].series] || [body];
    return { variants, covers, own, name, canUp, cover: 0, up, body, bodies, is360 };
  });
}
function lampForModel(m) {
  const cover = m.covers[m.cover] || '';
  const hasCover = (v) => downCoverOf(v).split(' / ').map((x) => x.trim()).includes(cover);
  const exact = m.variants.find((v) => hasCover(v) && !!v.up === m.up);
  const base = exact || m.variants.find(hasCover) || m.variants[0];
  const l = { ...base, displayName: m.name, cover, coverOnRequest: m.covers.indexOf(cover) >= m.own };
  const B = BODY_FINISH[m.body];
  if (B && !new RegExp(m.body, 'i').test(base.finish || '')) { l.finish = B.name; l.finishHex = B.hex; }
  if (!exact) {
    if (m.up && !base.up) {
      // same body with another cover: take the up light from the catalogue variant that has one, never invent it
      const src = m.variants.find((v) => v.up);
      l.up = src ? { ...src.up } : null;
    } else if (!m.up && base.up) {
      l.up = null;
    }
  }
  l.diffuser = l.up ? `down: ${cover}; up: ${base.up ? (/up:\s*([^;]+)/i.exec(base.diffuser || '') || [, 'PC diffuser'])[1] : 'PC diffuser'}` : cover;
  return l;
}

/* ---------- looks: what a client tells apart on the ceiling ----------
   The catalogue has many versions that look the same (lines that differ by a few millimetres). The page shows
   eight looks instead; per look you choose how it is fixed, the light, the body and the LED cover. Series names
   and sizes stay off the page: the exact product is chosen with the offer. */

const LOOKS = [
  ['line', 'Line'], ['round', 'Round line'], ['ring', 'Ring'], ['square', 'Square'],
  ['rect', 'Rectangle'], ['oval', 'Oval'], ['hexagon', 'Hexagon'], ['free', 'Free form'],
];
// which version stands for a look first (the ones picked for the website first)
const SERIES_ORDER = ['SLIM', 'HONG', 'LUZX', 'OLI', 'ORA', 'OLA', 'LUZ', 'ZOLI', 'HAO', 'FIREFLY', 'LINK', 'BVG', 'SLX2613', 'SLX1517', 'CLOUD'];
const KIND_NAMES = { grid: 'Grid', matt: 'Matt', open: 'Open' };
const KIND_ORDER = ['grid', 'matt', 'open'];
const MOUNT_NAMES = { pendant: 'Pendant', surface: 'Surface', recessed: 'Recessed' };
const MOUNT_ORDER = ['pendant', 'surface', 'recessed'];

function lookOf(l) {
  if (l.shape === 'linear') return l.profile === 'round' ? 'round' : 'line';
  if (l.shape === 'ring') return 'ring';
  if (l.shape === 'freeform') return 'free';
  if (l.shape === 'hexagon') return 'hexagon';
  return { roundedSquare: 'square', roundedRect: 'rect', track: 'oval' }[l.outline] || 'rect';
}
// the cover as a client sees it, read from the cover the catalogue prints. Wall washers and bare asymmetric
// optics are not a cover look (they throw the light sideways), so they are not offered
function coverKindOf(c) {
  const t = (c || '').toLowerCase();
  if (/wall washer/.test(t) || /^(double )?asy\d+$/.test(t.trim())) return null;
  if (/louver|reflector|5-in-1|crystal|cone|nickel/.test(t)) return 'grid';   // : 'silicone' is not a cone
  if (/diffuser|silicone|prismatic|anti-glare/.test(t)) return 'matt';
  if (/tir|lens|pmma|extruded/.test(t)) return 'open';
  return 'matt';
}
const seriesRank = (m) => { const i = SERIES_ORDER.indexOf(m.variants[0].series); return i < 0 ? 99 : i; };
const kindsOf = (m) => [...new Set(m.covers.map(coverKindOf).filter(Boolean))];

function buildLooks(models) {
  const looks = [];
  for (const [id, name] of LOOKS) {
    const ms = models.map((m, i) => (lookOf(m.variants[0]) === id && kindsOf(m).length ? i : -1)).filter((i) => i >= 0);
    if (!ms.length) continue;
    const rep = models[[...ms].sort((a, b) => seriesRank(models[a]) - seriesRank(models[b]) || a - b)[0]];
    const firstKind = rep.covers.map(coverKindOf).find(Boolean);
    looks.push({
      id, name, models: ms,
      count: ms.reduce((n, i) => n + models[i].variants.length, 0),   // catalogue lamps behind this shape
      state: { mount: rep.variants[0].mounting, kind: firstKind, up: rep.canUp, body: rep.body },
    });
  }
  return looks;
}
// "61 lamps", "1 lamp": how many catalogue lamps a shape stands for
const lampsText = (n) => `${n} ${n === 1 ? 'lamp' : 'lamps'}`;
const allLamps = (looks) => looks.reduce((n, lk) => n + lk.count, 0);

// what the look offers: overall, or for one mounting
function lookOptions(look, models, mount) {
  const ms = look.models.map((i) => models[i]);
  const inMount = mount ? ms.filter((m) => m.variants[0].mounting === mount) : ms;
  const mounts = MOUNT_ORDER.filter((x) => ms.some((m) => m.variants[0].mounting === x));
  const kinds = KIND_ORDER.filter((k) => inMount.some((m) => kindsOf(m).includes(k)));
  return { mounts, kinds, canUp: inMount.some((m) => m.canUp), is360: ms.some((m) => m.is360) };
}

// the version that shows the look as chosen: right mounting first, then the cover, the up light and the body;
// the version on screen now stays if it fits, so a change does not jump to another lamp without need
// `prefer` is the choice just made (kind, up or body): it wins over the others, so a click always shows
function resolveLook(look, models, current, prefer) {
  const s = look.state;
  const cands = look.models.filter((i) => models[i].variants[0].mounting === s.mount);
  if (!cands.length) s.mount = models[look.models[0]].variants[0].mounting;
  const pool = cands.length ? cands : look.models.filter((i) => models[i].variants[0].mounting === s.mount);
  const w = { kind: 8, up: 4, body: 2, r360: 6 };
  if (prefer && w[prefer]) w[prefer] = 16;
  const score = (i) => {
    const m = models[i];
    return (kindsOf(m).includes(s.kind) ? w.kind : 0) + (s.up && m.canUp ? w.up : 0) + (m.bodies.includes(s.body) ? w.body : 0)
      + (s.r360 != null && !!m.is360 === s.r360 ? w.r360 : 0) + (i === current ? 1 : 0);
  };
  const best = [...pool].sort((a, b) => score(b) - score(a) || seriesRank(models[a]) - seriesRank(models[b]) || a - b)[0];
  const m = models[best];
  // the state is what is drawn: a choice this version cannot show falls back to what it has
  if (!kindsOf(m).includes(s.kind)) s.kind = m.covers.map(coverKindOf).find(Boolean);
  if (coverKindOf(m.covers[m.cover]) !== s.kind) m.cover = m.covers.findIndex((c) => coverKindOf(c) === s.kind);
  m.up = !!(s.up && m.canUp);
  s.up = m.up;
  if (m.bodies.includes(s.body)) m.body = s.body;
  s.body = m.body;
  s.r360 = !!m.is360;
  return best;
}

// a spec value is text, or a list of parts: plain text (numbers, punctuation) and { w } words, each its own
// piece on the page so the translation finds it ("1,500–4,860 lm" + "down")
const specText = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : x.w)).join('') : v);
const wordList = (words, sep = ', ') => words.flatMap((w, i) => (i ? [sep, { w }] : [{ w }]));

// the specs of a look as chosen, over every catalogue version that fits: ranges, no product names
function lookSpecs(look, models) {
  const s = look.state;
  const ms = look.models.map((i) => models[i]).filter((m) => m.variants[0].mounting === s.mount);
  const hasKind = (v) => downCoverOf(v).split(' / ').some((c) => coverKindOf(c.trim()) === s.kind);
  let vs = ms.flatMap((m) => m.variants).filter(hasKind);
  const withUp = vs.filter((v) => !!v.up === !!s.up);
  if (withUp.length) vs = withUp;
  if (!vs.length) return [];
  const span = (nums, unit = '') => {
    const u = [...new Set(nums.filter((n) => n != null && !Number.isNaN(n)))].sort((a, b) => a - b);
    if (!u.length) return '';
    return (u.length === 1 ? fmt(u[0]) : `${fmt(u[0])}–${fmt(u[u.length - 1])}`) + unit;
  };
  const rows = [];
  const v0 = vs[0];
  if (v0.shape === 'ring') rows.push(['Diameter', 'Ø ' + span(vs.map((v) => v.ringDiameterMm), ' mm')]);
  else if (v0.hexDiaMm) rows.push(['Outline', [`Ø ${span(vs.map((v) => v.hexDiaMm), ' mm')} `, { w: 'corner to corner' }]]);
  else if (v0.outlineMm) rows.push(['Outline', `${span(vs.map((v) => v.outlineMm[0]))} × ${span(vs.map((v) => v.outlineMm[1]), ' mm')}`]);
  else if (v0.shape === 'freeform') rows.push(['Length', 'Free length, bends to Ø ' + (v0.minBendDiaMm || 450) + ' mm']);
  else rows.push(['Length', span(vs.map((v) => v.lengthMm), ' mm')]);
  rows.push(['Section', `${span(vs.map((v) => v.wMm))} × ${span(vs.map((v) => v.hMm), ' mm')}`]);
  const covers = [...new Set(vs.flatMap((v) => downCoverOf(v).split(' / ').map((c) => c.trim())).filter((c) => coverKindOf(c) === s.kind))];
  rows.push(['Cover', [{ w: KIND_NAMES[s.kind] }, ' (', ...wordList(covers.map(coverLabel)), ')']]);
  const is360 = vs.some((v) => /360/.test(v.diffuser || ''));
  rows.push(['Light', is360 ? 'All round (360°)' : s.up ? 'Down and up' : 'Down']);
  const dLm = span(vs.map((v) => v.down && v.down.lm), ' lm') || span(vs.map((v) => v.down && v.down.lmPerM), ' lm per m');
  const uLm = s.up ? span(vs.map((v) => v.up && v.up.lm), ' lm') : '';
  if (dLm) rows.push(['Lumen', s.up ? (uLm ? [`${dLm} `, { w: 'down' }, `, ${uLm} `, { w: 'up' }] : [`${dLm} `, { w: 'down' }]) : dLm]);
  const beams = new Set(), asym = new Set();
  for (const v of vs) {
    const d = v.down || {};
    if (d.asym) asym.add('asymmetric');
    (d.beamOptions || (d.beamDeg ? [d.beamDeg] : [])).forEach((b) => {
      const t = String(b).trim();
      if (/^\d+(\.\d+)?°?$/.test(t)) beams.add(parseFloat(t));      // 75 and "75°" are the same angle
      else if (/asy/i.test(t)) asym.add('asymmetric');
      else if (/\d/.test(t)) beams.add(t);
    });
  }
  const angles = [...beams].sort((a, b) => parseFloat(a) - parseFloat(b)).map((b) => (typeof b === 'number' ? `${b}°` : b)).join(', ');
  if (angles || asym.size) rows.push(['Beam', asym.size ? [angles ? angles + ', ' : '', { w: 'asymmetric' }] : angles]);
  const ccts = [...new Set(vs.flatMap((v) => v.cctOptions || [v.down && v.down.cct].filter(Boolean)))].sort((a, b) => a - b);
  const tun = [...new Set(vs.map((v) => v.cctTunable).filter(Boolean))];
  const fixed = ccts.length > 4 && tun.length ? `${ccts[0]}–${ccts[ccts.length - 1]} K` : ccts.length ? ccts.join(', ') + ' K' : '';
  if (fixed || tun.length) rows.push(['Colour temp.', tun.length ? [fixed ? fixed + ', ' : '', { w: 'or tunable' }, ' ' + tun.join(' / ')] : fixed]);
  // colour rendering as the catalogue prints it (80+, 90+); versions whose catalogue page prints none add nothing
  const cris = [...new Set(vs.flatMap((v) => v.cri || []))].sort((a, b) => a - b);
  if (cris.length) rows.push(['CRI', cris.map((c) => c + '+').join(', ')]);
  return rows;
}

/* ---------- fallback (no WebGL / no CDN) ---------- */

// tells the page's loading screen how far the lamp window is: 'three' (3D library in), 'ready' (lamps compiled and drawn once)
function signal(stage) { document.dispatchEvent(new CustomEvent('lv:' + stage)); }

function renderFallback(root, lamps, message) {
  root.classList.add('lv-is-fallback');
  signal('ready');                                     // no 3D here: the loading screen need not wait
  root.replaceChildren();
  const wrap = el('div', 'lv-fallback');
  const models = lamps && lamps.length ? buildModels(lamps) : [];
  const looks = buildLooks(models);
  wrap.append(el('p', 'lv-label', { text: looks.length ? `${lampsText(allLamps(looks))} · ${looks.length} shapes` : 'Catalogue' }));
  if (message) wrap.append(el('p', 'lv-fallback-note', { text: message }));
  if (looks.length) {
    const list = el('ul', 'lv-fallback-list');
    for (const look of looks) {
      const li = el('li');
      li.append(el('h3', 'lv-fallback-name', { text: look.name }), el('p', 'lv-fallback-note', { text: lampsText(look.count) }));
      const o = lookOptions(look, models);
      li.append(el('p', 'lv-fallback-note', { text: [...o.mounts.map((x) => MOUNT_NAMES[x]), ...o.kinds.map((k) => KIND_NAMES[k])].join(' · ') }));
      const dl = el('dl', 'lv-specs');
      for (const [k, v0] of lookSpecs(look, models)) {
        const v = specText(v0);
        if (!v) continue;
        const row = el('div');
        row.append(el('dt', '', { text: k }), el('dd', '', { text: v }));
        dl.append(row);
      }
      li.append(dl);
      list.append(li);
    }
    wrap.append(list);
  }
  root.append(wrap);
}

/* ---------- mount ---------- */

export async function mountLampViewer(root) {
  if (!root || root.dataset.lvMounted) return;
  root.dataset.lvMounted = '1';
  const src = root.getAttribute('data-src');
  let lamps = [];
  try {
    const res = await fetch(new URL(src, document.baseURI));
    if (!res.ok) throw new Error('http ' + res.status);
    const json = await res.json();
    lamps = Array.isArray(json) ? json : json.lamps || [];
  } catch (e) {
    renderFallback(root, [], 'The catalogue could not be loaded right now.');
    return;
  }
  if (!lamps.length) {
    renderFallback(root, [], 'The catalogue is empty.');
    return;
  }
  if (!webglAvailable()) {
    renderFallback(root, lamps);
    return;
  }
  let lib;
  try {
    lib = await loadThree();
    signal('three');
  } catch (e) {
    console.error('lamp viewer: 3D library did not load', e);
    renderFallback(root, lamps);
    return;
  }
  try {
    const v = new LampViewer(root, lamps, lib);
    root._lampViewer = v;
    return v;
  } catch (e) {
    console.error('lamp viewer: could not start', e);
    renderFallback(root, lamps);
  }
}

/* ---------- viewer ---------- */

class LampViewer {
  constructor(root, lamps, lib) {
    this.root = root;
    this.catalogue = lamps;
    this.models = buildModels(lamps);
    this.lamps = this.models.map(lampForModel);
    // what the page shows: eight looks, each drawn by one catalogue version that fits the choices
    this.looks = buildLooks(this.models);
    this.modelLook = [];
    this.looks.forEach((lk, li) => lk.models.forEach((mi) => { this.modelLook[mi] = li; }));
    this.lookIdx = Math.max(0, this.lookIndexById('ring'));
    this.lib = lib;
    this.THREE = lib.THREE;
    this.index = 0;
    this.reduced = prefersReducedMotion();
    const first = lamps[0];
    const cct0 = (first.down || first.up).cct || 3000;
    this.state = {
      on: false,
      night: true,                                     // black like the page until the opening plays in view (chef: no grey left behind)
      party: false,
      down: { kind: 'cct', cct: 3000, hex: srgbToHex(kelvinToSRGB(3000)) },   // standard: 3000K down
      up: { kind: 'rainbow', hex: '#c86bff' },                                  // standard: rainbow up
    };
    this.visible = false;
    this.pageVisible = !document.hidden;
    this.raf = 0;
    this.lastT = 0;
    this.lastRender = 0;
    this.time = 0;
    this.partyT = 0;
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    // drag to turn: yaw spins the lamp around the vertical axis, tilt changes the view angle
    this.rot = { yaw: 0, vYaw: 0, tilt: 0, vTilt: 0, drag: null };
    this.patternCache = new Map();
    this.retired = [];                                 // materials of the last lamp, freed after the next frame
    this.buildDom();
    this.buildScene();
    this.setLamp(this.lookModel(this.lookIdx), 0, true);
    this.bindEvents();
    this.syncUi();
    // compile every shader the lamps need in the background, before the opening run (see warmLamps)
    const warmFirst = this.looks.map((_, li) => this.lookModel(li));
    this.ready = this.warmLamps(warmFirst).catch(() => {}).then(() => {
      // draw one frame now, off screen, so the glow passes are compiled too: when the window scrolls in, it is instant;
      // then time a second one and pick the quality this computer can carry before anyone sees a frame
      try { this.calibrate(); } catch (e) { /* the first visible frames decide instead */ }
      signal('ready');
      this.kick(true);
    });
    // the other lamps' variants: later, when the browser is idle
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    this.ready.then(() => idle(() => this.warmLamps(this.lamps.map((_, i) => i), idle)));
  }

  calibrate() {
    const gl = this.renderer.getContext(), px = new Uint8Array(4);
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) { this.floorQ = QUALITY_STEPS.length - 1; this.applyQuality(this.floorQ); return; }   // no graphics chip: never climbs back
    // reading one pixel waits until the graphics chip has really finished the frame
    const timeOne = () => { const t = performance.now(); this.composer.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    timeOne();                                           // compiles the glow passes
    for (let i = 0; i < 2; i++) {
      const ms = timeOne();
      const q = ms < 22 ? 0 : ms < 40 ? 1 : ms < 70 ? 2 : ms < 130 ? 3 : 4;
      if (q <= this.quality) break;
      this.applyQuality(q);
    }
  }

  applyQuality(q) {
    q = Math.max(this.floorQ || 0, Math.min(QUALITY_STEPS.length - 1, q));
    // dropped again soon after a step up: that step was too much, so wait twice as long before the next try
    if (q > this.quality && this.lastUp && performance.now() - this.lastUp < 12000) this.upWait = Math.min(120000, (this.upWait || 4000) * 2);
    this.quality = q;
    this.fastMs = 0;
    this.bloom.enabled = this.quality < QUALITY_STEPS.length - 1;
    this.root.classList.toggle('lv-lowq', this.quality >= 2);   // slow computer: no glass blurs over the moving picture
    this.slowMs = 0; this.bigGaps = 0;
    this.resize(true);
  }

  // time one frame at the current step; if the next sharper step (and the glow, when that comes back) would still
  // draw well inside a frame, take it
  probeUp() {
    try {
      const gl = this.renderer.getContext(), px = new Uint8Array(4);
      const t = performance.now(); this.composer.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const ms = performance.now() - t;
      const k = (QUALITY_STEPS[this.quality - 1] / QUALITY_STEPS[this.quality]) ** 2 * (this.bloom.enabled ? 1 : 1.4);
      if (ms * k < 13) { this.lastUp = performance.now(); this.applyQuality(this.quality - 1); }
    } catch (e) { /* keep the current step */ }
  }

  findLamp(re) { return this.lamps.findIndex((l) => re.test(l.displayName || '')); }
  lookIndexById(id) { return this.looks.findIndex((lk) => lk.id === id); }

  // the catalogue version that shows look li as chosen; its lamp is rebuilt from the choices
  lookModel(li, prefer) {
    const look = this.looks[li];
    const mi = resolveLook(look, this.models, this.index, prefer);
    this.lamps[mi] = lampForModel(this.models[mi]);
    (this.lookCur || (this.lookCur = []))[li] = mi;
    return mi;
  }

  // a choice in the picker: the look's state changes, the version that fits is drawn (soft fade, no slide)
  chooseLook(patch, prefer) {
    if (this.introTimers && this.introTimers.length) this.stopIntro();
    const look = this.looks[this.lookIdx];
    Object.assign(look.state, patch);
    this.setLamp(this.lookModel(this.lookIdx, prefer), 0);
  }

  /* Each lamp is drawn with a few shader programs (body, steel, emitters, instanced emitters). Compiling one blocks
     the page for a noticeable moment on laptop graphics, so: build one lamp of every kind once, compile them in
     parallel off the main thread, and keep those materials alive for good. Switching lamps then only reuses
     programs that already exist and never compiles again. */
  async warmLamps(indices, idle) {
    const THREE = this.THREE, r = this.renderer;
    if (!this.warmScene) { this.warmScene = new THREE.Scene(); this.warmSigs = new Set(); }
    const kept = [];
    let n = 0;
    for (const i of new Set(indices)) {
      const l = this.lamps[i];
      if (!l) continue;
      // in the background: a few lamps at a time, then give the page back
      if (idle && ++n % 4 === 0) await new Promise((res) => idle(res));
      const foot = this.lampFoot;                        // buildLamp sets the current lamp's footprint: keep it
      let g;
      try { g = this.buildLamp(l); } catch (e) { this.lampFoot = foot; continue; }
      this.lampFoot = foot;
      let fresh = false;
      g.traverse((o) => {
        if (!o.material) return;
        o.material.fog = false;
        const m = o.material;
        const sig = `${m.type}|${!!o.isInstancedMesh}|${m.side}|${!!m.map}|${!!m.bumpMap}`;
        if (!this.warmSigs.has(sig)) { this.warmSigs.add(sig); fresh = true; }
      });
      if (fresh) { this.warmScene.add(g); kept.push(g); }
      else this.disposeGroup(g, true);
    }
    if (!kept.length) return;
    // the lamps are drawn into the composer's target (no tone mapping, linear colour): compile exactly that variant
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.composer.renderTarget1);
    let done;
    try { done = r.compileAsync ? r.compileAsync(this.warmScene, this.camera, this.scene) : (r.compile(this.warmScene, this.camera, this.scene), null); }
    catch (e) { done = null; }
    r.setRenderTarget(prev);
    if (!this.warmedMain) {
      this.warmedMain = true;
      r.setRenderTarget(this.composer.renderTarget1);
      try { const p2 = r.compileAsync ? r.compileAsync(this.scene, this.camera) : null; r.setRenderTarget(prev); await p2; } catch (e) { r.setRenderTarget(prev); }
    }
    try { await done; } catch (e) { /* a failed warm-up only means a compile happens later */ }
    // the geometry is not needed: only the materials stay, holding their programs
    for (const g of kept) g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  /* ----- DOM ----- */
  buildDom() {
    const r = this.root;
    r.replaceChildren();
    r.classList.add('lv-ready');

    this.stage = el('div', 'lv-stage', {
      tabindex: '0',
      role: 'group',
      'aria-roledescription': 'lamp viewer',
      'aria-label': 'Lamp viewer. Use the left and right arrow keys to change the lamp.',
    });
    this.canvas = el('canvas', 'lv-canvas', { 'aria-hidden': 'true' });
    this.prevBtn = el('button', 'lv-arrow lv-prev', { type: 'button', 'aria-label': 'Previous lamp' });
    this.nextBtn = el('button', 'lv-arrow lv-next', { type: 'button', 'aria-label': 'Next lamp' });
    this.prevBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    this.nextBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    this.partyBtn = el('button', 'lv-party', { type: 'button', 'aria-label': 'Party mode', 'aria-pressed': 'false' });
    this.partyBtn.innerHTML = '<span aria-hidden="true"></span>';
    this.live = el('p', 'lv-sr', { 'aria-live': 'polite' });
    this.counter = el('p', 'lv-counter', { 'aria-hidden': 'true' });
    this.hint = el('p', 'lv-hint', { 'aria-hidden': 'true', text: matchMedia('(pointer: coarse)').matches ? 'Drag to turn, flick for the next lamp' : 'Drag to turn' });
    // a small turning icon in front of the words, so it is plain the lamp can be rotated (chef)
    { const sp = document.createElement('span'); sp.textContent = this.hint.textContent; this.hint.textContent = '';
      this.hint.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-13.7 5.6M4 12a8 8 0 0 1 13.7-5.6"/><path d="M18.2 2.8v3.9h-3.9M5.8 21.2v-3.9h3.9"/></svg>'); this.hint.append(sp); }
    this.stage.append(this.canvas, this.partyBtn, this.counter, this.hint, this.live);
    // big arrows under the lamp, so it is plain that you can go left and right (chef); they press the small ones
    for (const [cls, label, d, small] of [['lv-big lv-big-prev', 'Previous lamp', 'M15 5l-7 7 7 7', this.prevBtn], ['lv-big lv-big-next', 'Next lamp', 'M9 5l7 7-7 7', this.nextBtn]]) {
      const b = el('button', cls, { type: 'button', 'aria-label': label });
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;   // a right angle, no circle (chef)
      b.addEventListener('click', (e) => { e.stopPropagation(); small.click(); if (e.detail) b.blur(); });   // a mouse or finger press: no glow left behind
      b.addEventListener('pointerdown', (e) => e.stopPropagation());   // not a drag on the lamp
      this.stage.append(b);
    }

    // info
    this.info = el('div', 'lv-info');
    this.kicker = el('p', 'lv-label');
    this.nameEl = el('h3', 'lv-name');
    this.specsEl = el('dl', 'lv-specs');
    this.navEl = el('div', 'lv-nav');
    // all lamps at a glance: opens the overview, a click on one zooms in to it
    this.allBtn = el('button', 'lv-all', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': 'Show all lamps' });
    this.allBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>';
    this.allBtn.append(el('span', '', { text: 'All lamps' }));
    // the small arrows stay off the page: the big arrows under the lamp are the ones to use (chef); they press these
    this.navEl.append(this.counter, this.allBtn);
    this.info.append(this.kicker, this.nameEl, this.navEl, this.specsEl);

    // control bar
    this.bar = el('div', 'lv-bar');

    const g1 = el('div', 'lv-group');
    this.lightBtn = this.makeSwitch('Light', 'On', 'Off');
    this.nightBtn = this.makeSwitch('Night', 'Night', 'Day');
    // dimension lines on the lamp: shown or hidden
    this.showDims = false;                             // off at first: the visitor switches them on
    this.dimsBtn = this.makeSwitch('Dimensions', 'Dimensions', 'Dimensions');
    this.dimsBtn.setAttribute('aria-label', 'Show dimensions');
    this.dimsBtn._set(false);
    this.dimsBtn.addEventListener('click', () => { this.showDims = !this.showDims; this.dimsBtn._set(this.showDims); this.kick(); });
    g1.append(this.nightBtn, this.dimsBtn);

    // callouts: a thin leader from the light on the lamp to a small panel with its lumen and colour
    this.dim = { down: 1, up: 1 };
    this.lightOn = { down: true, up: true };
    this.upBtn = this.makeSwitch('Up', 'Up light', 'Up light');
    this.upBtn.setAttribute('aria-label', 'Up light as well');
    this.downGroup = this.makeColourGroup('down', 'Down light');
    this.upGroup = this.makeColourGroup('up', 'Up light');
    this.downCallout = this.makeCallout('down', 'Down light', this.downGroup);
    this.upCallout = this.makeCallout('up', 'Up light', this.upGroup);
    const NS = 'http://www.w3.org/2000/svg';
    this.leaderSvg = document.createElementNS(NS, 'svg');
    this.leaderSvg.setAttribute('class', 'lv-leaders');
    this.leaderSvg.setAttribute('aria-hidden', 'true');
    this.leaders = {};
    for (const key of ['down', 'up']) {
      const line = document.createElementNS(NS, 'line');
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', '3.2');
      this.leaderSvg.append(line, dot);
      this.leaders[key] = { line, dot };
    }
    // dimension lines: drawn on the lamp in 3D (they turn with it), labelled with the catalogue size
    this.dimG = document.createElementNS(NS, 'g');
    this.dimG.setAttribute('class', 'lv-dims');
    this.leaderSvg.prepend(this.dimG);
    this.dimEls = [];
    this.calloutsEl = el('div', 'lv-callouts');
    this.calloutsEl.append(this.leaderSvg, this.downCallout.box, this.upCallout.box);

    // the picker for the look on screen, step by step: mounting, light, body colour, LED cover
    // (the shape is the look itself: the arrows and the overview change it)
    const pick = (key, v, prefer) => { if (this.looks[this.lookIdx].state[key] !== v) this.chooseLook({ [key]: v }, prefer); };
    // every option of every lamp is always there; what this shape does not have is greyed out, and a click on it
    // goes to the nearest shape that has it (chef, 15.12.2026)
    this.shapeGroup = this.makeShapeGroup('01 · Shape');
    this.mountGroup = this.makeChoiceGroup('02 · Mounting', [['pendant', 'Pendant'], ['surface', 'Surface'], ['recessed', 'Recessed']], (v) => this.pickOption('mount', v));
    this.dirGroup = this.makeChoiceGroup('03 · Light', [['down', 'Down'], ['both', 'Up + down'], ['r360', '360°']], (v) => this.pickOption('dir', v));
    this.bodyGroup = this.makeChoiceGroup('04 · Body', [['white', 'White'], ['silver', 'Silver'], ['black', 'Black']], (v) => this.pickOption('body', v));
    this.bodyGroup.buttons.forEach((b) => { const sw = el('span', 'lv-body-dot', { 'aria-hidden': 'true' }); sw.style.background = BODY_FINISH[b.dataset.v].hex; b.prepend(sw); });
    // covers this model comes with (grid, lens dots, diffuser...): rebuilt per model
    this.coverWrap = el('div', 'lv-group lv-filter lv-covers', { role: 'group', 'aria-label': 'Cover' });
    const filters = el('div', 'lv-filters');
    g1.classList.add('lv-filter', 'lv-room');
    g1.prepend(el('span', 'lv-label', { text: '06 · Room', 'aria-hidden': 'true' }));
    filters.append(el('p', 'lv-picker-title', { text: 'Configure the lamp' }), this.shapeGroup.wrap, this.mountGroup.wrap, this.dirGroup.wrap, this.bodyGroup.wrap, this.coverWrap, g1);

    this.filtersEl = filters;
    this.buildOverview();
    r.append(this.stage, this.info, this.filtersEl, this.calloutsEl, this.bar, this.ov);

    // phones: the day / night switch sits in the lamp window, not at the end of the picker
    const phoneMQ = matchMedia('(max-width: 719px)');
    const placeNight = () => {
      if (phoneMQ.matches) { this.nightBtn.classList.add('lv-stage-night'); this.stage.append(this.nightBtn); g1.hidden = true; }
      else { this.nightBtn.classList.remove('lv-stage-night'); g1.append(this.nightBtn); g1.hidden = false; }
    };
    placeNight();
    phoneMQ.addEventListener('change', placeNight);
  }

  makeSwitch(label, onText, offText) {
    const b = el('button', 'lv-switch', { type: 'button', 'aria-pressed': 'true', 'aria-label': label === 'Night' ? 'Night mode' : 'Light' });
    const track = el('span', 'lv-switch-track', { 'aria-hidden': 'true' });
    track.append(el('span', 'lv-switch-knob'));
    const txt = el('span', 'lv-switch-text', { 'aria-hidden': 'true' });
    b.append(track, txt);
    b._set = (on) => {
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      txt.textContent = (label === 'Light' ? 'Light ' : '') + (on ? onText : offText).toLowerCase();
    };
    return b;
  }



  // what a shape offers: for an option, the mountings it comes in on that shape (none: greyed out)
  offerOf(li) {
    const look = this.looks[li], ms = look.models.map((i) => this.models[i]);
    const byMount = (test) => MOUNT_ORDER.filter((mt) => ms.some((m) => m.variants[0].mounting === mt && test(m)));
    return {
      mount: (v) => (byMount(() => true).includes(v) ? [v] : []),
      kind: (v) => byMount((m) => kindsOf(m).includes(v)),
      body: (v) => byMount((m) => m.bodies.includes(v)),
      dir: (v) => byMount((m) => (v === 'both' ? m.canUp : v === 'r360' ? m.is360 : !m.is360)),
    };
  }

  // a click on an option: here if this shape has it (in this mounting if it can), else on the nearest shape that has it
  pickOption(key, v) {
    const n = this.looks.length;
    const order = [0];
    for (let d = 1; d < n; d++) order.push(d, -d);
    for (const d of order) {
      const li = (this.lookIdx + d + n) % n;
      const mounts = this.offerOf(li)[key](v);
      if (!mounts.length) continue;
      const look = this.looks[li];
      const patch = {};
      if (key === 'mount') patch.mount = v;
      else if (!mounts.includes(look.state.mount)) patch.mount = mounts[0];
      if (key === 'kind') patch.kind = v;
      else if (key === 'body') patch.body = v;
      else if (key === 'dir') { patch.up = v === 'both'; patch.r360 = v === 'r360'; }
      const prefer = key === 'dir' ? (v === 'both' ? 'up' : 'r360') : key;
      if (d === 0) {
        const st = look.state;
        if (Object.keys(patch).every((k) => st[k] === patch[k])) return;
        this.chooseLook(patch, prefer);
      } else {
        if (this.introTimers && this.introTimers.length) this.stopIntro();
        Object.assign(look.state, patch);
        this.setLamp(this.lookModel(li, prefer), d > 0 ? 1 : -1);
      }
      return;
    }
  }

  goShape(li) {
    if (li === this.lookIdx) return;
    if (this.introTimers && this.introTimers.length) this.stopIntro();
    const n = this.looks.length, fwd = (li - this.lookIdx + n) % n;
    this.setLamp(this.lookModel(li), fwd <= n / 2 ? 1 : -1);
  }

  // the shapes as small outline drawings, the one on screen marked
  makeShapeGroup(title) {
    const wrap = el('div', 'lv-group lv-filter lv-shapes', { role: 'group', 'aria-label': title.replace(/^\d+ · /, '') });
    wrap.append(el('span', 'lv-label', { text: title, 'aria-hidden': 'true' }));
    const ICON = {
      line: '<path d="M3 12h18"/>',
      round: '<rect x="2.5" y="10" width="19" height="4" rx="2"/>',
      ring: '<circle cx="12" cy="12" r="8"/>',
      square: '<rect x="4" y="4" width="16" height="16" rx="3.5"/>',
      rect: '<rect x="2.5" y="7" width="19" height="10" rx="2.5"/>',
      oval: '<rect x="2.5" y="7" width="19" height="10" rx="5"/>',
      hexagon: '<path d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z"/>',
      free: '<path d="M5 15c-2-4 1-9 6-8 3 .6 3 3 6 2.5 3-.5 4 3.5 1.5 6S13 17 10 18s-4 .5-5-3z"/>',
    };
    const buttons = this.looks.map((lk, li) => {
      const b = el('button', 'lv-shape', { type: 'button', 'aria-pressed': 'false', title: lk.name });
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[lk.id] || ICON.rect}</svg>`;
      b.append(el('span', '', { text: lk.name }));
      b.addEventListener('click', () => this.goShape(li));
      return b;
    });
    wrap.append(...buttons);
    return { wrap, buttons };
  }

  syncCovers() {
    const look = this.looks[this.lookIdx], st = look.state, offer = this.offerOf(this.lookIdx);
    const m = this.models[this.index];
    const NA = 'Not on this shape: a click goes to a lamp that has it';
    const mark = (b, has, on) => {
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.hidden = false;
      b.classList.toggle('is-na', !has);
      if (has) b.removeAttribute('title'); else b.title = NA;
    };
    this.shapeGroup.buttons.forEach((b, li) => b.setAttribute('aria-pressed', li === this.lookIdx ? 'true' : 'false'));
    this.mountGroup.buttons.forEach((b) => mark(b, offer.mount(b.dataset.v).length > 0, b.dataset.v === st.mount));
    const dirNow = m.is360 ? 'r360' : st.up ? 'both' : 'down';
    this.dirGroup.buttons.forEach((b) => mark(b, offer.dir(b.dataset.v).length > 0, b.dataset.v === dirNow));
    this.bodyGroup.buttons.forEach((b) => mark(b, offer.body(b.dataset.v).length > 0, b.dataset.v === st.body));
    // LED cover: grid, matt and open always; the covers behind each in its tooltip
    const inMount = look.models.map((i) => this.models[i]).filter((x) => x.variants[0].mounting === st.mount);
    this.coverWrap.replaceChildren(el('span', 'lv-label', { text: '05 · LED cover', 'aria-hidden': 'true' }));
    for (const k of KIND_ORDER) {
      const has = offer.kind(k).length > 0;
      const b = el('button', 'lv-pill', { type: 'button', text: KIND_NAMES[k] });
      mark(b, has, k === st.kind);
      if (has) {
        const names = [...new Set(inMount.flatMap((x) => x.covers).filter((c) => coverKindOf(c) === k).map(coverLabel))];
        if (names.length) b.title = names.join(', ');
      }
      b.addEventListener('click', () => this.pickOption('kind', k));
      this.coverWrap.append(b);
    }
    this.coverWrap.hidden = false;
  }

  // the same model with another cover or up light: rebuild it in place with a soft fade, no slide


  makeChoiceGroup(title, opts, onPick) {
    const wrap = el('div', 'lv-group lv-filter', { role: 'group', 'aria-label': title.replace(/^\d+ · /, '') });
    wrap.append(el('span', 'lv-label', { text: title, 'aria-hidden': 'true' }));
    const buttons = opts.map(([v, t]) => {
      const b = el('button', 'lv-pill', { type: 'button', 'aria-pressed': 'false', text: t });
      b.dataset.v = v;
      b.addEventListener('click', () => onPick(v));
      return b;
    });
    wrap.append(...buttons);
    return { wrap, buttons };
  }


  makeCallout(key, title, colourGroup) {
    const box = el('div', `lv-callout lv-callout-${key}`, { role: 'group', 'aria-label': title });
    const head = el('div', 'lv-callout-head');
    const val = el('span', 'lv-callout-lm');
    // on/off for this light, right in its panel
    const power = el('button', 'lv-power', { type: 'button', 'aria-pressed': 'true', 'aria-label': `${title} on` });
    power.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/></svg>';
    power.addEventListener('click', () => {
      this.stopIntro();
      this.state.on = true;
      this.lightOn[key] = !this.lightOn[key];
      this.syncUi();
      this.kick();
    });
    const titleWrap = el('span', 'lv-callout-title');
    titleWrap.append(power, el('span', 'lv-label', { text: title }));
    head.append(titleWrap, val);
    const range = el('input', 'lv-range', { type: 'range', min: '10', max: '100', step: '1', value: '100', 'aria-label': `${title} brightness` });
    range.addEventListener('input', () => { this.dim[key] = range.value / 100; this.syncUi(); this.kick(); });
    box.append(head, range, colourGroup.wrap);
    return { box, val, range, key, power, x: null, y: null };
  }

  makeColourGroup(key, title) {
    const wrap = el('div', 'lv-group lv-colour', { role: 'group', 'aria-label': title + ' colour' });
    const buttons = PRESETS.map((k) => {
      const b = el('button', 'lv-pill', { type: 'button', 'aria-pressed': 'false', 'aria-label': `${title} ${k}K`, text: `${k}K` });
      b.addEventListener('click', () => this.setColour(key, { kind: 'cct', cct: k, hex: srgbToHex(kelvinToSRGB(k)) }));
      return b;
    });
    // RGB opens a row of ready colours; the last one ("Custom") is the browser's own picker
    const swatch = el('button', 'lv-swatch', { type: 'button', 'aria-expanded': 'false', 'aria-label': `${title} RGB colours` });
    const dot = el('span', 'lv-swatch-dot', { 'aria-hidden': 'true' });
    swatch.append(dot, el('span', 'lv-swatch-text', { text: 'RGB', 'aria-hidden': 'true' }));
    const row = el('div', 'lv-rgbrow'); row.hidden = true;
    const presets = RGB_PRESETS.map(([name, hex]) => {
      const b = el('button', 'lv-rgbdot', { type: 'button', 'aria-label': name, title: name, 'aria-pressed': 'false' });
      b.style.background = hex; b.dataset.hex = hex;
      b.addEventListener('click', () => this.setColour(key, { kind: 'rgb', hex }));
      return b;
    });
    const custom = el('label', 'lv-rgbdot lv-rgbcustom', { title: 'Custom colour' });
    const input = el('input', '', { type: 'color', 'aria-label': `${title} custom colour`, value: this.state[key].hex });
    custom.append(input);
    input.addEventListener('input', () => this.setColour(key, { kind: 'rgb', hex: input.value }));
    row.append(...presets, custom);
    swatch.addEventListener('click', () => {
      const open = row.hidden;
      row.hidden = !open; swatch.setAttribute('aria-expanded', String(open));
      if (open && this.state[key].kind !== 'rgb') this.setColour(key, { kind: 'rgb', hex: this.lastRgb?.[key] || RGB_PRESETS[0][1] });
    });
    let rainbow = null;
    {
      // rainbow for every lamp: down light and up light (chef, 15.12.2026)
      rainbow = el('button', 'lv-pill lv-rainbow', { type: 'button', 'aria-pressed': 'false', 'aria-label': `${title} rainbow, slowly changing colour`, text: 'Rainbow' });
      rainbow.addEventListener('click', () => this.setColour(key, { kind: 'rainbow', hex: this.state[key].hex }));
    }
    wrap.append(...buttons, ...(rainbow ? [rainbow] : []), swatch, row);
    return { wrap, buttons, input, swatch, dot, rainbow, row, presets };
  }

  syncUi() {
    const s = this.state;
    this.lightBtn._set(s.on);
    for (const co of [this.downCallout, this.upCallout]) {
      const onNow = this.lightOn[co.key];
      co.power.setAttribute('aria-pressed', onNow ? 'true' : 'false');
      co.power.setAttribute('aria-label', `${co.key === 'down' ? 'Down' : 'Up'} light ${onNow ? 'on' : 'off'}`);
      co.box.classList.toggle('is-off', !onNow);
    }
    this.nightBtn._set(s.night);
    this.partyBtn.setAttribute('aria-pressed', s.party ? 'true' : 'false');
    this.root.classList.toggle('lv-party-on', s.party);
    for (const key of ['down', 'up']) {
      const g = key === 'down' ? this.downGroup : this.upGroup;
      // a colour temperature this lamp does not come in falls back to 3000K
      if (s[key].kind === 'cct' && !cctOffered(this.lamps[this.index], s[key].cct)) s[key] = { kind: 'cct', cct: 3000, hex: srgbToHex(kelvinToSRGB(3000)) };
      const c = s[key];
      g.buttons.forEach((b, i) => {
        b.setAttribute('aria-pressed', c.kind === 'cct' && c.cct === PRESETS[i] ? 'true' : 'false');
        b.hidden = !cctOffered(this.lamps[this.index], PRESETS[i]);
      });
      g.swatch.classList.toggle('is-active', c.kind === 'rgb');
      if (c.kind === 'rgb') (this.lastRgb ||= {})[key] = c.hex;
      else if (!g.row.hidden) { g.row.hidden = true; g.swatch.setAttribute('aria-expanded', 'false'); }   // a white or rainbow choice closes the colours
      g.presets.forEach((b) => b.setAttribute('aria-pressed', c.kind === 'rgb' && b.dataset.hex.toLowerCase() === String(c.hex).toLowerCase() ? 'true' : 'false'));
      g.dot.style.background = c.hex;
      if (g.rainbow) g.rainbow.setAttribute('aria-pressed', c.kind === 'rainbow' ? 'true' : 'false');
      if (g.input.value !== c.hex) g.input.value = c.hex;
    }
    const l = this.lamps[this.index];
    const m = this.models[this.index];
    this.upBtn._set(!!l.up);
    this.upBtn.hidden = !m.canUp;
    // lumen as set: catalogue value times the slider; an up light without catalogue data shows its share
    const lmText = (x, d) => {
      if (!x) return '';
      if (x.lm) return `${fmt(Math.round((x.lm * d) / 10) * 10)} lm`;
      if (x.lmPerM) return `${fmt(Math.round(x.lmPerM * d))} lm/m`;
      return `${Math.round(d * 100)} %`;
    };
    for (const co of [this.downCallout, this.upCallout]) {
      const x = co.key === 'down' ? l.down : l.up;
      co.box.hidden = !x;
      co.val.textContent = lmText(x, this.dim[co.key]);
      const v = String(Math.round(this.dim[co.key] * 100));
      if (co.range.value !== v) co.range.value = v;
    }
  }

  updateInfo() {
    const l = this.lamps[this.index];
    const look = this.looks[this.lookIdx];
    const total = this.looks.length, pos = this.lookIdx;
    const lightKind = this.models[this.index].is360 ? 'All-round light' : l.up ? 'Up + down light' : 'Down light';
    this.kicker.textContent = `${MOUNT_NAMES[l.mounting] || l.mounting} · ${lightKind}`;
    this.nameEl.textContent = look.name;
    this.specsEl.replaceChildren();
    for (const [k, v] of lookSpecs(look, this.models)) {
      if (!v) continue;
      const row = el('div');
      const dd = el('dd', k === 'Lumen' ? 'lv-key' : '');
      if (Array.isArray(v)) for (const x of v) dd.append(typeof x === 'string' ? document.createTextNode(x) : el('span', '', { text: x.w }));
      else dd.textContent = v;
      row.append(el('dt', '', { text: k }), dd);
      this.specsEl.append(row);
    }
    const cat = el('div');                                // the shape stands for this many catalogue lamps
    cat.append(el('dt', '', { text: 'Catalogue' }), el('dd', '', { text: lampsText(look.count) }));
    this.specsEl.prepend(cat);
    const extra = el('div', 'lv-row-finish');
    extra.append(el('dt', '', { text: 'Finish' }), el('dd', '', { text: (BODY_FINISH[look.state.body] || {}).name || l.finish }));
    this.specsEl.append(extra);
    this.counter.textContent = `${pos + 1} / ${total}`;
    this.live.textContent = `${look.name}, ${lampsText(look.count)}, ${pos + 1} of ${total}`;
    this.syncCovers();
    this.syncUi();
  }

  /* ----- all lamps: overview, then zoom in to the one picked ----- */
  buildOverview() {
    this.ov = el('div', 'lv-ov', { role: 'dialog', 'aria-modal': 'false', 'aria-label': 'All lamps' });
    this.ov.hidden = true;
    const head = el('div', 'lv-ov-head');
    const titles = el('div', 'lv-ov-titles');
    titles.append(el('p', 'lv-label', { text: `${lampsText(allLamps(this.looks))} · ${this.looks.length} shapes` }), el('h3', 'lv-ov-title', { text: 'All lamps' }),
      el('p', 'lv-ov-lede', { text: 'Pick a lamp to see it up close' }));
    this.ovClose = el('button', 'lv-ov-close', { type: 'button', 'aria-label': 'Close the overview' });
    this.ovClose.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    head.append(titles, this.ovClose);
    this.ovBody = el('div', 'lv-ov-body');
    this.ovInner = el('div', 'lv-ov-inner');          // what zooms out when the overview opens
    this.ovBody.append(this.ovInner);
    this.ovCards = [];
    this.ovThumbs = [];                                  // per look: what its picture shows now (version and choices)
    const list = el('ul', 'lv-ov-grid');
    this.looks.forEach((look, li) => {
      const item = el('li');
      const b = el('button', 'lv-ov-card', { type: 'button' });
      const pic = el('canvas', 'lv-ov-pic', { width: String(THUMB_W), height: String(THUMB_H), 'aria-hidden': 'true' });
      const name = el('span', 'lv-ov-name', { text: look.name });
      const count = el('span', 'lv-ov-meta lv-ov-count', { text: lampsText(look.count) });
      const meta = el('span', 'lv-ov-meta');
      const meta2 = el('span', 'lv-ov-meta');
      b.append(pic, name, count, meta, meta2);
      b.addEventListener('click', () => this.pickFromOverview(li));
      item.append(b);
      list.append(item);
      this.ovCards[li] = { b, pic, name, meta, meta2 };
    });
    this.ovInner.append(list);
    this.ov.append(head, this.ovBody);
    this.ovClose.addEventListener('click', () => this.closeOverview(true));
    this.ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeOverview(true); } });
  }

  // names and lines as the lamps stand now (a cover or the up light may have changed since)
  // per look: how it can be fixed, its covers and whether it has an up light; the one on screen marked
  syncOverview() {
    this.looks.forEach((look, li) => {
      const c = this.ovCards[li];
      if (!c) return;
      const o = lookOptions(look, this.models);
      const m1 = o.mounts.map((x) => MOUNT_NAMES[x]).join(' · ');
      const m2 = [...o.kinds.map((k) => KIND_NAMES[k]), ...(o.is360 ? ['All-round light'] : o.canUp ? ['Up light'] : [])].join(' · ');
      if (c.meta.textContent !== m1) c.meta.textContent = m1;
      if (c.meta2.textContent !== m2) c.meta2.textContent = m2;
      if (li === this.lookIdx) c.b.setAttribute('aria-current', 'true'); else c.b.removeAttribute('aria-current');
      c.b.setAttribute('aria-label', `${look.name}, ${lampsText(look.count)}, ${m1}, ${m2}`);
    });
  }

  openOverview() {
    if (this.ovOpen) return;
    if (this.introTimers && this.introTimers.length) this.stopIntro();
    this.ovOpen = true;
    clearTimeout(this.ovHideT);
    this.syncOverview();
    this.ov.hidden = false;
    this.allBtn.setAttribute('aria-expanded', 'true');
    void this.ov.offsetWidth;                              // start the fade from the hidden state
    this.root.classList.add('lv-ov-open');
    // phones: the viewer is a long column, so bring its top (where the overview starts) on screen
    if (this.w < 720) this.root.scrollIntoView({ block: 'start', behavior: this.reduced ? 'auto' : 'smooth' });
    const cur = this.ovCards[this.lookIdx];
    if (cur) {
      cur.b.focus({ preventScroll: true });
      const br = cur.b.getBoundingClientRect(), vr = this.ovBody.getBoundingClientRect();
      if (br.top < vr.top || br.bottom > vr.bottom) this.ovBody.scrollTop += br.top - vr.top - vr.height / 2 + br.height / 2;
    }
    // zoom out: the camera pulls back from the lamp while the overview opens from it. The lamp's picture starts
    // big in the middle of the window and shrinks into its place, the other lamps come in around it
    if (this.ovZoom) this.ovZoom.cancel();
    if (!this.reduced && cur) {
      const key = this.thumbKey(this.lookIdx);
      if (this.ovThumbs[this.lookIdx] !== key) { this.drawThumb(this.index, cur); this.ovThumbs[this.lookIdx] = key; }
      const pr = cur.pic.getBoundingClientRect(), ir = this.ovInner.getBoundingClientRect(), st = this.stage.getBoundingClientRect();
      const ox = pr.left + pr.width / 2 - ir.left, oy = pr.top + pr.height / 2 - ir.top;
      const s = Math.max(1.6, Math.min((st.width * 0.62) / pr.width, (st.height * 0.62) / pr.height));
      const dx = st.left + st.width / 2 - (pr.left + pr.width / 2);
      const dy = st.top + st.height * (this.w >= 720 ? 0.53 : 0.5) - (pr.top + pr.height / 2);
      this.ovInner.style.transformOrigin = `${ox}px ${oy}px`;
      this.ovZoom = this.ovInner.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35}px) scale(${1 + (s - 1) * 0.3})`, opacity: 1, offset: 0.45 },
        { transform: 'none', opacity: 1 },
      ], { duration: 1000, easing: 'cubic-bezier(.25,.6,.2,1)' });
      this.ovZoom.onfinish = this.ovZoom.oncancel = () => { this.ovZoom = null; };
      this.ovAnimUntil = performance.now() + 1000;       // the window keeps drawing while the camera pulls back
      this.kick(true);
    }
    this.queueThumbs();
  }

  closeOverview(focusBack) {
    if (!this.ovOpen) return;
    this.ovOpen = false;
    if (this.ovZoom) this.ovZoom.cancel();
    this.root.classList.remove('lv-ov-open');
    this.allBtn.setAttribute('aria-expanded', 'false');
    clearTimeout(this.ovHideT);
    this.ovHideT = setTimeout(() => { if (!this.ovOpen) this.ov.hidden = true; }, 520);
    if (focusBack) this.allBtn.focus({ preventScroll: true });
    this.lastT = 0;
    this.kick(true);
  }

  pickFromOverview(li) {
    const card = this.ovCards[li];
    const i = this.lookModel(li);
    // the picture grows from its place in the grid into the lamp window while the overview fades
    if (!this.reduced && card && card.pic.classList.contains('is-done')) {
      const from = card.pic.getBoundingClientRect(), st = this.stage.getBoundingClientRect(), rr = this.root.getBoundingClientRect();
      const fly = el('canvas', 'lv-ov-fly', { width: String(THUMB_W), height: String(THUMB_H), 'aria-hidden': 'true' });
      fly.getContext('2d').drawImage(card.pic, 0, 0);
      Object.assign(fly.style, { left: `${from.left - rr.left}px`, top: `${from.top - rr.top}px`, width: `${from.width}px`, height: `${from.height}px` });
      this.root.append(fly);
      const s = Math.min((st.width * 0.7) / from.width, (st.height * 0.7) / from.height);
      const dx = st.left + st.width / 2 - (from.left + from.width / 2);
      const dy = st.top + st.height * (this.w >= 720 ? 0.53 : 0.5) - (from.top + from.height / 2);
      const anim = fly.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${dx * 0.8}px, ${dy * 0.8}px) scale(${1 + (s - 1) * 0.7})`, opacity: 0.9, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0 },
      ], { duration: 820, easing: 'cubic-bezier(.3,.6,.2,1)', fill: 'forwards' });
      anim.onfinish = anim.oncancel = () => fly.remove();
    }
    this.closeOverview(false);
    this.rot.yaw = 0; this.rot.vYaw = 0; this.rot.tilt = 0;
    this.setLamp(i, 0, true);
    // the camera starts far back over the ceiling and flies in onto the lamp
    if (!this.reduced) {
      this.cur.dist = Math.min(14, this.fitTarget.dist * 3.2 + 1.5);
      this.zoomRate = 2.4;
    }
    this.stage.focus({ preventScroll: true });
    this.kick(true);
  }

  // pictures for the overview: drawn by this viewer, a few per frame, while the overview is open
  // what a look's picture shows: the version drawing it and the choices
  thumbKey(li) {
    const mi = this.lookCur && this.lookCur[li] != null ? this.lookCur[li] : this.lookModel(li);
    return `${mi}|${JSON.stringify(this.looks[li].state)}`;
  }

  // pictures for the overview: drawn by this viewer, a few per frame, while the overview is open
  queueThumbs() {
    if (this.thumbRaf) return;
    const run = () => {
      this.thumbRaf = 0;
      if (!this.ovOpen || this.destroyed || this.lost) return;
      const t0 = performance.now();
      let any = false;
      const todo = this.looks.map((_, li) => li).filter((li) => this.ovCards[li] && this.ovThumbs[li] !== this.thumbKey(li));
      for (const li of todo) {
        if (any && performance.now() - t0 > 12) break;      // keep each frame short: the page stays smooth
        any = true;
        this.drawThumb(this.lookCur[li], this.ovCards[li]);
        this.ovThumbs[li] = this.thumbKey(li);               // drawn, or the soft empty tile stays: no retry each frame
      }
      if (todo.length > 1 || (todo.length === 1 && !any)) this.thumbRaf = requestAnimationFrame(run);
    };
    this.thumbRaf = requestAnimationFrame(run);
  }

  // one lamp, at night with its light on, drawn into a small picture with the same shaders as the window
  drawThumb(i, card) {
    const THREE = this.THREE, r = this.renderer, l = this.lamps[i];
    if (!card) return false;
    if (!this.thumbHalf) {
      // the lamp is drawn like the window draws it (linear, into a float target), then the same output step
      // (tone mapping, sRGB) turns it into an ordinary picture: no new shader programs are needed
      this.thumbHalf = new THREE.WebGLRenderTarget(THUMB_W, THUMB_H, { type: THREE.HalfFloatType, samples: 4 });
      this.thumbByte = new THREE.WebGLRenderTarget(THUMB_W, THUMB_H, { type: THREE.UnsignedByteType });
      this.thumbOut = new this.lib.OutputPass();
      this.thumbCam = new THREE.PerspectiveCamera(34, THUMB_W / THUMB_H, 0.05, 80);
      this.thumbBuf = new Uint8Array(THUMB_W * THUMB_H * 4);
      this.thumbImg = new ImageData(THUMB_W, THUMB_H);
      this.thumbTmp = el('canvas', '', { width: String(THUMB_W), height: String(THUMB_H) });
    }
    const keepFoot = this.lampFoot;
    let g;
    try { g = this.buildLamp(l); } catch (e) { this.lampFoot = keepFoot; return false; }
    const f = this.lampFoot;
    this.lampFoot = keepFoot;
    g.traverse((o) => { if (o.material) o.material.fog = false; });

    // everything this picture changes in the scene, put back afterwards
    const sc = this.scene, pv = this.pivot;
    const keep = {
      bg: sc.background.clone(), near: sc.fog.near, far: sc.fog.far, fogCol: sc.fog.color.clone(),
      hemi: this.hemi.intensity, win: this.windowLight.intensity,
      px: pv.position.x, ry: pv.rotation.y, rz: pv.rotation.z,
      up: [this.upWash.width, this.upWash.height, this.upWash.position.clone(), this.upWash.intensity, this.upWash.color.clone()],
      bo: [this.bounce.width, this.bounce.height, this.bounce.position.clone(), this.bounce.intensity, this.bounce.color.clone()],
      fill: [this.fill.intensity, this.fill.color.clone()],
      target: r.getRenderTarget(),
    };
    try {
      if (this.group) this.group.visible = false;
      pv.add(g);
      pv.position.x = 0; pv.rotation.y = 0; pv.rotation.z = 0;
      // night, light on at 3000 K
      const warm = new THREE.Color(srgbToHex(kelvinToSRGB(3000)));
      const em = (mat, lm) => {
        if (!mat) return;
        mat.emissive.copy(warm);
        mat.emissiveIntensity = 5.8 * (mat.userData.gain || 1) * (0.8 + Math.min(1, (lm || 1500) / 4000) * 0.6);
      };
      em(g.userData.emitDown, l.down && l.down.lm);
      em(g.userData.emitUp, l.up && (l.up.lm || l.up.estLm));
      const bm = g.userData.bodyMat;
      if (bm) bm.emissive.copy(bm.color).multiplyScalar(0.21);
      sc.background.copy(this.bgNight);
      sc.fog.color.copy(this.bgNight);
      this.hemi.intensity = 0.14;
      this.windowLight.intensity = 0;
      const downLm = l.down ? (l.down.lm || (l.down.lmPerM || 800) * 2.5) : 0;
      const upLm = l.up ? (l.up.lm || l.up.estLm || 1000) : 0;
      if (f.top < -0.02) { this.upWash.width = Math.max(0.05, f.x * 0.92); this.upWash.height = Math.max(0.03, f.z * 0.9); this.upWash.position.set(0, f.top + 0.004, 0); }
      else { this.upWash.width = Math.max(0.05, f.x) + 0.32; this.upWash.height = Math.max(0.03, f.z) + 0.32; this.upWash.position.set(0, -0.012, 0); }
      this.upWash.color.copy(warm);
      this.upWash.intensity = l.up ? upLm * 0.00045 / Math.max(0.02, this.upWash.width * this.upWash.height) : 0;
      this.bounce.width = f.x + 1.8; this.bounce.height = f.z + 1.6; this.bounce.position.set(0, -2.9, 0);
      this.bounce.color.copy(warm);
      this.bounce.intensity = downLm * 0.00012 / Math.max(1, this.bounce.width * this.bounce.height);
      this.fill.color.copy(warm);
      this.fill.intensity = 0.4 * Math.min(1.5, downLm / 2500);

      // camera: the window's view (from below, at an angle), framed to fill the picture
      const cam = this.thumbCam;
      const vf = THREE_DEG(cam.fov) / 2, hf = Math.atan(Math.tan(vf) * cam.aspect);
      const elev = THREE_DEG(60), az = THREE_DEG(-14);
      const X = Math.max(f.x, 0.3), Z = Math.max(f.z, 0.05);
      const H = f.top > 0 ? 0.01 : Math.max(0.02, f.top - f.bottom);
      const across = X * Math.abs(Math.cos(az)) + Z * Math.abs(Math.sin(az));
      const deep = X * Math.abs(Math.sin(az)) + Z * Math.abs(Math.cos(az));
      const upDown = deep * Math.sin(elev) + H * Math.cos(elev);
      const dist = Math.min(9, Math.max(0.7, across / (2 * 0.78 * Math.tan(hf)), upDown / (2 * 0.66 * Math.tan(vf))) + 0.3 * deep * Math.cos(elev));
      const ty = f.top < 0 ? (f.top + f.bottom) / 2 : -0.02;
      cam.position.set(dist * Math.sin(az) * Math.cos(elev), ty - dist * Math.sin(elev), dist * Math.cos(az) * Math.cos(elev));
      cam.lookAt(0, ty, 0);
      // a small picture: the ceiling dissolves into the dark close round the lamp, the lamp stays the subject
      sc.fog.near = dist + 0.05;
      sc.fog.far = dist + 2.4;

      r.setRenderTarget(this.thumbHalf);
      r.clear();
      r.render(sc, cam);
      this.thumbOut.render(r, this.thumbByte, this.thumbHalf);
      r.readRenderTargetPixels(this.thumbByte, 0, 0, THUMB_W, THUMB_H, this.thumbBuf);
    } catch (e) {
      return false;
    } finally {
      r.setRenderTarget(keep.target);
      pv.remove(g);
      this.disposeGroup(g, true);
      if (this.group) this.group.visible = true;
      sc.background.copy(keep.bg); sc.fog.near = keep.near; sc.fog.far = keep.far; sc.fog.color.copy(keep.fogCol);
      this.hemi.intensity = keep.hemi; this.windowLight.intensity = keep.win;
      pv.position.x = keep.px; pv.rotation.y = keep.ry; pv.rotation.z = keep.rz;
      [this.upWash.width, this.upWash.height] = keep.up; this.upWash.position.copy(keep.up[2]); this.upWash.intensity = keep.up[3]; this.upWash.color.copy(keep.up[4]);
      [this.bounce.width, this.bounce.height] = keep.bo; this.bounce.position.copy(keep.bo[2]); this.bounce.intensity = keep.bo[3]; this.bounce.color.copy(keep.bo[4]);
      this.fill.intensity = keep.fill[0]; this.fill.color.copy(keep.fill[1]);
    }
    // the target is upside down for a picture: flip the rows
    const src = this.thumbBuf, dst = this.thumbImg.data, row = THUMB_W * 4;
    for (let y = 0; y < THUMB_H; y++) dst.set(src.subarray((THUMB_H - 1 - y) * row, (THUMB_H - y) * row), y * row);
    const tctx = this.thumbTmp.getContext('2d');
    tctx.putImageData(this.thumbImg, 0, 0);
    const ctx = card.pic.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.clearRect(0, 0, THUMB_W, THUMB_H);
    ctx.drawImage(this.thumbTmp, 0, 0);
    // a soft halo round the light, like the glow in the window (where the browser can blur a canvas)
    ctx.filter = 'blur(7px)';
    if (ctx.filter === 'blur(7px)') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(this.thumbTmp, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.filter = 'none';
    card.pic.classList.add('is-done');
    return true;
  }

  /* ----- events ----- */
  bindEvents() {
    this.prevBtn.addEventListener('click', () => this.step(-1));
    this.nextBtn.addEventListener('click', () => this.step(1));
    const stopIntro = () => this.stopIntro();
    // cutting the opening short still ends where it would have: light on, night (on phones a finger on the window
    // to scroll is enough to cut it short); the light and night switches set their own state instead
    this.stopIntro = (finish = true) => {
      if (finish && this.introTimers.length) { this.state.on = true; this.state.night = true; this.syncUi(); this.kick(); }
      this.root.classList.remove('lv-blur'); this.introTimers.forEach(clearTimeout); this.introTimers = []; this.swapSpeed = 1; this.tourQueue = null; this.tourHome = null; this.glideMode = null; this.afterLand = null; if (this.introIo) this.introIo.disconnect(); if (this.revealData) this.revealData(); };
    // touching the viewer ends the opening run through the lamps
    this.root.addEventListener('pointerdown', () => { if (this.introTimers.length) this.stopIntro(); }, true);
    this.root.addEventListener('keydown', () => { if (this.introTimers.length) this.stopIntro(); }, true);
    this.lightBtn.addEventListener('click', () => { this.stopIntro(false); this.state.on = !this.state.on; this.syncUi(); this.kick(); });
    this.nightBtn.addEventListener('click', () => { this.stopIntro(false); this.state.night = !this.state.night; this.syncUi(); this.kick(); });
    this.upBtn.addEventListener('click', () => {
      const m = this.models[this.index];
      if (!m.canUp) return;
      m.up = !m.up;
      this.chooseLook({ up: !this.looks[this.lookIdx].state.up }, 'up');
    });
    this.partyBtn.addEventListener('click', () => this.toggleParty());
    this.allBtn.addEventListener('click', () => (this.ovOpen ? this.closeOverview(true) : this.openOverview()));
    this.root.addEventListener('keydown', (e) => {
      if (this.ovOpen) return;                         // arrows move between the cards, not the lamps
      const t = e.target;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); this.step(1); }
    });
    this.stage.addEventListener('pointermove', (e) => {
      if (this.reduced || e.pointerType === 'touch') return;
      const r = this.stage.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.kick();
    });
    this.stage.addEventListener('pointerleave', () => { this.pointer.x = 0; this.pointer.y = 0; this.kick(); });
    // drag to turn the lamp (mouse and touch; on touch only sideways, so the page still scrolls)
    this.stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, a, input, select, label, .lv-callouts')) return;
      this.rot.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), touch: e.pointerType === 'touch',
        x0: e.clientX, y0: e.clientY, t0: performance.now(), yaw0: this.rot.yaw, tilt0: this.rot.tilt };
      this.rot.vYaw = 0; this.rot.vTilt = 0;
      try { this.stage.setPointerCapture(e.pointerId); } catch (_) { /* capture is a nicety */ }
      this.root.classList.add('lv-dragging', 'lv-turned');
      this.kick();
    });
    const move = (e) => {
      const d = this.rot.drag;
      if (!d || e.pointerId !== d.id) return;
      const now = performance.now(), dt = Math.max(8, now - d.t) / 1000;
      const w = Math.max(320, this.stage.clientWidth);
      const dYaw = ((e.clientX - d.x) / w) * Math.PI * 1.6;
      const dTilt = -((e.clientY - d.y) / this.stage.clientHeight) * 150;   // mirrored: the lamp follows the hand (mouse and touch)
      this.rot.yaw += dYaw;
      this.rot.tilt = Math.max(-58, Math.min(20, this.rot.tilt + dTilt));   // view from 8° (almost front) to 86° (straight up)
      this.rot.vYaw = Math.max(-4.5, Math.min(4.5, dYaw / dt)); this.rot.vTilt = 0; // gentle spin-out, capped
      d.x = e.clientX; d.y = e.clientY; d.t = now;
      this.kick();
    };
    const end = (e) => {
      const d = this.rot.drag;
      if (!d || (e && e.pointerId !== d.id)) return;
      if (performance.now() - d.t > 90) this.rot.vYaw = 0;           // held still before letting go: no spin
      this.rot.drag = null;
      // a quick sideways flick on a touch screen goes to the next or previous lamp (a slow drag still turns it)
      const fx = d.x - d.x0, fy = d.y - d.y0;
      if (d.touch && e && e.type === 'pointerup' && performance.now() - d.t0 < 320 && Math.abs(fx) > 56 && Math.abs(fx) > Math.abs(fy) * 1.8) {
        this.rot.yaw = d.yaw0; this.rot.tilt = d.tilt0; this.rot.vYaw = 0;
        this.root.classList.remove('lv-dragging');
        this.step(fx < 0 ? 1 : -1);
        return;
      }
      this.root.classList.remove('lv-dragging');
      this.kick();
    };
    const wh = { acc: 0, last: 0, done: false };
    this.stage.addEventListener('wheel', (e) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
      if (!dx || this.ovOpen) return;                                 // up and down still scroll the page
      e.preventDefault();                                             // no browser back-swipe
      const now = performance.now(), k = e.deltaMode === 1 ? 16 : 1;
      if (now - wh.last > 240) { wh.acc = 0; wh.done = false; }       // a pause ends the gesture
      wh.last = now;
      if (wh.done) return;                                            // the trackpad's glide after a step does nothing
      wh.acc += dx * k;
      if (Math.abs(wh.acc) > 48) { wh.done = true; this.step(wh.acc > 0 ? 1 : -1); }
    }, { passive: false });
    this.stage.addEventListener('pointermove', move);
    this.stage.addEventListener('pointerup', end);
    this.stage.addEventListener('pointercancel', end);
    this.stage.addEventListener('lostpointercapture', end);

    this.io = new IntersectionObserver((entries) => {
      for (const en of entries) this.visible = en.isIntersecting;
      if (this.visible) this.kick();
    }, { rootMargin: '80px' });
    this.io.observe(this.root);
    // first look: day with the lamp off, then the lamp switches on, then night comes
    this.introTimers = [];
    // while the opening run goes through the lamps, only the lamps show: no name, specs, panels or leaders
    if (!this.reduced) this.root.classList.add('lv-touring');
    if (!document.getElementById('lv-mblur')) {
      const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true'); svg.style.position = 'absolute';
      svg.innerHTML = '<filter id="lv-mblur" x="-10%" y="0" width="120%" height="100%"><feGaussianBlur stdDeviation="16 0"/></filter>';
      document.body.append(svg);
    }
    this.revealData = () => {
      if (!this.root.classList.contains('lv-touring')) return;
      this.root.classList.remove('lv-touring');
      this.root.classList.add('lv-revealing');
      setTimeout(() => this.root.classList.remove('lv-revealing'), 3200);
      this.kick();
    };
    // the opening plays only for someone who stops here: the window has to stay well in view for a moment,
    // passing by on the way down does not start it (and leaves no grey behind)
    this.introIo = new IntersectionObserver((entries) => {
      const inView = entries.some((en) => en.isIntersecting);
      clearTimeout(this.introWait);
      if (!inView) return;
      this.introWait = setTimeout(() => {
        this.introIo.disconnect();
        // the run starts once its shaders are compiled, so it never stutters
        (this.ready || Promise.resolve()).then(() => this.startIntro());
      }, 700);
    }, { threshold: 0.45 });
    this.introIo.observe(this.stage);
    // scrolled away while the opening is still running: it ends at once where it would have ended, at night
    this.leaveIo = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) return;
      if (this.introTimers.length) this.stopIntro(true);
      // off screen nothing is drawn, so a fade would freeze half way: go to night at once
      if (this.state.night && this.cur.night < 1) {
        this.cur.night = 1; this.dayVar = '0.000';
        const host = this.root.closest('section') || this.root;
        for (const n of new Set([this.root, host])) n.style.setProperty('--lv-day', '0.000');
        host.classList.remove('lv-is-day');
      }
    }, { threshold: 0.15 });
    this.leaveIo.observe(this.stage);
    this.startIntro = () => {
      const at = (ms, fn) => this.introTimers.push(setTimeout(() => { fn(); this.syncUi(); this.kick(); }, ms));
      this.state.night = false; this.syncUi(); this.kick();   // day fades in now, while someone is looking
      // a quick run through a few different shapes, so it is clear there are many lamps, landing on ORA
      const homeLook = Math.max(0, this.lookIndexById('ring'));
      // a computer that can only draw a few frames a second gets the ring straight away, without the run through the lamps
      const tour = this.reduced || this.quality >= 3 ? [] : TOUR.map((id) => this.lookIndexById(id)).filter((li) => li >= 0 && li !== homeLook).map((li) => this.lookModel(li));
      const home = this.lookModel(homeLook);
      // the lamps glide through from left to right in one steady motion, no stops; ORA slows down and lands
      at(120, () => { this.state.on = true; });
      if (tour.length) {
        at(250, () => {
          this.root.classList.add('lv-blur');                       // sideways motion blur while the lamps fly past
          this.tourQueue = tour.slice(1); this.tourHome = home; this.glideMode = 'glide';
          this.afterLand = () => {
            this.revealData();                                       // the data comes in step by step
            at(1300, () => { this.state.night = true; });
          };
          this.setLamp(tour[0], -1);
        });
      } else {
        if (home !== this.index) this.setLamp(home, 0, true);
        at(300, () => this.revealData());                           // no run: the data comes in straight away
        at(2600, () => { this.state.night = true; });
      }
    };
    this.onVis = () => {
      this.pageVisible = !document.hidden;
      if (this.pageVisible) { this.lastT = 0; this.kick(); }
    };
    document.addEventListener('visibilitychange', this.onVis);
    this.ro = new ResizeObserver(() => { this.resize(); this.kick(true); });
    this.ro.observe(this.stage);
    if (reduceMotionQuery && reduceMotionQuery.addEventListener) {
      this.onMotion = () => { this.reduced = prefersReducedMotion(); this.kick(); };
      reduceMotionQuery.addEventListener('change', this.onMotion);
    }
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.kick(true); });
  }

  step(dir) {
    const n = this.looks.length;
    if (!n) return;
    this.setLamp(this.lookModel((this.lookIdx + dir + n) % n), dir);
  }

  setColour(key, c) {
    if (this.state.party) this.toggleParty();
    this.state[key] = c;
    this.syncUi();
    this.kick();
  }

  toggleParty() {
    const s = this.state;
    s.party = !s.party;
    if (s.party) { this.partyT = 0; s.on = true; }
    this.syncUi();
    this.kick();
  }

  /* ----- teardown, for hosts that re-render the section ----- */
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.visible = false;
    if (this.io) this.io.disconnect();
    if (this.introIo) this.introIo.disconnect();
    (this.introTimers || []).forEach(clearTimeout);
    if (this.ro) this.ro.disconnect();
    if (this.thumbRaf) cancelAnimationFrame(this.thumbRaf);
    clearTimeout(this.ovHideT);
    for (const t of [this.thumbHalf, this.thumbByte]) if (t) t.dispose();
    if (this.thumbOut && this.thumbOut.dispose) this.thumbOut.dispose();
    if (this.onVis) document.removeEventListener('visibilitychange', this.onVis);
    if (this.onMotion && reduceMotionQuery && reduceMotionQuery.removeEventListener) reduceMotionQuery.removeEventListener('change', this.onMotion);
    if (this.group) { this.pivot.remove(this.group); this.disposeGroup(this.group); this.group = null; }
    for (const t of this.patternCache.values()) t.dispose();
    this.patternCache.clear();
    if (this.ceilMat) {
      if (this.ceilMat.bumpMap) this.ceilMat.bumpMap.dispose();
      this.ceilMat.dispose();
    }
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    if (this.bloom && this.bloom.dispose) this.bloom.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (this.root._lampViewer === this) delete this.root._lampViewer;
    delete this.root.dataset.lvMounted;
    this.root.replaceChildren();
    this.root.classList.remove('lv-ready', 'lv-party-on');
  }

  /* ----- three scene ----- */
  buildScene() {
    const THREE = this.THREE;
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.debug.checkShaderErrors = false;          // no blocking error queries after each compile
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    this.quality = 0;                                  // index into QUALITY_STEPS: down when frames are slow, back up when smooth again
    this.slowMs = 0;                                   // how long frames have been too slow in a row
    renderer.setPixelRatio(1);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f0d0a);
    // the far ceiling fades into this haze: dark at night, the section's light grey by day (no visible ceiling edge)
    scene.fog = new THREE.Fog(0x0f0d0a, 4, 16);
    this.bgNight = new THREE.Color(0x0f0d0a);
    this.bgDay = new THREE.Color(0xa09a8f);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.05, 80);
    this.camera = camera;

    // ceiling: matte plaster facing down, at y = 0
    const plaster = this.makePlasterTexture();
    const ceilMat = new THREE.MeshStandardMaterial({
      color: 0xd9d3c7, roughness: 0.94, metalness: 0,
      bumpMap: plaster, bumpScale: 0.6,
    });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), ceilMat);
    ceil.rotation.x = Math.PI / 2; // normal points down
    scene.add(ceil);
    this.ceilMat = ceilMat;

    // ambient and daylight
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xcfc6b8, 0.5);
    scene.add(this.hemi);
    this.windowLight = new THREE.RectAreaLight(0xdfe6ee, 3, 8, 2.6);
    this.windowLight.position.set(-5.2, -1.5, -0.6);
    this.windowLight.lookAt(0, -0.2, -0.6);
    scene.add(this.windowLight);

    // lamp lights (resized per lamp)
    this.upWash = new THREE.RectAreaLight(0xffffff, 0, 1, 0.1);
    this.upWash.rotation.x = Math.PI / 2;
    this.washes = [this.upWash];
    this.bounce = new THREE.RectAreaLight(0xffffff, 0, 2, 2);
    this.bounce.rotation.x = Math.PI / 2;
    this.bounce.position.set(0, -2.9, 0);
    this.washes.push(this.bounce);
    // a weak point light under the lamp so the body and cables read in the dark
    this.fill = new THREE.PointLight(0xffffff, 0, 6, 2);
    this.fill.position.set(0, -2.2, 0.6);
    scene.add(this.fill);

    this.pivot = new THREE.Group();
    scene.add(this.pivot);
    this.pivot.add(...this.washes);                    // the light washes turn with the lamp

    // postprocessing
    const { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = this.lib;
    // multisampled target: antialias:true on the renderer does nothing once a composer is used
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.6, 0.9, 0.82);
    // full resolution: at half size a thin line of light breaks into blocks and the halo turns blotchy
    // weight on the fine levels, little on the coarse ones, so the halo is an even band along the strip
    const bf = bloom.compositeMaterial && bloom.compositeMaterial.uniforms.bloomFactors;
    if (bf) bf.value = [1.0, 0.9, 0.55, 0.22, 0.08];
    // the glow's soft edge (set per frame with the threshold, see the lighting below)
    this.bloomKnee = bloom.highPassUniforms && bloom.highPassUniforms.smoothWidth;
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.bloom = bloom;

    // animated values (current -> target, eased)
    this.cur = { light: 0, night: 1, fade: 1, dist: 3, ty: -0.7, downOn: 1, upOn: 1 };
    this.downCol = new THREE.Color();
    this.upCol = new THREE.Color();
    this.downTarget = new THREE.Color();
    this.upTarget = new THREE.Color();
    this.tmpCol = new THREE.Color();
    this.resize();
  }

  makePlasterTexture() {
    const THREE = this.THREE;
    const n = 256;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(n, n);
    // value noise, two octaves, tileable
    const grid = (size, seed) => {
      const g = new Float32Array(size * size);
      let s = seed;
      for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
      return (x, y) => {
        const fx = (x / n) * size, fy = (y / n) * size;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const at = (i, j) => g[((j % size + size) % size) * size + ((i % size + size) % size)];
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
        const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
        return a + (b - a) * sy;
      };
    };
    const n1 = grid(16, 7), n2 = grid(64, 131), n3 = grid(128, 977);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 0.5 * n1(x, y) + 0.3 * n2(x, y) + 0.2 * n3(x, y);
      const p = (y * n + x) * 4;
      const b = Math.round(150 + (v - 0.5) * 120);
      img.data[p] = img.data[p + 1] = img.data[p + 2] = b;
      img.data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(50, 50);
    tex.anisotropy = 4;
    return tex;
  }

  patternTexture(kind) {
    if (this.patternCache.has(kind)) return this.patternCache.get(kind);
    const THREE = this.THREE;
    // lens dots use square tiles (one tile per strip width), the rest stretch along the strip
    const square = kind === 'dots' || kind === 'dots2';
    const w = square ? 64 : 128, h = square ? 64 : 32;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, w, h);
    const soft = () => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#7a7a7a'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#7a7a7a');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    };
    const dot = (cx, cy, r) => {
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#f2f2f2'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    };
    if (kind === 'lens' || kind === 'even') {
      // 'even': a 360° diffuser tube, the same brightness over its whole surface and its whole length
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    } else if (kind === 'dots') {
      x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, w, h);
      dot(w / 2, h / 2, w * 0.4);
    } else if (kind === 'dots2') {
      x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, w, h);
      dot(w / 4, h * 0.28, w * 0.24); dot(w * 0.75, h * 0.72, w * 0.19);
    } else if (kind === 'cells') {
      // only a faint cell rhythm: with real contrast the cells flicker as dashes at screen size
      x.fillStyle = '#d2d2d2'; x.fillRect(0, 0, w, h);
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#dadada'); g.addColorStop(0.18, '#ececec'); g.addColorStop(0.5, '#ffffff');
      g.addColorStop(0.82, '#ececec'); g.addColorStop(1, '#dadada');
      x.fillStyle = g; x.fillRect(4, 5, w - 8, h - 10);
    } else if (kind === 'prism') {
      soft();
      for (let i = 0; i < w; i += 8) { x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(i, 0, 3, h); }
    } else if (kind === 'washer') {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#c8c8c8'); g.addColorStop(1, '#303030');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    } else {
      soft();
    }
    const blurPx = { dots: 6, dots2: 4, cells: 9, prism: 3 }[kind] || 0;   // soft, the rhythm stays but no hard pixels
    let out = c;
    if (blurPx) {
      out = document.createElement('canvas');
      out.width = w; out.height = h;
      const o = out.getContext('2d');
      o.fillStyle = '#000'; o.fillRect(0, 0, w, h);
      o.filter = `blur(${blurPx}px)`;
      for (const dx of [-w, 0, w]) o.drawImage(c, dx, 0);
      o.filter = 'none';
    }
    const tex = new THREE.CanvasTexture(out);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    this.patternCache.set(kind, tex);
    return tex;
  }

  pixelRatio(w, h) {
    const budget = Math.sqrt(PIXEL_BUDGET / Math.max(1, w * h));
    return Math.max(0.5, Math.min(window.devicePixelRatio || 1, DPR_CAP, budget) * QUALITY_STEPS[this.quality]);
  }

  resize(force) {
    if (!this.renderer) return;
    const w = Math.max(1, this.stage.clientWidth);
    const h = Math.max(1, this.stage.clientHeight);
    if (!force && w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    const pr = this.pixelRatio(w, h);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitTarget = this.computeFit();
  }

  /* ----- lamp building ----- */

  // geometry goes at once; materials only after the next lamp has been drawn, so their shader programs pass straight
  // on to the new lamp instead of being deleted and compiled again (the shared recess material is never thrown away)
  disposeGroup(g, now) {
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (m === this.recessMat) continue;
          if (now) m.dispose(); else this.retired.push(m);
        }
      }
    });
  }

  buildLamp(l) {
    const THREE = this.THREE;
    const mm = 0.001;
    const W = l.wMm * mm, H = l.hMm * mm;
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,                            // loop bodies: inner walls face inward
      color: new THREE.Color(l.finishHex || '#1b1a18'),
      roughness: /textured/i.test(l.finish) ? 0.78 : /silver/i.test(l.finish) ? 0.42 : 0.6,
      // brushed silver: mostly its own colour; a strong metal has no room to reflect here and turns brown
      metalness: /silver/i.test(l.finish) ? 0.32 : 0.15,
    });
    const steel = new THREE.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.35, metalness: 0.9 });
    const downDiff = (l.diffuser || '').split(';')[0];
    const pat = patternKind(downDiff);
    // a round tube with a 360° diffuser glows evenly all round and along its whole length
    const tube360 = l.shape === 'linear' && l.profile === 'round' && /360/.test(l.diffuser || '');
    const emitDown = l.down ? this.emitterMaterial(tube360 ? 'even' : LENS_KINDS.includes(pat.kind) ? 'lens' : pat.kind) : null;
    const emitUp = l.up ? this.emitterMaterial('soft') : null;
    const mounting = l.mounting;
    const drop = mounting === 'pendant' ? (l.shape === 'linear' ? 0.75 : 0.7) : 0;
    const anchors = []; // [x, z, topY]

    // returns body top y for given lamp section
    const place = (H) => {
      if (mounting === 'pendant') return { top: -drop, bottom: -drop - H };
      if (mounting === 'surface') return { top: 0, bottom: -H };
      return { top: H, bottom: -0.0035 }; // recessed: body hidden above the ceiling
    };

    if (l.shape === 'linear' && l.profile === 'round') {
      const L = (l.lengthMm || 1200) * mm, R = W / 2;
      const pos = place(2 * R);
      const cy = (pos.top + pos.bottom) / 2;
      const capLen = 0.012;
      const capGeo = new THREE.CylinderGeometry(R * 1.01, R * 1.01, capLen, 40);
      capGeo.rotateZ(Math.PI / 2);
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(capGeo.clone(), bodyMat);
        cap.position.set(sx * (L / 2 - capLen / 2), cy, 0);
        group.add(cap);
      }
      capGeo.dispose();
      const half = (start, mat) => {
        const g = new THREE.CylinderGeometry(R, R, L - 2 * capLen, 48, 1, true, start, Math.PI);
        g.rotateZ(Math.PI / 2);
        const m = new THREE.Mesh(g, mat);
        m.position.y = cy;
        group.add(m);
      };
      if (emitDown) half(Math.PI, emitDown);
      if (emitUp) half(0, emitUp);
      if (!emitUp) half(0, /360/.test(l.diffuser || '') ? emitDown : bodyMat);   // 360° diffuser: lit all round
      anchors.push([-(L / 2 - 0.15), 0, pos.top], [L / 2 - 0.15, 0, pos.top]);
      this.lampFoot = { x: L, z: 2 * R, top: pos.top, bottom: pos.bottom };
    } else if (l.shape === 'linear') {
      const L = (l.lengthMm || 1200) * mm;
      const pos = place(H);
      const r = Math.min(W, H) * 0.14;
      const shape = roundedRectShape(THREE, W, H, r);
      const g = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false, curveSegments: 4 });
      g.rotateY(Math.PI / 2);
      g.translate(-L / 2, (pos.top + pos.bottom) / 2, 0);
      group.add(new THREE.Mesh(g, bodyMat));
      const pts = [[-L / 2 + 0.006, 0], [L / 2 - 0.006, 0]];
      if (emitDown) this.addCover(group, pts, false, W, pos.bottom, pat, emitDown);
      if (emitUp) group.add(new THREE.Mesh(stripGeometry(THREE, pts, false, W * 0.34, pos.top + 0.0006, 1, 1), emitUp));
      if (mounting === 'recessed') {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(L + 0.016, 0.003, W + 0.016), bodyMat);
        trim.position.y = -0.0015;
        group.add(trim);
      }
      const inset = Math.min(0.15, L * 0.12);
      anchors.push([-(L / 2 - inset), 0, pos.top], [L / 2 - inset, 0, pos.top]);
      this.lampFoot = { x: L, z: Math.max(W, 0.05), top: pos.top, bottom: pos.bottom };
    } else {
      // closed loops: ring, frames, hexagon, free form cloud
      const loops = loopCenterlines(l, W);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      loops.forEach((loop, li) => {
        const extraDrop = li * 0.14;
        const pos = place(H);
        const top = pos.top - extraDrop, bottom = pos.bottom - extraDrop;
        const outerA = offsetPolyline(loop, true, W / 2);
        const outerB = offsetPolyline(loop, true, -W / 2);
        const [outer, inner] = Math.abs(polyArea(outerA)) > Math.abs(polyArea(outerB)) ? [outerA, outerB] : [outerB, outerA];
        const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
        shape.holes.push(new THREE.Path(inner.map(([x, z]) => new THREE.Vector2(x, -z))));
        // flat top and bottom, walls with smooth normals (an extrude shows every segment on a light body)
        const capBot = new THREE.ShapeGeometry(shape);
        capBot.rotateX(-Math.PI / 2);
        const capTop = capBot.clone();
        capBot.translate(0, bottom, 0);
        capTop.translate(0, top, 0);
        group.add(new THREE.Mesh(capBot, bodyMat), new THREE.Mesh(capTop, bodyMat),
          new THREE.Mesh(lensWallGeometry(THREE, loop, true, W / 2, top, bottom, 1), bodyMat));
        if (emitDown) this.addCover(group, loop, true, W, bottom, pat, emitDown);
        if (emitUp) group.add(new THREE.Mesh(stripGeometry(THREE, loop, true, W * 0.34, top + 0.0006, 1, 1), emitUp));
        const count = l.shape === 'freeform' ? 3 : 4;
        const total = polyLength(loop, true);
        for (let k = 0; k < count; k++) {
          const p = pointAt(loop, true, total * ((k + 0.125) / count));
          anchors.push([p[0], p[1], top]);
        }
        for (const [x, z] of outer) {
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }
        if (li === 0) this.lampFoot = { top, bottom };
      });
      this.lampFoot.x = maxX - minX;
      this.lampFoot.z = maxZ - minZ;
      this.lampFoot.cx = (minX + maxX) / 2;              // the dimension lines measure the outline where it is
      this.lampFoot.cz = (minZ + maxZ) / 2;
    }

    // cables and canopies for pendants
    if (mounting === 'pendant') {
      const canopyGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.006, 32);
      for (const [x, z, top] of anchors) {
        const len = -top;
        const cg = new THREE.CylinderGeometry(0.0011, 0.0011, len, 6);
        const cable = new THREE.Mesh(cg, steel);
        cable.position.set(x, top / 2, z);
        group.add(cable);
        const canopy = new THREE.Mesh(canopyGeo.clone(), bodyMat);
        canopy.position.set(x, -0.004, z);
        group.add(canopy);
      }
      canopyGeo.dispose();
    }
    group.userData.emitDown = emitDown;
    group.userData.bodyMat = bodyMat;
    group.userData.emitUp = emitUp;
    return group;
  }

  // LED cover as real parts: a dark recess with lens cells in it (single row, double row, grid louver),
  // or one continuous strip (diffuser, prismatic, wall washer)
  addCover(group, pts, closed, W, yBody, pat, mat) {
    const THREE = this.THREE;
    const k = pat.kind;
    if (!LENS_KINDS.includes(k)) {
      addLens(THREE, group, pts, closed, W * 0.4, yBody, Math.max(0.004, W * 0.12), pat.period, mat);
      return;
    }
    const Wl = W * 0.8;
    if (!this.recessMat) this.recessMat = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.65, metalness: 0.25, side: THREE.DoubleSide });
    group.add(new THREE.Mesh(stripGeometry(THREE, pts, closed, Wl / 2 + W * 0.04, yBody - 0.0004, 1, -1), this.recessMat));
    let cellL, cellW, period, rows, depth;
    if (k === 'dots2') { cellL = cellW = Wl * 0.36; period = cellL * 1.45; rows = [-Wl * 0.23, Wl * 0.23]; depth = 0.0016; }
    else if (k === 'dots') { cellL = Wl * 1.05; cellW = Wl * 0.62; period = cellL * 1.65; rows = [0]; depth = 0.0016; }
    else { cellL = Wl * 0.8; cellW = Wl * 0.88; period = Wl * 1.0; rows = [0]; depth = 0.0012; }
    const samples = samplePath(pts, closed, period);
    const geo = new THREE.BoxGeometry(cellL, depth, cellW);
    const inst = new THREE.InstancedMesh(geo, mat, samples.length * rows.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    let n = 0;
    for (const sm of samples) {
      e.set(0, -sm.ang, 0);
      q.setFromEuler(e);
      for (const off of rows) {
        pos.set(sm.x - Math.sin(sm.ang) * off, yBody - 0.0004 - depth / 2, sm.z + Math.cos(sm.ang) * off);
        m4.compose(pos, q, one);
        inst.setMatrixAt(n++, m4);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  emitterMaterial(kind) {
    const THREE = this.THREE;
    const tex = this.patternTexture(kind);
    const m = new THREE.MeshStandardMaterial({
      color: kind === 'lens' ? 0xd8d4cc : kind === 'cells' || kind === 'dots' || kind === 'dots2' ? 0x8f8b84 : 0xe9e5dc,
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0,
      roughness: 0.45,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    // open diffusers glow over their whole face, so they get less gain than lenses and louvres
    m.userData.gain = kind === 'soft' || kind === 'prism' || kind === 'washer' || kind === 'even' ? 0.38 : 1;
    return m;
  }

  computeFit() {
    const f = this.lampFoot;
    if (!f) return { dist: 3, ty: -0.7 };
    const cam = this.camera;
    const vf = THREE_DEG(cam.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * cam.aspect);
    // what the lamp covers on screen at its current turn (yaw) and view angle (tilt)
    const yaw = this.rot ? this.rot.yaw : 0;
    const elev = THREE_DEG(66 + (this.rot ? this.rot.tilt : 0));
    const X = Math.max(f.x, 0.3), Z = Math.max(f.z, 0.05);
    const H = f.top > 0 ? 0.01 : Math.max(0.02, f.top - f.bottom);   // recessed: only the face shows
    const cy = Math.abs(Math.cos(yaw)), sy = Math.abs(Math.sin(yaw));
    const across = X * cy + Z * sy;                                   // left to right on screen
    const deep = X * sy + Z * cy;                                     // away from the viewer
    const upDown = deep * Math.sin(elev) + H * Math.cos(elev);         // top to bottom on screen
    // share of the window the lamp may use: the clear part of the fade mask ends at about 58 %
    const kx = this.w < 720 ? 0.66 : 0.5, ky = this.w < 720 ? 0.52 : 0.43;
    const dx = across / (2 * kx * Math.tan(hf));
    const dy = upDown / (2 * ky * Math.tan(vf));
    // the near end of a lamp turned toward the viewer looks bigger: step back by part of its depth
    const dist = Math.min(9, Math.max(0.9, dx, dy) + 0.35 * deep * Math.cos(elev));
    const ty = f.top < 0 ? (f.top + f.bottom) / 2 : -0.02;
    return { dist, ty };
  }

  setLamp(i, dir, instant) {
    const l = this.lamps[i];
    this.index = i;
    if (this.modelLook && this.modelLook[i] != null) this.lookIdx = this.modelLook[i];
    const dd = dir === 0 ? 0 : (dir || 1);
    this.pending = { lamp: l, dir: dd };
    if (instant || !this.group) {
      this.swapNow();
      this.cur.fade = 1;
      this.cur.dist = this.fitTarget.dist;
      this.cur.ty = this.fitTarget.ty;
      this.swap = null;
    } else if (this.swap && this.swap.phase === 'out') {
      // already fading out: keep going, the newest pick is swapped in
      this.swap.dir = dd;
    } else {
      // out phase then in phase, starting from the current brightness so nothing flashes
      const outDur = (this.reduced ? 0.16 : 0.3) * (this.swapSpeed || 1);
      const t0 = outDur * Math.sqrt(Math.max(0, 1 - this.cur.fade));
      this.swap = { phase: 'out', t: t0, dir: dd, glide: this.glideMode || null };
    }
    this.updateInfo();
    this.kick();
  }

  swapNow() {
    const l = this.pending.lamp;
    if (this.group) {
      this.pivot.remove(this.group);
      this.disposeGroup(this.group);
    }
    this.group = this.buildLamp(l);
    this.group.traverse((o) => { if (o.material) o.material.fog = false; });   // the lamp stays crisp in the haze
    this.pivot.add(this.group);
    const f = this.lampFoot;
    // lamp light geometry
    const upW = Math.max(0.05, f.x * 0.92), upH = Math.max(0.03, f.z * 0.9);
    if (f.top < -0.02) {
      // pendant: the top face washes the ceiling above it
      this.upWash.width = upW;
      this.upWash.height = upH;
      this.upWash.position.set(0, f.top + 0.004, 0);
    } else {
      // on or in the ceiling: a soft halo round the body, just under the ceiling
      this.upWash.width = Math.max(0.05, f.x) + 0.32;
      this.upWash.height = Math.max(0.03, f.z) + 0.32;
      this.upWash.position.set(0, -0.012, 0);
    }
    this.bounce.width = f.x + 1.8;
    this.bounce.height = f.z + 1.6;
    // asymmetric optics (wall washers, grazers, ASY lenses) throw their light to one side, not straight down:
    // the light the room sends back comes from that side, narrower
    const asym = !!(l.down && l.down.asym) || /wall washer/i.test(l.cover || '');
    this.bounce.position.set(0, -2.9, asym ? 1.1 + f.z / 2 : 0);
    if (asym) this.bounce.height = f.z + 0.7;
    // leader anchors: a sample of points on each light; each frame the one facing its panel is used
    const sample = (mat) => {
      if (!mat) return [];
      const all = [];
      const v = new this.THREE.Vector3();
      this.group.traverse((o) => {
        if (!o.isMesh || o.material !== mat) return;
        o.updateMatrix();
        if (o.isInstancedMesh) {
          const m4 = new this.THREE.Matrix4();
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, m4);
            v.setFromMatrixPosition(m4).applyMatrix4(o.matrix);
            all.push(v.clone());
          }
          return;
        }
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrix);
          if (v.y > -0.004) v.y = -0.006;               // in the ceiling: point at the face that shows
          all.push(v.clone());
        }
      });
      const step = Math.max(1, Math.floor(all.length / 72));
      return all.filter((_, i) => i % step === 0);
    };
    this.anchorPts = { down: sample(this.group.userData.emitDown), up: sample(this.group.userData.emitUp) };
    this.fitTarget = this.computeFit();
    this.pending = null;
  }

  /* ----- loop ----- */

  kick(forceRender) {
    if (forceRender) this.dirty = true;
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = 0; }
    if (this.raf || !this.visible || !this.pageVisible) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  frame(now) {
    this.raf = 0;
    if (!this.visible || !this.pageVisible || this.lost) return;
    // the overview covers the window: nothing to draw behind it, the computer is free for the pictures
    if (this.ovOpen && !(performance.now() < (this.ovAnimUntil || 0))) { this.lastT = 0; return; }
    const gap = this.lastT ? now - this.lastT : 0;
    const dt = this.lastT ? Math.min(0.05, gap / 1000) : 1 / 60;
    // a slow computer: frames keep coming later than ~30 per second for over a second -> draw fewer pixels
    // (not in the first 2 s on screen, while the page is still busy loading pictures)
    if (this.chained && gap > 0 && this.quality < QUALITY_STEPS.length - 1) {
      // two very slow frames in a row: drop two steps at once; otherwise a second of slow frames: one step
      this.bigGaps = gap > 250 ? (this.bigGaps || 0) + 1 : 0;
      if (this.bigGaps >= 2) this.applyQuality(this.quality + 2);
      else if (gap < 250) {
        this.slowMs = gap > 34 ? this.slowMs + gap : Math.max(0, this.slowMs - gap * 2);
        if (this.slowMs > 1000) this.applyQuality(this.quality + 1);
      }
    }
    // and back up: once the computer has room again (another program closed, a busy moment over), a few seconds of
    // smooth frames bring one step of sharpness back, up to the full picture with its glow (chef)
    // (checked every few seconds by timing one real frame, so it works on any screen rate, moving or still)
    if (this.quality > (this.floorQ || 0) && now - (this.lastProbe || now) > (this.upWait || 4000)) { this.lastProbe = now; this.probeUp(); }
    if (!this.lastProbe) this.lastProbe = now;
    this.lastT = now;
    this.time += dt;
    this.slowAnim = false;
    const animating = this.update(dt);
    const drifting = !this.reduced || this.slowAnim;
    const due = animating || this.dirty || now - this.lastRender > 32;
    if (due) {
      this.composer.render(dt);
      this.lastRender = now;
      this.dirty = false;
      if (this.retired.length) { for (const m of this.retired) m.dispose(); this.retired.length = 0; }
    }
    this.chained = animating;
    if (animating) {
      this.raf = requestAnimationFrame((t) => this.frame(t));
    } else if (drifting) {
      // only slow movement left: about 30 frames a second is enough and leaves the computer free
      this.idleTimer = setTimeout(() => { this.idleTimer = 0; this.kick(); }, 30);
    } else {
      this.lastT = 0;
    }
  }

  update(dt) {
    const THREE = this.THREE;
    const s = this.state;
    const l = this.lamps[this.index];
    const c = this.cur;
    let busy = false;
    const ease = (key, target, rate) => {
      const d = target - c[key];
      if (Math.abs(d) < 0.0005) { c[key] = target; return; }
      c[key] += d * (1 - Math.exp(-dt * rate));
      busy = true;
    };

    // swap transition
    if (this.swap) {
      busy = true;
      const sw = this.swap;
      const sp = this.swapSpeed || 1;
      // gliding: same time out and in, straight-line motion, so the lamps pass without stopping
      const G = 0.1, far = sw.glide ? 1.7 : 0.9;           // opening run: 0.1 s out + 0.1 s in per lamp, the whole run under 2 s
      const outDur = sw.glide ? G : (this.reduced ? 0.16 : 0.3) * sp;
      const inDur = sw.glide === 'glide' ? G : sw.glide === 'land' ? 0.45 : (this.reduced ? 0.22 : 0.5) * sp;
      sw.t += dt;
      if (sw.phase === 'out') {
        const k = Math.min(1, sw.t / outDur);
        const e = sw.glide ? k : k * k;
        c.fade = sw.glide ? 1 - k * k * k : 1 - e;
        this.pivot.position.x = this.reduced ? 0 : -sw.dir * far * e * (this.fitTarget.dist / 3);
        if (k >= 1) {
          this.swapNow();
          sw.phase = 'in'; sw.t = 0;
          if (this.reduced) { c.dist = this.fitTarget.dist; c.ty = this.fitTarget.ty; }
        }
      } else {
        const k = Math.min(1, sw.t / inDur);
        // landing: starts at the gliding speed and slows to a stop
        const e = sw.glide === 'glide' ? k : sw.glide === 'land' ? 1 - Math.pow(1 - k, 2) : 1 - Math.pow(1 - k, 3);
        c.fade = sw.glide === 'glide' ? 1 - Math.pow(1 - k, 3) : sw.glide === 'land' ? Math.min(1, k * 2.2) : e;
        this.pivot.position.x = this.reduced ? 0 : sw.dir * far * (1 - e) * (this.fitTarget.dist / 3);
        // a little pendulum swing as the lamp arrives
        if (!this.reduced && sw.glide !== 'glide' && l.mounting === 'pendant') {
          this.pivot.rotation.z = -sw.dir * 0.05 * Math.sin(k * Math.PI * 2.2) * (1 - k);
        }
        if (k >= 1) {
          this.swap = null; this.pivot.position.x = 0; this.pivot.rotation.z = 0;
          // the opening glide: the next lamp follows at once; ORA comes last and lands
          if (sw.glide === 'glide' && this.tourQueue) {
            if (this.tourQueue.length) this.setLamp(this.tourQueue.shift(), -1);
            else { const h = this.tourHome; this.tourQueue = null; this.tourHome = null; this.glideMode = 'land'; this.root.classList.remove('lv-blur'); this.setLamp(h, -1); }
          } else if (sw.glide === 'land') {
            this.glideMode = null;
            const f = this.afterLand; this.afterLand = null; if (f) f();
          }
        }
      }
    }

    // camera fit, following the turn so the lamp never leaves the clear middle
    if (this.lampFoot && !(this.swap && this.swap.phase === 'out')) this.fitTarget = this.computeFit();
    const fit = this.fitTarget || { dist: 3, ty: -0.7 };
    // after a pick in the overview the camera flies in from far back, a little slower than a normal fit
    // the overview open: the camera pulls far back (zoom out); closed again without a pick, it comes back in
    if (this.ovOpen) ease('dist', Math.min(14, fit.dist * 3.2 + 1.5), 3.2);
    else ease('dist', fit.dist, this.zoomRate || 5);
    if (this.zoomRate && Math.abs(c.dist - fit.dist) < 0.02) this.zoomRate = 0;
    ease('ty', fit.ty, 5);
    ease('light', s.on ? 1 : 0, 7);
    ease('downOn', this.lightOn.down ? 1 : 0, 7);
    ease('upOn', this.lightOn.up ? 1 : 0, 7);
    ease('night', s.night ? 1 : 0, 3.2);
    const dayV = (1 - c.night).toFixed(3);
    if (dayV !== this.dayVar) {
      this.dayVar = dayV;
      const host = this.root.closest('section') || this.root;
      for (const n of new Set([this.root, host])) n.style.setProperty('--lv-day', dayV);
      host.classList.toggle('lv-is-day', c.night < 0.5);
    }

    // colours
    if (s.party) {
      this.slowAnim = true;
      const speed = this.reduced ? 1 / 40 : 1 / 7;
      this.partyT += dt * speed;
      const h = this.partyT % 1;
      this.downTarget.setHSL(h, 1, 0.5, THREE.SRGBColorSpace);
      this.upTarget.setHSL((h + 0.14) % 1, 1, 0.5, THREE.SRGBColorSpace);
      this.downCol.copy(this.downTarget);
      this.upCol.copy(this.upTarget);
    } else {
      const pairs = [];
      if (s.down.kind === 'rainbow') {
        // the down light runs slowly through the colour wheel too
        this.slowAnim = true;
        this.rainDT = (this.rainDT || 0) + dt * (this.reduced ? 1 / 40 : 1 / 9);
        this.downTarget.setHSL(this.rainDT % 1, 1, 0.5, THREE.SRGBColorSpace);
        this.downCol.lerp(this.downTarget, 1 - Math.exp(-dt * 6));
      } else {
        this.downTarget.set(s.down.hex);
        pairs.push([this.downCol, this.downTarget]);
      }
      if (s.up.kind === 'rainbow') {
        // up light runs slowly through the colour wheel
        this.slowAnim = true;
        this.rainT = (this.rainT || 0) + dt * (this.reduced ? 1 / 40 : 1 / 9);
        this.upTarget.setHSL(this.rainT % 1, 1, 0.5, THREE.SRGBColorSpace);
        this.upCol.lerp(this.upTarget, 1 - Math.exp(-dt * 6));
      } else {
        this.upTarget.set(s.up.hex);
        pairs.push([this.upCol, this.upTarget]);
      }
      for (const [col, tgt] of pairs) {
        const d = Math.abs(col.r - tgt.r) + Math.abs(col.g - tgt.g) + Math.abs(col.b - tgt.b);
        if (d > 0.002) { col.lerp(tgt, 1 - Math.exp(-dt * 9)); busy = true; } else col.copy(tgt);
      }
    }

    // turning: free spin after a flick, slowing down
    const r = this.rot;
    if (!r.drag && Math.abs(r.vYaw) > 0.01) {
      r.yaw += r.vYaw * dt;
      r.vYaw *= Math.exp(-dt * (this.reduced ? 9 : 2.6));
      busy = true;
    } else if (!r.drag) r.vYaw = 0;
    if (r.drag) busy = true;
    this.pivot.rotation.y = r.yaw;

    // camera with drift and parallax
    const p = this.pointer;
    p.sx += (p.x - p.sx) * (1 - Math.exp(-dt * 3));
    p.sy += (p.y - p.sy) * (1 - Math.exp(-dt * 3));
    if (Math.abs(p.x - p.sx) + Math.abs(p.y - p.sy) > 0.002) busy = true;
    const t = this.time;
    const drift = this.reduced ? 0 : 1;
    const elev = THREE_DEG(66 + r.tilt + drift * (1.2 * Math.sin(t * 0.21)) + p.sy * 1.5);
    const az = THREE_DEG(drift * (1.6 * Math.sin(t * 0.13 + 1.3)) - p.sx * 2);
    const D = c.dist;
    const target = new THREE.Vector3(0, c.ty, 0);
    this.camera.position.set(
      target.x + D * Math.sin(az) * Math.cos(elev),
      target.y - D * Math.sin(elev),
      target.z + D * Math.cos(az) * Math.cos(elev),
    );
    this.camera.lookAt(target);
    if (this.w >= 720) {
      // lift the lamp a little above the control bar
      this.camera.setViewOffset(this.w, this.h, 0, -this.h * 0.05, this.w, this.h);   // lamp a little low: room above for the up light panel
    } else if (this.camera.view) {
      this.camera.clearViewOffset();
    }

    // lighting
    const night = c.night, day = 1 - night;
    const on = c.light * c.fade;
    this.scene.background.copy(this.bgNight).lerp(this.bgDay, day);
    this.scene.fog.color.copy(this.scene.background);
    // by day the haze closes in sooner, so the window's edges are pure haze: the same grey as the page behind
    // by day the ceiling dissolves into the haze a short way out, so the window's edge is one even grey,
    // the same as the page behind it (the lamp itself takes no haze and stays crisp)
    this.scene.fog.near = c.dist + 1.2 - 0.95 * day;    // approved daylight look: keep these values
    this.scene.fog.far = c.dist + 9 - 7.4 * day;
    // at night the body only shows by the light the room bounces back: a faint glow in its own colour
    if (this.group && this.group.userData.bodyMat) {
      const bm = this.group.userData.bodyMat;
      bm.emissive.copy(bm.color).multiplyScalar(night * (0.05 + 0.16 * c.light));
    }
    // a little ambient light at night, so the ceiling and the lamp body still read in the dark;
    // a touch more when the lamp is off, so the room never goes fully black
    this.hemi.intensity = 0.85 * day + 0.14 * night + 0.08 * night * (1 - c.light);
    this.hemi.color.setRGB(1, 1, 1);
    this.windowLight.intensity = 4.2 * day;
    const g = this.group;
    const emitK = (2.4 + 3.4 * night) * on;
    const em = (mat, col, lm, dim, onK = 1) => {
      if (!mat) return;
      mat.emissive.copy(col);
      mat.emissiveIntensity = emitK * (mat.userData.gain || 1) * (0.8 + Math.min(1, (lm || 1500) / 4000) * 0.6) * (0.12 + 0.88 * dim) * onK;
    };
    const dimD = this.dim.down, dimU = this.dim.up;
    em(g && g.userData.emitDown, this.downCol, l.down && l.down.lm, dimD, c.downOn);
    em(g && g.userData.emitUp, this.upCol, l.up && (l.up.lm || l.up.estLm), dimU, c.upOn);

    const f = this.lampFoot || { x: 1, z: 0.05 };
    const downLm = (l.down ? (l.down.lm || (l.down.lmPerM || 800) * 2.5) : 0) * dimD * c.downOn;
    const upLm = (l.up ? (l.up.lm || l.up.estLm || 1000) : 0) * dimU * c.upOn;
    const bArea = this.bounce.width * this.bounce.height;
    this.bounce.color.copy(this.downCol);
    this.bounce.intensity = on * downLm * (0.00012 + 0.00022 * night) / Math.max(1, bArea);
    this.fill.color.copy(this.downCol);
    this.fill.intensity = on * (0.15 + 0.25 * night) * Math.min(1.5, downLm / 2500) + 0.04 * night * (1 - c.light);
    this.upWash.color.copy(this.upCol);
    const uArea = this.upWash.width * this.upWash.height;
    this.upWash.intensity = l.up ? on * upLm * (0.00025 + 0.0008 * night) / Math.max(0.02, uArea) : 0;
    // a wide soft halo round the LEDs, so the strip reads as light, not as pixels
    // a small canvas has few pixels, so the same glow spreads relatively further: phones get a tighter, weaker one
    const small = this.w < 720;
    this.bloom.strength = (0.22 + 0.3 * night + (this.state.party ? 0.1 : 0)) * (small ? 0.55 : 1);
    this.bloom.radius = small ? 0.18 : 0.35;
    // the threshold follows the lamp's brightness: a dimmed lamp keeps the same halo, only fainter
    // (by day the bright ceiling must stay under the threshold, so there it comes down only a little)
    const lit = Math.max(l.down ? (0.12 + 0.88 * dimD) * c.downOn : 0, l.up ? (0.12 + 0.88 * dimU) * c.upOn : 0);
    const follow = Math.max(lit, 0.2);
    const thr = (0.8 + 0.13 * day) * (night * follow + day * Math.max(follow, 0.85));
    // soft knee at night, ending where the old hard edge was: full brightness glows as before, and light just
    // under it still glows a little. By day the edge stays hard, so the bright ceiling never starts to glow
    const knee = 0.25 * night * follow;
    if (this.bloomKnee) this.bloomKnee.value = Math.max(0.01, knee);
    this.bloom.threshold = thr - knee;
    const hpT = this.bloom.highPassUniforms && this.bloom.highPassUniforms.luminosityThreshold;
    if (hpT) hpT.value = this.bloom.threshold;           // the pass may read the uniform, not the property
    this.bloom.strength *= 0.45 + 0.55 * lit;
    this.renderer.toneMappingExposure = 1.0;
    this.placeDims(l);
    this.placeCallouts(l);
    return busy;
  }

  // the lamp's main sizes as dimension lines on its underside: [from, to, outward direction, distance out, label],
  // metres, lamp space; from and to sit on the lamp's edge, the line runs parallel at the distance
  dimSpecs(l) {
    const f = this.lampFoot;
    if (!f || l.shape === 'freeform') return [];
    const cx = f.cx || 0, cz = f.cz || 0, X = f.x, Z = f.z;
    const y = f.top > 0 ? -0.002 : f.bottom;
    const len = Math.max(X, Z);
    const gap = Math.min(0.16, Math.max(0.06, 0.05 + 0.05 * len));
    const along = (lab) => [[cx - X / 2, y, cz + Z / 2], [cx + X / 2, y, cz + Z / 2], [0, 0, 1], gap, lab];
    const across = (lab) => [[cx + X / 2, y, cz - Z / 2], [cx + X / 2, y, cz + Z / 2], [1, 0, 0], gap, lab];
    // round outlines: measured across the middle, the extension lines start on the outline itself
    const diameter = (lab) => [[cx - X / 2, y, cz], [cx + X / 2, y, cz], [0, 0, 1], Z / 2 + gap, lab];
    this.dimMirror = { cx, cz };
    const mm = (v) => `${fmt(v)} mm`;
    if (l.shape === 'ring' && l.ringDiameterMm) return [diameter('Ø ' + mm(l.ringDiameterMm))];
    if (l.hexDiaMm) return [diameter('Ø ' + mm(l.hexDiaMm))];
    if (l.outlineMm) {
      // the catalogue gives the outline as two numbers: match them to the drawn sides
      const [a, b] = l.outlineMm;
      const xa = Math.abs(X * 1000 - a) + Math.abs(Z * 1000 - b) <= Math.abs(X * 1000 - b) + Math.abs(Z * 1000 - a);
      return [along(mm(xa ? a : b)), across(mm(xa ? b : a))];
    }
    if (l.lengthMm) return [along(mm(l.lengthMm))];
    return [];
  }

  placeDims(l) {
    const NS = 'http://www.w3.org/2000/svg';
    // phones draw no panels or leaders over the lamp, so no dimension lines either
    let specs = this.group && this.showDims && this.w >= 720 ? this.dimSpecs(l) : [];
    while (this.dimEls.length < specs.length) {
      const g = document.createElementNS(NS, 'g');
      const path = document.createElementNS(NS, 'path');
      const text = document.createElementNS(NS, 'text');
      g.append(path, text);
      this.dimG.append(g);
      this.dimEls.push({ g, path, text });
    }
    this.dimEls.forEach((d, i) => { d.g.style.display = i < specs.length ? '' : 'none'; });
    if (!specs.length) return;
    this.group.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    const w = this.w, h = this.h, cam = this.camera, v = new this.THREE.Vector3();
    const proj = (q) => { v.set(q[0], q[1], q[2]); this.group.localToWorld(v); v.project(cam); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; };
    const add = (q, o, k) => [q[0] + o[0] * k, q[1] + o[1] * k, q[2] + o[2] * k];
    const f2 = (n) => n.toFixed(1);
    // the panels on screen: a dimension line goes on whichever side of the lamp keeps clear of them
    const boxes = [this.info, this.filtersEl, this.upCallout.box, this.downCallout.box]
      .filter((b) => b && !b.hidden && b.offsetWidth)
      .map((b) => { const r = b.getBoundingClientRect(), o0 = this.calloutsEl.getBoundingClientRect(); return [r.left - o0.left - 10, r.top - o0.top - 10, r.right - o0.left + 10, r.bottom - o0.top + 10]; });
    // how badly a dimension line would sit on a panel: its label must be clear, and most of the line
    const inBox = (x, y) => boxes.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
    const hit = ([la, lb]) => {
      let n = 0;
      for (let t = 0; t <= 1.0001; t += 0.05) if (inBox(la[0] + (lb[0] - la[0]) * t, la[1] + (lb[1] - la[1]) * t)) n++;
      const mx = (la[0] + lb[0]) / 2, my = (la[1] + lb[1]) / 2;
      let label = 0;
      for (const [dx, dy] of [[-34, -14], [34, -14], [-34, 14], [34, 14], [0, 0]]) if (inBox(mx + dx, my + dy)) label++;
      const off = mx < 30 || mx > w - 30 || my < 16 || my > h - 40 ? 1 : 0;
      return n / 21 + label * 0.5 + off;                // 0 = clear
    };
    const m = this.dimMirror || { cx: 0, cz: 0 };
    const mirror = ([a, b, o, dist, label]) => {
      const fl = (q) => [o[0] ? 2 * m.cx - q[0] : q[0], q[1], o[2] ? 2 * m.cz - q[2] : q[2]];
      return [fl(a), fl(b), [-o[0], 0, -o[2]], dist, label];
    };
    this.dimSide = this.dimSide || [];
    specs = specs.map((sp, i) => {
      const alt = mirror(sp);
      const line = (x) => [proj(add(x[0], x[2], x[3])), proj(add(x[1], x[2], x[3]))];
      const hA = hit(line(sp)), hB = hit(line(alt));
      // keep the side it is on unless the other side is clearly better, so it does not flicker with the drift
      const cur = this.dimSide[i] || 0, other = 1 - cur;
      const hCur = cur ? hB : hA, hOther = cur ? hA : hB;
      if (hOther + 0.15 < hCur) this.dimSide[i] = other;
      const pick = this.dimSide[i] ? alt : sp;
      pick.blocked = Math.min(hA, hB) > 0.3;           // no clear side: leave this one out rather than draw over a panel
      return pick;
    });
    specs.forEach(([a, b, o, dist, label], i) => {
      const d = this.dimEls[i];
      // extension lines from just off the lamp's edge to a little past the dimension line; the line; slashes at the ends
      const a0 = proj(add(a, o, 0.015)), a1 = proj(add(a, o, dist + 0.025)), b0 = proj(add(b, o, 0.015)), b1 = proj(add(b, o, dist + 0.025));
      const pa = proj(add(a, o, dist)), pb = proj(add(b, o, dist));
      const dx = pb[0] - pa[0], dy = pb[1] - pa[1], L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      const t = 5;                                      // slash half length, px, at 45° to the line
      const sx = (ux - uy) * t * 0.7071, sy = (uy + ux) * t * 0.7071;
      d.path.setAttribute('d',
        `M${f2(a0[0])} ${f2(a0[1])}L${f2(a1[0])} ${f2(a1[1])}M${f2(b0[0])} ${f2(b0[1])}L${f2(b1[0])} ${f2(b1[1])}` +
        `M${f2(pa[0])} ${f2(pa[1])}L${f2(pb[0])} ${f2(pb[1])}` +
        `M${f2(pa[0] - sx)} ${f2(pa[1] - sy)}L${f2(pa[0] + sx)} ${f2(pa[1] + sy)}M${f2(pb[0] - sx)} ${f2(pb[1] - sy)}L${f2(pb[0] + sx)} ${f2(pb[1] + sy)}`);
      // label at the middle, upright, on the side away from the lamp
      let ang = Math.atan2(uy, ux) * 180 / Math.PI;
      if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
      const mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2;
      const away = proj(add(a, o, dist + 0.1)), ox = away[0] - pa[0], oy = away[1] - pa[1];
      const nx = -uy, ny = ux, side = (nx * ox + ny * oy) >= 0 ? 1 : -1;
      const tx = mx + nx * side * 10, ty = my + ny * side * 10;
      d.text.textContent = label;
      d.text.setAttribute('x', f2(tx)); d.text.setAttribute('y', f2(ty));
      d.text.setAttribute('transform', `rotate(${ang.toFixed(1)} ${f2(tx)} ${f2(ty)})`);
      d.text.setAttribute('dominant-baseline', side * (ux >= 0 ? 1 : -1) > 0 ? 'hanging' : 'auto');
      d.g.style.opacity = String(this.cur.fade);
      d.g.style.display = L < 24 || specs[i].blocked ? 'none' : '';   // too short to read, or no clear side: leave it out
    });
  }

  placeCallouts(l) {
    const wide = this.w >= 720;
    this.root.classList.toggle('lv-callouts-static', !wide);
    if (!wide) {
      for (const co of [this.downCallout, this.upCallout]) { co.box.style.transform = ''; co.x = null; co.ax = null; }
      return;
    }
    if (!this.group || !this.anchorPts) return;
    this.group.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    const w = this.w, h = this.h, cam = this.camera;
    const v = new this.THREE.Vector3();
    const proj = (q) => { v.copy(q); this.group.localToWorld(v); v.project(cam); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; };
    // the lamp's outline on screen: panels stay outside it, so the lamp stays the main thing
    const f = this.lampFoot;
    let bl = Infinity, br = -Infinity, bt = Infinity, bb = -Infinity;
    for (const x of [-f.x / 2, f.x / 2]) for (const z of [-f.z / 2, f.z / 2]) for (const y of [f.bottom - 0.01, Math.min(f.top, -0.004)]) {
      const [px, py] = proj(new this.THREE.Vector3(x, y, z));
      bl = Math.min(bl, px); br = Math.max(br, px); bt = Math.min(bt, py); bb = Math.max(bb, py);
    }
    const infoRight = this.info.offsetLeft + this.info.offsetWidth;
    const infoBottom = this.info.offsetTop + this.info.offsetHeight + 16;
    const filtersLeft = this.filtersEl.offsetLeft;
    const filtersBottom = this.filtersEl.offsetTop + this.filtersEl.offsetHeight + 16;
    const topMin = this.info.offsetTop;
    const barTop = h - 34;                                // the window's soft bottom edge
    const gap = 96;                                       // panels keep well clear of the lamp
    const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), Math.max(lo, hi));
    const showUp = !!(l.up && this.anchorPts.up.length), showDown = !!(l.down && this.anchorPts.down.length);
    const upBox = this.upCallout.box, dnBox = this.downCallout.box;
    upBox.hidden = !showUp; dnBox.hidden = !showDown;
    const uh = showUp ? upBox.offsetHeight : 0, uw = upBox.offsetWidth;
    const dh = showDown ? dnBox.offsetHeight : 0, dw = dnBox.offsetWidth;
    // up panel always above the lamp, its leader pointing down onto the top; down panel always below,
    // its leader pointing up to the light. One above, one below: the leaders never cross
    const mid = (bl + br) / 2;
    const place = {};
    const pickTop = (pts) => pts.reduce((m, q) => (q[1] < m[1] - 0.5 || (Math.abs(q[1] - m[1]) <= 0.5 && Math.abs(q[0] - mid) < Math.abs(m[0] - mid)) ? q : m));
    const pickBottom = (pts) => pts.reduce((m, q) => (q[1] > m[1] + 0.5 || (Math.abs(q[1] - m[1]) <= 0.5 && Math.abs(q[0] - mid) < Math.abs(m[0] - mid)) ? q : m));
    if (showUp) {
      // one fixed place, like the down panel (chef): centred at the top; only its thin line follows the lamp
      const a = pickTop(this.anchorPts.up.map(proj));
      const hr = this.hint.getBoundingClientRect(), cr = this.calloutsEl.getBoundingClientRect();
      const under = hr.height && getComputedStyle(this.hint).opacity !== '0' ? hr.bottom - cr.top + 12 : 16;   // just under the "drag to turn" pill
      // and never over the page's headline above the window (the page pulls the window up under it): data-clear names it
      const clr = this.root.dataset.clear && document.querySelector(this.root.dataset.clear);
      const below = clr ? clr.getBoundingClientRect().bottom - cr.top + 18 : 0;
      place.up = { a, x: w / 2 - uw / 2, y: Math.max(16, under, below) };
    }
    if (showDown) {
      // one fixed place (chef): centred at the bottom, between the big arrows; it no longer follows the lamp,
      // only its thin line does. Grows upwards when the colours open
      const a = pickBottom(this.anchorPts.down.map(proj));
      place.down = { a, x: w / 2 - dw / 2, y: barTop - dh };
    }
    for (const co of [this.upCallout, this.downCallout]) {
      const ld = this.leaders[co.key], P = place[co.key];
      ld.line.style.display = ld.dot.style.display = P ? '' : 'none';
      if (!P) { co.x = null; co.ax = null; continue; }
      const bw = co.box.offsetWidth, bh = co.box.offsetHeight;
      // follow softly, so the panels do not jitter with the camera drift
      // the panel and the leader's end on the light both glide: the end slides along the light instead of
      // hopping from point to point as the lamp turns
      if (co.x == null) { co.x = P.x; co.y = P.y; }
      if (co.ax == null) { co.ax = P.a[0]; co.ay = P.a[1]; }
      co.x = P.x; co.y = P.y;   // both panels stand still (chef); only the leaders follow the lamp
      co.ax += (P.a[0] - co.ax) * 0.14; co.ay += (P.a[1] - co.ay) * 0.14;
      co.box.style.transform = `translate(${co.x.toFixed(1)}px, ${co.y.toFixed(1)}px)`;
      co.box.style.opacity = String(this.cur.fade);
      // leader ends on the panel's nearest edge
      const sx = co.ax, sy = co.ay;
      const ex = clamp(sx, co.x + 12, co.x + bw - 12), ey = clamp(sy, co.y, co.y + bh);
      ld.line.setAttribute('x1', sx.toFixed(1)); ld.line.setAttribute('y1', sy.toFixed(1));
      ld.line.setAttribute('x2', ex.toFixed(1)); ld.line.setAttribute('y2', ey.toFixed(1));
      ld.dot.setAttribute('cx', sx.toFixed(1)); ld.dot.setAttribute('cy', sy.toFixed(1));
      ld.line.style.opacity = ld.dot.style.opacity = String(this.cur.fade);
    }
  }
}

/* ---------- geometry helpers (plain math, metres, x/z plane) ---------- */

function THREE_DEG(d) { return (d * Math.PI) / 180; }

function patternKind(text) {
  const t = (text || '').toLowerCase();
  // period 0: square tiles, one per strip width, so lens dots stay round
  if (/double-row|double lens/.test(t)) return { kind: 'dots2', period: 0 };
  if (/single-row|tir|lens dots/.test(t)) return { kind: 'dots', period: 0 };
  if (/louver|reflector|crystal|cone/.test(t)) return { kind: 'cells', period: 0.03 };
  if (/prismatic|anti-glare/.test(t)) return { kind: 'prism', period: 0.012 };
  if (/wall washer/.test(t)) return { kind: 'washer', period: 1 };
  return { kind: 'soft', period: 1 };
}

// linear bars, rings, and everything bent or built to a custom outline
// shape families: straight profiles, rings, closed frames (square, rectangle, track, hexagon), free form
function shapeKind(l) {
  if (l.shape === 'linear') return 'line';
  if (l.shape === 'ring') return 'ring';
  if (l.shape === 'freeform') return 'free';
  return 'frame';
}

function roundedRectShape(THREE, w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}

function polyLength(pts, closed) {
  let s = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return s;
}

function pointAt(pts, closed, dist) {
  let s = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s + seg >= dist) {
      const k = seg ? (dist - s) / seg : 0;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    s += seg;
  }
  return pts[pts.length - 1];
}

function offsetPolyline(pts, closed, d) {
  const n = pts.length;
  const out = [];
  const segN = (a, b) => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    return [-dz / len, dx / len];
  };
  for (let i = 0; i < n; i++) {
    const hasPrev = closed || i > 0, hasNext = closed || i < n - 1;
    const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
    const n1 = hasPrev ? segN(prev, cur) : null;
    const n2 = hasNext ? segN(cur, next) : null;
    let m, scale = 1;
    if (n1 && n2) {
      m = [n1[0] + n2[0], n1[1] + n2[1]];
      const len = Math.hypot(m[0], m[1]) || 1;
      m = [m[0] / len, m[1] / len];
      scale = 1 / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    } else m = n1 || n2;
    out.push([cur[0] + m[0] * d * scale, cur[1] + m[1] * d * scale]);
  }
  return out;
}

// flat emissive strip along a polyline. side: -1 faces down, 1 faces up
// the down light as a shallow lens: a face a few millimetres below the body plus two short walls,
// so from the side it is still a solid line of light (a flat ribbon goes thinner than a pixel and breaks up)
function addLens(THREE, group, pts, closed, halfW, yBody, depth, period, mat) {
  group.add(new THREE.Mesh(stripGeometry(THREE, pts, closed, halfW, yBody - depth, period, -1), mat));
  group.add(new THREE.Mesh(lensWallGeometry(THREE, pts, closed, halfW, yBody, yBody - depth, period), mat));
}

function lensWallGeometry(THREE, pts, closed, halfW, yTop, yBottom, period) {
  const pos = [], uv = [], nor = [], idx = [];
  const seq = closed ? [...pts.keys(), 0] : [...pts.keys()];
  for (const off of [halfW, -halfW]) {
    const edge = offsetPolyline(pts, closed, off);
    const base = pos.length / 3;
    let s = 0;
    seq.forEach((i, k) => {
      if (k > 0) {
        const a = pts[seq[k - 1]], b = pts[i];
        s += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      const [x, z] = edge[i];
      let nx = x - pts[i][0], nz = z - pts[i][1];
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      pos.push(x, yTop, z, x, yBottom, z);
      const u = period >= 1 ? 0.5 : period <= 0 ? s / (2 * halfW) : s / period;
      uv.push(u, 0.35, u, 0.5);                       // the walls take the bright middle of the pattern
      nor.push(nx, 0, nz, nx, 0, nz);
      if (k > 0) {
        const a = base + (k - 1) * 2, b = base + k * 2;
        // order the triangles so their front faces the way the normal points (double-sided materials
        // decide front and back by triangle order, and light a wrongly ordered wall from inside: black)
        const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        const pa = P(a), pa1 = P(a + 1), pb = P(b);
        const u = [pa1[0] - pa[0], pa1[1] - pa[1], pa1[2] - pa[2]], w = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
        const cx = u[1] * w[2] - u[2] * w[1], cz = u[0] * w[1] - u[1] * w[0];
        if (cx * nx + cz * nz >= 0) idx.push(a, a + 1, b, a + 1, b + 1, b);
        else idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// evenly spaced points along a path, with the direction there (angle in the x/z plane)
function samplePath(pts, closed, step) {
  const segs = [];
  const n = pts.length, last = closed ? n : n - 1;
  let total = 0;
  for (let i = 0; i < last; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > 1e-6) { segs.push({ a, b, len, start: total }); total += len; }
  }
  const count = Math.max(1, Math.floor(total / step));
  const out = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = (i + 0.5) * (total / count);
    while (j < segs.length - 1 && segs[j].start + segs[j].len < d) j++;
    const sg = segs[j], t = Math.min(1, (d - sg.start) / sg.len);
    out.push({ x: sg.a[0] + (sg.b[0] - sg.a[0]) * t, z: sg.a[1] + (sg.b[1] - sg.a[1]) * t, ang: Math.atan2(sg.b[1] - sg.a[1], sg.b[0] - sg.a[0]) });
  }
  return out;
}

function stripGeometry(THREE, pts, closed, halfW, y, period, side) {
  const left = offsetPolyline(pts, closed, halfW);
  const right = offsetPolyline(pts, closed, -halfW);
  const seq = closed ? [...pts.keys(), 0] : [...pts.keys()];
  const pos = [], uv = [], nor = [], idx = [];
  let s = 0;
  seq.forEach((i, k) => {
    if (k > 0) {
      const a = pts[seq[k - 1]], b = pts[i];
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    pos.push(left[i][0], y, left[i][1], right[i][0], y, right[i][1]);
    const u = period >= 1 ? 0.5 : period <= 0 ? s / (2 * halfW) : s / period;
    uv.push(u, 0, u, 1);
    nor.push(0, side, 0, 0, side, 0);
    if (k > 0) {
      const a = (k - 1) * 2, b = k * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function sampleClosed(fn, count) {
  const pts = [];
  for (let i = 0; i < count; i++) pts.push(fn(i / count));
  return pts;
}

// even spacing along a polygon path given as corner list (closed)
function resamplePolygon(corners, step) {
  const out = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * (k / n), a[1] + (b[1] - a[1]) * (k / n)]);
  }
  return out;
}

function roundedRectLoop(a, b, r, segs) {
  // centreline of a rounded rectangle a (x) by b (z)
  const pts = [];
  const cx = a / 2 - r, cz = b / 2 - r;
  const corners = [[cx, cz, 0], [-cx, cz, Math.PI / 2], [-cx, -cz, Math.PI], [cx, -cz, Math.PI * 1.5]];
  for (const [x, z, a0] of corners) {
    for (let k = 0; k <= segs; k++) {
      const t = a0 + (k / segs) * (Math.PI / 2);
      pts.push([x + r * Math.cos(t), z + r * Math.sin(t)]);
    }
  }
  // densify straight edges so the strip texture spacing stays even
  const dense = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(len / 0.02));
    for (let k = 0; k < n; k++) dense.push([p[0] + (q[0] - p[0]) * (k / n), p[1] + (q[1] - p[1]) * (k / n)]);
  }
  return dense;
}

function catmullClosed(ctrl, count) {
  // centripetal-free uniform Catmull-Rom through control points, closed
  const n = ctrl.length, out = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * n;
    const k = Math.floor(t), u = t - k;
    const p0 = ctrl[(k - 1 + n) % n], p1 = ctrl[k % n], p2 = ctrl[(k + 1) % n], p3 = ctrl[(k + 2) % n];
    const u2 = u * u, u3 = u2 * u;
    const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
    out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}

function loopCenterlines(l, W) {
  const mm = 0.001;
  if (l.shape === 'ring') {
    const R = Math.max(0.1, ((l.ringDiameterMm || 600) * mm - W) / 2);
    return [sampleClosed((t) => [R * Math.cos(t * Math.PI * 2), R * Math.sin(t * Math.PI * 2)], 256)];
  }
  if (l.shape === 'hexagon') {
    const a = (l.outlineMm ? l.outlineMm[0] : 1000) * mm - W, b = (l.outlineMm ? l.outlineMm[1] : 450) * mm - W;
    const k = b / 2 / Math.tan(Math.PI / 3);
    const corners = [[a / 2, 0], [a / 2 - k, b / 2], [-a / 2 + k, b / 2], [-a / 2, 0], [-a / 2 + k, -b / 2], [a / 2 - k, -b / 2]];
    return [resamplePolygon(corners, 0.02)];
  }
  if (l.shape === 'other') {
    const a = (l.outlineMm ? l.outlineMm[0] : 1000) * mm - W, b = (l.outlineMm ? l.outlineMm[1] : 450) * mm - W;
    const r = l.outline === 'track' ? b / 2 - 0.0001 : l.outline === 'roundedSquare' ? Math.min(a, b) * 0.2 : Math.min(a, b) * 0.22;
    return [roundedRectLoop(a, b, r, 24)];
  }
  if (l.shape === 'freeform') {
    // CLOUD: two nested free form loops, curves stay above the 450 mm bending diameter
    const cloud = (R, phase, sx, sz) => {
      const ctrl = [];
      const n = 12;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const rr = R * (1 + 0.13 * Math.sin(5 * t + phase) + 0.05 * Math.sin(3 * t + phase * 2));
        ctrl.push([rr * Math.cos(t) * sx, rr * Math.sin(t) * sz]);
      }
      return catmullClosed(ctrl, 360);
    };
    return [cloud(0.82, 0.4, 1.25, 0.82), cloud(0.5, 2.1, 1.2, 0.85)];
  }
  return [sampleClosed((t) => [0.4 * Math.cos(t * Math.PI * 2), 0.4 * Math.sin(t * Math.PI * 2)], 128)];
}

/* ---------- auto mount ---------- */

function mountAll() {
  document.querySelectorAll('.lamp-viewer[data-src]').forEach((n) => { mountLampViewer(n); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll);
else mountAll();
