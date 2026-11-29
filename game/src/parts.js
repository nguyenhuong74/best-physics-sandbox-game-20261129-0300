// parts.js — the buildable parts of Tumbleworks: planks, beams, bricks, balls,
// wheels, ropes, springs and the wrecking cannonball. A Body is a cluster of
// particles plus the constraints that hold it together; the renderer draws it
// from its corner particles, so every part bends, twists and breaks for real.

import { Particle, Constraint } from './physics.js';

let nextBodyId = 1;

export class Body {
  constructor(kind, material, particles, constraints, extra = {}) {
    this.id = nextBodyId++;
    this.kind = kind; // 'plank' | 'beam' | 'brick' | 'ball' | 'wheel' | 'vehicle' | 'cannonball' | 'anchor'
    this.material = material;
    this.particles = particles;
    this.constraints = constraints;
    this.dead = false;
    Object.assign(this, extra);
    for (const p of particles) p.body = this;
  }
  get cx() { return this.particles.reduce((s, p) => s + p.x, 0) / this.particles.length; }
  get cy() { return this.particles.reduce((s, p) => s + p.y, 0) / this.particles.length; }
  get top() { return Math.min(...this.particles.map((p) => p.y - p.r)); }
  get speed() {
    return Math.max(...this.particles.map((p) => Math.hypot(p.vx, p.vy)));
  }
  // Axis-aligned box corners in order, for drawing.
  corners() { return this.particles.slice(0, 4); }
  angle() {
    const [a, b] = this.particles;
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
}

// Build a rectangular body from a centre, width, height and rotation.
// The perimeter carries extra particles (one every ~35px) so the edges are
// solid to roll on — a ball crossing a plank must meet a surface, not just
// its four corners. Corner particles come first: corners() reads them.
function makeBox(world, kind, material, cx, cy, w, h, angle, opts) {
  const hw = w / 2, hh = h / 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const at = (lx, ly) => {
    const x = cx + lx * cos - ly * sin;
    const y = cy + lx * sin + ly * cos;
    return [x, y];
  };
  // Edge particle layouts: each edge subdivided so no gap exceeds ~12px.
  // A ball rolling on a 20px-spaced edge sinks into the pockets between
  // particles and stalls; at 12px the pockets are under 1px deep.
  const edgePoints = [];
  const sub = (len) => Math.max(1, Math.ceil(len / 12));
  const edges = [
    [[-hw, -hh], [hw, -hh]], [[hw, -hh], [hw, hh]],
    [[hw, hh], [-hw, hh]], [[-hw, hh], [-hw, -hh]],
  ];
  for (const [[ax, ay], [bx, by]] of edges) {
    const n = sub(Math.hypot(bx - ax, by - ay));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      edgePoints.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  }
  const local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh], ...edgePoints];
  const total = local.length;
  const particles = local.map(([lx, ly], idx) => {
    const [x, y] = at(lx, ly);
    const p = world.addParticle(new Particle(x, y, opts.cornerR, opts.mass / total, opts.friction, opts.bounce));
    if (idx >= 4) p.edge = true; // not a corner: face contact goes through the segments
    return p;
  });
  const cons = [];
  // Perimeter chain: corner0 -> edges -> corner1 -> edges -> ... -> corner0.
  // Edge particles were pushed edge by edge in the same order as the edges
  // list, so the perimeter order is corners interleaved with their edge
  // points; rebuild it explicitly from the corner indices and edge runs.
  // The chain is unbreakable: a box is a rigid body. Its edges would
  // otherwise stretch and snap under the weight of the stack above it, and
  // then the box folds into a bowtie (diagonals intact, corners metres
  // apart) and draws as a giant spike. Structures still collapse — boxes
  // tumble off each other, ropes and pins snap — but a single box never
  // shreds. (opts.breakStrain is kept in the part defs for reference.)
  const perim = [0];
  let cursor = 4;
  for (let e = 0; e < 4; e++) {
    const n = sub(Math.hypot(edges[e][1][0] - edges[e][0][0], edges[e][1][1] - edges[e][0][1]));
    for (let i = 0; i < n - 1; i++) perim.push(cursor++);
    perim.push((e + 1) % 4);
  }
  for (let i = 0; i < perim.length; i++) {
    const a = particles[perim[i]];
    const b = particles[perim[(i + 1) % perim.length]];
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    cons.push(world.addConstraint(new Constraint(a, b, rest, 'rigid', 1, Infinity)));
  }
  // Diagonals keep the rectangle from shearing. They never snap: a box
  // may dent when its edges break under load, but it never shreds into
  // spikes — it tumbles away intact, which is what a collapse should look
  // like. (breakStrain Infinity = unbreakable.)
  for (const [i, j] of [[0, 2], [1, 3]]) {
    const a = particles[i], b = particles[j];
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    cons.push(world.addConstraint(new Constraint(a, b, rest, 'rigid', 1, Infinity)));
  }
  const body = new Body(kind, material, particles, cons, { w, h, spawnAngle: angle });
  body.perimeter = perim; // particle indices around the edge, in order
  return body;
}

export const PART_DEFS = {
  plank:  { label: 'Wood plank',  key: '1', cost: 1, w: 120, h: 14, mass: 6,  friction: 0.7, bounce: 0.05, cornerR: 3, breakStrain: 0.18, color: '#c98f4a' },
  beam:   { label: 'Steel beam',  key: '2', cost: 2, w: 140, h: 12, mass: 14, friction: 0.4, bounce: 0.05, cornerR: 3, breakStrain: 0.10, color: '#7d8aa0' },
  brick:  { label: 'Brick block', key: '3', cost: 1, w: 56,  h: 56, mass: 16, friction: 0.9, bounce: 0.02, cornerR: 3, breakStrain: 0.22, color: '#b65a3c' },
  ball:   { label: 'Bouncy ball', key: '4', cost: 1, w: 34,  h: 34, mass: 8,  friction: 0.3, bounce: 0.55, cornerR: 17, breakStrain: Infinity, color: '#e8b93c' },
  wheel:  { label: 'Wheel',       key: '5', cost: 2, w: 52,  h: 52, mass: 10, friction: 0.08, bounce: 0.2, cornerR: 26, breakStrain: Infinity, color: '#3c4654' },
  rope:   { label: 'Rope',        key: '6', cost: 1, w: 0,   h: 0,  mass: 0,  friction: 0,   bounce: 0,    cornerR: 0, breakStrain: 0.50, color: '#d8c08a' },
  spring: { label: 'Spring',      key: '7', cost: 2, w: 0,   h: 0,  mass: 0,  friction: 0,   bounce: 0,    cornerR: 0, breakStrain: 0.45, color: '#58b6c9' },
  cannon: { label: 'Cannonball',  key: '8', cost: 3, w: 40,  h: 40, mass: 40, friction: 0.2, bounce: 0.1,  cornerR: 20, breakStrain: Infinity, color: '#2b2f36' },
};

export function spawnPart(world, kind, x, y, angle = 0) {
  const def = PART_DEFS[kind];
  if (!def) return null;
  if (kind === 'ball' || kind === 'wheel' || kind === 'cannon') {
    const p = world.addParticle(new Particle(x, y, def.cornerR, def.mass, def.friction, def.bounce));
    const body = new Body(kind, kind, [p], [], { w: def.w, h: def.h, r: def.cornerR });
    return body;
  }
  if (kind === 'rope' || kind === 'spring') return null; // connectors are made by linking two points
  return makeBox(world, kind, kind, x, y, def.w, def.h, angle, def);
}

// Link two particles (or two bodies' nearest particles) with a rope or spring.
export function linkParts(world, kind, pa, pb) {
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const def = PART_DEFS[kind];
  const c = new Constraint(pa, pb, rest, kind, kind === 'spring' ? 0.35 : 1, def.breakStrain);
  world.addConstraint(c);
  return c;
}

// A drivable vehicle: a light chassis box plus two motor wheels, axle-linked.
// The wheels are registered as part of the chassis body (their particles'
// p.body points at the chassis) so the chassis's own segments never shove
// them, and the frame is triangulated — axles, a wheelbase bar and two
// cross-braces — so the whole vehicle is one rigid truss instead of a
// pendulum hanging from two points.
export function spawnVehicle(world, x, y) {
  const chassis = makeBox(world, 'vehicle', 'wood', x, y - 48, 150, 20, 0,
    { mass: 10, friction: 0.5, bounce: 0.05, cornerR: 3, breakStrain: 0.25 });
  const wheels = [];
  for (const wx of [x - 52, x + 52]) {
    const p = world.addParticle(new Particle(wx, y, 26, 9, 0.06, 0.2));
    const w = new Body('wheel', 'wheel', [p], [], { w: 52, h: 52, r: 26, motor: true });
    wheels.push(w);
    p.body = chassis; // the wheel rolls with the chassis, never against it
    // axle: pin the wheel to the chassis corner above it (rest = the true
    // corner-to-centre distance, so the axle is never under tension)
    const anchor = wx < x ? chassis.particles[3] : chassis.particles[2];
    world.addConstraint(new Constraint(anchor, p, 44, 'rigid', 1, 0.35));
  }
  // wheelbase bar: the two wheels cannot roll apart and snap the axles
  world.addConstraint(new Constraint(
    wheels[0].particles[0], wheels[1].particles[0], 104, 'rigid', 1, 0.35));
  // cross-braces: each wheel is also tied to the opposite top corner, so
  // the frame cannot shear or tip
  const brace = (a, b) => {
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    world.addConstraint(new Constraint(a, b, rest, 'rigid', 1, 0.35));
  };
  brace(chassis.particles[0], wheels[1].particles[0]);
  brace(chassis.particles[1], wheels[0].particles[0]);
  chassis.wheels = wheels;
  return { chassis, wheels };
}

// The nearest particle of any body to a point (for rope/spring anchoring).
export function nearestParticle(world, x, y, maxDist = 60) {
  let best = null; let bestD = maxDist;
  for (const p of world.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
