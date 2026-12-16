/**
 * Routes AIO tubes from the radiator to the pump around the other parts, the way a builder lays them: out of the end
 * tank, through the open space of the case, and into the side of the pump that has a clear way in.
 *
 * Works in the 3D model's space (mm). The space inside the case is cut into a grid of small cubes; cubes within reach
 * of a part (or outside the case) are blocked, and the shortest way through the free cubes is found (A*). The path is
 * then straightened where it can see past corners, and its corners are rounded off like a real tube's bend.
 */
import * as THREE from 'three';

export interface TubeRouteInput {
  /** Where the tubes leave the radiator's end tank, and the way they point out of it. */
  start: THREE.Vector3;
  startDir: THREE.Vector3;
  /** Centre of the pump block, at the height off the board where the tubes plug in. */
  pump: THREE.Vector3;
  /** Half the pump block's width: how far from its centre the fittings sit. */
  pumpReach: number;
  /**
   * How far the tubes run straight out of the tank before they may turn (default 22 mm). Tubes leaving a top radiator
   * hang down most of the way to the pump before swinging across, as real tubes do under their own weight; the run is
   * cut short where a part is in the way.
   */
  startArm?: number;
  /** The open space inside the case that tubes may use. */
  bounds: THREE.Box3;
  /** Parts the tubes must stay clear of. */
  obstacles: THREE.Box3[];
}

export interface TubeRoute {
  /** The centre line of the pair of tubes, from the tank to the pump fitting. */
  points: THREE.Vector3[];
  /** The way the tubes come into the pump, pointing out from it (the side they plug in). */
  pumpSide: THREE.Vector3;
  /** True where the centre line keeps the pair clear of the parts (for rounding the route's corners). */
  clear: (p: THREE.Vector3) => boolean;
}

const CELL = 8;
/** Straight run out of the tank and into the pump before the tubes may bend. */
const ARM = 22;
/** How far towards the glass a rising run into the pump climbs. */
const RISE = 30;
/** How far the centre line keeps from parts: half the spread of the pair (9 mm) plus a tube's radius (6 mm). */
const CLEAR = [15, 11, 7];

export function routeTubes(r: TubeRouteInput): TubeRoute | null {
  const dir = r.startDir.clone().normalize();
  const blocked = (v: THREE.Vector3) => !r.bounds.containsPoint(v) || r.obstacles.some((b) => b.distanceToPoint(v) < 8);
  let arm = Math.max(ARM, r.startArm ?? ARM);
  while (arm > ARM) {
    const end = r.start.clone().addScaledVector(dir, arm);
    let ok = !blocked(end);
    for (let k = ARM; ok && k < arm; k += 6) ok = !blocked(r.start.clone().addScaledVector(dir, k));
    if (ok) break;
    arm -= 10;
  }
  const a = r.start.clone().addScaledVector(dir, Math.max(ARM, arm));
  // The pump takes tubes on any of its four sides; the route picks the one with the easiest way in.
  // Each side can be taken straight out, or rising towards the glass to clear tall memory or heatsinks beside the pump.
  const flat = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)];
  const sides = [...flat, ...flat];
  const fit = sides.map((s) => r.pump.clone().addScaledVector(s, r.pumpReach + 2));
  const goals = sides.map((s, i) => fit[i]!.clone().addScaledVector(s, ARM).add(new THREE.Vector3(0, 0, i < 4 ? 0 : RISE)));
  // A side is usable only if the straight run into it is clear of every part but the pump itself (a tube's radius).
  const others = r.obstacles.filter((b) => !b.containsPoint(r.pump));
  const open = sides.map((_, i) => {
    for (let k = 1; k <= 8; k++) {
      const v = fit[i]!.clone().lerp(goals[i]!, k / 8);
      if (!r.bounds.containsPoint(v) || others.some((b) => b.distanceToPoint(v) < 7)) return false;
    }
    return true;
  });
  for (const clear of CLEAR) {
    const g = new Grid(r.bounds, r.obstacles, clear);
    const found = g.search(a, goals.map((q, i) => (open[i] ? q : null)));
    if (!found) continue;
    const { path, goal } = found;
    const pts = g.pull([r.start, a, ...path, goals[goal]!, fit[goal]!]);
    const near = others.map((b) => b.clone().expandByScalar(Math.min(clear, 11)));
    const ok = (p: THREE.Vector3) => r.bounds.containsPoint(p) && !near.some((b) => b.containsPoint(p));
    return { points: tidy(pts, ok), pumpSide: sides[goal]!, clear: ok };
  }
  return null;
}

/**
 * Drops the route's corners that only make a small detour (the grid path can step past the pump's way in and come
 * back), where the straight line past them stays clear. The arms at either end are kept.
 */
function tidy(pts: THREE.Vector3[], ok: (p: THREE.Vector3) => boolean): THREE.Vector3[] {
  const segOk = (a: THREE.Vector3, b: THREE.Vector3) => {
    const n = Math.ceil(a.distanceTo(b) / 4);
    for (let i = 1; i < n; i++) if (!ok(a.clone().lerp(b, i / n))) return false;
    return true;
  };
  const out = [...pts];
  for (let i = 2; i < out.length - 2; ) {
    if (segOk(out[i - 1]!, out[i + 1]!)) out.splice(i, 1);
    else i++;
  }
  return out;
}

class Grid {
  nx: number;
  ny: number;
  nz: number;
  o: THREE.Vector3;
  blocked: Uint8Array;
  boxes: THREE.Box3[];
  bounds: THREE.Box3;

  constructor(bounds: THREE.Box3, obstacles: THREE.Box3[], clear: number) {
    this.bounds = bounds;
    this.o = bounds.min.clone();
    const s = bounds.getSize(new THREE.Vector3());
    this.nx = Math.max(1, Math.ceil(s.x / CELL));
    this.ny = Math.max(1, Math.ceil(s.y / CELL));
    this.nz = Math.max(1, Math.ceil(s.z / CELL));
    this.blocked = new Uint8Array(this.nx * this.ny * this.nz);
    this.boxes = obstacles.map((b) => b.clone().expandByScalar(clear));
    // Keep clear of the case walls by the same distance.
    const inner = bounds.clone().expandByScalar(-clear);
    for (let k = 0; k < this.nz; k++)
      for (let j = 0; j < this.ny; j++)
        for (let i = 0; i < this.nx; i++) {
          const p = this.centre(i, j, k);
          if (!inner.containsPoint(p)) this.blocked[this.idx(i, j, k)] = 1;
        }
    for (const b of this.boxes) {
      const [i0, j0, k0] = this.cellOf(b.min, Math.ceil);
      const [i1, j1, k1] = this.cellOf(b.max, Math.floor);
      for (let k = Math.max(0, k0); k <= Math.min(this.nz - 1, k1); k++)
        for (let j = Math.max(0, j0); j <= Math.min(this.ny - 1, j1); j++)
          for (let i = Math.max(0, i0); i <= Math.min(this.nx - 1, i1); i++) this.blocked[this.idx(i, j, k)] = 1;
    }
  }

  idx(i: number, j: number, k: number) {
    return i + this.nx * (j + this.ny * k);
  }
  centre(i: number, j: number, k: number) {
    return new THREE.Vector3(this.o.x + (i + 0.5) * CELL, this.o.y + (j + 0.5) * CELL, this.o.z + (k + 0.5) * CELL);
  }
  /** The cell whose centre is the first one at or past p, rounding with `round` (ceil for a box's low corner). */
  cellOf(p: THREE.Vector3, round: (n: number) => number): [number, number, number] {
    return [round((p.x - this.o.x) / CELL - 0.5), round((p.y - this.o.y) / CELL - 0.5), round((p.z - this.o.z) / CELL - 0.5)];
  }
  near(p: THREE.Vector3): [number, number, number] {
    const c = (v: number, n: number) => Math.min(n - 1, Math.max(0, v));
    const [i, j, k] = this.cellOf(p, Math.round);
    return [c(i, this.nx), c(j, this.ny), c(k, this.nz)];
  }
  /** The free cell nearest to p, looking a few cells out. */
  free(p: THREE.Vector3, reach = 5): number | null {
    const [i0, j0, k0] = this.near(p);
    let best: number | null = null;
    let bd = Infinity;
    for (let r = 0; r <= reach && best === null; r++)
      for (let k = k0 - r; k <= k0 + r; k++)
        for (let j = j0 - r; j <= j0 + r; j++)
          for (let i = i0 - r; i <= i0 + r; i++) {
            if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) continue;
            const id = this.idx(i, j, k);
            if (this.blocked[id]) continue;
            const d = this.centre(i, j, k).distanceToSquared(p);
            if (d < bd) [bd, best] = [d, id];
          }
    return best;
  }
  pos(id: number) {
    const i = id % this.nx;
    const j = Math.floor(id / this.nx) % this.ny;
    const k = Math.floor(id / (this.nx * this.ny));
    return this.centre(i, j, k);
  }

  /** Shortest way through free cells from a to whichever goal is nearest to reach. */
  search(a: THREE.Vector3, goals: (THREE.Vector3 | null)[]): { path: THREE.Vector3[]; goal: number } | null {
    // The tank may sit in a tight spot (under a shroud, beside fans): look further for open space to start from.
    const s = this.free(a, 12);
    // A goal counts only if a free cell lies right at it, so the last step to it stays clear.
    const gs = goals.map((g) => {
      const id = g ? this.free(g) : null;
      return id !== null && this.pos(id).distanceTo(g!) <= CELL * 1.2 ? id : null;
    });
    if (s === null || gs.every((g) => g === null)) return null;
    const goalOf = new Map<number, number>();
    gs.forEach((g, i) => g !== null && !goalOf.has(g) && goalOf.set(g, i));
    const gp = [...goalOf.keys()].map((g) => this.pos(g));
    const h = (id: number) => {
      const p = this.pos(id);
      return Math.min(...gp.map((q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) + Math.abs(p.z - q.z)));
    };
    const n = this.blocked.length;
    const cost = new Float32Array(n).fill(Infinity);
    const from = new Int32Array(n).fill(-1);
    const heap = new Heap();
    cost[s] = 0;
    heap.push(s, h(s));
    const steps = [1, -1, this.nx, -this.nx, this.nx * this.ny, -this.nx * this.ny];
    while (heap.size) {
      const cur = heap.pop();
      if (goalOf.has(cur)) {
        const path: THREE.Vector3[] = [];
        for (let c = cur; c !== -1; c = from[c]!) path.push(this.pos(c));
        return { path: path.reverse(), goal: goalOf.get(cur)! };
      }
      const i = cur % this.nx;
      const j = Math.floor(cur / this.nx) % this.ny;
      for (let d = 0; d < 6; d++) {
        if ((d === 0 && i === this.nx - 1) || (d === 1 && i === 0) || (d === 2 && j === this.ny - 1) || (d === 3 && j === 0)) continue;
        const nb = cur + steps[d]!;
        if (nb < 0 || nb >= n || this.blocked[nb]) continue;
        // A small charge for changing direction keeps the path from zig-zagging.
        const prev = from[cur]!;
        const turn = prev !== -1 && cur - prev !== steps[d] ? CELL * 0.5 : 0;
        const c = cost[cur]! + CELL + turn;
        if (c < cost[nb]!) {
          cost[nb] = c;
          from[nb] = cur;
          heap.push(nb, c + h(nb));
        }
      }
    }
    return null;
  }

  /** True when the straight line from p to q stays clear of every part. */
  clear(p: THREE.Vector3, q: THREE.Vector3) {
    const n = Math.ceil(p.distanceTo(q) / 4);
    const v = new THREE.Vector3();
    for (let i = 1; i < n; i++) {
      v.lerpVectors(p, q, i / n);
      if (!this.bounds.containsPoint(v)) return false;
      for (const b of this.boxes) if (b.containsPoint(v)) return false;
    }
    return true;
  }

  /** Drops the points that a straight line can skip, keeping the first two and last two (the straight arms). */
  pull(pts: THREE.Vector3[]): THREE.Vector3[] {
    const out = [pts[0]!, pts[1]!];
    let i = 1;
    const last = pts.length - 2;
    while (i < last) {
      let j = last;
      while (j > i + 1 && !this.clear(pts[i]!, pts[j]!)) j--;
      out.push(pts[j]!);
      i = j;
    }
    out.push(pts[pts.length - 1]!);
    // Points closer than a few mm make kinks; merge them.
    return out.filter((p, k) => k === 0 || k === out.length - 1 || p.distanceTo(out[k - 1]!) > 3);
  }
}

/** A binary min-heap of cell ids. */
class Heap {
  ids: number[] = [];
  keys: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(id: number, key: number) {
    const { ids, keys } = this;
    ids.push(id);
    keys.push(key);
    let i = ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p]! <= keys[i]!) break;
      [ids[p], ids[i]] = [ids[i]!, ids[p]!];
      [keys[p], keys[i]] = [keys[i]!, keys[p]!];
      i = p;
    }
  }
  pop(): number {
    const { ids, keys } = this;
    const top = ids[0]!;
    const id = ids.pop()!;
    const key = keys.pop()!;
    if (ids.length) {
      ids[0] = id;
      keys[0] = key;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < ids.length && keys[l]! < keys[m]!) m = l;
        if (r < ids.length && keys[r]! < keys[m]!) m = r;
        if (m === i) break;
        [ids[m], ids[i]] = [ids[i]!, ids[m]!];
        [keys[m], keys[i]] = [keys[i]!, keys[m]!];
        i = m;
      }
    }
    return top;
  }
}

/**
 * A smooth curve through a route's corners: straight runs joined by wide bends (up to `bend` mm), as a flexible tube
 * lies.
 */
export function roundedPath(pts: THREE.Vector3[], bend = 60, clear: (p: THREE.Vector3) => boolean = () => true): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let cur = pts[0]!.clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const a = pts[i - 1]!;
    const b = pts[i + 1]!;
    // The widest bend that still keeps clear of the parts the route went round (a wide bend cuts the corner).
    let q: THREE.QuadraticBezierCurve3 | null = null;
    for (const k of [1, 0.5, 0.25, 0.12, 0.05]) {
      const r = Math.min(bend * k, a.distanceTo(p) / 2, b.distanceTo(p) / 2);
      q = new THREE.QuadraticBezierCurve3(p.clone().addScaledVector(a.clone().sub(p).normalize(), r), p.clone(), p.clone().addScaledVector(b.clone().sub(p).normalize(), r));
      if (q.getPoints(8).every(clear)) break;
    }
    if (cur.distanceTo(q!.v0) > 0.01) path.add(new THREE.LineCurve3(cur, q!.v0));
    path.add(q!);
    cur = q!.v2;
  }
  path.add(new THREE.LineCurve3(cur, pts[pts.length - 1]!.clone()));
  return path;
}

/**
 * The two tubes of the pair, side by side along the centre curve, spread `spread` mm either side. At the tank they sit
 * across `atStart`; from there the pair is carried along the curve without twisting (each step turns it only as much as
 * the curve turns), as two tubes held together do, so they never wrap round each other in a tight bend, rolling
 * slowly to lie side by side as seen through the glass.
 */
export function tubePair(centre: THREE.Curve<THREE.Vector3>, atStart: THREE.Vector3, spread = 9): [THREE.CatmullRomCurve3, THREE.CatmullRomCurve3] {
  const n = Math.max(12, Math.ceil(centre.getLength() / 6));
  const a: THREE.Vector3[] = [];
  const b: THREE.Vector3[] = [];
  let t = centre.getTangentAt(0).normalize();
  let side = atStart.clone().addScaledVector(t, -atStart.dot(t));
  if (side.lengthSq() < 0.05) side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 0, 1));
  if (side.lengthSq() < 0.05) side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0));
  side.normalize();
  const q = new THREE.Quaternion();
  const z = new THREE.Vector3(0, 0, 1);
  const len = centre.getLength();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = centre.getPointAt(u);
    const nt = centre.getTangentAt(u).normalize();
    q.setFromUnitVectors(t, nt);
    side.applyQuaternion(q);
    // Clear of the tank, the pair slowly rolls to lie side by side as seen through the glass (as tubes settle).
    const flat = new THREE.Vector3().crossVectors(nt, z);
    if (u * len > 50 && flat.lengthSq() > 0.1) side.lerp(flat.normalize().multiplyScalar(Math.sign(flat.dot(side)) || 1), 0.12);
    side.addScaledVector(nt, -side.dot(nt)).normalize();
    t = nt;
    a.push(p.clone().addScaledVector(side, spread));
    b.push(p.clone().addScaledVector(side, -spread));
  }
  return [new THREE.CatmullRomCurve3(a, false, 'centripetal'), new THREE.CatmullRomCurve3(b, false, 'centripetal')];
}

/**
 * A tube that curves along nearly its whole length, as a real one does: a smooth spline that uses the route's corners
 * as guide points (it leaves the tank and meets the pump square, sweeps round each corner in a long arc, and sags a
 * little along long runs). Where the sweep would cut too close past a part, the sag goes and the corners pull it in
 * tighter, and as a last resort the tube takes rounded corners (roundedPath).
 */
export function smoothPath(pts: THREE.Vector3[], clear: (p: THREE.Vector3) => boolean = () => true): THREE.Curve<THREE.Vector3> {
  // Tubes are soft and heavy, so a long run between two corners sags in the middle; doubling the corners holds the
  // spline closer to them where a wide sweep would clip a part.
  // The route itself may pass close to parts (its arms by the tank's fans and the pump's neighbours, or where it had
  // to squeeze out of a tight spot), so only where the sweep leaves the route is it checked.
  const arms = pts.slice(1).map((q, i) => new THREE.Line3(pts[i]!, q));
  const tmp = new THREE.Vector3();
  const ok = (p: THREE.Vector3) => clear(p) || arms.some((l) => l.closestPointToPoint(p, true, tmp).distanceTo(p) < 3);
  const tries: [number, number][] = [[1, 0.18], [1, 0.1], [2, 0.1], [2, 0], [3, 0]];
  for (const [hold, droop] of tries) {
    // The straight arms out of the tank and into the pump are held exactly (a point given three times is passed
    // through); the corners between are swept round.
    const n = pts.length;
    const ctrl: THREE.Vector3[] = [pts[0]!, pts[0]!, pts[0]!];
    for (let i = 1; i < n - 1; i++) {
      const arm = i === 1 || i === n - 2;
      for (let k = 0; k < (arm ? 3 : hold); k++) ctrl.push(pts[i]!);
      const q = pts[i + 1]!;
      const span = pts[i]!.distanceTo(q);
      if (i < n - 2 && span > 80 && droop) ctrl.push(pts[i]!.clone().lerp(q, 0.5).add(new THREE.Vector3(0, -droop * span, 0)));
    }
    const last = pts[n - 1]!;
    ctrl.push(last, last, last);
    const out: THREE.Vector3[] = [];
    for (let i = 0; i + 3 < ctrl.length; i++) {
      const [p0, p1, p2, p3] = [ctrl[i]!, ctrl[i + 1]!, ctrl[i + 2]!, ctrl[i + 3]!];
      const n = Math.max(4, Math.ceil(p1.distanceTo(p2) / 10));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        // Uniform cubic B-spline basis.
        const b0 = (1 - t) ** 3 / 6;
        const b1 = (3 * t ** 3 - 6 * t ** 2 + 4) / 6;
        const b2 = (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6;
        const b3 = t ** 3 / 6;
        out.push(new THREE.Vector3().addScaledVector(p0, b0).addScaledVector(p1, b1).addScaledVector(p2, b2).addScaledVector(p3, b3));
      }
    }
    out.push(last.clone());
    const pruned = out.filter((p, i) => i === 0 || p.distanceTo(out[i - 1]!) > 0.5);
    if (pruned.every(ok)) return new THREE.CatmullRomCurve3(pruned, false, 'centripetal');
  }
  return roundedPath(pts, 400, clear);
}
