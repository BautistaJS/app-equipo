/** Lluvia de pelotas que rebotan y ruedan por toda la pantalla (festejo de gol). Se limpia sola. */
export function fireBalls(cantidad = 26, durationMs = 5200) {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "80";
  const dpr = window.devicePixelRatio || 1;
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(dpr, dpr);

  const balls = Array.from({ length: cantidad }, (_, i) => {
    const r = 15 + Math.random() * 10;
    return {
      x: r + Math.random() * (W - 2 * r),
      y: -r - i * 42 - Math.random() * 60,
      vx: (Math.random() - 0.5) * 7,
      vy: Math.random() * 2,
      r,
      rot: Math.random() * Math.PI * 2,
    };
  });

  const G = 0.55;
  const REBOTE = 0.62;
  const start = performance.now();

  function dibujar(b: (typeof balls)[number]) {
    if (!ctx) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#1a1a1a";
    ctx.stroke();
    ctx.fillStyle = "#1a1a1a";
    const pent = (cx: number, cy: number, rad: number) => {
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
        ctx.lineTo(cx + rad * Math.cos(a), cy + rad * Math.sin(a));
      }
      ctx.closePath();
      ctx.fill();
    };
    pent(0, 0, b.r * 0.38);
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
      pent(Math.cos(a) * b.r * 0.86, Math.sin(a) * b.r * 0.86, b.r * 0.2);
    }
    ctx.restore();
  }

  function frame(now: number) {
    if (!ctx) return;
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = t > durationMs - 700 ? Math.max(0, (durationMs - t) / 700) : 1;
    for (const b of balls) {
      b.vy += G;
      b.x += b.vx;
      b.y += b.vy;
      if (b.y + b.r > H) {
        b.y = H - b.r;
        b.vy = Math.abs(b.vy) > 2.2 ? -b.vy * REBOTE : 0;
        b.vx *= 0.985;
      }
      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * 0.9;
      } else if (b.x + b.r > W) {
        b.x = W - b.r;
        b.vx = -Math.abs(b.vx) * 0.9;
      }
      if (b.y + b.r >= H - 0.5) b.vx *= 0.995;
      b.rot += b.vx / b.r;
      dibujar(b);
    }
    if (t < durationMs) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
