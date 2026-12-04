// 首页示波器：荧光绿扫描波形 + 频率旋钮
(() => {
  'use strict';

  const canvas = document.getElementById('home-hero-canvas');
  const context = canvas?.getContext('2d');
  const knob = document.getElementById('wave-knob');
  if (!context || !canvas || !knob) return;

  const reading = document.getElementById('wave-reading');
  const hudFrequency = document.getElementById('crt-freq');
  const minimum = Number(knob.getAttribute('aria-valuemin')) || 100;
  const maximum = Number(knob.getAttribute('aria-valuemax')) || 800;
  const step = 10;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // P31 荧光绿：亮芯 + 荧光余辉
  const PHOSPHOR = '61, 255, 132';
  const PHOSPHOR_CORE = '#ebfff2';

  let hertz = Number(knob.getAttribute('aria-valuenow')) || 300;
  let width = 0;
  let height = 0;
  let ratio = 1;
  let sweep = 0.28;
  let lastFrame = 0;

  function applyValue(next) {
    const clamped = Math.min(maximum, Math.max(minimum, next));
    hertz = Math.round(clamped / step) * step;
    knob.setAttribute('aria-valuenow', String(hertz));
    knob.setAttribute('aria-valuetext', `${hertz} 赫兹`);
    knob.style.setProperty('--knob-angle', `${-135 + ((hertz - minimum) / (maximum - minimum)) * 270}deg`);
    if (reading) reading.textContent = `${hertz} Hz`;
    if (hudFrequency) hudFrequency.textContent = `${hertz} Hz`;
    if (reducedMotion) draw(0);
  }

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

    const wobble = reducedMotion ? 0 : Math.sin(time * 0.0021) * 0.35;
    const cycles = 1.4 + ((hertz - minimum) / (maximum - minimum)) * 6.2;
    const primaryBase = height * 0.725;
    const primaryAmplitude = height * 0.095;
    const secondaryBase = height * 0.875;
    const secondaryAmplitude = height * 0.03;
    const secondaryCycles = cycles * 0.5 + 0.6;

    // CH2：较暗的参考波形
    strokeTrace(secondaryBase, secondaryAmplitude, secondaryCycles, -wobble, `rgba(${PHOSPHOR}, 0.32)`, 1.25, 6);

    // CH1：整条余辉
    strokeTrace(primaryBase, primaryAmplitude, cycles, wobble, `rgba(${PHOSPHOR}, 0.48)`, 1.8, 10);

    // CH1：扫描亮段（带尾迹渐隐 + 亮白电子束核心）
    const head = sweep * width;
    const tail = Math.max(0, head - width * 0.26);
    if (head > 0 && tail < width) {
      const fromX = Math.floor(tail);
      const toX = Math.min(width, Math.ceil(head));
      const trailGrad = context.createLinearGradient(fromX, 0, toX, 0);
      trailGrad.addColorStop(0, `rgba(${PHOSPHOR}, 0.15)`);
      trailGrad.addColorStop(0.55, `rgba(${PHOSPHOR}, 0.88)`);
      trailGrad.addColorStop(1, PHOSPHOR_CORE);

      strokeTrace(primaryBase, primaryAmplitude, cycles, wobble, trailGrad, 3, 20, fromX, toX);
      strokeTrace(primaryBase, primaryAmplitude, cycles, wobble, `rgba(235, 255, 242, 0.85)`, 1.15, 6, Math.max(fromX, Math.floor(head - width * 0.09)), toX);

      // 电子束亮点
      if (head <= width) {
        const headY = primaryBase - primaryAmplitude * Math.sin((head / width) * cycles * Math.PI * 2 + wobble);
        context.save();
        context.globalCompositeOperation = 'lighter';
        context.fillStyle = PHOSPHOR_CORE;
        context.shadowColor = `rgba(${PHOSPHOR}, 1)`;
        context.shadowBlur = 24;
        context.beginPath();
        context.arc(head, headY, 3.4, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }
  }

  function tick(time) {
    const delta = lastFrame ? Math.min(64, time - lastFrame) : 16;
    lastFrame = time;
    sweep += delta * 0.00042;
    if (sweep > 1.24) sweep = -0.2;
    draw(time);
    window.requestAnimationFrame(tick);
  }

  // 旋钮：指针拖动 + 滚轮 + 键盘
  let drag = null;
  knob.addEventListener('pointerdown', (event) => {
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, value: hertz };
    knob.setPointerCapture?.(event.pointerId);
    knob.classList.add('is-dragging');
  });
  knob.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const delta = (drag.y - event.clientY) + (event.clientX - drag.x) * 0.6;
    applyValue(drag.value + delta * ((maximum - minimum) / 180));
  });
  const release = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    knob.classList.remove('is-dragging');
  };
  knob.addEventListener('pointerup', release);
  knob.addEventListener('pointercancel', release);
  knob.addEventListener('wheel', (event) => {
    event.preventDefault();
    applyValue(hertz + (event.deltaY < 0 ? step : -step));
  }, { passive: false });
  knob.addEventListener('keydown', (event) => {
    const steps = {
      ArrowUp: step,
      ArrowRight: step,
      ArrowDown: -step,
      ArrowLeft: -step,
      PageUp: 100,
      PageDown: -100,
    };
    if (event.key in steps) {
      event.preventDefault();
      applyValue(hertz + steps[event.key]);
    } else if (event.key === 'Home') {
      event.preventDefault();
      applyValue(minimum);
    } else if (event.key === 'End') {
      event.preventDefault();
      applyValue(maximum);
    }
  });

  applyValue(hertz);
  if (resize()) {
    if (reducedMotion) draw(0);
    else window.requestAnimationFrame(tick);
  }

  new ResizeObserver(() => {
    if (!resize()) return;
    if (reducedMotion) draw(0);
  }).observe(canvas);
})();
