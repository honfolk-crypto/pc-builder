import * as THREE from 'three';

/** How the AI photo is staged. "view" keeps the angle on screen; the studio looks use a fixed product-shot pose. */
export type PhotoLook = 'studio-light' | 'studio-dark' | 'view';

/**
 * The pose product photographers use for a PC case: the front corner nearest the glass side, camera a little above the
 * middle of the case, and a long lens so the case keeps straight lines (direction in model space, +x front, +z glass).
 */
export const STUDIO_DIR = new THREE.Vector3(0.6, 0.14, 0.79).normalize();
const STUDIO_FOV = 20;

/**
 * Draw a reference picture for the image model in the studio pose: the case filling about 85% of a portrait frame,
 * on a pale or dark backdrop, with guides hidden. Leaves the on-screen camera, size and background as they were.
 * The model takes reference pictures under 512 × 512, so the long side is 504 px.
 */
export function studioReference(
  renderer: THREE.WebGLRenderer,
  root: THREE.Scene,
  model: THREE.Object3D,
  look: Exclude<PhotoLook, 'view'>,
  /** The build's one RGB colour, if it has one, and the strips (memory, card) drawn in rainbow, which then take it. */
  accent?: { colour: string; strips: THREE.MeshStandardMaterial[] },
): HTMLCanvasElement {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  // Portrait for towers, square-ish for wide cases such as cube cases and small form factor ones.
  const aspect = THREE.MathUtils.clamp((size.x * 0.5 + size.z * 0.86) / size.y, 0.72, 1.25);
  const h = 504;
  const w = Math.round(h * aspect);
  const cam = new THREE.PerspectiveCamera(STUDIO_FOV, aspect, 10, 20000);

  // Fit the eight corners of the case inside 85% of the frame.
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
  );
  let dist = (Math.max(size.x, size.y, size.z) / 2 / Math.tan(THREE.MathUtils.degToRad(STUDIO_FOV / 2))) * 1.4;
  for (let pass = 0; pass < 4; pass++) {
    cam.position.copy(centre).addScaledVector(STUDIO_DIR, dist);
    cam.lookAt(centre);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    let ext = 0;
    for (const c of corners) {
      const p = c.clone().project(cam);
      ext = Math.max(ext, Math.abs(p.x), Math.abs(p.y));
    }
    dist *= ext / 0.85;
  }
  cam.position.copy(centre).addScaledVector(STUDIO_DIR, dist);
  cam.lookAt(centre);

  const guides: THREE.Object3D[] = [];
  model.traverse((o) => {
    if (o.userData.guide && o.visible) guides.push(o);
  });
  guides.forEach((o) => (o.visible = false));
  // RGB and screens glow harder than on screen, so the image model reads them as the main light inside the case.
  const lit = new Map<THREE.MeshStandardMaterial, number>();
  model.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
      const sm = m as THREE.MeshStandardMaterial;
      if (sm.emissive && !lit.has(sm) && sm.emissive.r + sm.emissive.g + sm.emissive.b > 0.15) lit.set(sm, sm.emissiveIntensity);
    }
  });
  lit.forEach((v, m) => (m.emissiveIntensity = v * 2.2));
  const tinted = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  for (const m of accent?.strips ?? []) tinted.set(m, m.emissive.clone());
  tinted.forEach((_, m) => m.emissive.set(accent!.colour));
  const blades = new Map<THREE.MeshStandardMaterial, [THREE.Color, number]>();
  model.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && !Array.isArray(m) && typeof m.userData?.glow === 'string' && !blades.has(m)) {
      blades.set(m, [m.emissive.clone(), m.emissiveIntensity]);
      m.emissive.set(m.userData.glow);
      m.emissiveIntensity = 0.9;
    }
  });
  const bg = root.background;
  const exposure = renderer.toneMappingExposure;
  const ratio = renderer.getPixelRatio();
  const was = renderer.getSize(new THREE.Vector2());
  root.background = new THREE.Color(look === 'studio-light' ? '#eceef1' : '#101216');
  // A little brighter than on screen, so the parts behind the glass read clearly in the small picture.
  renderer.toneMappingExposure = exposure * 1.15;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.render(root, cam);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')!.drawImage(renderer.domElement, 0, 0, w, h);
  renderer.setPixelRatio(ratio);
  renderer.setSize(was.x, was.y, false);
  renderer.toneMappingExposure = exposure;
  root.background = bg;
  lit.forEach((v, m) => (m.emissiveIntensity = v));
  tinted.forEach((c, m) => m.emissive.copy(c));
  blades.forEach(([c, v], m) => {
    m.emissive.copy(c);
    m.emissiveIntensity = v;
  });
  guides.forEach((o) => (o.visible = true));
  return out;
}
