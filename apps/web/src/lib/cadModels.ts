/**
 * Detailed 3D models made from CAD files that part makers publish for free. Each one is converted to a small,
 * compressed .glb in `apps/web/public/models/` (see docs/CAD_MODELS.md for the sources, licences and how to add more).
 *
 * The 3D view stays synchronous: `cadModel()` returns a model only once it has been loaded, and the drawn shapes are
 * used until then (and for every part without a model). `loadCadModel()` fetches one in the background.
 *
 * Fan models use the same local frame as `fanModel.ts`: axis z, air towards +z, centred on the origin, sizes in mm.
 * The impeller is the node named `rotor`, so it can spin.
 */
import * as THREE from 'three';

export interface CadEntry {
  /** File under public/models/. */
  file: string;
  /** Nominal fan size in mm (the mount it fits). */
  size: number;
}

/** Catalogue slug -> model. Colour and pack versions of one fan share the maker's model for that look. */
export const CAD_MODELS: Record<string, CadEntry> = {
  'fan-noctua-nf-a12x25-pwm': { file: 'fans/noctua-nf-a12x25.glb', size: 120 },
  'fan-noctua-nf-a12x25-pwm-chromax-black-swap': { file: 'fans/noctua-nf-a12x25-chromax.glb', size: 120 },
  'fan-noctua-nf-a12x25-g2-pwm': { file: 'fans/noctua-nf-a12x25-g2.glb', size: 120 },
  'fan-noctua-nf-a12x25-g2-pwm-sx2-pp-2-pack': { file: 'fans/noctua-nf-a12x25-g2.glb', size: 120 },
  'fan-noctua-nf-a12x25-g2-pwm-chromax-black': { file: 'fans/noctua-nf-a12x25-g2-chromax.glb', size: 120 },
  'fan-noctua-nf-a12x15-pwm': { file: 'fans/noctua-nf-a12x15.glb', size: 120 },
  'fan-noctua-nf-a12x15-pwm-chromax-black-swap': { file: 'fans/noctua-nf-a12x15-chromax.glb', size: 120 },
  'fan-noctua-nf-a14-pwm': { file: 'fans/noctua-nf-a14.glb', size: 140 },
  'fan-noctua-nf-a14-pwm-chromax-black-swap': { file: 'fans/noctua-nf-a14-chromax.glb', size: 140 },
  'fan-noctua-nf-a14-industrialppc-3000-pwm': { file: 'fans/noctua-nf-a14-ippc.glb', size: 140 },
  'fan-noctua-nf-a14x25-g2-pwm': { file: 'fans/noctua-nf-a14x25-g2.glb', size: 140 },
  'fan-noctua-nf-a14x25-g2-pwm-sx2-pp-2-pack': { file: 'fans/noctua-nf-a14x25-g2.glb', size: 140 },
  'fan-noctua-nf-a14x25-g2-pwm-chromax-black': { file: 'fans/noctua-nf-a14x25-g2-chromax.glb', size: 140 },
  'fan-noctua-nf-a15-pwm': { file: 'fans/noctua-nf-a15.glb', size: 140 },
  'fan-noctua-nf-f12-pwm': { file: 'fans/noctua-nf-f12.glb', size: 120 },
  'fan-noctua-nf-f12-pwm-chromax-black-swap': { file: 'fans/noctua-nf-f12-chromax.glb', size: 120 },
  'fan-noctua-nf-f12-industrialppc-3000-pwm': { file: 'fans/noctua-nf-f12-ippc.glb', size: 120 },
  'fan-noctua-nf-p12-redux-1300-pwm': { file: 'fans/noctua-nf-p12-redux.glb', size: 120 },
  'fan-noctua-nf-p12-redux-1700-pwm': { file: 'fans/noctua-nf-p12-redux.glb', size: 120 },
  'fan-noctua-nf-p14s-redux-1200-pwm': { file: 'fans/noctua-nf-p14s-redux.glb', size: 140 },
  'fan-noctua-nf-p14s-redux-1500-pwm': { file: 'fans/noctua-nf-p14s-redux.glb', size: 140 },
  'fan-noctua-nf-s12a-pwm': { file: 'fans/noctua-nf-s12a.glb', size: 120 },
  'fan-noctua-nf-s12a-pwm-chromax-black-swap': { file: 'fans/noctua-nf-s12a-chromax.glb', size: 120 },
};

const loaded = new Map<string, THREE.Group>();
const pending = new Map<string, Promise<THREE.Group | null>>();

/** The loaded model for a part, or null if it has none or it is not loaded yet. Clone it before adding to a scene. */
export function cadModel(slug: string | undefined | null): THREE.Group | null {
  const e = slug ? CAD_MODELS[slug] : undefined;
  return e ? (loaded.get(e.file) ?? null) : null;
}

/** Whether a part has a model that still needs loading. */
export function needsCadLoad(slug: string | undefined | null): boolean {
  const e = slug ? CAD_MODELS[slug] : undefined;
  return !!e && !loaded.has(e.file);
}

/** Load a part's model (once). Resolves to null when there is none or loading failed; the drawn shape is kept then. */
export function loadCadModel(slug: string | undefined | null): Promise<THREE.Group | null> {
  const e = slug ? CAD_MODELS[slug] : undefined;
  if (!e) return Promise.resolve(null);
  const have = loaded.get(e.file);
  if (have) return Promise.resolve(have);
  let p = pending.get(e.file);
  if (!p) {
    p = (async () => {
      try {
        // The loader and decoder are only fetched by builds that use a model.
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('three/examples/jsm/libs/meshopt_decoder.module.js'),
        ]);
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
        const gltf = await loader.loadAsync(`${base}models/${e.file}`);
        const g = gltf.scene;
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            const mt = m.material as THREE.MeshStandardMaterial;
            mt.side = THREE.DoubleSide;
          }
        });
        loaded.set(e.file, g);
        return g;
      } catch (err) {
        console.warn('3D model failed to load, keeping the drawn shape', e.file, err);
        return null;
      } finally {
        pending.delete(e.file);
      }
    })();
    pending.set(e.file, p);
  }
  return p;
}

/** Nominal size of a part's model, if it has one. */
export function cadSize(slug: string | undefined | null): number | null {
  const e = slug ? CAD_MODELS[slug] : undefined;
  return e ? e.size : null;
}
