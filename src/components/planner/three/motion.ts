import type { Model } from "./stage";

/** Une seule boucle pour tous les objets, à ~30 images/s. Elle ne tourne que
 *  s'il reste un objet à l'écran ; le navigateur la suspend onglet caché. */
const actors = new Set<(time: number, dt: number) => void>();
let frame = 0;
let last = 0;
/** Écart mini entre deux images ; s'allonge sur un appareil lent, pour que
 *  l'animation n'occupe jamais plus d'un tiers du temps. */
let gap = 30;
let cost = 0;

function loop(now: number) {
  frame = actors.size ? requestAnimationFrame(loop) : 0;
  if (now - last < gap) return;
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const start = performance.now();
  actors.forEach((act) => act(now / 1000, dt));
  cost += (performance.now() - start - cost) * 0.2;
  gap = Math.min(200, Math.max(30, cost * 3));
}

function play(actor: (time: number, dt: number) => void) {
  actors.add(actor);
  if (!frame) frame = requestAnimationFrame(loop);
}

export interface Motion {
  /** Rebond (et vague dans le verre). */
  kick(): void;
  stop(): void;
}

const clamp = (v: number, max: number) => Math.min(Math.max(v, -max), max);

/** Grand décor : la caméra se balance doucement et suit un peu la souris.
 *  Chaque image redessine toute la montagne, donc ~20 images/s au plus, et on
 *  y renonce si l'appareil met trop de temps à la dessiner. */
function sway(model: Model, canvas: HTMLCanvasElement, draw: () => void): Motion {
  let mouse = 0;
  let eased = 0;
  let since = 0;
  let frames = 0;
  let before = 0;
  let interval = 60;
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse") mouse = e.clientX / window.innerWidth - 0.5;
  };
  const seen = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) play(act);
    else actors.delete(act);
  });
  const stop = () => {
    seen.disconnect();
    actors.delete(act);
    window.removeEventListener("pointermove", move);
  };
  function act(time: number, dt: number) {
    since += dt;
    if (since < 0.048) return;
    eased += (mouse - eased) * Math.min(1, since * 3);
    since = 0;
    model.sway!(Math.sin(time * 0.35) * 0.9 + eased * 1.6);
    draw();
    // On juge sur l'écart réel entre deux images : le temps de dessin mesuré en
    // JavaScript ignore le travail de la carte graphique. Les premières images
    // (compilation) et les reprises après une pause ne comptent pas.
    const now = performance.now();
    const step = now - before;
    before = now;
    if (++frames <= 3 || step > 1000) return;
    interval += (step - interval) * 0.2;
    if (frames > 8 && interval > 140) stop();
  }
  window.addEventListener("pointermove", move);
  seen.observe(canvas);
  return { kick: () => {}, stop };
}

export function animate(model: Model, canvas: HTMLCanvasElement, draw: () => void): Motion {
  const { pivot } = model;
  const zone = canvas.parentElement;
  const none = { kick: () => {}, stop: () => {} };
  if (!zone || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return none;
  if (model.sway) return sway(model, canvas, draw);
  if (!pivot) return none;
  // Décalage propre à chaque carte : elles ne flottent pas toutes ensemble.
  const phase = Math.random() * 10;
  let turn = 0; // rotation donnée par le doigt, revient doucement à zéro
  let hover = 0;
  let tilt = 0;
  let squash = 0;
  let speed = 0;
  let energy = 0;
  let from: { x: number; y: number } | null = null;
  let moved = 0;

  const kick = () => {
    speed -= 2.2;
    energy = 1;
  };
  const down = (e: PointerEvent) => {
    from = { x: e.clientX, y: e.clientY };
    moved = 0;
    kick();
  };
  const move = (e: PointerEvent) => {
    const r = zone.getBoundingClientRect();
    if (from) {
      const dx = e.clientX - from.x;
      moved += Math.abs(dx) + Math.abs(e.clientY - from.y);
      turn = clamp(turn + dx * 0.02, model.turnLimit ?? 0.9);
      energy = Math.min(1, energy + Math.abs(dx) * 0.02 + Math.abs(e.clientY - from.y) * 0.01);
      from = { x: e.clientX, y: e.clientY };
    } else if (e.pointerType === "mouse") {
      hover = ((e.clientX - r.left) / r.width - 0.5) * 0.9;
      tilt = ((e.clientY - r.top) / r.height - 0.5) * 0.3;
    }
  };
  const up = () => (from = null);
  const leave = () => {
    hover = 0;
    tilt = 0;
  };
  // Faire tourner l'objet d'un bouton ne doit pas l'actionner.
  const click = (e: Event) => {
    if (moved > 12) {
      e.stopPropagation();
      e.preventDefault();
    }
    moved = 0;
  };

  const act = (time: number, dt: number) => {
    const t = time + phase;
    if (!from) turn *= Math.exp(-dt * 2.5);
    energy *= Math.exp(-dt * 1.8);
    speed += (-260 * squash - 11 * speed) * dt;
    squash = clamp(squash + speed * dt, 0.16);
    const idle = model.spin ? time * model.spin : Math.sin(t * 0.8) * 0.32;
    pivot.rotation.y += (idle + turn + hover - pivot.rotation.y) * Math.min(1, dt * 12);
    pivot.rotation.x += (tilt - pivot.rotation.x) * Math.min(1, dt * 8);
    pivot.rotation.z = Math.sin(t * 1.1) * 0.025 - turn * 0.08;
    pivot.position.y = Math.sin(t * 1.7) * (model.float ?? 0.07);
    pivot.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5);
    model.animate?.(t, energy);
    draw();
  };

  zone.addEventListener("pointerdown", down);
  zone.addEventListener("pointermove", move);
  zone.addEventListener("pointerup", up);
  zone.addEventListener("pointercancel", up);
  zone.addEventListener("pointerleave", leave);
  zone.addEventListener("click", click, true);
  const seen = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) play(act);
    else actors.delete(act);
  });
  seen.observe(canvas);

  return {
    kick,
    stop() {
      seen.disconnect();
      actors.delete(act);
      zone.removeEventListener("pointerdown", down);
      zone.removeEventListener("pointermove", move);
      zone.removeEventListener("pointerup", up);
      zone.removeEventListener("pointercancel", up);
      zone.removeEventListener("pointerleave", leave);
      zone.removeEventListener("click", click, true);
    },
  };
}
