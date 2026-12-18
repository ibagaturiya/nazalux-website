/* NAZALUX AI reference kit (15.12.2026)
   - "Lamps used" under every lit picture that references.json knows (grid cards, the reference overlay, chapters,
     Light it yourself, the corridor): product cards (lamp picture, name, id · size, how many, how), never on the picture
   - in the reference overlay: Copy AI prompt / Planner version / Download (picture + prompt .txt)
   - a tag opens that lamp's shape in the lamp viewer (#katalog)
   Data: references.json (catalogue.json is for AIs, the page does not load it) + assets/lamp-pv/ (built by 02_work/_lab/ai-kit/build_kit.py, our own NZ ids, no supplier codes). */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tr = k => (window.nzI18n && nzI18n.look(k)) || k;
  // "https://x/assets/landing/ch1-lit-p.webp?v=3" -> "landing/ch1-lit"
  // (the grid cards show small copies from assets/thumb/: same picture)
  const key = src => { const m = /assets\/(?:thumb\/)?(.+?)(?:-p)?\.(?:jpe?g|webp|png)(?:\?|$)/.exec(src || ''); return m ? m[1] : ''; };
  let TAGS = new Map(), REF = new Map();

  /* lamp pictures: rendered once from the lamp viewer's own 3D models (lit at night) into assets/lamp-pv/<NZ id>.webp
     (3-7 KB each), loaded lazily like any picture. Nothing is drawn live, so the kit never waits for or slows the 3D viewer
     (chef: the extras must not slow the page). A lamp without a file simply shows no picture. */
  const PV_V = 2;   // 2: transparent background (chef)
  function previewInto(tag, id) {
    const im = tag.querySelector('.nz-pv'); if (!im) return;
    const src = `assets/lamp-pv/${id}.webp?v=${PV_V}`;
    im.onload = () => tag.classList.add('has-pv');
    // one quiet retry (a busy line can drop a request), then the card simply goes without a picture
    im.onerror = () => { im.onerror = () => tag.classList.add('no-pv'); setTimeout(() => { im.src = src + '&r=1'; }, 1500); };
    im.src = src;
  }

  /* "Lamps used" UNDER a picture (chef: not on the image, no chip look; then: "not a list but previews with image and
     description"): one small product card per lamp, the big 3D picture of the lamp, its name with id · size, and how
     many hang in this room and how (from references.json). The grid cards keep a small picture + name. */
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const lampsEl = (list, kind) => {
    const box = document.createElement('div');
    box.className = 'nz-used nz-' + kind;
    box.innerHTML = '<p class="nz-used-h">Lamps used</p><div class="nz-used-list"></div>';
    const ul = box.lastChild, seenIds = new Set();
    for (const t of list) {
      if (seenIds.has(t.id)) continue; seenIds.add(t.id);
      // on the grid cards the card itself is the button: plain text there (no link inside a button)
      const a = document.createElement(kind === 'card' ? 'span' : 'a');
      if (kind !== 'card') a.href = '#katalog';
      a.className = 'nz-lamp';
      a.title = 'NAZALUX ' + t.id + ' · ' + t.label + ' · ' + t.size;
      const size = (/^(?:Ø\s?)?\d+(?:\s?[×x]\s?\d+)?\s?mm/.exec(t.size) || [''])[0];   // numbers only: "Ø 1200 mm", "1114 mm"
      // count and how are English sentences from references.json; the page translates them (i18n keys)
      const count = t.count && t.count !== '1' ? cap(t.count) : '';
      const more = kind === 'card' ? '' : (count ? '<span class="nz-lamp-n"></span>' : '') + (t.how ? '<span class="nz-lamp-d"></span>' : '');
      a.innerHTML = '<img class="nz-pv" alt="" loading="lazy" decoding="async" width="480" height="300"><span class="nz-lamp-t"><b></b><small data-noi18n></small>' + more + '</span>';
      a.dataset.nz = t.id;
      previewInto(a, t.id);
      // the lamp word (Ring, Line …) is translated by the page; id and size stay as they are
      a.querySelector('b').textContent = t.label.replace(/ (pendant|recessed|surface)$/, '');
      a.querySelector('small').textContent = t.id.replace(/-[A-Z0-9]+$/, '') + (size ? ' · ' + size : '');
      if (a.querySelector('.nz-lamp-n')) a.querySelector('.nz-lamp-n').textContent = count;
      if (a.querySelector('.nz-lamp-d')) a.querySelector('.nz-lamp-d').textContent = cap(t.how);
      if (kind !== 'card') a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openInViewer(t); });
      ul.append(a);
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

  // "Lamps used" under the pictures that sit on the page
  function tagPage() {
    const tagsOf = img => img && TAGS.get(key(img.getAttribute('src')));
    // grid cards: under the card's own caption
    $$('.pc-card').forEach(card => {
      const list = tagsOf($('.pc-img img', card));
      if (list && !$('.nz-used', card)) card.append(lampsEl(list, 'card'));
    });
    // chapters (full-screen pictures, nothing under them): a strip right after the chapter, all its lit pictures together
    $$('article.ch').forEach(ch => {
      const list = $$('.ch-fig img.l-mid, .ch-fig img.l-lit', ch).flatMap(i => tagsOf(i) || []);
      if (list.length) ch.after(lampsEl(list, 'strip'));
    });
    // "Light it yourself": a strip after the section
    const pa = tagsOf($('#paint img.pa'));
    if (pa) $('#paint').closest('section').after(lampsEl(pa, 'strip'));
    // the corridor: in the text column beside the picture, while the lit picture shows
    const up = $('.up-fig'), upList = up && tagsOf($('img.up-lit', up)), upCopy = up && up.parentElement.querySelector('.up-copy');
    if (upList && upCopy) {
      const el = lampsEl(upList, 'side'); el.classList.add('nz-follow');
      // on upright screens (phones) the text sits above the picture: there the lamps go under it, into the line that follows the picture
      const phone = matchMedia('(max-aspect-ratio: 1/1)'), after = $('.up-after');
      const place = () => (phone.matches && after ? after : upCopy).append(el);
      phone.addEventListener('change', place); place();
      // the page itself marks the corridor .lit (on .up-pin) when the lit picture shows: follow that class, no style reads
      const pin = up.closest('.up-pin');
      const sync = () => el.classList.toggle('on', !pin || pin.classList.contains('lit'));
      if (pin) new MutationObserver(sync).observe(pin, { attributes: true, attributeFilter: ['class'] });
      sync();
    }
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
    const back = fig.parentElement;
    const put = () => {
      $('.nz-used', back)?.remove();
      const k = key(big.getAttribute('src'));
      cur = REF.get(k) || null;
      bar.hidden = !cur;
      thumb.src = big.getAttribute('src') || '';
      const list = TAGS.get(k);
      if (list) fig.after(lampsEl(list, 'ov'));       // under the big picture, above the moods
      back.classList.toggle('nz-has-lamps', !!list);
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
      const txt = `NAZALUX ${cur.id} · ${cur.name}${cur.town ? ' · ' + cur.town : ''}\n\n=== AI prompt (paste with your room photo as image 1 and this picture as image 2) ===\n\n${cur.prompt.client}\n\n=== Planner version ===\n\n${cur.prompt.planner}\n\nLamp facts: ${new URL('catalogue.json', location.href).href}\n`;   // the live address, wherever the site runs
      const u2 = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
      setTimeout(() => { save(u2, base + '_prompt.txt'); setTimeout(() => URL.revokeObjectURL(u2), 4000); }, 400);
      flash(b, tr('Saved'));
    });
    put();
    return true;
  }

  /* start late (chef: the website must not get slower): nothing is fetched at page start. The two JSON files load the
     first time a part with lit pictures comes near the screen (corridor, Light it yourself, chapters, projects). */
  let started = false;
  function start() {
    if (started) return; started = true;
    fetch('references.json?v=4').then(r => r.json()).then(data => {
      for (const r of data.references) for (const [img, list] of Object.entries(r.tags)) {
        // each lamp of a picture gets how many hang in this room and how, for its product card
        const k = key(img); TAGS.set(k, list.map(t => { const l = r.lamps.find(x => x.id === t.id) || {}; return { ...t, count: l.count, how: l.how }; })); REF.set(k, r);
      }
      tagPage();
      // the overlay is made by the page script; wait for it if needed
      if (!tagOverlay()) { const mo = new MutationObserver(() => { if (tagOverlay()) mo.disconnect(); }); mo.observe(document.body, { childList: true }); }
    }).catch(() => { /* no kit: the page works as before */ });
  }
  const near = $$('.up-pin, #try, article.ch, .pc-card');
  if (!near.length || !window.IntersectionObserver) start();
  else {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '100% 0px' });
    near.forEach(n => io.observe(n));
  }
})();
