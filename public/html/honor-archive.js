(() => {
  'use strict';

  // 1. 代表性获奖记录切换
  const index = document.querySelector('.award-index');
  const exhibits = document.querySelectorAll('.exhibit-display figure');

  if (index && exhibits.length) {
    const showSelection = () => {
      const selected = index.querySelector('input:checked');
      if (!selected) return;
      for (const exhibit of exhibits) {
        exhibit.hidden = exhibit.id !== selected.getAttribute('aria-controls');
      }
    };

    index.addEventListener('change', showSelection);
    window.addEventListener('pageshow', showSelection);
  }

  // 2. 页头 CRT 动态扫描荧光绿波形
  const hero = document.querySelector('.honor-page .subpage-hero');
  if (!hero) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'subpage-hero__trace';
  canvas.setAttribute('aria-hidden', 'true');
  hero.prepend(canvas);
  hero.classList.add('has-live-trace');

  const context = canvas.getContext('2d');
  if (!context) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PHOSPHOR = '61, 255, 132';
  const PHOSPHOR_CORE = '#ebfff2';

  let width = 0;
  let height = 0;
  let ratio = 1;
  let sweep = 0.62;
  let lastFrame = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return true;
  }

  function tracePath(baseline, amplitude, cycles, phase, from = 0, to = width) {
    context.beginPath();
    for (let x = from; x <= to; x += 1) {
      const y = baseline - amplitude * Math.sin((x / width) * cycles * Math.PI * 2 + phase);
      if (x === from) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }

  function strokeTrace(baseline, amplitude, cycles, phase, strokeStyle, lineWidth, blur, from, to) {
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = strokeStyle;
    context.lineWidth = lineWidth;
    context.shadowColor = `rgba(${PHOSPHOR}, 0.95)`;
    context.shadowBlur = blur;
    tracePath(baseline, amplitude, cycles, phase, from, to);
    context.stroke();
    context.restore();
  }

  function draw(time) {
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);

    const phase = reducedMotion ? 0 : -time * 0.0024;
    const cycles = Math.max(2.2, width / 250);
    const primaryBase = height * 0.52;
    const primaryAmplitude = height * 0.27;
    const secondaryBase = height * 0.64;
    const secondaryAmplitude = height * 0.1;

    // 中轴参考基线
    context.save();
    context.strokeStyle = `rgba(${PHOSPHOR}, 0.22)`;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, primaryBase);
    context.lineTo(width, primaryBase);
    context.stroke();
    context.restore();

    // CH2：次级参考波
    strokeTrace(secondaryBase, secondaryAmplitude, cycles * 0.5 + 0.5, -phase * 0.65, `rgba(${PHOSPHOR}, 0.28)`, 1.2, 5);

    // CH1：整条荧光余辉
    strokeTrace(primaryBase, primaryAmplitude, cycles, phase, `rgba(${PHOSPHOR}, 0.46)`, 1.8, 9);

    // CH1：电子束扫描亮段 + 亮白核心点
    const head = sweep * width;
    const tail = Math.max(0, head - width * 0.24);
    if (head > 0 && tail < width) {
      const fromX = Math.floor(tail);
      const toX = Math.min(width, Math.ceil(head));
      const trailGrad = context.createLinearGradient(fromX, 0, toX, 0);
      trailGrad.addColorStop(0, `rgba(${PHOSPHOR}, 0.12)`);
      trailGrad.addColorStop(0.55, `rgba(${PHOSPHOR}, 0.9)`);
      trailGrad.addColorStop(1, PHOSPHOR_CORE);

      strokeTrace(primaryBase, primaryAmplitude, cycles, phase, trailGrad, 2.8, 18, fromX, toX);
      strokeTrace(primaryBase, primaryAmplitude, cycles, phase, 'rgba(235, 255, 242, 0.85)', 1.1, 6, Math.max(fromX, Math.floor(head - width * 0.08)), toX);

      if (head <= width) {
        const headY = primaryBase - primaryAmplitude * Math.sin((head / width) * cycles * Math.PI * 2 + phase);
        context.save();
        context.globalCompositeOperation = 'lighter';
        context.fillStyle = PHOSPHOR_CORE;
        context.shadowColor = `rgba(${PHOSPHOR}, 1)`;
        context.shadowBlur = 22;
        context.beginPath();
        context.arc(head, headY, 3.2, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }
  }

  function tick(time) {
    const delta = lastFrame ? Math.min(64, time - lastFrame) : 16;
    lastFrame = time;
    sweep += delta * 0.00038;
    if (sweep > 1.22) sweep = 0.12;
    draw(time);
    window.requestAnimationFrame(tick);
  }

  if (resize()) {
    if (reducedMotion) draw(0);
    else window.requestAnimationFrame(tick);
  }

  new ResizeObserver(() => {
    if (!resize()) return;
    if (reducedMotion) draw(0);
  }).observe(canvas);
})();
