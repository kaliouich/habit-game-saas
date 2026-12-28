import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Un seul contexte WebGL pour tous les objets : chaque rendu est recopié dans
 *  un canvas 2D. Les WebView Android limitent le nombre de contextes, et rien
 *  n'est animé en continu, donc une copie par changement suffit. */
let renderer: THREE.WebGLRenderer | null = null;
let env: THREE.Texture | null = null;

function getStage() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }
  return { renderer, env: env! };
}

export interface Model {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** `value` : avancement 0..1 ; `label` : texte peint sur l'objet. */
  update(value: number, label?: string): void;
  reflective?: boolean;
  /** Champ vertical à garder ; élargi si le canvas est plus haut que large,
   *  pour que l'objet ne soit pas rogné sur les côtés. */
  fit?: number;
  /** Recadrage selon le rapport largeur / hauteur. */
  frame?(aspect: number): void;
}

export function draw(model: Model, canvas: HTMLCanvasElement) {
  const { renderer, env } = getStage();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * ratio);
  const h = Math.round(canvas.clientHeight * ratio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  model.scene.environment = model.reflective ? env : null;
  model.camera.aspect = w / h;
  if (model.fit) {
    const half = Math.tan(THREE.MathUtils.degToRad(model.fit / 2));
    model.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / Math.min(1, w / h)));
  }
  model.frame?.(w / h);
  model.camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  renderer.render(model.scene, model.camera);
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, 0);
}
