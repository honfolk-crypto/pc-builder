/**
 * Geometry for a case fan, built to look like a real one: a frame of two square flanges (rounded corners, screw holes)
 * joined by a round duct, a motor hub held by struts on the outlet side, and swept, twisted blades.
 *
 * Local frame: the fan's axis is z, air flows towards +z (in at the open blade side, out past the struts), and the
 * fan is centred on the origin, `depth` mm deep. The rotor turns about z.
 */
import * as THREE from 'three';

export interface FanGeometry {
  /** Front and back flanges, duct and corner posts, merged. */
  frame: THREE.BufferGeometry;
  /** Struts and the motor housing on the outlet side. */
  stator: THREE.BufferGeometry;
  /** One blade; copies are turned about z. */
  blade: THREE.BufferGeometry;
  /** The hub the blades grow from, with a domed cap at the inlet. */
  hub: THREE.BufferGeometry;
  /** Thin ring round the duct for RGB fans. */
  ring: THREE.BufferGeometry;
  blades: number;
  radius: number;
  depth: number;
}

/** Points on a rounded square of half-width h and corner radius r, for a Shape. */
export function roundedSquare(h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(h, h - r);
  s.absarc(h - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-h + r, h);
  s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-h, -h + r);
  s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Small local merge so this module needs nothing from three/examples.
  const geos = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of geos) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    const p = g.getAttribute('position');
    const q = g.getAttribute('normal');
    pos.set(p.array as Float32Array, o * 3);
    nor.set(q.array as Float32Array, o * 3);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const g of parts) g.dispose();
  for (const g of geos) g.dispose();
  return out;
}

/**
 * One blade as a thin twisted surface. It runs from the hub (rh) to just inside the duct (rt). Across its chord it is
 * pitched steeply near the hub and flatter at the tip, and its centre line sweeps forward in the direction of spin,
 * as on current case fans. Seen face-on while spinning it reads as a blur of overlapping curved blades, not petals.
 */
export function bladeGeometry(rh: number, rt: number, depth: number, n: number): THREE.BufferGeometry {
  const U = 14;
  const V = 8;
  const th = 0.9; // half thickness, mm
  const spacing = (Math.PI * 2) / n;
  const pos: number[] = [];
  const idx: number[] = [];
  // Two skins (inlet and outlet side) so the blade has some body and shades well from both sides.
  for (const skin of [-1, 1]) {
    for (let i = 0; i <= U; i++) {
      const u = i / U;
      const r = rh + (rt - rh) * u;
      // Chord as an angle: narrow at the root, widest just before the rounded tip.
      const taper = Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI * 0.5) * (u > 0.9 ? 1 - ((u - 0.9) / 0.1) ** 2 * 0.35 : 1);
      const chord = spacing * (0.55 + 0.33 * u) * taper;
      const sweep = 0.42 * u ** 1.6;
      // Axial depth the blade covers across its chord: steep at the root, flatter at the tip.
      const pitch = depth * (0.62 - 0.3 * u);
      for (let j = 0; j <= V; j++) {
        const v = j / V - 0.5;
        // A little camber: the middle of the chord bows towards the inlet.
        const camber = (1 - 4 * v * v) * depth * 0.06;
        const a = sweep + v * chord;
        // Leading edge (v = +0.5, ahead in the direction of spin) towards the inlet, so turning about +z pushes air to +z.
        const z = -v * pitch - camber + skin * th;
        pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
      }
    }
  }
  const row = V + 1;
  const skinN = (U + 1) * row;
  for (let s = 0; s < 2; s++) {
    const base = s * skinN;
    for (let i = 0; i < U; i++) {
      for (let j = 0; j < V; j++) {
        const a = base + i * row + j;
        const b = a + row;
        if (s === 0) idx.push(a, a + 1, b, b, a + 1, b + 1);
        else idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  // Close the edges between the two skins.
  const edge = (a: number, b: number) => idx.push(a, b, a + skinN, b, b + skinN, a + skinN);
  for (let i = 0; i < U; i++) {
    edge(i * row + V, (i + 1) * row + V);
    edge((i + 1) * row, i * row);
  }
  for (let j = 0; j < V; j++) edge(U * row + j + 1, U * row + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Build the parts of a fan of this size (mm). `bare` leaves out the square frame (fans inside a graphics card shroud). */
export function fanGeometry(size: number, depth = 25, bare = false): FanGeometry {
  const h = size / 2;
  const radius = h - 2.5;
  const flange = Math.max(2.5, depth * 0.14);
  const n = size >= 110 ? 9 : 7;

  const parts: THREE.BufferGeometry[] = [];
  if (!bare) {
    // Flanges: rounded square with the round opening and four screw holes.
    const sh = roundedSquare(h, size * 0.085);
    const open = new THREE.Path();
    open.absarc(0, 0, radius, 0, Math.PI * 2, true);
    sh.holes.push(open);
    const hole = size * 0.38;
    for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      const p = new THREE.Path();
      p.absarc(x * hole * 1.07, y * hole * 1.07, 2.2, 0, Math.PI * 2, true);
      sh.holes.push(p);
    }
    for (const zc of [-depth / 2, depth / 2 - flange]) {
      const f = new THREE.ExtrudeGeometry(sh, { depth: flange, bevelEnabled: false, curveSegments: 24 });
      f.translate(0, 0, zc);
      parts.push(f);
    }
    // Corner posts between the flanges.
    const postR = size * 0.06;
    for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      const p = new THREE.CylinderGeometry(postR, postR, depth - 2 * flange, 12);
      p.rotateX(Math.PI / 2);
      p.translate(x * (h - postR - 1), y * (h - postR - 1), 0);
      parts.push(p);
    }
  }
  // Round duct round the blades, open at both ends and seen from inside too.
  const duct = new THREE.CylinderGeometry(radius + 1.2, radius + 1.2, bare ? depth * 0.5 : depth - 0.2, 48, 1, true);
  duct.rotateX(Math.PI / 2);
  parts.push(duct);
  const frame = merge(parts);

  // Stator on the outlet side: a shallow motor cup and three or four struts out to the duct.
  const hubR = radius * 0.31;
  const sParts: THREE.BufferGeometry[] = [];
  const cup = new THREE.CylinderGeometry(hubR * 0.98, hubR * 0.98, 4, 32);
  cup.rotateX(Math.PI / 2);
  cup.translate(0, 0, depth / 2 - 3);
  sParts.push(cup);
  const struts = bare ? 3 : 4;
  for (let i = 0; i < struts; i++) {
    const len = radius + 1 - hubR;
    const s = new THREE.BoxGeometry(len, size * 0.035, 3);
    s.translate(hubR + len / 2, 0, depth / 2 - 2.5);
    s.rotateZ((i / struts) * Math.PI * 2 + Math.PI / 4);
    sParts.push(s);
  }
  const stator = merge(sParts);

  const blade = bladeGeometry(hubR - 0.5, radius - 1, Math.min(depth * 0.7, 18), n);
  blade.translate(0, 0, -1);

  // Hub: a short cylinder with a gently domed cap facing the inlet.
  const body = new THREE.CylinderGeometry(hubR, hubR, Math.min(depth - 8, 16), 40);
  body.rotateX(Math.PI / 2);
  const dome = new THREE.SphereGeometry(hubR, 40, 12, 0, Math.PI * 2, 0, Math.PI * 0.22);
  // The sphere cap points up +y; turn it to face -z (the inlet) and pull it back to sit on the hub.
  dome.rotateX(-Math.PI / 2);
  const capH = hubR * (1 - Math.cos(Math.PI * 0.22));
  dome.translate(0, 0, -Math.min(depth - 8, 16) / 2 + hubR - capH);
  const hub = merge([body, dome]);

  const ring = new THREE.TorusGeometry(radius + 1.5, 1.6, 8, 64);
  return { frame, stator, blade, hub, ring, blades: n, radius, depth };
}
