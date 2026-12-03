(() => {
  const wall = document.querySelector('.meet-wall');
  const dialog = document.getElementById('meet-dialog');
  const content = dialog.querySelector('.meet-content');
  const closeButton = dialog.querySelector('.meet-close');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let entry = null;
  let motion = null;
  let closing = false;
  let awaitingBack = false;
  let photoIndex = 0;
  let drag = null;

  // Keep DOM and keyboard order chronological while each card fills the shorter column.
  function sizeRows() {
    const gap = parseFloat(getComputedStyle(wall).columnGap);
    for (const item of wall.children) {
      const height = item.querySelector('.meet-card').getBoundingClientRect().height;
      item.style.gridRowEnd = `span ${Math.ceil((height + gap) / 4)}`;
    }
    wall.classList.add('measured');
  }
  const observer = new ResizeObserver(sizeRows);
  wall.querySelectorAll('.meet-card').forEach(card => observer.observe(card));
  sizeRows();

  function selectPhoto(index, animate = true) {
    const track = content.querySelector('.slide-track');
    if (!track) return;
    const total = track.children.length;
    photoIndex = Math.min(total - 1, Math.max(0, index));
    track.classList.toggle('instant', !animate);
    track.style.transform = `translate3d(${-100 * photoIndex}%, 0, 0)`;
    Array.from(track.children).forEach((slide, i) => slide.setAttribute('aria-hidden', String(i !== photoIndex)));
    if (total <= 1) return;
    content.querySelector('.slide-prev').disabled = photoIndex === 0;
    content.querySelector('.slide-next').disabled = photoIndex === total - 1;
    content.querySelector('.slide-count').textContent = `${photoIndex + 1} / ${total}`;
    content.querySelectorAll('[data-slide]').forEach((button, i) => button.setAttribute('aria-current', String(i === photoIndex)));
  }

  function cardTransform() {
    const card = entry.querySelector('.meet-card').getBoundingClientRect();
    const panel = dialog.getBoundingClientRect();
    return `translate(${card.left - panel.left}px, ${card.top - panel.top}px) scale(${card.width / panel.width}, ${card.height / panel.height})`;
  }

  function openEntry(item) {
    motion?.cancel();
    entry = item;
    closing = false;
    drag = null;
    content.replaceChildren(item.querySelector('template').content.cloneNode(true));
    (content.querySelector('.meet-album') || dialog).append(closeButton);
    for (const image of content.querySelectorAll('img[data-source]')) {
      applyResponsiveImage(image, image.dataset.source, '(max-width: 700px) 94vw, (max-width: 1200px) 60vw, 690px');
    }
    dialog.setAttribute('aria-labelledby', `title-${item.id}`);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    selectPhoto(0, false);
    dialog.classList.add('shown');
    if (!reducedMotion.matches) {
      motion = dialog.animate([{ transform: cardTransform() }, { transform: 'none' }], {
        duration: 400, easing: 'cubic-bezier(.22,.68,.12,1)',
      });
      content.querySelector('.meet-copy').animate([{ opacity: 0 }, { opacity: 0, offset: .22 }, { opacity: 1 }], { duration: 400 });
    }
  }

  async function closeEntry() {
    if (!dialog.open || closing) return;
    closing = true;
    drag = null;
    dialog.classList.remove('shown');
    const from = getComputedStyle(dialog).transform;
    motion?.cancel();
    if (!reducedMotion.matches) {
      motion = dialog.animate([{ transform: from, opacity: 1 }, { transform: cardTransform(), opacity: .08 }], {
        duration: 360, easing: 'cubic-bezier(.4,0,.25,1)', fill: 'forwards',
      });
      try { await motion.finished; } catch { return; } // A new fragment opened during the return animation.
    }
    dialog.close();
    motion?.cancel();
    motion = null;
    entry.querySelector('.meet-card').focus({ preventScroll: true });
    entry = null;
    closing = false;
    content.replaceChildren();
  }

  function syncFragment() {
    awaitingBack = false;
    const item = Array.from(wall.children).find(card => `#${encodeURIComponent(card.id)}` === location.hash);
    if (item) {
      if (item !== entry || closing) openEntry(item);
    } else {
      closeEntry();
    }
  }

  function requestClose() {
    if (closing || awaitingBack || !entry) return;
    if (history.state?.meetEntry === entry.id) {
      awaitingBack = true;
      history.back();
    } else {
      history.replaceState(history.state, '', location.pathname + location.search);
      syncFragment();
    }
  }

  wall.addEventListener('click', event => {
    const card = event.target.closest('.meet-card');
    if (!card || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({ meetEntry: card.parentElement.id }, '', card.hash);
    syncFragment();
  });
  window.addEventListener('hashchange', syncFragment);
  syncFragment();
  closeButton.addEventListener('click', requestClose);
  dialog.addEventListener('cancel', event => { event.preventDefault(); requestClose(); });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) requestClose();
      return;
    }
    const button = event.target.closest('button');
    if (!button || closing) return;
    if (button.matches('.slide-next')) selectPhoto(photoIndex + 1);
    if (button.matches('.slide-prev')) selectPhoto(photoIndex - 1);
    if (button.hasAttribute('data-slide')) selectPhoto(Number(button.dataset.slide));
  });
  dialog.addEventListener('keydown', event => {
    if (closing || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    selectPhoto(photoIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });

  dialog.addEventListener('pointerdown', event => {
    const stage = event.target.closest('.slide-window');
    if (!stage || event.button !== 0 || !event.isPrimary || closing || motion?.playState === 'running') return;
    const track = stage.querySelector('.slide-track');
    if (track.children.length < 2) return;
    const offset = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
    drag = { track, width: stage.clientWidth, id: event.pointerId, start: event.clientX, offset, time: performance.now() };
    track.classList.add('instant');
    track.style.transform = `translateX(${offset}px)`;
    stage.setPointerCapture(event.pointerId);
  });
  dialog.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const x = drag.offset + event.clientX - drag.start;
    const end = -(drag.track.children.length - 1) * drag.width;
    const bounded = Math.min(0, Math.max(end, x));
    drag.track.style.transform = `translateX(${bounded + (x - bounded) * .18}px)`;
  });
  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.start;
    const speed = Math.abs(dx) / Math.max(1, performance.now() - drag.time);
    const advance = event.type === 'pointerup' && (Math.abs(dx) > drag.width * .15 || (Math.abs(dx) > 20 && speed > .4));
    const start = Math.round(-drag.offset / drag.width);
    drag = null;
    selectPhoto(advance ? start - Math.sign(dx) : photoIndex);
  }
  dialog.addEventListener('pointerup', finishDrag);
  dialog.addEventListener('pointercancel', finishDrag);
})();
