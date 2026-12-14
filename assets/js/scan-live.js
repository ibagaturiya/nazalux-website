// NAZALUX · the live scan in "How we work": first points, then the full scan (Gaussian splat), drawn live.
// Scroll turns it and takes it from points to the scan; drag turns it by hand.
// Started from index.html only where the device can take it. If anything fails, stalls or runs too
// slowly, opts.fail() is called and the page shows the scroll pictures instead.
import * as THREE from '../vendor/three-0.180.0/build/three.module.js';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';

export async function start(opts) {
  const { pin, sticky, canvas, steps, phone, strict, ready, fail, alive, base } = opts;
  let dead = false, ren = null, splat = null, sp = null, g = null, mat = null, io = null, raf = 0;
  const offs = [];
  const on_ = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  // stop everything; tell the page only when it did not stop us itself
  const die = why => {
    if (dead) return; dead = true;
    cancelAnimationFrame(raf); if (io) io.disconnect(); offs.forEach(f => f());
    try { sp && sp.dispose && sp.dispose(); g && g.dispose(); mat && mat.dispose(); ren && ren.dispose(); ren && ren.forceContextLoss(); } catch (e) {}
    if (alive()) fail(why);
  };
  const gone = () => { if (!dead && !alive()) die('cancelled'); return dead; };

  try {
    // ---- the points: uint16 xyz, uint8 rgb, centred on the turning point
    const meta = await (await fetch(base + 'scan-points.json')).json();
    const buf = await (await fetch(base + 'scan-points.bin')).arrayBuffer();
    if (gone()) return;
    const n = meta.n, q = new Uint16Array(buf, 0, n * 3), rgb = new Uint8Array(buf, n * 6, n * 3);
    const pos = new Float32Array(n * 3), rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = meta.min[k] + q[i * 3 + k] * meta.scale[k]; rnd[i] = Math.random(); }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
    g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    const uni = { uSize: { value: 2.2 }, uH: { value: 800 }, uGain: { value: .82 }, uKeep: { value: 1 } };
    mat = new THREE.ShaderMaterial({ uniforms: uni, depthWrite: true, depthTest: true,
      vertexShader: `attribute vec3 color;attribute float rnd;varying vec3 vC;varying float vR;uniform float uSize,uH;
        void main(){vC=color;vR=rnd;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
        gl_PointSize=max(1.,uSize*(uH/1000.)*(60./-mv.z));}`,
      fragmentShader: `varying vec3 vC;varying float vR;uniform float uGain,uKeep;
        void main(){if(vR>uKeep)discard;vec2 d=gl_PointCoord-.5;if(dot(d,d)>.25)discard;gl_FragColor=vec4(vC*uGain,1.);}` });
    const points = new THREE.Points(g, mat);

    // ---- renderer and scene (Spark, as in the Gaussian Exhibition viewer)
    ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    ren.setClearColor(0x0f0d0a, 1);
    on_(canvas, 'webglcontextlost', e => { e.preventDefault(); die('context lost'); });
    const scene = new THREE.Scene();
    scene.add(new SparkRenderer({ renderer: ren }));
    scene.add(points);
    const cam = new THREE.PerspectiveCamera(34, 1, .3, 500); cam.up.set(0, 0, 1);
    let need = true, settle = 0;

    sp = new SplatMesh({ url: base + (phone ? 'scan-splat-mobile.splat' : 'scan-splat.splat') });
    sp.initialized.then(() => { if (gone()) return; splat = sp; splat.opacity = 0; splat.visible = false; scene.add(splat); need = true; kick(); })
      .catch(() => die('splat'));

    // ---- size and framing: wide screens (as in the CSS: wider than tall) put the scan right of the text;
    // tall screens step back so it fits the width, and sit it a little lower, under the heading
    const el = THREE.MathUtils.degToRad(44);
    const NEAR = .6;                                     // camera distance (share of the scan's own distance)
    let dist = meta.dist * NEAR;
    const size = () => {
      const w = sticky.clientWidth, h = sticky.clientHeight, a = w / h;
      const pr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2.6e6 / (w * h)));   // at most about 2.6 million pixels
      ren.setPixelRatio(pr); ren.setSize(w, h, false); cam.aspect = a;
      if (a > 1) cam.setViewOffset(w, h, -w * .17 * Math.min(1, (a - 1) / .3), 0, w, h);
      else cam.setViewOffset(w, h, 0, -h * .1, w, h);
      cam.updateProjectionMatrix();
      uni.uH.value = h * pr;
      dist = meta.dist * NEAR * Math.max(1, 1.35 / a);        // the camera's angle is vertical: on a narrow screen the width decides
      need = true;
    };

    // ---- drag to turn (and tilt a little), with soft run-out; one finger or mouse at a time; vertical moves still scroll
    let yaw = 0, yawV = 0, tilt = 0, tiltV = 0, drag = null;
    on_(canvas, 'pointerdown', e => {
      if (drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; yawV = tiltV = 0;
      canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab'); kick();
    });
    on_(canvas, 'pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
      yawV = -dx * .005; tiltV = dy * .003; yaw += yawV; tilt = Math.max(-.45, Math.min(.5, tilt + tiltV)); need = true; kick();
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (e.timeStamp - drag.t > 80) yawV = tiltV = 0;                  // held still before letting go: no fling
      drag = null; canvas.classList.remove('grab');
    };
    on_(canvas, 'pointerup', end); on_(canvas, 'pointercancel', end);

    // ---- draw only while the scene is on screen, and only while something changes
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    let on = false, shown = false, last = 0, splatSeen = false, bench = strict ? 0 : 60;
    let pv = 0, pt = 0;                                                 // the scroll position as drawn: it follows the real one softly (the page starts above)
    let times = [], strikes = 0;
    const judge = () => {                                               // too slow for this device? -> pictures
      if (strict || times.length < 6) return false;
      const m = times.slice().sort((a, b) => a - b)[times.length >> 1];
      if (times.length < 45 && m < 150) return false;                    // clearly hopeless decides early, borderline waits for more frames
      times = [];
      // one slow stretch (pictures decoding, a busy moment while the page loads) is forgiven: it must be slow twice in a row
      if (m > 42) return ++strikes >= 2;
      strikes = 0; return false;
    };
    const frame = now => {
      raf = 0; if (gone() || !on) return;
      try {
        if (bench > 0) { bench--; need = true; }
        if (!drag && (Math.abs(yawV) > 1e-4 || Math.abs(tiltV) > 1e-4)) { yawV *= .93; tiltV *= .86; yaw += yawV; tilt = Math.max(-.45, Math.min(.5, tilt + tiltV)); need = true; }
        if (need) {
          need = false; settle = 40;
          const r = pin.getBoundingClientRect(), span = r.height - innerHeight;
          const target = Math.min(1, Math.max(0, -r.top / (span || 1)));
          // a fast scroll still passes through the points: the drawn position catches up in about half a second
          const dt = pt ? Math.min(.1, (now - pt) / 1000) : 0; pt = now;
          pv += (target - pv) * (1 - Math.exp(-dt / .22));
          if (Math.abs(target - pv) > .002) need = true; else pv = target;
          const p = pv;
          const x = ss(.35, .7, p);                                      // points -> scan
          uni.uKeep.value = 1 - x; points.visible = x < 1;
          if (splat) { splat.opacity = x; splat.visible = x > 0; }
          steps[0].classList.toggle('on', x < .5); steps[1].classList.toggle('on', x >= .5);
          const a = THREE.MathUtils.degToRad(-85 + 110 * p) + yaw, e2 = el + tilt;
          cam.position.set(dist * Math.cos(e2) * Math.cos(a), dist * Math.cos(e2) * Math.sin(a), dist * Math.sin(e2));
          cam.lookAt(0, 0, -.4);
        }
        // Spark sorts in the background after a change: keep drawing a little while the splat shows, then rest
        const draw = settle > 0 || bench > 0;
        if (draw) {
          if (splat && splat.visible && settle > 0) settle--; else if (!(splat && splat.visible)) settle = 0;
          ren.render(scene, cam);
          if (!shown) { shown = true; ready(); }
          // measure: first the points, and again as soon as the heavy splat is on screen
          if (splat && splat.visible && splat.opacity > .3 && !splatSeen) { splatSeen = true; times = []; last = 0; if (!strict) bench = 60; }
          if (!strict && last && document.visibilityState === 'visible') { const d = now - last; if (d < 300) times.push(d); if (times.length && times.length % 6 === 0 && judge()) { die('slow'); return; } }   // a single long hitch is not speed
          last = now;
        } else { last = 0; pt = 0; }
        if (draw || need) raf = requestAnimationFrame(frame);
      } catch (e) { die(e && e.message || 'render'); }
    };
    const kick = () => { if (!raf && on && !dead) raf = requestAnimationFrame(frame); };
    // coming back, it starts from the side it was left on: from above with the points, from below with the scan
    io = new IntersectionObserver(es => { on = es[0].isIntersecting; pt = 0; if (on) { size(); need = true; kick(); } else pv = pin.getBoundingClientRect().top > 0 ? 0 : 1; });
    io.observe(pin);
    on_(window, 'scroll', () => { need = true; kick(); }, { passive: true });
    on_(window, 'resize', () => { if (on) { size(); kick(); } });
    size();
    // loaded while the page's loading screen is still up: compile the shaders now, so the first look is not a stall
    try { ren.compile(scene, cam); } catch (e) {}
    if (!shown) { shown = true; ready(); }
  } catch (e) { die(e && e.message || 'error'); }
}
