// Animations JS partagées : compteurs, easing et apparitions échelonnées.

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function tween(duration, update, delay = 0) {
  if (reduced()) { update(1); return; }
  const start = performance.now() + delay;
  const step = (now) => {
    if (now < start) { requestAnimationFrame(step); return; }
    const raw = Math.min((now - start) / duration, 1);
    update(1 - Math.pow(1 - raw, 3));
    if (raw < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function countUp(node, value, formatter, delay = 0) {
  const target = Number(value) || 0;
  node.dataset.count = String(target);
  tween(850, (progress) => { node.textContent = formatter(target * progress); }, delay);
}

export function popIn(nodes, duration = 420, stagger = 38) {
  if (reduced()) return;
  nodes.forEach((node, index) => {
    node.animate(
      [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
      { duration, delay: index * stagger, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
    );
  });
}
