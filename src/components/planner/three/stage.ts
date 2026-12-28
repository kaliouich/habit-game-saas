import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Deux contextes WebGL seulement (les WebView Android les limitent) : chaque
 *  rendu est recopié dans un canvas 2D. Les petits objets animés ont le leur,
 *  pour ne pas payer à chaque image le grand tampon de la montagne. */
type Stage = { renderer: THREE.WebGLRenderer; env: THREE.Texture };
const stages: Partial<Record<"still" | "live", Stage>> = {};

function getStage(kind: "still" | "live") {
  return (stages[kind] ??= (() => {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return { renderer, env };
  })());
}

export interface Model {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** `value` : avancement 0..1 ; `label` : texte peint sur l'objet. */
  update(value: number, label?: string): void;
  reflective?: boolean;
  /** Objet animé ; absent (montagne), l'image reste fixe. */
  pivot?: THREE.Group;
  /** Rotation continue (rad/s) au lieu du balancement. */
  spin?: number;
  float?: number;
  /** Rotation maximale au doigt (rad). */
  turnLimit?: number;
  animate?(time: number, energy: number): void;
  /** Décalage latéral de la caméra (montagne). */
  sway?(offset: number): void;
  /** Champ vertical à garder ; élargi si le canvas est plus haut que large,
   *  pour que l'objet ne soit pas rogné sur les côtés. */
  fit?: number;
  /** Recadrage selon le rapport largeur / hauteur. */
  frame?(aspect: number): void;
}

export function draw(model: Model, canvas: HTMLCanvasElement) {
  const { renderer, env } = getStage(model.pivot ? "live" : "still");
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
  // Le tampon ne fait que grandir : le redimensionner à chaque image coûte cher.
  const gl = renderer.domElement;
  if (gl.width < w || gl.height < h) renderer.setSize(Math.max(gl.width, w), Math.max(gl.height, h), false);
  renderer.setViewport(0, 0, w, h);
  renderer.render(model.scene, model.camera);
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(gl, 0, gl.height - h, w, h, 0, 0, w, h);
}
