/*
  NAZALUX contact map: Switzerland, then a smooth flight in to the address.
  -------------------------------------------------------------------------
  Vector map (MapLibre, self-hosted in assets/vendor) with OpenFreeMap tiles, recoloured to the site's
  warm dark tones, so no CSS filters are needed.

  Why it is quick and smooth:
  - It starts preparing when the section is still 3 screens away.
  - Before the flight it downloads every tile the flight will pass through (the camera follows our own
    path, zoom toward a fixed point, so the tile list is known in advance). Labels are hidden in flight.
  - Flight: 0.3 s after the box is half in view, 3.4 s long.

  After landing, visitors can zoom: + / - buttons and double-click; Ctrl + scroll on a computer,
  two fingers on a phone (plain scrolling still scrolls the page). Desktop mouse can drag.

  Use:  import('./assets/js/contact-map.js').then(m => m.mountContactMap(boxElement, { onFail, onMove, onLand }))
  onMove(pt) / onLand(pt): the address pin's position in the box (px), for the page's gold leader line.
  The box needs a size (it fills it). Credits (OpenFreeMap, OpenStreetMap) must stay visible on the page.
*/
const HERE = [8.72754, 47.19252];                 // lng, lat: Fällmisstrasse 64, 8832 Wilen b. Wollerau
const CH = [[5.96, 45.82], [10.49, 47.81]];      // Switzerland
const Z1 = 15, DUR = 3400, WAIT = 300, MAXZ = 14, TILE = 512;
const VENDOR = new URL('../vendor/maplibre-gl-5.6.0/dist/', import.meta.url).href;
const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const TILEJSON = 'https://tiles.openfreemap.org/planet';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let libP = null;
export const loadLib = () => libP || (libP = new Promise((res, rej) => {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = VENDOR + 'maplibre-gl.css'; document.head.append(css);
  const js = document.createElement('script'); js.src = VENDOR + 'maplibre-gl.js'; js.onload = () => res(window.maplibregl); js.onerror = rej; document.head.append(js);
}));

/* every colour becomes a shade between the site's dark brown and its warm cream */
const ctx = document.createElement('canvas').getContext('2d');
const warm = c => {
  ctx.fillStyle = '#010203'; ctx.fillStyle = c;
  const v = ctx.fillStyle; if (v === '#010203' && c !== '#010203') return c;
  let r, g, b, a = 1;
  if (v[0] === '#') { r = parseInt(v.slice(1, 3), 16); g = parseInt(v.slice(3, 5), 16); b = parseInt(v.slice(5, 7), 16); }
  else { const m = v.match(/[\d.]+/g).map(Number); [r, g, b] = m; a = m[3] ?? 1; }
  const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const t = Math.min(1, Math.pow(Math.max(0, L - 0.035) * 3.0, 0.85));
  const lo = [17, 14, 10], hi = [236, 222, 190];
  const o = lo.map((x, i) => Math.round(x + (hi[i] - x) * t));
  return `rgba(${o[0]},${o[1]},${o[2]},${a})`;
};
const walk = x => Array.isArray(x) ? x.map(walk) : (typeof x === 'string' && /^(#|rgb|hsl)/.test(x) ? warm(x) : x);

export const buildStyle = async () => {
  const [style, tj] = await Promise.all([fetch(STYLE).then(r => r.json()), fetch(TILEJSON).then(r => r.json())]);
  style.sources.openmaptiles = { type: 'vector', tiles: tj.tiles, minzoom: tj.minzoom ?? 0, maxzoom: tj.maxzoom ?? MAXZ };
  delete style.sources.ne2_shaded;
  // lighter map: no relief, airports, piers, one-way arrows, glaciers, state borders; wood without its texture
  const drop = /^(aeroway|road_oneway|road_area_pier|road_pier|landcover_ice_shelf|landcover_glacier|boundary_state)/;
  style.layers = style.layers.filter(l => l.source !== 'ne2_shaded' && !drop.test(l.id));
  for (const l of style.layers) {
    if (!l.paint) continue;
    delete l.paint['fill-pattern'];
    for (const k in l.paint) if (/color/.test(k)) l.paint[k] = walk(l.paint[k]);
    if (l.type === 'symbol') l.paint['text-halo-color'] = 'rgba(20,17,12,.9)';
  }
  return { style, tpl: tj.tiles[0] };
};

/* web mercator, 0..1 */
const merc = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2];
const unmerc = ([x, y]) => [x * 360 - 180, (360 / Math.PI) * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - 90];
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const idle = map => new Promise(r => map.once('idle', r));

/* words for the zoom buttons and the "use two fingers" hint, in the page's language */
const WORDS = {
  en: { in: 'Zoom in', out: 'Zoom out', win: 'Use Ctrl + scroll to zoom the map', mac: 'Use ⌘ + scroll to zoom the map', touch: 'Use two fingers to move the map' },
  de: { in: 'Hineinzoomen', out: 'Herauszoomen', win: 'Mit Strg + Scrollen zoomen', mac: 'Mit ⌘ + Scrollen zoomen', touch: 'Karte mit zwei Fingern bewegen' },
  fr: { in: 'Zoom avant', out: 'Zoom arrière', win: 'Ctrl + molette pour zoomer', mac: '⌘ + molette pour zoomer', touch: 'Utilisez deux doigts pour déplacer la carte' },
  it: { in: 'Ingrandisci', out: 'Riduci', win: 'Usa Ctrl + scorrimento per lo zoom', mac: 'Usa ⌘ + scorrimento per lo zoom', touch: 'Usa due dita per spostare la mappa' }
};
export const words = lang => WORDS[(lang || 'en').slice(0, 2)] || WORDS.en;

let cssDone = false;
const addCss = () => {
  if (cssDone) return; cssDone = true;
  const st = document.createElement('style');
  st.textContent = `
.ct-zoom{display:flex;flex-direction:column;margin:0 0 14px 14px;border-radius:12px;overflow:hidden;border:1px solid rgba(233,226,211,.18);background:rgba(20,17,12,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;animation:ctzoomin .6s .2s forwards}
.ct-zoom button{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;color:#ecdebe;font:300 20px/1 system-ui,sans-serif;transition:background .25s,color .25s}
.ct-zoom button+button{border-top:1px solid rgba(233,226,211,.14)}
.ct-zoom button:hover,.ct-zoom button:focus-visible{background:rgba(236,222,190,.1);color:#fbe8a6}
.ct-zoom button:focus-visible{outline:1px solid #fbe8a6;outline-offset:-3px}
@keyframes ctzoomin{to{opacity:1}}
.maplibregl-cooperative-gesture-screen{background:rgba(15,13,10,.6);color:#ecdebe;font:400 .8rem/1.4 system-ui,sans-serif;letter-spacing:.04em}`;
  document.head.append(st);
};

export const zoomButtons = (map, lang) => ({
  onAdd() {
    addCss();
    const w = words(lang()), el = document.createElement('div');
    el.className = 'maplibregl-ctrl ct-zoom';
    el.innerHTML = `<button type="button" aria-label="${w.in}" title="${w.in}">+</button><button type="button" aria-label="${w.out}" title="${w.out}">−</button>`;
    const [bin, bout] = el.querySelectorAll('button');
    bin.onclick = () => map.zoomIn({ duration: 400 });
    bout.onclick = () => map.zoomOut({ duration: 400 });
    this.el = el; return el;
  },
  onRemove() { this.el.remove(); }
});

export function mountContactMap(box, { onFail, onMove, onLand } = {}) {
  let map = null, ready = null, flown = false, seen = false, path = null, sym = [];

  const cam = t => {
    const z = path.z0 + (Z1 - path.z0) * ease(t), k = Math.pow(2, -(z - path.z0));
    return { zoom: z, center: unmerc([path.c1[0] + (path.c0[0] - path.c1[0]) * k, path.c1[1] + (path.c0[1] - path.c1[1]) * k]) };
  };
  const flightTiles = tpl => {
    const W = box.clientWidth, H = box.clientHeight, out = new Set();
    for (let i = 0; i <= 240; i++) {
      const { zoom, center } = cam(i / 240), m = merc(center), tz = Math.min(MAXZ, Math.floor(zoom)), n = 2 ** tz;
      const hx = W / 2 / (TILE * 2 ** zoom), hy = H / 2 / (TILE * 2 ** zoom);
      for (let x = Math.floor((m[0] - hx) * n); x <= Math.floor((m[0] + hx) * n); x++)
        for (let y = Math.floor((m[1] - hy) * n); y <= Math.floor((m[1] + hy) * n); y++)
          out.add(tpl.replace('{z}', tz).replace('{x}', (x + n) % n).replace('{y}', y));
    }
    return [...out];
  };
  const labels = on => { for (const id of sym) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); };

  const prepare = async () => {
    const [maplibregl, { style, tpl }] = await Promise.all([loadLib(), buildStyle()]);
    box.style.opacity = 0;
    box.style.position = 'absolute';   // MapLibre's stylesheet sets position:relative, which would collapse the box
    map = new maplibregl.Map({
      container: box, style, bounds: CH, fitBoundsOptions: { padding: 24 },
      dragPan: false, scrollZoom: false, boxZoom: false, dragRotate: false, keyboard: false, doubleClickZoom: false,
      touchZoomRotate: false, touchPitch: false, attributionControl: false, fadeDuration: 0, maxTileCacheSize: 600,
      pixelRatio: Math.min(devicePixelRatio || 1, 1.5), antialias: false, minZoom: 5, maxZoom: 18,
      locale: (w => ({ 'CooperativeGesturesHandler.WindowsHelpText': w.win, 'CooperativeGesturesHandler.MacHelpText': w.mac, 'CooperativeGesturesHandler.MobileHelpText': w.touch }))(words(document.documentElement.lang))
    });
    const el = document.createElement('div'); el.className = 'ct-pin';
    new maplibregl.Marker({ element: el }).setLngLat(HERE).addTo(map);
    await new Promise(r => map.once('load', r));
    if (onMove) map.on('move', () => onMove(map.project(HERE)));
    sym = map.getStyle().layers.filter(l => l.type === 'symbol').map(l => l.id);
    const s = map.cameraForBounds(CH, { padding: 24 });
    path = { z0: s.zoom, c0: merc(s.center.toArray()), c1: merc(HERE), start: s };
    // the flight's tiles download in the background while the Switzerland view fades in
    const tiles = reduced.matches ? null
      : Promise.all(flightTiles(tpl).map(u => fetch(u, { mode: 'cors' }).then(r => r.arrayBuffer()).catch(() => null)));
    if (!map.loaded()) await idle(map);
    box.style.transition = 'opacity .6s'; box.style.opacity = 1;
    await tiles;
  };

  const fly = () => {
    if (flown) return; flown = true;
    if (reduced.matches) { map.jumpTo({ center: HERE, zoom: Z1 }); return done(); }
    setTimeout(() => {
      labels(false);
      const t0 = performance.now();
      const step = now => {
        const t = Math.min(1, (now - t0) / DUR);
        map.jumpTo(cam(t));
        if (t < 1) requestAnimationFrame(step); else { labels(true); done(); }
      };
      requestAnimationFrame(step);
    }, WAIT);
  };
  // after landing: zoom buttons, double-click, Ctrl + scroll / two fingers; the mouse can drag
  const done = () => {
    map.cooperativeGestures.enable();
    map.scrollZoom.enable(); map.doubleClickZoom.enable();
    map.touchZoomRotate.enable(); map.touchZoomRotate.disableRotation();
    map.dragPan.enable();
    map.addControl(zoomButtons(map, () => document.documentElement.lang), 'bottom-left');
    if (onLand) onLand(map.project(HERE));
  };

  new IntersectionObserver(es => {
    if (!es[0].isIntersecting || ready) return;
    ready = prepare();
    ready.then(() => { if (seen) fly(); }, e => { if (onFail) onFail(e); });
  }, { rootMargin: '300% 0px' }).observe(box);
  new IntersectionObserver(es => {
    seen = es[0].intersectionRatio >= .5;
    if (seen && ready) ready.then(() => { if (seen) fly(); }, () => {});
  }, { threshold: [0, .5, .8] }).observe(box);
}
