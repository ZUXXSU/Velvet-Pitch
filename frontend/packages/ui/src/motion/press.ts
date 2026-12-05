import { motion } from '@velvet/theme/tokens';

export const PRESS_SELECTOR =
  'button:not(:disabled), a[href], [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="checkbox"], [role="option"], summary, .press';

const FX_SELECTOR = '.glass, .glass-strong, .glass-flat, .glass-rose, .glass-ink, .glass-danger, .glint';

const pressed = new WeakMap<Element, Animation>();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function canAnimate(el: Element): el is HTMLElement {
  return el instanceof HTMLElement && typeof el.animate === 'function';
}

function isDisabled(el: Element): boolean {
  return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled') || el.closest('[data-no-press]') !== null;
}

export function findPressTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const el = node.closest(PRESS_SELECTOR);
  if (!el || !(el instanceof HTMLElement) || isDisabled(el)) return null;
  return el;
}

function spawnFx(el: HTMLElement, x: number, y: number): void {
  if (!el.matches(FX_SELECTOR)) return;
  const cs = getComputedStyle(el);
  if (cs.position === 'static') el.style.position = 'relative';
  if (cs.isolation !== 'isolate') el.style.isolation = 'isolate';
  const fx = document.createElement('span');
  fx.className = 'vp-press-fx';
  fx.setAttribute('aria-hidden', 'true');
  const bloom = document.createElement('span');
  bloom.className = 'vp-press-bloom';
  bloom.style.left = `${x}px`;
  bloom.style.top = `${y}px`;
  const glint = document.createElement('span');
  glint.className = 'vp-press-glint';
  fx.append(bloom, glint);
  el.append(fx);
  bloom.animate(
    [
      { opacity: 0, transform: 'scale(0.3)' },
      { opacity: 1, transform: 'scale(1)', offset: 0.35 },
      { opacity: 0, transform: 'scale(1.6)' },
    ],
    { duration: 560, easing: motion.easing.release },
  );
  const g = glint.animate([{ transform: 'translateX(-110%)' }, { transform: 'translateX(110%)' }], {
    duration: 520,
    easing: motion.easing.enter,
  });
  g.finished.then(() => fx.remove()).catch(() => fx.remove());
}

export function pressIn(el: Element, clientX?: number, clientY?: number): void {
  if (!canAnimate(el) || isDisabled(el)) return;
  if (prefersReducedMotion()) {
    el.dataset.pressed = 'true';
    return;
  }
  pressed.get(el)?.cancel();
  const anim = el.animate(
    [
      { scale: '1', translate: '0 0' },
      { scale: String(motion.pressScale), translate: `0 ${motion.pressSink}px` },
    ],
    { duration: motion.duration.tap, easing: motion.easing.release, fill: 'forwards' },
  );
  pressed.set(el, anim);
  el.dataset.pressed = 'true';
  const r = el.getBoundingClientRect();
  const x = clientX === undefined ? r.width / 2 : clientX - r.left;
  const y = clientY === undefined ? r.height / 2 : clientY - r.top;
  spawnFx(el, x, y);
}

export function pressOut(el: Element): void {
  if (!(el instanceof HTMLElement)) return;
  if (el.dataset.pressed !== 'true') return;
  delete el.dataset.pressed;
  const prev = pressed.get(el);
  pressed.delete(el);
  if (!prev || !canAnimate(el)) return;
  prev.cancel();
  const back = el.animate(
    [
      { scale: String(motion.pressScale), translate: `0 ${motion.pressSink}px` },
      { scale: '1', translate: '0 0' },
    ],
    { duration: motion.duration.spring, easing: motion.easing.spring },
  );
  back.finished.catch(() => undefined);
}

export function tiltTo(el: HTMLElement, clientX: number, clientY: number, max: number = motion.tiltMax): void {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  const px = (clientX - r.left) / r.width - 0.5;
  const py = (clientY - r.top) / r.height - 0.5;
  const rx = Math.max(-max, Math.min(max, -py * 2 * max));
  const ry = Math.max(-max, Math.min(max, px * 2 * max));
  el.style.transform = `perspective(${motion.tiltPerspective}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
}

export function tiltReset(el: HTMLElement): void {
  el.style.transform = '';
}
