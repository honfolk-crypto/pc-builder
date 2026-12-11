import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { api, ApiError } from '../api';
import type { SceneInput } from '../lib/renderSvg';
import { buildPcModel, caseLook, describeBuild, type PcModel, type Scene3dOptions } from '../lib/scene3d';

type View = 'three-quarter' | 'glass' | 'front' | 'back' | 'top' | 'other-side';
const VIEWS: { id: View; label: string; dir: [number, number, number] }[] = [
  { id: 'three-quarter', label: '3/4', dir: [0.62, 0.32, 0.72] },
  { id: 'glass', label: 'Glass side', dir: [0, 0.04, 1] },
  { id: 'front', label: 'Front', dir: [1, 0.06, 0] },
  { id: 'back', label: 'Back', dir: [-1, 0.06, 0] },
  { id: 'top', label: 'Top', dir: [0.001, 1, 0.12] },
  { id: 'other-side', label: 'Other side', dir: [0, 0.04, -1] },
];

interface Props {
  scene: SceneInput;
}

/** A 3D model of the build that can be turned to any angle, with an optional AI photo of the current view. */
export default function Viewer3D({ scene }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    root: THREE.Scene;
    model: PcModel | null;
    goal: THREE.Vector3 | null;
    spin: boolean;
    dist: number;
  } | null>(null);
  // Colour and side panel of the chosen case, picked from the ones it is sold with. Reset when the case changes.
  const [look, setLook] = useState<{ slug?: string; colour: number; side?: Scene3dOptions['side'] }>({ colour: 0 });
  const caseSlug = scene.case?.slug;
  const L = scene.case ? caseLook(scene.case) : null;
  // Fans on a bracket that needs the mesh side panel (Fractal North) show that panel until another is picked.
  const meshFans = !!scene.case?.specs.zones.some((z) => z.need === 'mesh' && scene.fans[z.id]?.slots.some((f) => f.on));
  const autoSide: Scene3dOptions['side'] = meshFans && L?.sd.includes('mesh') ? 'mesh' : undefined;
  const finish: Pick<Scene3dOptions, 'colour' | 'side'> = look.slug === caseSlug ? { colour: look.colour, side: look.side ?? autoSide } : { colour: 0, side: autoSide };
  const shownSide = L && (finish.side && L.sd.includes(finish.side) ? finish.side : L.sd[0]);
  const [airflow, setAirflow] = useState(false);
  const [turn, setTurn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ai, setAi] = useState<{ busy: boolean; image?: string; error?: string }>({ busy: false });

  // Set up the renderer once.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const root = new THREE.Scene();
    root.background = new THREE.Color('#0d0f14');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    root.environment = envTex;
    // The room light is soft fill only, so dark parts stay dark and lit parts and RGB stand out, as in a photo.
    root.environmentIntensity = 0.4;
    root.add(new THREE.HemisphereLight('#dfe6ff', '#1a1c22', 0.6));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(500, 900, 700);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -500, right: 500, top: 500, bottom: -500, near: 10, far: 3000 });
    key.shadow.bias = -0.0005;
    root.add(key);
    const fill = new THREE.DirectionalLight('#9fb4ff', 0.6);
    fill.position.set(-600, 200, -400);
    root.add(fill);
    // Light inside the case so the parts show through the glass.
    const inside = new THREE.PointLight('#ffffff', 2.6, 0, 0);
    inside.name = 'inside';
    root.add(inside);

    const floorGeo = new THREE.PlaneGeometry(4000, 4000);
    const floor = new THREE.Mesh(floorGeo, new THREE.ShadowMaterial({ opacity: 0.45 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = 'floor';
    root.add(floor);

    const camera = new THREE.PerspectiveCamera(32, 1, 10, 10000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 250;
    controls.maxDistance = 3500;
    controls.addEventListener('start', () => {
      if (ctx.current) ctx.current.goal = null;
    });
    ctx.current = { renderer, camera, controls, root, model: null, goal: null, spin: false, dist: 1500 };

    const resize = () => {
      const w = el.clientWidth;
      const h = Math.round(w * 0.85);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const c = ctx.current!;
      if (c.goal) {
        // Glide towards the chosen view.
        camera.position.lerp(c.goal, 0.12);
        if (camera.position.distanceTo(c.goal) < 2) c.goal = null;
      }
      if (c.model) {
        if (c.spin) for (const r of c.model.rotors) r.rotation.z += dt * 18 * (r.userData.dir ?? 1);
        const hue = (now / 4000) % 1;
        for (const m of c.model.rainbow) m.emissive.setHSL(hue, 1, 0.5);
      }
      controls.update();
      renderer.render(root, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      ctx.current?.model?.dispose();
      envTex.dispose();
      pmrem.dispose();
      floorGeo.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      ctx.current = null;
    };
  }, []);

  // Rebuild the model when the build changes.
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const first = !c.model;
    if (c.model) {
      c.root.remove(c.model.group);
      c.model.dispose();
    }
    const m = buildPcModel(scene, { ...finish, airflow });
    c.model = m;
    c.root.add(m.group);
    const [D, H, W] = m.size;
    c.root.getObjectByName('floor')!.position.y = -H / 2 - 0.5;
    c.root.getObjectByName('inside')!.position.set(0, H * 0.15, W * 0.1);
    const glow = scene.fans && Object.values(scene.fans).flatMap((z) => z.slots).find((f) => f.on && f.rgb === 'static');
    (c.root.getObjectByName('inside') as THREE.PointLight).color.set(glow ? glow.glow : '#ffffff').lerp(new THREE.Color('#ffffff'), 0.6);
    c.dist = Math.hypot(D, H, W) * 1.9;
    c.controls.target.set(0, 0, 0);
    if (first) {
      const v = VIEWS[0]!.dir;
      c.camera.position.set(v[0], v[1], v[2]).normalize().multiplyScalar(c.dist);
    }
  }, [scene, finish.colour, finish.side, airflow]);

  useEffect(() => {
    if (ctx.current) ctx.current.spin = scene.spin;
  }, [scene.spin]);
  useEffect(() => {
    if (!ctx.current) return;
    ctx.current.controls.autoRotate = turn;
    ctx.current.controls.autoRotateSpeed = 2;
  }, [turn]);

  const go = (v: (typeof VIEWS)[number]) => {
    const c = ctx.current;
    if (!c) return;
    setTurn(false);
    c.goal = new THREE.Vector3(...v.dir).normalize().multiplyScalar(c.dist);
  };

  const savePicture = () => {
    const c = ctx.current;
    if (!c) return;
    c.renderer.render(c.root, c.camera);
    const a = document.createElement('a');
    a.href = c.renderer.domElement.toDataURL('image/png');
    a.download = 'my-pc-build.png';
    a.click();
  };

  /** Send a small copy of the current view to the AI image model, which redraws it as a photo. */
  const aiPhoto = async () => {
    const c = ctx.current;
    if (!c || !scene.case) return;
    setAi({ busy: true });
    try {
      c.renderer.render(c.root, c.camera);
      const src = c.renderer.domElement;
      // The model takes reference images under 512 × 512.
      const k = 500 / Math.max(src.width, src.height);
      const cv = document.createElement('canvas');
      cv.width = Math.round(src.width * k);
      cv.height = Math.round(src.height * k);
      cv.getContext('2d')!.drawImage(src, 0, 0, cv.width, cv.height);
      const res = await api.aiRender(cv.toDataURL('image/jpeg', 0.9), describeBuild(scene, finish), src.width / src.height);
      setAi({ busy: false, image: res.image });
    } catch (e) {
      const msg =
        e instanceof ApiError && e.status === 503
          ? 'AI photos are not switched on for this site yet. The site owner needs to add a free Cloudflare key (see docs/AI_RENDER.md).'
          : e instanceof ApiError && e.status === 429
            ? 'Too many AI photos in a short time. Please wait a minute and try again.'
            : 'The AI photo could not be made just now. Please try again in a minute.';
      setAi({ busy: false, error: msg });
    }
  };

  if (failed) return <p className="hint">This browser can't show 3D graphics (WebGL is turned off or not supported). The flat view still works.</p>;

  return (
    <div>
      <div ref={host} className="stage three" aria-label="3D model of the build. Drag to turn it, scroll or pinch to zoom." />
      <div className="row views" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        {VIEWS.map((v) => (
          <button key={v.id} onClick={() => go(v)}>{v.label}</button>
        ))}
        <button className={turn ? 'on' : ''} onClick={() => setTurn((t) => !t)}>Turntable: {turn ? 'on' : 'off'}</button>
      </div>
      <div className="row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
        {L?.col.map(([name, hex], i) => (
          <button key={name} className={(finish.colour ?? 0) === i ? 'on' : ''} title={`Show the ${name.toLowerCase()} version`} onClick={() => setLook({ slug: caseSlug, colour: i, side: finish.side })}>
            <span className="swatch" style={{ background: hex }} aria-hidden="true" />
            {name}
          </button>
        ))}
        {L && L.sd.length > 1 &&
          L.sd.map((sd) => (
            <button key={sd} className={shownSide === sd ? 'on' : ''} onClick={() => setLook({ slug: caseSlug, colour: finish.colour ?? 0, side: sd })}>
              {sd === 'glass' ? 'Glass side' : sd === 'mesh' ? 'Mesh side' : 'Solid side'}
            </button>
          ))}
        <button className={airflow ? 'on' : ''} onClick={() => setAirflow((a) => !a)}>Airflow arrows</button>
        <button onClick={savePicture}>Save picture</button>
      </div>
      <p className="hint" style={{ margin: '8px 0 0' }}>
        Drag to turn the build, scroll or pinch to zoom. Built to scale from published sizes; parts makers don't publish (card height, cooler fins) use typical sizes.
      </p>
      <button className="pri" style={{ marginTop: 10, width: '100%' }} disabled={ai.busy || !scene.case} onClick={aiPhoto}>
        {ai.busy ? 'Making an AI photo of this view…' : '✨ Make a realistic AI photo of this view'}
      </button>
      {ai.error && <p className="chk bad" style={{ marginTop: 8 }}>{ai.error}</p>}
      {ai.image && (
        <figure style={{ margin: '10px 0 0' }}>
          <img src={ai.image} alt="AI-generated photo of the build from the current angle" style={{ width: '100%', borderRadius: 10 }} />
          <figcaption className="hint small">
            AI impression of the view above. It can get small details wrong, so the 3D model is the one to trust for fit. <a href={ai.image} download="my-pc-build-ai.jpg">Download</a>
          </figcaption>
        </figure>
      )}
    </div>
  );
}
