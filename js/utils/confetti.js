/**
 * 輕量零依賴勝利彩帶特效（Canvas 粒子，自動清除，支援減少動態偏好）
 */
const PALETTE = ['#DC2626', '#0D9488', '#F59E0B', '#3B82F6', '#18181B', '#EC4899'];

export function launchConfetti({ count = 72, duration = 2800 } = {}) {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const existing = document.getElementById('cny-confetti-canvas');
  if (existing) existing.remove();

  const canvas = document.createElement('canvas');
  canvas.id = 'cny-confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90;';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let width = window.innerWidth;
  let height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  const pieces = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.35;
    const speed = 6 + Math.random() * 9;
    return {
      x: width / 2 + (Math.random() - 0.5) * 120,
      y: height * 0.28 + (Math.random() - 0.5) * 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.28,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      gravity: 0.22 + Math.random() * 0.08,
      drag: 0.985,
    };
  });

  const start = performance.now();

  function frame(now) {
    const elapsed = now - start;
    if (elapsed >= duration) {
      canvas.remove();
      return;
    }

    ctx.clearRect(0, 0, width, height);
    const fadeStart = duration * 0.65;
    const globalAlpha = elapsed > fadeStart ? Math.max(0, 1 - (elapsed - fadeStart) / (duration - fadeStart)) : 1;
    ctx.globalAlpha = globalAlpha;

    pieces.forEach((p) => {
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
