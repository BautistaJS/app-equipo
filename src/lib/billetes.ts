/** Lluvia de billetes de dólar que caen aleteando por toda la pantalla ("make it rain"). Se limpia sola. */
export function fireBills(cantidad = 46, durationMs = 5200) {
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

  const bills = Array.from({ length: cantidad }, (_, i) => {
    const w = 46 + Math.random() * 16;
    return {
      x: Math.random() * W,
      y: -30 - i * 14 - Math.random() * 60,
      w,
      h: w * 0.46,
      vy: 2.2 + Math.random() * 2.2,
      sway: 0.6 + Math.random() * 1.6,
      fase: Math.random() * Math.PI * 2,
      velFase: 0.05 + Math.random() * 0.05,
      rot: (Math.random() - 0.5) * 1.2,
      velRot: (Math.random() - 0.5) * 0.05,
      flip: Math.random() * Math.PI * 2,
      velFlip: 0.05 + Math.random() * 0.08,
    };
  });

  function dibujar(b: (typeof bills)[number]) {
    if (!ctx) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(1, Math.cos(b.flip));
    const w = b.w;
    const h = b.h;
    const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, "#9bd08a");
    g.addColorStop(1, "#6fae6a");
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 3);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#3f7a48";
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(47,110,60,0.6)";
    ctx.strokeRect(-w / 2 + 4, -h / 2 + 3.5, w - 8, h - 7);
    ctx.beginPath();
    ctx.ellipse(0, 0, h * 0.34, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(235,250,228,0.75)";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2f6e3c";
    ctx.font = `bold ${Math.round(h * 0.5)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$", 0, 1);
    ctx.font = `bold ${Math.round(h * 0.22)}px sans-serif`;
    ctx.fillText("100", -w / 2 + 11, -h / 2 + 8);
    ctx.fillText("100", w / 2 - 11, h / 2 - 8);
    ctx.restore();
  }

  const start = performance.now();
  function frame(now: number) {
    if (!ctx) return;
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = t > durationMs - 700 ? Math.max(0, (durationMs - t) / 700) : 1;
    for (const b of bills) {
      b.fase += b.velFase;
      b.x += Math.sin(b.fase) * b.sway;
      b.y += b.vy;
      b.rot += b.velRot;
      b.flip += b.velFlip;
      dibujar(b);
    }
    if (t < durationMs) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
