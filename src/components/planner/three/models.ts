import * as THREE from "three";
import type { Model } from "./stage";

export type ModelKind = "mountain" | "glass" | "moon" | "button" | "kettlebell";

const RED = 0xe4002b;

function base(fov: number, position: [number, number, number], lookAt: [number, number, number]) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  camera.position.set(...position);
  camera.lookAt(...lookAt);
  return { scene, camera };
}

function lights(scene: THREE.Scene, sky = 0.9, sun = 1.6) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd89a9a, sky));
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

function mountain(): Model {
  const { scene, camera } = base(34, [0, 5.5, 27], [0, 5.2, 0]);
  const flat = new THREE.PlaneGeometry(64, 24, 260, 110);
  flat.rotateX(-Math.PI / 2);
  const pos = flat.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const peak = (cx: number, h: number, r: number) => h * Math.max(0, 1 - Math.hypot(x - cx, (z + 3) * 1.3) / r) ** 1.35;
    const massif = Math.max(peak(-8.5, 12.5, 12), peak(14, 5.2, 10), peak(3, 3.2, 9), peak(-22, 4.5, 9));
    const rough = ridge(x * 0.28, z * 0.28);
    pos.setY(i, massif * (0.62 + rough * 0.6) + rough * 1.3 - 1.4);
  }
  const geometry = flat.toNonIndexed();
  geometry.computeVertexNormals();
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const snow = new THREE.Color(0xffe2dc);
  const rock = new THREE.Color(0x2e1a1f);
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const steep = 1 - n.getY(i);
    const bare = steep + noise(x * 1.1, z * 1.1) * 0.5 > 0.68 && p.getY(i) > 0.9;
    const c = bare ? rock : snow;
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })));
  scene.fog = new THREE.Fog(0xffc9c2, 24, 46);
  lights(scene, 1.0, 2.2);
  return { scene, camera, update() {} };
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
  scene.add(water);
  return {
    scene,
    camera,
    reflective: true,
    update(value) {
      const h = Math.min(value, 1) * (H - 0.45);
      water.visible = h > 0.01;
      water.geometry.dispose();
      water.geometry = new THREE.CylinderGeometry(radius(h + 0.2) - 0.05, radius(0.2) - 0.05, Math.max(h, 0.01), 48);
      water.position.y = -H / 2 + 0.2 + h / 2;
    },
  };
}

function moonTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(512, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const v = 150 + noise(x / 40, y / 40) * 70 + noise(x / 11, y / 11) * 35;
      img.data.set([v, v, v + 3, 255], (y * 512 + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 70; i++) {
    const x = noise(i * 3.7, 1.3) * 1024 - 256;
    const y = noise(2.9, i * 5.1) * 512 - 128;
    const r = 3 + noise(i * 1.9, i * 2.3) ** 3 * 34;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = "rgba(70,70,76,0.22)";
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.3)";
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function moon(): Model {
  const { scene, camera } = base(30, [0, 0, 6.4], [0, 0, 0]);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  scene.add(sun);
  scene.add(mesh(new THREE.SphereGeometry(1.55, 64, 48), new THREE.MeshStandardMaterial({ map: moonTexture(), roughness: 1 })));
  return {
    scene,
    camera,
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
  cap.add(mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.5, 64), glossy(RED), 0.2));
  const dome = mesh(new THREE.SphereGeometry(1.15, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), glossy(RED), 0.45);
  dome.scale.y = 0.32;
  cap.add(dome);
  scene.add(cap);
  return {
    scene,
    camera,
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
  scene.add(mesh(new THREE.SphereGeometry(1.3, 64, 48), glossy(RED), -0.25));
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
    fit: 27,
    reflective: true,
    update(_value, label = "0") {
      const g = canvas.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#e4002b";
      g.font = "700 120px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, 128, 136);
      texture.needsUpdate = true;
    },
  };
}

export const MODELS: Record<ModelKind, () => Model> = { mountain, glass, moon, button, kettlebell };
