import { expect, it } from 'vitest';
import { nets } from '../src/assets/net/geometry';
import { mesh, project, step, wireWidth, type V3 } from '../src/lib/net3d';
import { exitNode } from '../src/lib/netpath';

const exit = exitNode(nets.hero);
const hero = () => mesh(nets.hero, [exit]);
const start = (m: ReturnType<typeof hero>) => ({ pos: m.rest.map((p) => [...p] as V3), vel: m.rest.map(() => [0, 0, 0] as V3) });
const away = (m: ReturnType<typeof hero>, pos: V3[]) => Math.max(...pos.map((p, i) => Math.hypot(...p.map((v, k) => v - m.rest[i]![k]!))));
const stretch = (m: ReturnType<typeof hero>, pos: V3[]) =>
  Math.max(...m.edges.map(([a, b], j) => Math.abs(Math.hypot(...pos[a]!.map((v, k) => v - pos[b]![k]!)) / m.length[j]! - 1)));

it('is, seen straight on, exactly the frozen drawing', () => {
  const m = hero();
  m.rest.forEach((p, i) => {
    const [x, y] = project(m, p, 0, 0);
    expect(x).toBeCloseTo(nets.hero.nodes[i]![0], 6);
    expect(y).toBeCloseTo(nets.hero.nodes[i]![1], 6);
  });
});

it('has depth: near wires are thicker than far ones', () => {
  const m = hero(), zs = m.rest.map((p) => p[2]);
  expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(150);
  expect(wireWidth(m, Math.max(...zs))).toBeGreaterThan(1.4 * wireWidth(m, Math.min(...zs)));
});

it('moves as one piece: a push reaches the neighbours, wires keep their length, and it settles', () => {
  const m = hero(), { pos, vel } = start(m);
  const [x, y] = nets.hero.nodes[14]!; // low and free
  for (let i = 0; i < 40; i++) step(m, pos, vel, 0, { x, y, seen: pos.map((p) => project(m, p, 0, 0)) });
  const moved = (i: number) => Math.hypot(...pos[i]!.map((v, k) => v - m.rest[i]![k]!));
  expect(moved(14)).toBeGreaterThan(5);
  const far = m.edges.flatMap(([a, b]) => (a === 14 ? [b] : b === 14 ? [a] : [])).filter((i) => Math.hypot(nets.hero.nodes[i]![0] - x, nets.hero.nodes[i]![1] - y) > 110);
  for (const i of far) if (!m.held.has(i)) expect(moved(i)).toBeGreaterThan(0.1);
  expect(stretch(m, pos)).toBeLessThan(0.05);
  for (let i = 0; i < 150; i++) step(m, pos, vel, 0, null);
  expect(away(m, pos)).toBeLessThan(0.5);
});

it('never lets go of what holds it: the top edge and the node the thread leaves from', () => {
  const m = hero(), { pos, vel } = start(m);
  for (let i = 0; i < 60; i++) step(m, pos, vel, i < 30 ? 0.02 : -0.02, null);
  expect(m.held.has(exit)).toBe(true);
  expect(m.held.size).toBeGreaterThan(5);
  for (const i of m.held) expect(pos[i]).toEqual(m.rest[i]);
});
