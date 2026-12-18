/*
  NAZALUX references map: one gold dot per project town; a click filters the References grid to that town.
  --------------------------------------------------------------------------------------------------------
  Loads only when a visitor presses "Map" in the References toolbar (index.html, script "projects canvas").
  Reuses the contact map's self-hosted MapLibre, its warm dark OpenFreeMap style, its zoom buttons and its
  translated gesture hints (assets/js/contact-map.js), so MapLibre is downloaded at most once for the page.
  Base-map labels are dropped (calm, and no font downloads): the dots carry the only names.
  Page scrolling stays free: Ctrl / Cmd + scroll or two fingers move the map. Credits stay visible (.pc-attr).

  Use:  import('./assets/js/projects-map.js').then(m => m.mountProjectsMap(box, { towns, paint, pick }))
        towns: town names from the cards' data-town; paint(el, town): the page sets count / state on a dot;
        pick(town): the page filters the grid. Returns { update, show }.
*/
import { loadLib, buildStyle, zoomButtons, words } from './contact-map.js?v=2';

// PLACEHOLDER towns (chef, Dec 2026): the reference cards carry example towns until the real list is in.
// lng, lat of the town centre. A town missing here simply gets no dot.
const TOWNS = {
  'Zurich': [8.5417, 47.3769], 'Winterthur': [8.7237, 47.4988], 'Wetzikon': [8.7978, 47.3264],
  'Rapperswil': [8.8184, 47.2267], 'Zug': [8.5155, 47.1662], 'Lucerne': [8.3093, 47.0502],
  'Bern': [7.4474, 46.9480], 'Basel': [7.5886, 47.5596], 'St. Gallen': [9.3767, 47.4245], 'Chur': [9.5320, 46.8508]
};
const SPAN = [[4.6, 45.4], [11.4, 48.3]];   // Switzerland with a margin: the map never wanders off

export async function mountProjectsMap(box, { towns, paint, pick }) {
  const here = towns.filter(t => TOWNS[t]);
  if (!here.length) throw new Error('no towns');
  const [maplibregl, { style }] = await Promise.all([loadLib(), buildStyle()]);
  style.layers = style.layers.filter(l => l.type !== 'symbol');
  const bounds = here.reduce((b, t) => b.extend(TOWNS[t]), new maplibregl.LngLatBounds(TOWNS[here[0]], TOWNS[here[0]]));
  const w = words(document.documentElement.lang);
  box.style.position = 'absolute';   // MapLibre's stylesheet sets position:relative, which would collapse the box
  let map;
  try {
  map = new maplibregl.Map({
    container: box, style, bounds, fitBoundsOptions: { padding: { top: 56, bottom: 56, left: 36, right: 120 }, maxZoom: 9 },
    maxBounds: SPAN, minZoom: 6, maxZoom: 13, cooperativeGestures: true,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, keyboard: false, boxZoom: false,
    attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(devicePixelRatio || 1, 1.5), antialias: false,
    locale: { 'CooperativeGesturesHandler.WindowsHelpText': w.win, 'CooperativeGesturesHandler.MacHelpText': w.mac, 'CooperativeGesturesHandler.MobileHelpText': w.touch }
  });
  map.touchZoomRotate.disableRotation();
  const dots = here.map(t => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'pc-dot'; el.setAttribute('aria-label', t);
    el.innerHTML = '<b data-noi18n></b><span aria-hidden="true"></span>'; el.lastChild.textContent = t;
    el.addEventListener('click', e => { e.stopPropagation(); pick(t); });
    // the dot's centre sits on the town (the dot is 22 px wide, the name runs to its right)
    new maplibregl.Marker({ element: el, anchor: 'left', offset: [-11, 0] }).setLngLat(TOWNS[t]).addTo(map);
    return [t, el];
  });
  await new Promise((res, rej) => {
    map.once('load', res);
    map.on('error', e => { if (!map.loaded() && !(e && (e.tile || e.sourceId))) rej(e && e.error); });   // one bad tile does not kill the map
    setTimeout(() => { if (!map.loaded()) rej(new Error('map timeout')); }, 15000);
  });
  map.addControl(zoomButtons(map, () => document.documentElement.lang), 'bottom-left');
  const update = () => dots.forEach(([t, el]) => paint(el, t));
  update();
  return { update, show: () => { map.resize(); update(); } };
  } catch (e) { try { map && map.remove(); } catch (_) {} box.removeAttribute('style'); box.className = 'pc-map-box'; throw e; }
}
