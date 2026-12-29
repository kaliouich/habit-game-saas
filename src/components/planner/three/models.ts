import * as THREE from "three";
import type { Model } from "./stage";

export type ModelKind = "mountain" | "glass" | "moon" | "button" | "kettlebell";

/** Couleur d'une variable du thème, ou la valeur d'origine. */
function css(name: string, fallback: number) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : fallback;
}
const red = () => css("--check", 0xe4002b);
/** Relief teinté par le fond du thème ; bleu glacier sans thème. */
function tint(fallback: number, toward: number, amount: number) {
  const ground = css("--ground", -1);
  return ground < 0 ? new THREE.Color(fallback) : new THREE.Color(ground).lerp(new THREE.Color(toward), amount);
}

function base(fov: number, position: [number, number, number], lookAt: [number, number, number]) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  camera.position.set(...position);
  camera.lookAt(...lookAt);
  return { scene, camera };
}

/** Regroupe l'objet (pas les lumières, qui restent fixes) pour l'animer. */
function pivot(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.add(...scene.children.filter((c) => !(c instanceof THREE.Light)));
  scene.add(group);
  return group;
}

function lights(scene: THREE.Scene, sky = 0.9, sun = 1.6) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa8c0, sky));
  const key = new THREE.DirectionalLight(0xffffff, sun);
  key.position.set(4, 6, 5);
  scene.add(key);
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
  const out = new THREE.Mesh(g, m);
  out.position.y = y;
  return out;
};

const glossy = (color: number) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });

/* Bruit déterministe : la montagne est identique à chaque chargement. */
function noise(x: number, z: number) {
  const hash = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi) + (hash(xi + 1, zi) - hash(xi, zi)) * u;
  const b = hash(xi, zi + 1) + (hash(xi + 1, zi + 1) - hash(xi, zi + 1)) * u;
  return a + (b - a) * v;
}

/** Arêtes : somme de bruits « repliés ». */
function ridge(x: number, z: number) {
  let sum = 0;
  let amp = 1;
  for (let i = 0, f = 1; i < 5; i++, f *= 2.1, amp *= 0.5) {
    sum += (1 - Math.abs(noise(x * f, z * f) * 2 - 1)) * amp;
  }
  return sum / 2;
}

const PEAK = { x: -8.5, z: -3 };

function heightAt(x: number, z: number) {
  const peak = (cx: number, h: number, r: number) => h * Math.max(0, 1 - Math.hypot(x - cx, (z - PEAK.z) * 1.3) / r) ** 1.35;
  const massif = Math.max(peak(PEAK.x, 12, 12), peak(14, 5.2, 10), peak(3, 3.2, 9), peak(-22, 4.5, 9));
  const rough = ridge(x * 0.28, z * 0.28);
  const detail = (ridge(x * 1.3, z * 1.3) - 0.6) * Math.min(massif / 6, 1) * 0.7;
  return massif * (0.62 + rough * 0.6) + detail + rough * 1.3 - 1.4;
}

function terrain() {
  const flat = new THREE.PlaneGeometry(64, 24, 420, 170);
  flat.rotateX(-Math.PI / 2);
  const pos = flat.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  const geometry = flat.toNonIndexed();
  geometry.computeVertexNormals();
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const snow = tint(0xf4f9fd, 0xffffff, 0.82);
  const shade = tint(0xc9dceb, 0xffffff, 0.55);
  const rock = tint(0x2a4260, 0x000000, 0.35);
  const dark = tint(0x132a42, 0x000000, 0.6);
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const steep = 1 - n.getY(i);
    // Coulées étirées dans la pente : la roche affleure en veines, pas en taches.
    const vein = noise(x * 2.4 + y * 0.9, z * 0.8) * 0.65 + noise(x * 6, z * 3) * 0.35;
    const bare = y > 0.9 && steep * 0.75 + vein * 0.75 > 0.82;
    const c = bare ? (noise(x * 3, z * 3) > 0.5 ? rock : dark) : noise(x * 1.7, z * 1.7) > 0.6 ? shade : snow;
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
}

/** Chemin en lacets jusqu'à la cime, 7 points et un drapeau. */
function trail() {
  let top = new THREE.Vector3(PEAK.x, heightAt(PEAK.x, PEAK.z), PEAK.z);
  for (let x = PEAK.x - 1.5; x <= PEAK.x + 1.5; x += 0.1) {
    for (let z = PEAK.z - 1; z <= PEAK.z + 1; z += 0.1) {
      const y = heightAt(x, z);
      if (y > top.y) top = new THREE.Vector3(x, y, z);
    }
  }
  const points = Array.from({ length: 48 }, (_, i) => {
    const left = 1 - i / 47;
    const x = top.x + left * (2 + 2.4 * Math.sin(left * Math.PI * 3));
    const z = top.z + left * 6.5;
    return new THREE.Vector3(x, heightAt(x, z) + 0.2, z);
  });
  const curve = new THREE.CatmullRomCurve3(points);
  // Toujours par-dessus le relief : le chemin doit rester lisible.
  const flat = (color: number) =>
    new THREE.MeshBasicMaterial({ color, depthTest: false, fog: false, toneMapped: false, side: THREE.DoubleSide, transparent: true });
  const group = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T, order: number) => {
    o.renderOrder = order;
    group.add(o);
    return o;
  };
  add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.075, 8), flat(red())), 1);
  const dots = Array.from({ length: 7 }, (_, i) => {
    const at = curve.getPointAt((i + 1) / 7);
    const ring = add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), flat(red())), 2);
    const core = add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), flat(0xffffff)), 3);
    ring.position.copy(at);
    core.position.copy(at);
    return core;
  });
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 8), flat(0x0d0d0d));
  pole.position.y = 0.85;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.65), flat(red()));
  cloth.position.set(0.58, 1.38, 0);
  pole.renderOrder = 4;
  cloth.renderOrder = 5;
  flag.add(pole, cloth);
  group.add(flag);
  return {
    group,
    set(progress: number) {
      const t = Math.min(Math.max(progress, 0), 1);
      flag.position.copy(curve.getPointAt(t));
      dots.forEach((dot, i) => (dot.visible = (i + 1) / 7 > t + 0.001));
    },
  };
}

function mountain(): Model {
  const { scene, camera } = base(34, [0, 5.5, 27], [0, 5.2, 0]);
  const path = trail();
  scene.add(terrain(), path.group);
  scene.fog = new THREE.Fog(tint(0xcfe2ef, 0xffffff, 0.35), 25, 46);
  lights(scene, 1.0, 2.2);
  let shift = 0;
  let home = { x: 0, y: 5.5 };
  /** La caméra tourne légèrement autour du massif : le relief se décale. */
  const aim = () => {
    camera.position.set(home.x + shift, home.y, 27);
    camera.lookAt(home.x + shift * 0.3, home.y - 0.3, 0);
  };
  return {
    scene,
    camera,
    sway(offset) {
      shift = offset;
      aim();
    },
    // Écran étroit : la caméra glisse vers la cime pour la garder dans le cadre.
    frame(aspect) {
      const narrow = aspect < 1.2;
      home = narrow ? { x: -4, y: 7.8 } : { x: 0, y: 5.5 };
      aim();
    },
    update(value) {
      path.set(value);
    },
  };
}

function glass(): Model {
  const { scene, camera } = base(30, [0, 1.4, 7.4], [0, 0, 0]);
  lights(scene, 0.6, 1);
  const H = 3;
  const radius = (y: number) => 0.82 + (y / H) * 0.3; // y depuis le fond
  const shell = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1,
  });
  scene.add(mesh(new THREE.CylinderGeometry(radius(H), radius(0), H, 48, 1, true), shell));
  const edge = new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, roughness: 0.05, metalness: 0.4 });
  const rim = mesh(new THREE.TorusGeometry(radius(H), 0.035, 12, 64), edge, H / 2);
  rim.rotation.x = Math.PI / 2;
  scene.add(rim);
  scene.add(mesh(new THREE.CylinderGeometry(radius(0.2), radius(0), 0.2, 48), new THREE.MeshPhysicalMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.7, roughness: 0.05 }), -H / 2 + 0.1));
  const water = mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: 0x1686d9, transparent: true, opacity: 0.85, roughness: 0.15, envMapIntensity: 0.4 }));
  const surface = mesh(new THREE.BufferGeometry(), water.material);
  scene.add(water, surface);
  const group = pivot(scene);
  const wave = (x: number, z: number, t: number, amp: number) => amp * (Math.sin(x * 4 + t * 5) + Math.cos(z * 5 - t * 4)) * 0.5;
  let height = 0;
  /** Déforme la surface et le bord haut du volume avec la même vague. */
  const ripple = (t: number, amp: number) => {
    for (const [target, top] of [[surface, 0], [water, height / 2]] as const) {
      const p = target.geometry.attributes.position;
      if (!p) continue;
      for (let i = 0; i < p.count; i++) {
        if (target === water && p.getY(i) < 0) continue;
        p.setY(i, top + wave(p.getX(i), p.getZ(i), t, Math.min(amp, height * 0.6)));
      }
      p.needsUpdate = true;
      target.geometry.computeVertexNormals();
    }
  };
  return {
    scene,
    camera,
    pivot: group,
    turnLimit: 1.6,
    animate(t, energy) {
      if (water.visible) ripple(t, 0.025 + energy * 0.11);
    },
    reflective: true,
    update(value) {
      const h = Math.min(value, 1) * (H - 0.45);
      water.visible = surface.visible = h > 0.01;
      height = Math.max(h, 0.01);
      const top = radius(h + 0.2) - 0.05;
      water.geometry.dispose();
      water.geometry = new THREE.CylinderGeometry(top, radius(0.2) - 0.05, height, 48, 1, true);
      water.position.y = -H / 2 + 0.2 + h / 2;
      surface.geometry.dispose();
      surface.geometry = new THREE.RingGeometry(0.001, top, 48, 10).rotateX(-Math.PI / 2);
      surface.position.y = -H / 2 + 0.2 + h;
    },
  };
}

function moonTexture() {
  const W = 1024;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  const fbm = (x: number, y: number) =>
    noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.25 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9, y * 9) * 0.1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Mers sombres aux contours irréguliers, puis grain fin.
      const sea = Math.min(Math.max((fbm(x / 130 + 7, y / 130 + 3) - 0.5) * 7, 0), 1);
      const v = 188 + (fbm(x / 26, y / 26) - 0.5) * 90 - sea * 62;
      img.data.set([v, v - 1, v - 4, 255], (y * W + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 420; i++) {
    const x = noise(i * 3.7, 1.3) * W * 2 - W / 2;
    const y = noise(2.9, i * 5.1) * H * 2 - H / 2;
    const r = 1.5 + noise(i * 1.9, i * 2.3) ** 5 * 46;
    const hole = g.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r);
    hole.addColorStop(0, "rgba(60,60,66,0.34)");
    hole.addColorStop(0.75, "rgba(90,90,96,0.16)");
    hole.addColorStop(0.9, "rgba(255,255,255,0.4)");
    hole.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = hole;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function moonMaterial() {
  const map = moonTexture();
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 3, roughness: 1 });
}

function moon(): Model {
  const { scene, camera } = base(30, [0, 0, 6.4], [0, 0, 0]);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  scene.add(sun);
  scene.add(mesh(new THREE.SphereGeometry(1.55, 64, 48), moonMaterial()));
  return {
    scene,
    camera,
    pivot: pivot(scene),
    spin: 0.25,
    turnLimit: 3,
    fit: 30,
    update(value) {
      // Nouvelle lune (lumière derrière) → pleine lune (lumière de face).
      const a = (1 - Math.min(value, 1)) * Math.PI * 0.92;
      sun.position.set(-Math.sin(a) * 5, 1, Math.cos(a) * 5);
    },
  };
}

function button(): Model {
  const { scene, camera } = base(30, [0, 4.4, 6.2], [0, 0.1, 0]);
  lights(scene, 0.5, 1.2);
  scene.add(mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.45, 64), glossy(0xf4f4f4), -0.3));
  const ring = mesh(new THREE.TorusGeometry(1.25, 0.12, 16, 64), new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.25 }), -0.05);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);
  const cap = new THREE.Group();
  cap.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.5, 64), glossy(red()), 0.2));
  const dome = mesh(new THREE.SphereGeometry(1.15, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), glossy(red()), 0.45);
  dome.scale.y = 0.32;
  cap.add(dome);
  scene.add(cap);
  return {
    scene,
    camera,
    pivot: pivot(scene),
    float: 0.05,
    fit: 31,
    reflective: true,
    update(value) {
      cap.position.y = -Math.min(value, 1) * 0.3; // 1 = enfoncé
    },
  };
}

function kettlebell(): Model {
  const { scene, camera } = base(30, [0, 0.6, 8], [0, 0.15, 0]);
  lights(scene, 0.5, 1.2);
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.28 });
  scene.add(mesh(new THREE.SphereGeometry(1.3, 64, 48), glossy(red()), -0.25));
  scene.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.25, 48), new THREE.MeshStandardMaterial({ color: 0x1c1c1e }), -1.45));
  scene.add(mesh(new THREE.TorusGeometry(0.82, 0.19, 20, 64, Math.PI), steel, 1.05));
  for (const x of [-0.82, 0.82]) {
    const leg = mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.6, 24), steel, 0.75);
    leg.position.x = x;
    scene.add(leg);
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plate = mesh(new THREE.CircleGeometry(0.68, 48), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), -0.25);
  plate.position.z = 1.31;
  scene.add(plate);
  return {
    scene,
    camera,
    pivot: pivot(scene),
    turnLimit: 0.7,
    fit: 27,
    reflective: true,
    update(_value, label = "0") {
      const g = canvas.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = `#${red().toString(16).padStart(6, "0")}`;
      g.font = "700 120px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, 128, 136);
      texture.needsUpdate = true;
    },
  };
}

export const MODELS: Record<ModelKind, () => Model> = { mountain, glass, moon, button, kettlebell };
