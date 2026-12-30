// Portfolio interface. All text, artwork, links and tab panels live in index.html.
(() => {
  'use strict';

  const one = (query, root = document) => root.querySelector(query);
  const all = (query, root = document) => Array.from(root.querySelectorAll(query));
  const focus = node => node?.focus({preventScroll: true});
  const clamp = n => Math.min(1, Math.max(0, n));
  const layer = one('.world-layer');
  const shade = one('.world-shade');
  const loading = one('.loading-screen');
  const fallback = one('.fallback-notice');
  const sections = all('main > section');
  const last = sections.length - 1;
  const nav = one('.site-nav nav');
  const menu = one('.nav-menu');
  const map = one('#map-dialog');
  const credits = one('#credits-dialog');
  const lookout = one('.lookout');
  const explore = one('[data-action="explore"]');
  const destinations = all('.lookout nav button');
  const portfolio = all('.portfolio-visible');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let world, ready = false, illustrated = false;
  let active = 0, voyage = 0, arrived = -1, visible = -1;
  let jump = null, focusTarget = null, modal = null, returnTo = null;
  const view = {
    progress: 0, motion: !reduced.matches, focus: false, mobile: false, skill: 0, pan: 0,
    onArrival(index) {
      arrived = index;
      refresh();
    }
  };

  // Reveal each project the first time it scrolls into its own panel.
  const cards = all('.work-card');
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
  }, {root: one('#projects .port-scroll')}) : null;

  function reveal(card) {
    card.dataset.shown = 'true';
    observer?.unobserve(card);
  }
  function watchCards() {
    for (const card of cards) {
      if (!view.motion || !observer) reveal(card);
      else if (card.dataset.shown !== 'true') observer.observe(card);
    }
  }
  for (const card of cards) {
    card.addEventListener('focusin', () => reveal(card));
    one('.work-action', card).addEventListener('click', () => {
      remember('#projects');
    });
  }

  function showPopup(popup, open, closed = false, moveFocus = false) {
    const reopen = one('.port-reopen', popup);
    const card = one('.port-card', popup);
    const scroll = one('.port-scroll', popup);
    popup.dataset.open = String(open);
    popup.dataset.closed = String(closed);
    popup.inert = !open;
    reopen.inert = !closed;
    card.inert = !open || closed;
    if (open && !moveFocus) scroll.scrollTop = 0;
    if (moveFocus) focus(closed ? reopen : scroll);
    if (popup.closest('#projects')) {
      if (open && !closed) watchCards();
      else observer?.disconnect();
    }
  }

  for (const popup of all('.port-popup')) {
    one('.port-dismiss', popup).addEventListener('click', () => showPopup(popup, true, true, true));
    one('.port-reopen', popup).addEventListener('click', () => showPopup(popup, true, false, true));
  }

  function markCurrent() {
    const id = sections[active].id;
    shade.dataset.section = id;
    for (const link of all('.nav-links a, .chart-port')) {
      if ((link.dataset.port || link.hash.slice(1)) === id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    drawCourse();
  }

  // Scroll determines the intended stop. The ship signals when the bow
  // actually enters its berth, so intermediate islands never flash open.
  function refresh() {
    const docked = active === 0 || (illustrated ? Math.abs(voyage * last - active) < 0.18 : arrived === active);
    const next = ready && !view.focus && docked && (jump === null || jump === active) ? active : -1;
    if (next !== visible) {
      visible = next;
      shade.dataset.sailing = String(next === -1);
      sections.forEach((section, index) => {
        const show = next === index;
        section.dataset.arrived = String(show);
        const popup = one('.port-popup', section);
        if (popup) showPopup(popup, show);
      });
    }
    if (visible !== -1 && focusTarget === visible && !modal) {
      focusTarget = null;
      focus(one('h1, h2', sections[visible]));
    }
  }

  const landing = sections.find(s => '#' + s.id === location.hash);
  let keepLanding = !!landing;
  if (landing) history.scrollRestoration = 'manual';
  let starts = [], segment = 0, fraction = 0, height = innerHeight;
  function measure() {
    const max = document.documentElement.scrollHeight - innerHeight;
    const resize = starts.length && height !== innerHeight;
    starts = sections.map(s => Math.min(max, s.offsetTop));
    height = innerHeight;
    if (resize) {
      const from = starts[segment];
      window.scrollTo({top: from + ((starts[segment + 1] ?? from) - from) * fraction, behavior: 'instant'});
    }
  }
  function sync() {
    if (height !== innerHeight) measure();
    const y = Math.max(0, scrollY);
    segment = 0;
    while (segment < last && y >= starts[segment + 1]) segment++;
    const length = (starts[segment + 1] ?? starts[segment]) - starts[segment];
    fraction = length ? clamp((y - starts[segment]) / length) : 0;
    const leg = Math.min(height, length);
    const remaining = length * (1 - fraction);
    const step = segment + (segment === last ? 0 :
      clamp((leg * .96 - remaining) / Math.max(1, leg * .74)));
    voyage = step / last;
    if (!view.focus) view.progress = voyage;
    if (active !== Math.round(step)) {
      active = Math.round(step);
      markCurrent();
    }
    if (jump === active) jump = null;
    refresh();
    world?.invalidate();
  }
  function align() {
    if (keepLanding && location.hash === '#' + landing.id) {
      window.scrollTo({top: landing.offsetTop, behavior: 'instant'});
    }
    sync();
  }
  // File previews can disallow History API writes, even for a fragment.
  // Keep the anchor usable so Back still returns to the correct island.
  function remember(hash) {
    if (location.hash === hash) return;
    try {
      history.replaceState(null, '', hash);
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      location.replace(hash);
    }
  }
  function travel(id) {
    const index = sections.findIndex(s => s.id === id);
    if (index < 0) return;
    closeDialog();
    setMenu(false);
    keepLanding = false;
    const section = sections[index];
    focusTarget = index;
    jump = view.motion && index !== active ? index : null;
    if (visible === index) {
      const popup = one('.port-popup', section);
      if (popup) showPopup(popup, true);
    }
    remember('#' + id);
    section.scrollIntoView({behavior: view.motion ? 'smooth' : 'instant', block: 'start'});
    sync();
  }
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(event, () => {
      keepLanding = false;
      if (jump !== null) {
        jump = null;
        focusTarget = null;
        refresh();
      }
    }, {passive: true, capture: true});
  }
  window.addEventListener('scrollend', () => {
    if (jump !== null && jump !== active) focusTarget = null;
    jump = null;
    refresh();
  });
  window.addEventListener('scroll', () => {
    if (menu.getAttribute('aria-expanded') === 'true') setMenu(false);
    sync();
  }, {passive: true});
  const geometry = new ResizeObserver(() => { measure(); sync(); });
  sections.forEach(s => geometry.observe(s));
  window.addEventListener('pageshow', () => requestAnimationFrame(align));
  document.fonts.ready.then(align);

  // Navigation and keyboard-accessible tab panels.
  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    one('path', menu).setAttribute('d', open ? 'M4 2l13 14M4 16L17 2' : 'M1 2h19M1 9h19M1 16h13');
  }
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('focusout', e => {
    if (!nav.contains(e.relatedTarget)) setMenu(false);
  });
  document.addEventListener('pointerdown', e => {
    if (!nav.contains(e.target) && menu.getAttribute('aria-expanded') === 'true') setMenu(false);
  });
  matchMedia('(min-width: 640px)').addEventListener('change', () => setMenu(false));
  for (const link of all('.nav-links a, .skip-link, .contact-end a')) {
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      travel(link.hash.slice(1));
    });
  }
  for (const list of all('[role="tablist"]')) {
    const buttons = all('[role="tab"]', list);
    const skill = list.classList.contains('skill-tabs');
    function select(i) {
      buttons.forEach((button, index) => {
        const current = index === i;
        button.setAttribute('aria-selected', String(current));
        button.tabIndex = current ? 0 : -1;
        if (skill) button.classList.toggle('selected', current);
        document.getElementById(button.getAttribute('aria-controls')).hidden = !current;
      });
      if (skill) {
        view.skill = i;
        world?.invalidate();
      }
    }
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => select(i));
      button.addEventListener('keydown', e => {
        const next = (i + 1) % buttons.length;
        const previous = (i + buttons.length - 1) % buttons.length;
        const keys = {ArrowRight: next, ArrowLeft: previous, Home: 0, End: buttons.length - 1};
        if (skill) Object.assign(keys, {ArrowDown: next, ArrowUp: previous});
        if (!Object.hasOwn(keys, e.key)) return;
        e.preventDefault();
        select(keys[e.key]);
        focus(buttons[keys[e.key]]);
      });
    });
  }

  function setMotion(enabled) {
    view.motion = enabled;
    document.documentElement.classList.toggle('reduce-motion', !enabled);
    for (const button of all('[data-action="motion"]')) {
      const icon = one('span', button);
      if (icon) icon.textContent = enabled ? 'Ⅱ' : '▷';
      button.lastChild.textContent = enabled ? 'Pause voyage' : 'Resume voyage';
    }
    if (!enabled) {
      cards.forEach(reveal);
      jump = null;
    }
    world?.invalidate();
    refresh();
  }
  reduced.addEventListener('change', e => setMotion(!e.matches));
  all('[data-action="motion"]').forEach(button => {
    button.addEventListener('click', () => setMotion(!view.motion));
  });

  // Map and credits share the same focus management and fade.
  function showDialog(target) {
    returnTo = document.activeElement;
    modal = target;
    target.getAnimations().forEach(a => a.cancel());
    target.hidden = false;
    target.inert = false;
    target.scrollTop = 0;
    document.documentElement.style.overflow = 'hidden';
    if (view.motion) target.animate({opacity: [0, 1]}, {duration: 200, easing: 'ease-out'});
    focus(one('button', target));
  }
  function closeDialog() {
    if (!modal) return;
    const target = modal;
    modal = null;
    document.documentElement.style.overflow = '';
    target.inert = true;
    target.getAnimations().forEach(a => a.cancel());
    if (view.motion) {
      const fade = target.animate({opacity: [1, 0]}, {duration: 200, easing: 'ease-out'});
      fade.onfinish = () => { if (modal !== target) target.hidden = true; };
    } else target.hidden = true;
    focus(returnTo);
    returnTo = null;
  }
  one('.map-toggle').addEventListener('click', () => showDialog(map));
  one('.world-credits').addEventListener('click', () => showDialog(credits));
  for (const dialog of [map, credits]) {
    one('.close', dialog).addEventListener('click', closeDialog);
    dialog.addEventListener('click', e => { if (e.target === dialog) closeDialog(); });
  }
  const tracks = all('.chart-tracks');
  function drawCourse(preview = -1) {
    for (const track of tracks) {
      all('path', track).forEach((path, i) => {
        path.classList.toggle('charted', i < active);
        path.classList.toggle('charted-preview', i >= active && i === preview - 1);
      });
    }
  }
  all('.chart-port').forEach((port, i) => {
    port.addEventListener('click', () => travel(port.dataset.port));
    for (const event of ['pointerenter', 'focus']) port.addEventListener(event, () => drawCourse(i));
    for (const event of ['pointerleave', 'blur']) port.addEventListener(event, () => drawCourse());
  });

  let drag = null;
  function turn(theta) {
    view.pan = Math.max(-1.36, Math.min(1.36, theta));
    world?.invalidate();
  }
  function visit(index) {
    view.progress = (index > last ? last - index : index) / last;
    turn(0);
    one('h2', lookout).textContent = destinations[index].textContent;
    one('.pose-needle').style.transform = 'rotate(' + (index * 51 - 33) + 'deg)';
    destinations.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }
  function toggleLookout(enabled) {
    closeDialog();
    view.focus = enabled;
    lookout.hidden = !enabled;
    for (const container of portfolio) {
      container.inert = enabled;
      container.className = enabled ? 'portfolio-hidden' : 'portfolio-visible';
    }
    if (enabled) {
      document.documentElement.style.overflow = 'hidden';
      visit(active);
      focus(one('.back-to-page'));
    } else {
      document.documentElement.style.overflow = '';
      view.progress = voyage;
      drag = null;
      turn(0);
      focus(one('.map-toggle'));
    }
    refresh();
  }
  explore.addEventListener('click', () => toggleLookout(true));
  one('.back-to-page').addEventListener('click', () => toggleLookout(false));
  destinations.forEach((button, i) => button.addEventListener('click', () => visit(i)));
  one('[data-action="reset"]').addEventListener('click', () => turn(0));
  const dragArea = one('.drag-scene');
  dragArea.addEventListener('pointerdown', e => {
    dragArea.setPointerCapture(e.pointerId);
    drag = {x: e.clientX, theta: view.pan};
  });
  dragArea.addEventListener('pointermove', e => {
    if (drag) turn(drag.theta + (drag.x - e.clientX) / innerWidth * 2.5);
  });
  dragArea.addEventListener('lostpointercapture', () => { drag = null; });

  document.addEventListener('keydown', e => {
    if (e.defaultPrevented) return;
    const overlay = modal || (view.focus ? lookout : null);
    if (e.key === 'Escape') {
      if (modal) closeDialog();
      else if (view.focus) toggleLookout(false);
      else if (menu.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        focus(menu);
      } else if (visible > 0) {
        const popup = one('.port-popup', sections[visible]);
        if (popup.dataset.closed !== 'true') showPopup(popup, true, true, true);
      }
    } else if (view.focus && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      turn(view.pan + (e.key === 'ArrowLeft' ? 0.14 : -0.14));
    } else if (overlay && e.key === 'Tab') {
      const items = all('button:not([disabled]), a[href]', overlay).filter(el => el.getClientRects().length);
      const start = items[0], end = items.at(-1);
      if (!overlay.contains(document.activeElement) || document.activeElement === (e.shiftKey ? start : end)) {
        e.preventDefault();
        focus(e.shiftKey ? end : start);
      }
    }
  });

  // Keep the entire portfolio available if WebGL is unavailable.
  function finish(usedIllustration) {
    ready = true;
    illustrated = usedIllustration;
    layer.classList.toggle('fallback-world', illustrated);
    layer.classList.add('is-ready');
    fallback.hidden = !illustrated;
    loading.hidden = true;
    explore.hidden = illustrated;
    align();
  }
  function showIllustration(error) {
    if (error) console.warn('The 3D voyage is unavailable.', error);
    world?.dispose();
    world = null;
    if (view.focus) toggleLookout(false);
    finish(true);
  }
  function progress(percent) {
    one('.loading-track span').style.width = percent + '%';
    one('p', loading).textContent = percent === 100 ? 'Drawing the sea and islands…' :
      percent > 0 ? percent + '% · Loading the Thousand Sunny' : 'Setting our course…';
  }
  function launch() {
    loading.hidden = false;
    fallback.hidden = true;
    layer.classList.remove('is-ready', 'fallback-world');
    arrived = -1;
    ready = illustrated = false;
    progress(0);
    refresh();
    try {
      world = Voyage3D.startWorld(layer, view, {
        progress,
        ready: () => finish(false),
        error: showIllustration
      });
    } catch (error) {
      showIllustration(error);
    }
  }
  one('.text-button', loading).addEventListener('click', () => showIllustration());
  one('button', fallback).addEventListener('click', launch);
  one('[aria-label="Dismiss notice"]', fallback).addEventListener('click', () => { fallback.hidden = true; });

  measure();
  markCurrent();
  align();
  setMotion(view.motion);
  launch();
})();
