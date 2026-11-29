// physics.js — a small original verlet physics engine for Tumbleworks.
// Everything is a particle. Boxes are four corner particles held together by
// edge + diagonal constraints; circles are single particles with a radius.
// Ropes only pull (they go slack), springs pull both ways, and constraints
// snap when stretched past their breaking strain, which is how structures
// collapse. No library: this is the whole engine.

export const GRAVITY = 1400; // px / s^2, tuned so planks feel weighty

export class Particle {
  constructor(x, y, radius, mass, friction = 0.6, bounce = 0.15) {
    this.x = x; this.y = y;
    this.px = x; this.py = y; // previous position (verlet)
    this.r = radius;
    this.invMass = mass <= 0 ? 0 : 1 / mass; // 0 = pinned / static
    this.friction = friction;
    this.bounce = bounce;
    this.body = null; // back-reference to the owning Body, set by Parts
    this.sleep = 0;
  }
  get vx() { return this.x - this.px; }
  get vy() { return this.y - this.py; }
  kick(dx, dy) { this.px -= dx; this.py -= dy; }
}

export class Constraint {
  // kind: 'rigid' | 'rope' | 'spring'
  constructor(a, b, rest, kind = 'rigid', stiffness = 1, breakStrain = Infinity) {
    this.a = a; this.b = b;
    this.rest = rest;
    this.kind = kind;
    this.stiffness = stiffness;
    this.breakStrain = breakStrain;
    this.broken = false;
    this.strain = 0;
  }
  solve() {
    if (this.broken) return false;
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    this.strain = this.rest > 0.001 ? Math.abs(dist - this.rest) / this.rest : 0;
    // A constraint snaps only when stretched past its breaking strain, with
    // a 10px floor: short edge segments (12px) would otherwise snap from a
    // single impact spike, and a box would shred into spikes instead of
    // tumbling away intact. Sustained overload still breaks them.
    const stretch = dist - this.rest;
    if (this.rest > 0.001 && stretch > Math.max(this.breakStrain * this.rest, 10)) {
      this.broken = true;
      return true; // snapped
    }
    if (this.kind === 'rope' && dist <= this.rest) return false; // slack rope does nothing
    const diff = (dist - this.rest) / dist;
    const w = this.a.invMass + this.b.invMass;
    if (w === 0) return false;
    const k = this.stiffness * (this.kind === 'spring' ? 0.5 : 1);
    const ox = dx * diff * k;
    const oy = dy * diff * k;
    const fa = this.a.invMass / w;
    const fb = this.b.invMass / w;
    this.a.x += ox * fa; this.a.y += oy * fa;
    this.b.x -= ox * fb; this.b.y -= oy * fb;
    return false;
  }
}

export class PhysicsWorld {
  constructor(width, height, groundY) {
    this.width = width;
    this.height = height;
    this.groundY = groundY;
    this.particles = [];
    this.constraints = [];
    this.iterations = 8;
    this.onSnap = null; // (constraint, x, y) => void
    this.onImpact = null; // (x, y, strength) => void
    this.time = 0;
    this.pit = null; // { left, right, bottom } — a chasm with no floor, or null
    this.bodies = []; // registered bodies (set by the game): their perimeters are solid segments
  }

  addParticle(p) { this.particles.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }

  removeBodyParticles(particles) {
    const set = new Set(particles);
    this.particles = this.particles.filter((p) => !set.has(p));
    this.constraints = this.constraints.filter((c) => !set.has(c.a) && !set.has(c.b));
  }

  clearDynamic() {
    this.particles = [];
    this.constraints = [];
  }

  // One fixed step. dt in seconds.
  step(dt) {
    this.time += dt;
    const g = GRAVITY * dt * dt;
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      // Verlet velocity, with air drag — and a hard cap. Without the cap a
      // single near-exact impact (two particles landing almost on top of
      // each other) can give a corner a velocity of hundreds of px/step;
      // the constraints then fight that velocity and the box oscillates
      // into a spike a thousand pixels long. 40 px/step is 2400 px/s —
      // faster than anything the game ever throws.
      let vx = (p.x - p.px) * 0.992;
      let vy = (p.y - p.py) * 0.992;
      const sp = Math.hypot(vx, vy);
      if (sp > 40) { vx = vx * 40 / sp; vy = vy * 40 / sp; }
      p.px = p.x; p.py = p.y;
      p.x += vx;
      p.y += vy + g;
    }
    for (let i = 0; i < this.iterations; i++) {
      for (const c of this.constraints) {
        if (c.solve() && this.onSnap) this.onSnap(c, (c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2);
      }
      this.collideParticles();
      this.collideBounds(i === 0); // ground friction once per step, not per iteration
    }
    // Solid edges, once a step: a particle resting on a body's perimeter is
    // pushed out of the capsule around each edge, so a ball rolls ON a
    // plank instead of sinking into the pockets between its particles.
    this.collideSegments();
    // prune broken constraints occasionally
    if (this.constraints.some((c) => c.broken)) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }
    // settle: bleed off the last jitter so stacks come to rest
    for (const p of this.particles) {
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const s = Math.hypot(vx, vy);
      if (s > 0 && s < 0.35) {
        p.px = p.x - vx * 0.5;
        p.py = p.y - vy * 0.5;
      }
    }
  }

  collideParticles() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        // particles of the same rigid body never collide with each other
        if (a.body && a.body === b.body) continue;
        // edge (non-corner) particles meet other bodies through the solid
        // segments, not through point collisions — otherwise a ball rolling
        // on a plank is shoved down into every pocket between edge
        // particles and stalls. Corners and circles still collide as points.
        if (a.edge || b.edge) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * 0.6; // relaxed: converges over iterations instead of exploding
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const fa = a.invMass / w;
        const fb = b.invMass / w;
        const impact = Math.abs(a.vx - b.vx) + Math.abs(a.vy - b.vy);
        a.x -= dx * push * fa; a.y -= dy * push * fa;
        b.x += dx * push * fb; b.y += dy * push * fb;
        if (impact > 6 && this.onImpact) this.onImpact((a.x + b.x) / 2, (a.y + b.y) / 2, impact);
      }
    }
  }

  collideSegments() {
    for (const body of this.bodies) {
      const per = body.perimeter;
      if (!per || per.length < 2) continue;
      const ps = body.particles;
      for (let i = 0; i < per.length; i++) {
        const a = ps[per[i]];
        const b = ps[per[(i + 1) % per.length]];
        const ax = a.x, ay = a.y;
        const dx = b.x - ax, dy = b.y - ay;
        const len2 = dx * dx + dy * dy || 0.0001;
        const minX = Math.min(ax, b.x), maxX = Math.max(ax, b.x);
        const minY = Math.min(ay, b.y), maxY = Math.max(ay, b.y);
        for (const p of this.particles) {
          if (p.body === body) continue;
          const rr = p.r + 3; // capsule radius = the edge particles' radius
          if (p.x < minX - rr || p.x > maxX + rr || p.y < minY - rr || p.y > maxY + rr) continue;
          let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const cx = ax + dx * t, cy = ay + dy * t;
          const ox = p.x - cx, oy = p.y - cy;
          const d2 = ox * ox + oy * oy;
          if (d2 >= rr * rr || d2 === 0) continue;
          const d = Math.sqrt(d2);
          // Mass-weighted: the foreign particle and the segment's ends
          // share the correction, so a shove does not inject energy by
          // moving one side while the other stands still.
          const wP = p.invMass;
          const wA = a.invMass * (1 - t);
          const wB = b.invMass * t;
          const w = wP + wA + wB;
          if (w === 0) continue;
          const push = (rr - d) / d;
          const ux = ox * push, uy = oy * push;
          p.x += ux * ((wA + wB) / w);
          p.y += uy * ((wA + wB) / w);
          a.x -= ux * (wP / w) * (1 - t);
          a.y -= uy * (wP / w) * (1 - t);
          b.x -= ux * (wP / w) * t;
          b.y -= uy * (wP / w) * t;
        }
      }
    }
  }

  collideBounds(applyFriction) {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      // floor (the pit, when set, has no floor — things fall in)
      const floorY = (this.pit && p.x > this.pit.left && p.x < this.pit.right)
        ? this.pit.bottom : this.groundY;
      if (p.y + p.r > floorY) {
        const impact = Math.abs(p.vy);
        p.y = floorY - p.r;
        const vx = p.x - p.px;
        p.py = p.y; // kill downward velocity (bounce handled by restitution below)
        if (applyFriction) p.px = p.x - vx * (1 - p.friction * 0.35);
        if (impact > 5 && this.onImpact) this.onImpact(p.x, floorY, impact);
      }
      // left / right walls
      if (p.x - p.r < 0) { p.x = p.r; p.px = p.x; }
      if (p.x + p.r > this.width) { p.x = this.width - p.r; p.px = p.x; }
      // ceiling
      if (p.y - p.r < 0) { p.y = p.r; p.py = p.y; }
    }
  }
}

// A small helper: distance between two points.
export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
