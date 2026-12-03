(() => {
  const canvas = document.getElementById('home-hero-canvas');
  const context = canvas?.getContext('2d');
  if (!context) return;
  const frequency = document.getElementById('wave-frequency');
  const reading = document.getElementById('wave-reading');

  function drawTrace() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.shadowBlur = 0;

    // Keep the trace quieter under the centered title and video.
    const ink = context.createLinearGradient(0, 0, width, 0);
    ink.addColorStop(0, '#197852ba');
    ink.addColorStop(0.3, '#19785230');
    ink.addColorStop(0.7, '#19785230');
    ink.addColorStop(1, '#197852ba');
    const baseline = height * 0.58;
    const hz = frequency.valueAsNumber;
    const period = Math.max(145, width * 0.17) * Number(frequency.defaultValue) / hz;
    const amplitude = Math.min(65, width * 0.08);
    context.strokeStyle = '#39795945';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, baseline);
    context.lineTo(width, baseline);
    for (let x = width / 2 % 12; x < width; x += 12) {
      context.moveTo(x, baseline - 2);
      context.lineTo(x, baseline + 2);
    }
    context.stroke();

    context.strokeStyle = ink;
    context.lineWidth = 2;
    context.shadowColor = '#4aaf7f60';
    context.shadowBlur = 4;
    context.beginPath();
    for (let x = 0; x <= width; x++) {
      const y = baseline - amplitude * Math.sin((x - width / 2) * 2 * Math.PI / period);
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    reading.value = `${hz} Hz`;
    frequency.setAttribute('aria-valuetext', `${hz} 赫兹`);
  }

  document.getElementById('wave-tuner').hidden = false;
  frequency.addEventListener('input', drawTrace);
  drawTrace();
  new ResizeObserver(drawTrace).observe(canvas);
})();
