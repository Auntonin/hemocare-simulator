'use strict';

/**
 * Animated 16-bit Pixel-Art Title Screen Canvas
 * Renders cozy floating warm dust motes, twinkling pixel sparkles,
 * and subtle pulsing hospital cold-chain lights over the hall backdrop.
 */
window.TitleSceneFX = (function () {
  let canvas = null;
  let ctx = null;
  let rafId = null;
  let running = false;

  // Low-res internal pixel grid (320x180) scaled up with CSS image-rendering: pixelated
  const W = 320;
  const H = 180;

  const motes = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 37) % W,
    y: (i * 23) % H,
    vy: -0.08 - (i % 4) * 0.04,
    vx: ((i % 3) - 1) * 0.03,
    phase: i * 0.7,
    color: i % 5 === 0 ? '#80ffd4' : i % 3 === 0 ? '#ff9e9e' : '#ffe29c',
  }));

  const sparkles = Array.from({ length: 10 }, (_, i) => ({
    x: 24 + ((i * 59) % (W - 48)),
    y: 18 + ((i * 41) % (H - 56)),
    phase: i * 1.1,
  }));

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas) return;
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
  }

  function frame(now) {
    if (!running || !ctx) return;
    const t = now * 0.002;
    ctx.clearRect(0, 0, W, H);

    // Warm pendant light cones
    const glowAlpha = 0.08 + Math.sin(t * 1.3) * 0.025;
    ctx.fillStyle = `rgba(255, 210, 128, ${glowAlpha.toFixed(3)})`;
    ctx.fillRect(88, 28, 34, 90);
    ctx.fillRect(178, 28, 34, 90);

    // Floating pixel dust motes
    motes.forEach((m) => {
      m.y += m.vy;
      m.x += m.vx + Math.sin(t + m.phase) * 0.04;
      if (m.y < -2) m.y = H + 2;
      if (m.x < 0) m.x = W;
      if (m.x > W) m.x = 0;
      const alpha = 0.35 + 0.45 * Math.abs(Math.sin(t + m.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = m.color;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), 2, 2);
    });

    // Twinkling 4-pixel cross sparkles
    sparkles.forEach((s) => {
      const pulse = Math.sin(t * 1.6 + s.phase);
      if (pulse > 0.45) {
        ctx.globalAlpha = (pulse - 0.45) * 1.6;
        ctx.fillStyle = '#fff8dc';
        const sx = Math.round(s.x);
        const sy = Math.round(s.y);
        ctx.fillRect(sx, sy - 1, 1, 3);
        ctx.fillRect(sx - 1, sy, 3, 1);
      }
    });

    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running || !canvas) return;
    running = true;
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  return { init, start, stop };
})();
