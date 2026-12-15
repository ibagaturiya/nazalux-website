/* NAZALUX AI reference kit (15.12.2026)
   - lamp tags on every lit picture that references.json knows (grid cards, the reference overlay, chapters, the corridor)
   - in the reference overlay: Copy AI prompt / Planner version / Download (picture + prompt .txt)
   - a tag opens that lamp's shape in the lamp viewer (#katalog)
   Data: references.json + catalogue.json (built by 02_work/_lab/ai-kit/build_kit.py, our own NZ ids, no supplier codes). */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = k => (window.nzI18n && nzI18n.look(k)) || k;
  // "https://x/assets/landing/ch1-lit-p.webp?v=3" -> "landing/ch1-lit"
  const key = src => { const m = /assets\/(.+?)(?:-p)?\.(?:jpe?g|webp|png)(?:\?|$)/.exec(src || ''); return m ? m[1] : ''; };
  let TAGS = new Map(), REF = new Map();

  /* tiny 3D previews: the lamp viewer on this page draws each lamp once (its own model, lit at night) into a picture;
     every tag of that lamp shows it small, and bigger on hover. No viewer: the tag simply has no picture. */
  const PV = new Map();      // NZ id -> data URL, or a list of waiting tags
  let CAT = null;            // catalogue.json lamps (same order as assets/lamps.json)
  function previewInto(tag, id) {
    const v = PV.get(id);
    if (typeof v === 'string') return put(tag, v);
    if (v) v.push(tag); else { PV.set(id, [tag]); drawSoon(); }
  }
  function put(tag, url) {
    const u = tag.querySelector('.nz-pv'); if (!u) return;
    tag.style.setProperty('--pv', `url(${url})`); tag.classList.add('has-pv');
  }
  let drawing = false;
  function drawSoon() {
    if (drawing) return; drawing = true;
    const t0 = Date.now();
    const step = () => {
      const v = $('.lamp-viewer')?._lampViewer;
      if (!v || !CAT) { if (Date.now() - t0 < 30000) return setTimeout(step, 400); drawing = false; return; }
      const id = [...PV.keys()].find(k => typeof PV.get(k) !== 'string');
      if (!id) { drawing = false; return; }
      const waiting = PV.get(id);
      let url = '';
      try {
        const n = CAT.findIndex(c => c.id === id);
        const lamp = v.catalogue.find(l => l.id === id) || v.catalogue[n];
        const mi = v.models.findIndex(m => m.variants.includes(lamp));
        const pic = document.createElement('canvas'); pic.width = 480; pic.height = 300;
        if (mi >= 0 && v.drawThumb(mi, { pic })) {
          const c = document.createElement('canvas'); c.width = 240; c.height = 150;   // half size is plenty for a tag
          c.getContext('2d').drawImage(pic, 0, 0, 240, 150);
          url = c.toDataURL('image/webp', .85);
        }
      } catch (e) { /* no picture for this one */ }
      PV.set(id, url);
      if (url) waiting.forEach(tag => put(tag, url));
      (window.requestIdleCallback || setTimeout)(step, { timeout: 600 });
    };
    setTimeout(step, 1200);
  }

  const tagsEl = (list, mini) => {
    const box = document.createElement('div');
    box.className = 'nz-tags' + (mini ? ' nz-mini' : '');
    for (const t of list) {
      // on the grid cards the card itself is the button: plain labels there (no link inside a button)
      const a = document.createElement(mini ? 'span' : 'a');
      if (!mini) a.href = '#katalog';
      a.className = 'nz-tag';
      a.title = 'NAZALUX ' + t.id + ' · ' + t.label + ' · ' + t.size;
      // id and size stay as they are; the lamp word (Ring, Line …) is translated by the page
      const size = (/^(?:Ø\s?)?\d+(?:\s?[×x]\s?\d+)?\s?mm/.exec(t.size) || [''])[0];   // numbers only: "Ø 1200 mm", "1114 mm"
      a.innerHTML = `<u class="nz-pv" aria-hidden="true"></u><b data-noi18n></b><span></span>${mini || !size ? '' : '<i data-noi18n></i>'}`;
      a.dataset.nz = t.id;
      previewInto(a, t.id);
      a.querySelector('b').textContent = t.id.replace(/-[A-Z0-9]+$/, '');
      a.querySelector('span').textContent = t.label.replace(/ (pendant|recessed|surface)$/, '');
      if (!mini && size) a.querySelector('i').textContent = size;
      if (!mini) a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openInViewer(t); });
      box.append(a);
    }
    return box;
  };

  // the lamp viewer, turned to the lamp's shape (and mounting)
  function openInViewer(t) {
    const ov = $('.pc-ov'); if (ov && !ov.hidden) $('.pc-ov-close', ov)?.click();
    const go = () => { const l = $('a[href="#katalog"]:not(.nz-tag)'); if (l) l.click(); else location.hash = 'katalog'; };
    setTimeout(go, ov && !ov.hidden ? 1050 : 0);
    const t0 = Date.now();
    const turn = () => {
      const v = $('.lamp-viewer')?._lampViewer;
      if (!v) { if (Date.now() - t0 < 8000) setTimeout(turn, 250); return; }
      const li = v.lookIndexById(t.shape);
      if (li < 0) return;
      v.goShape(li);
      const st = v.looks[li].state;
      if (t.mount && st.mount !== t.mount) v.chooseLook({ mount: t.mount });
    };
    setTimeout(turn, 400);
  }

  // tags on pictures that sit on the page
  function tagPage() {
    // grid cards: the cover picture of each card
    $$('.pc-card .pc-img').forEach(box => {
      const list = TAGS.get(key($('img', box)?.getAttribute('src')));
      if (list && !$('.nz-tags', box)) box.append(tagsEl(list, true));
    });
    // chapters, the corridor and "Light it yourself": a picture's tags show only while that picture is the one on top
    const seen = op => img => +getComputedStyle(img).opacity > .6;
    const groups = [
      ['.ch-fig', ['img.l-mid', 'img.l-lit'], seen()],
      ['.up-fig', ['img.up-lit'], seen()],
      ['#paint', ['img.pa'], () => !!document.querySelector('#try.lit')],   // painted with WebGL: the section says when it is lit
    ];
    for (const [fs, imgs, isOn] of groups) $$(fs).forEach(fig => {
      const els = [];
      for (const is of imgs) {
        const img = $(is, fig), list = img && TAGS.get(key(img.getAttribute('src')));
        if (!list) continue;
        const el = tagsEl(list); el.classList.add('nz-follow'); el._img = img; el._on = isOn; el._mates = els; els.push(el); fig.append(el);
      }
    });
    const follow = $$('.nz-follow');
    if (!follow.length) return;
    let q = 0;
    // of the pictures stacked in one figure, the last one that is visible wins
    const sync = () => { q = 0; for (const el of follow) { const top = [...el._mates].reverse().find(m => m._on(m._img)); el.classList.toggle('on', top === el); } };
    const ask = () => { if (!q) q = requestAnimationFrame(sync); };
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask);
    document.addEventListener('pointerup', () => setTimeout(ask, 50)); document.addEventListener('pointerdown', () => setTimeout(ask, 50));
    setInterval(ask, 700);   // cheap: a handful of elements; catches hold-to-see and timed switches
    sync();
  }

  // the reference overlay: tags on the big picture + the AI buttons
  function tagOverlay() {
    const ov = $('.pc-ov'); if (!ov) return false;
    const fig = $('.pc-ov-fig', ov), big = $('img', fig), head = $('.pc-ov-top > div', ov);   // eslint-disable-line no-unused-vars
    const bar = document.createElement('div');
    bar.className = 'nz-ai';
    // a small picture of how it works: your room + this light -> any image AI; then two numbered buttons
    bar.innerHTML = `<p class="nz-ai-h">Try this light in your own room</p>
      <div class="nz-ai-pair" aria-hidden="true">
        <span class="nz-ai-fig"><span class="nz-ai-box nz-ai-room"><svg viewBox="0 0 48 36"><path d="M4 30V10l20-6 20 6v20"/><path d="M4 30h40"/><rect x="11" y="15" width="9" height="9" rx="1"/><path d="M29 30V17h8v13"/></svg></span><span class="nz-ai-cap"><small>Image 1</small><b>your room</b></span></span>
        <i>+</i>
        <span class="nz-ai-fig"><span class="nz-ai-box"><img class="nz-ai-thumb" alt=""></span><span class="nz-ai-cap"><small>Image 2</small><b>this light</b></span></span>
        <i>&rarr;</i>
        <span class="nz-ai-fig"><span class="nz-ai-box nz-ai-ai">AI</span><span class="nz-ai-cap"><small data-noi18n>ChatGPT · Gemini</small><b data-noi18n>Magnific …</b></span></span>
      </div>
      <div class="nz-ai-steps"><button type="button" class="nz-ai-dl"><em>1</em><span class="t">Download picture</span></button><button type="button" class="nz-ai-copy" data-v="client"><em>2</em><span class="t">Copy prompt</span></button></div>
      <button type="button" class="nz-ai-copy nz-ai-pro" data-v="planner"><span class="t">For planners: short prompt</span></button>`;
    $('.pc-ov-close', ov).before(bar);
    const thumb = $('.nz-ai-thumb', bar);
    let cur = null;
    const put = () => {
      $('.nz-tags', fig)?.remove();
      const k = key(big.getAttribute('src'));
      cur = REF.get(k) || null;
      bar.hidden = !cur;
      thumb.src = big.getAttribute('src') || '';
      const list = TAGS.get(k);
      if (list) fig.append(tagsEl(list));
    };
    new MutationObserver(put).observe(big, { attributes: true, attributeFilter: ['src'] });
    const flash = (b, text) => { const t = $('.t', b), o = b.dataset.o || (b.dataset.o = t.dataset.en || t.textContent); t.textContent = text; b.classList.add('done'); setTimeout(() => { t.textContent = tr(o); b.classList.remove('done'); }, 1800); };
    $$('.t', bar).forEach(t => { t.dataset.en = t.textContent; });
    $$('.nz-ai-copy', bar).forEach(b => b.addEventListener('click', async () => {
      if (!cur) return;
      const txt = cur.prompt[b.dataset.v];
      try { await navigator.clipboard.writeText(txt); }
      catch (_) { const t = document.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
      flash(b, tr('Copied'));
    }));
    $('.nz-ai-dl', bar).addEventListener('click', async e => {
      if (!cur) return;
      const b = e.currentTarget, base = 'NAZALUX_' + cur.id + '_' + cur.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
      const save = (href, name) => { const a = document.createElement('a'); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); };
      const src = big.currentSrc || big.src, ext = (/\.(\w+)(?:\?|$)/.exec(src) || [, 'jpg'])[1];
      try { const blob = await (await fetch(src)).blob(); const u = URL.createObjectURL(blob); save(u, base + '.' + ext); setTimeout(() => URL.revokeObjectURL(u), 4000); }
      catch (_) { save(src, base + '.' + ext); }
      const txt = `NAZALUX ${cur.id} · ${cur.name}${cur.town ? ' · ' + cur.town : ''}\n\n=== AI prompt (paste with your room photo as image 1 and this picture as image 2) ===\n\n${cur.prompt.client}\n\n=== Planner version ===\n\n${cur.prompt.planner}\n\nLamp facts: https://nazalux.com/catalogue.json\n`;
      const u2 = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
      setTimeout(() => { save(u2, base + '_prompt.txt'); setTimeout(() => URL.revokeObjectURL(u2), 4000); }, 400);
      flash(b, tr('Saved'));
    });
    put();
    return true;
  }

  fetch('catalogue.json?v=1').then(r => r.json()).then(d => { CAT = d.lamps; }).catch(() => {});
  fetch('references.json?v=3').then(r => r.json()).then(data => {
    for (const r of data.references) for (const [img, list] of Object.entries(r.tags)) {
      const k = key(img); TAGS.set(k, list); REF.set(k, r);
    }
    tagPage();
    // the overlay is made by the page script; wait for it if needed
    if (!tagOverlay()) { const mo = new MutationObserver(() => { if (tagOverlay()) mo.disconnect(); }); mo.observe(document.body, { childList: true }); }
  }).catch(() => { /* no kit: the page works as before */ });
})();
