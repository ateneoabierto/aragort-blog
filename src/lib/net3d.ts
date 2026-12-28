/**
 * The net as an object (DESIGN.md, "Three roles"). After Gego's Reticulárea it is one sheet
 * of wire, folded and hung from its top edge. The frozen drawing is its front view: each
 * node gets a depth from the fold and is placed so that, seen straight on, it projects
 * exactly where it was drawn. Pure functions, shared by the build (Net.astro, first paint)
 * and the page (netlive.ts).
 */
export type V3 = [number, number, number];
interface Drawing { w: number; h: number; nodes: readonly (readonly [number, number])[]; edges: readonly (readonly [number, number])[] }
export interface Mesh {
  w: number; h: number;
  /** Size against the hero's 600 units: every distance and force below is in hero units. */
  u: number;
  /** Viewing distance. */
  far: number;
  rest: V3[];
  edges: readonly (readonly [number, number])[];
  /** Wire lengths: wire bends at its joints, it does not stretch. */
  length: number[];
  /** Which stroke of the shadow each wire falls in, by how far it hangs from the wall. */
  layer: number[];
  /** What holds it: the top edge, and any node asked for (the one the thread leaves from). */
  held: Set<number>;
}

/** -1..1 and back, in straight lines: a crease, not a wave. */
const crease = (t: number) => { const f = ((t % 1) + 1) % 1; return f < 0.5 ? 4 * f - 1 : 3 - 4 * f; };
/** The wall it hangs in front of: how far back, and how much of that distance the shadow slides. */
const WALL = 130, SLIDE = [0.22, 0.31] as const;
const dist = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

export function mesh(g: Drawing, pinned: number[] = []): Mesh {
  const u = g.w / 600, far = 1050 * u;
  const rest = g.nodes.map(([x, y]): V3 => {
    const z = (105 * crease((x * 0.9 + y * 0.45) / (330 * u)) + 45 * Math.sin((y / g.h) * Math.PI)) * u;
    const k = (far - z) / far;
    return [(x - g.w / 2) * k, (y - g.h / 2) * k, z];
  });
  return {
    w: g.w, h: g.h, u, far, rest, edges: g.edges,
    length: g.edges.map(([a, b]) => dist(rest[a]!, rest[b]!)),
    layer: g.edges.map(([a, b]) => { const off = (rest[a]![2] + rest[b]![2]) / 2 / u + WALL; return off < 110 ? 0 : off < 195 ? 1 : 2; }),
    held: new Set([...pinned, ...g.nodes.flatMap(([, y], i) => (y < 0.09 * g.h ? [i] : []))]),
  };
}

/** A point seen from (yaw, pitch), in the drawing's own units; the third value is its depth. */
export function project(m: Mesh, [x, y, z]: V3, yaw: number, pitch: number): V3 {
  const x1 = x * Math.cos(yaw) + z * Math.sin(yaw), z1 = z * Math.cos(yaw) - x * Math.sin(yaw);
  const y1 = y * Math.cos(pitch) - z1 * Math.sin(pitch), z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
  const f = m.far / (m.far - z2);
  return [m.w / 2 + x1 * f, m.h / 2 + y1 * f, z2];
}

/** Depth is drawn as thickness, never as brightness: brightness says "lit". */
const near = (m: Mesh, z: number) => Math.min(1, Math.max(0, z / (380 * m.u) + 0.5));
export const wireWidth = (m: Mesh, z: number) => 0.55 + 1.35 * near(m, z);
export const nodeRadius = (m: Mesh, r: number, z: number) => r * (0.65 + 0.6 * near(m, z));

/**
 * The shadow on the wall, as path data. The light is in front, up and to the left, so the
 * further a wire hangs from the wall the further its shadow falls, and the softer (global.css
 * draws each layer wider and fainter than the one before). Three strokes for the wires, near
 * the wall to far from it, and one of dots for the knots: four elements, not one per wire.
 */
export function cast(m: Mesh, seen: V3[]): string[] {
  const at = seen.map(([x, y, z]) => {
    const off = Math.max(0, z + WALL * m.u);
    return `${(x + off * SLIDE[0]).toFixed(1)} ${(y + off * SLIDE[1]).toFixed(1)}`;
  });
  const wires = ['', '', ''];
  m.edges.forEach(([a, b], j) => { wires[m.layer[j]!] += `M${at[a]}L${at[b]}`; });
  return [...wires, at.map((p) => `M${p}h.01`).join('')];
}

/** One 30fps step: carried by the turn, pushed by a hand, pulled back to its shape. */
export function step(m: Mesh, pos: V3[], vel: V3[], turn: number, hand: { x: number; y: number; seen: V3[] } | null): void {
  const R = 110 * m.u;
  const before = pos.map((p) => [...p] as V3);
  pos.forEach((p, i) => {
    const v = vel[i]!, r = m.rest[i]!;
    if (m.held.has(i)) return;
    const low = r[1] / m.h + 0.5; // the lower edge hangs free, the upper one is held
    v[0] -= turn * p[2] * 0.5 * low;
    v[2] += turn * p[0] * 0.5 * low;
    if (hand) {
      const dx = hand.seen[i]![0] - hand.x, dy = hand.seen[i]![1] - hand.y, d = Math.hypot(dx, dy);
      if (d < R) {
        const f = (1 - d / R) ** 2 * m.u;
        v[0] += (dx / R) * f * 0.6; v[1] += (dy / R) * f * 0.6; v[2] -= 2 * f;
      }
    }
    for (const k of [0, 1, 2] as const) { v[k] = (v[k] + (r[k] - p[k]) * 0.03) * 0.89; p[k] += v[k]; }
  });
  // Moving one node pulls the ones wired to it: give each wire its length back.
  for (let pass = 0; pass < 5; pass++) {
    m.edges.forEach(([a, b], j) => {
      const p = pos[a]!, q = pos[b]!, wa = m.held.has(a) ? 0 : 1, wb = m.held.has(b) ? 0 : 1;
      if (!wa && !wb) return;
      const l = dist(p, q) || 1, f = ((l - m.length[j]!) / l) * 0.75 / (wa + wb);
      for (const k of [0, 1, 2] as const) { const d = (q[k] - p[k]) * f; p[k] += d * wa; q[k] -= d * wb; }
    });
  }
  const cap = 14 * m.u;
  pos.forEach((p, i) => { for (const k of [0, 1, 2] as const) vel[i]![k] = Math.max(-cap, Math.min(cap, p[k] - before[i]![k])); });
}
