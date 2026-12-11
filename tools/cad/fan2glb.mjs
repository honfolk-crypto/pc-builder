// Turn a maker's fan STEP file into the small .glb the 3D view loads. See docs/CAD_MODELS.md.
// Usage (from tools/cad, after npm install there): node fan2glb.mjs in.stp out.glb [keep-ratio, default 0.2]
import fs from 'fs';
import { createRequire } from 'module';
const req = createRequire(import.meta.url);
const occtInit = req('occt-import-js');
const { Document, NodeIO } = req('@gltf-transform/core');
const { EXTMeshoptCompression, KHRMeshQuantization } = req('@gltf-transform/extensions');
const { weld, simplify, quantize, meshopt, dedup, prune } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder } = req('meshoptimizer');

const [inp, out, ratioArg] = process.argv.slice(2);
const ratio = Number(ratioArg ?? 0.2);
const occt = await occtInit();
const r = occt.ReadStepFile(new Uint8Array(fs.readFileSync(inp)), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.003, angularDeflection: 0.5 });
if (!r.success) throw new Error('read failed');
const chromax = /chromax|iPPC/i.test(inp);
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene('fan');
const mats = new Map();
const matFor = (rgb, name) => {
  const k = rgb.map((v) => v.toFixed(3)).join(',');
  if (!mats.has(k)) mats.set(k, doc.createMaterial(name).setBaseColorFactor([...rgb.map(toLin), 1]).setRoughnessFactor(0.6).setMetallicFactor(0).setDoubleSided(true));
  return mats.get(k);
};
const frame = scene, rotor = scene;
// Find the fan axis (the frame's thinnest side) and which end the outlet is (the label sits on the outlet hub).
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], lab = [0, 0, 0];
let labN = 0;
for (const m of r.meshes) {
  const p = m.attributes.position.array;
  const isLab = /label/i.test(m.name);
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    if (isLab) { lab[k] += p[i + k]; if (k === 0) labN++; }
    else if (/frame/i.test(m.name)) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); }
  }
}
const ext = [0, 1, 2].map((k) => hi[k] - lo[k]);
const ax = ext.indexOf(Math.min(...ext));
const mid = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
const sgn = labN && lab[ax] / labN < mid[ax] ? -1 : 1;
const [u, v] = [[1, 2], [2, 0], [0, 1]][ax];
// Proper rotation taking the axis to z with the outlet at +z, centred on the frame.
const tf = (p, i, c) => [sgn * (p[i + u] - c[u]), p[i + v] - c[v], sgn * (p[i + ax] - c[ax])];
const minY = lo[ax], maxY = hi[ax];
const groups = new Map();
for (const m of r.meshes) {
  const isRotor = /impeller/i.test(m.name);
  const isLabel = /label/i.test(m.name);
  let rgb = m.color;
  if (!rgb) rgb = isLabel ? (chromax ? [0.12, 0.12, 0.12] : [0.55, 0.42, 0.32]) : (chromax ? [0.01, 0.01, 0.01] : [0.13, 0.03, 0.02]);
  const key = (isRotor ? 'r' : 'f') + rgb.map((v) => v.toFixed(3)).join(',');
  if (!groups.has(key)) groups.set(key, { isRotor, isLabel, rgb, pos: [], idx: [] });
  const g = groups.get(key); g.nor ??= [];
  const src = m.attributes.position.array;
  const base = g.pos.length / 3;
  // CAD axis is y with the outlet (label, struts) at low y. Ours: axis z, air towards +z, centred.
  for (let i = 0; i < src.length; i += 3) g.pos.push(...tf(src, i, mid));
  const n = m.attributes.normal.array;
  for (let i = 0; i < n.length; i += 3) g.nor.push(...tf(n, i, [0, 0, 0]));
  for (const k of m.index.array) g.idx.push(k + base);
}
for (const g of groups.values()) {
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.pos)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.nor)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.idx)).setBuffer(buf))
    .setMaterial(matFor(g.rgb, g.isRotor ? 'blades' : g.isLabel ? 'label' : 'frame'));
  scene.addChild(doc.createNode(g.isRotor ? 'rotor' : 'part').setMesh(doc.createMesh().addPrimitive(prim)));
}
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
await doc.transform(
  dedup(),
  weld({ tolerance: 0.0005 }),
  simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002, lockBorder: false }),
);
// Normals: recompute in the viewer (flat CAD faces look fine with computeVertexNormals on a welded mesh).
await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 8 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
doc.createExtension(KHRMeshQuantization).setRequired(true);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
fs.writeFileSync(out, await io.writeBinary(doc));
let tris = 0; for (const me of doc.getRoot().listMeshes()) for (const p of me.listPrimitives()) tris += p.getIndices().getCount() / 3;
const names = doc.getRoot().listNodes().map((n) => n.getName());
console.error(out.split('/').pop(), 'tris', tris, 'bytes', fs.statSync(out).size, 'nodes', names.join(','), 'size', ext.map((e) => e.toFixed(1)).join('x'), 'axis', ax, sgn);
