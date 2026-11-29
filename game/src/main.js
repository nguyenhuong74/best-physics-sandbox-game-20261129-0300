// main.js — Tumbleworks: a build-and-break physics sandbox.
// Own code: a verlet engine (physics.js), buildable parts (parts.js),
// challenges (challenges.js), canvas rendering (render.js), synthesized
// sound (audio.js), mouse/keyboard (input.js) and demo scenes (demo.js).

import { PhysicsWorld, Particle } from './physics.js';
import { PART_DEFS, spawnPart, linkParts, spawnVehicle } from './parts.js';
import { CHALLENGES, ChallengeState } from './challenges.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { buildDemo } from './demo.js';

const W = 1280, H = 800;
const GROUND_Y = 700;
const START_BUDGET = 40;

window.__gameErrors = [];
window.addEventListener('error', (e) => {
  window.__gameErrors.push(String(e.message || e.error));
  const el = document.getElementById('err');
  if (el) el.textContent = window.__gameErrors.join(' | ');
});

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.world = new PhysicsWorld(W, H, GROUND_Y);
    this.groundY = GROUND_Y;
    this.pitLeft = 560;
    this.pitRight = 760;
    this.bodies = [];
    this.targets = [];
    this.testBall = null;
    this.vehicles = [];
    this.challenge = new ChallengeState();
    this.mode = 'build'; // 'build' | 'play'
    this.selectedPart = 'plank';
    this.budget = START_BUDGET;
    this.time = 0;
    this.status = 'Build something, then press Space to simulate.';
    this.won = false;
    this.demoCannonAt = null;
    this.demoCannonFrom = null;
    this.demoCannonFired = false;
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.input = new Input(canvas, this);
    this.world.onSnap = (c, x, y) => {
      this.renderer.burst(x, y, 14, '#d8c08a', 200);
      this.renderer.shake = Math.max(this.renderer.shake, 5);
      this.sounds.snap();
    };
    this.world.onImpact = (x, y, strength) => {
      if (strength > 9) {
        this.renderer.burst(x, y, 5, '#c9b18a', 120);
        this.renderer.shake = Math.max(this.renderer.shake, Math.min(8, strength * 0.4));
        this.sounds.thud(strength);
      }
    };
    this.setupChallenge();
  }

  // ---- challenge setup -------------------------------------------------
  selectChallenge(i) {
    this.challenge.select(i);
    this.setupChallenge();
  }

  challengeTabAt(x, y) {
    if (y < 16 || y > 52) return -1;
    for (let i = 0; i < CHALLENGES.length; i++) {
      const tx = 132 + i * 126;
      if (x >= tx && x <= tx + 118) return i;
    }
    return -1;
  }

  setupChallenge() {
    this.world.clearDynamic();
    this.world.pit = null;
    this.bodies = [];
    this.targets = [];
    this.testBall = null;
    this.vehicles = [];
    this.budget = START_BUDGET;
    this.mode = 'build';
    this.won = false;
    this.demoCannonAt = null;
    this.demoCannonFired = false;
    this.ballLaunched = false;
    const id = this.challenge.current.id;
    if (id === 'bridge') {
      this.world.pit = { left: this.pitLeft, right: this.pitRight, bottom: H + 400 };
      // cliff anchors: pinned points the player can rope a deck to. The
      // left one stands 60px back from the pit edge on a post, clear of
      // the test ball's hop onto the deck.
      this.anchorL = this.anchorParticle(this.pitLeft - 60, GROUND_Y - 60);
      this.anchorR = this.anchorParticle(this.pitRight + 4, GROUND_Y - 60);
      // the test ball rests on the left bank, so its hop arcs low and
      // clears the anchor post on its way to the deck
      const ball = spawnPart(this.world, 'ball', this.pitLeft - 90, GROUND_Y - 17);
      this.testBall = ball;
      this.bodies.push(ball);
    } else if (id === 'demolition') {
      // A brick tower with five target crates on top (rows spaced 59 so the
      // bricks settle with a hair of air between them, not an overlap).
      const cx = 760;
      for (let row = 0; row < 4; row++) {
        const y = GROUND_Y - 28 - row * 59;
        this.bodies.push(spawnPart(this.world, 'brick', cx - 30, y));
        this.bodies.push(spawnPart(this.world, 'brick', cx + 30, y));
      }
      for (let i = 0; i < 5; i++) {
        const t = spawnPart(this.world, 'brick', cx - 112 + i * 56, GROUND_Y - 28 - 4 * 59 - 28);
        t.isTarget = true;
        t.homeX = t.cx;
        this.targets.push(t);
        this.bodies.push(t);
      }
    }
  }

  resetChallenge() {
    this.setupChallenge();
    this.status = 'Reset. Build something, then press Space to simulate.';
  }

  // ---- building ---------------------------------------------------------
  selectPart(kind) {
    this.selectedPart = kind;
    this.input.linkAnchor = null;
  }

  placePart(kind, x, y, angle) {
    if (this.mode === 'play' && kind === 'cannon') {
      this.fireCannon(x, y);
      return;
    }
    if (this.mode === 'play') return; // build only in build mode
    const def = PART_DEFS[kind];
    if (!def || this.budget < def.cost) {
      this.status = this.budget < (def?.cost ?? 0) ? 'Not enough budget — press R to reset.' : 'Unknown part.';
      return;
    }
    if (x < 130 || y > GROUND_Y - 10) return;
    const body = spawnPart(this.world, kind, x, y, angle);
    if (!body) return;
    this.bodies.push(body);
    this.budget -= def.cost;
    this.sounds.click();
  }

  fireCannon(tx, ty) {
    if (this.challenge.current.id === 'demolition' && this.challenge.cannonballsLeft <= 0) {
      this.status = 'Out of cannonballs — press R to reset.';
      return;
    }
    const fromX = 170, fromY = GROUND_Y - 70;
    const ball = spawnPart(this.world, 'cannon', fromX, fromY);
    this.bodies.push(ball);
    const dx = tx - fromX, dy = ty - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const speed = 22;
    ball.particles[0].kick((dx / len) * speed, (dy / len) * speed);
    this.renderer.burst(fromX, fromY, 10, '#ffb347', 220);
    this.renderer.shake = 8;
    this.sounds.thud(12);
    if (this.challenge.current.id === 'demolition') this.challenge.cannonballsLeft--;
  }

  link(kind, pa, pb) {
    const def = PART_DEFS[kind];
    if (this.budget < def.cost) { this.status = 'Not enough budget — press R to reset.'; return; }
    linkParts(this.world, kind, pa, pb);
    this.budget -= def.cost;
    this.sounds.click();
  }

  spawnVehicleAt(x, y) {
    const { chassis, wheels } = spawnVehicle(this.world, x, y);
    this.bodies.push(chassis, ...wheels);
    this.vehicles.push({ chassis, wheels });
    this.sounds.click();
  }

  anchorParticle(x, y) {
    const p = new Particle(x, y, 4, 0);
    this.world.addParticle(p);
    return p;
  }

  eraseAt(x, y) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (b.isTarget) continue;
      const hit = b.particles.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 14);
      if (hit) {
        this.world.removeBodyParticles(b.particles);
        this.bodies.splice(i, 1);
        this.renderer.burst(x, y, 8, '#9fb2c8', 120);
        this.sounds.click();
        return;
      }
    }
  }

  toggleSim() {
    this.mode = this.mode === 'build' ? 'play' : 'build';
    if (this.mode === 'play') this.status = 'Simulating — watch it hold… or fall apart.';
    this.sounds.click();
  }

  // ---- per-frame facts for the challenge --------------------------------
  facts() {
    let highestTop = GROUND_Y;
    let maxSpeed = 0;
    for (const b of this.bodies) {
      if (b.dead) continue;
      highestTop = Math.min(highestTop, b.top);
      maxSpeed = Math.max(maxSpeed, b.speed);
    }
    const ball = this.testBall;
    const targetsDown = this.targets.filter((t) =>
      t.cy > GROUND_Y - 70 || Math.abs(t.cx - t.homeX) > 90).length;
    const cannonballs = this.bodies.filter((b) => b.kind === 'cannon');
    const cannonballsSettled = cannonballs.length > 0 &&
      cannonballs.every((b) => b.speed < 1.5);
    return {
      groundY: GROUND_Y,
      highestTop,
      settled: maxSpeed < 2.5,
      ballX: ball ? ball.cx : 0,
      ballOnGround: ball ? Math.abs(ball.cy - (GROUND_Y - 17)) < 26 : false,
      ballFell: ball ? ball.cy > GROUND_Y + 60 : false,
      pitRight: this.pitRight,
      targetsDown,
      targetsTotal: this.targets.length,
      cannonballsSettled,
    };
  }

  // ---- main loop ---------------------------------------------------------
  frame(dt) {
    this.time += dt;
    // demo cannonball, fired once on a timer. Demolition aims low — at the
    // tower's base — so the whole stack topples instead of just losing its
    // top bricks; Skyline aims at the tower's middle.
    if (this.demoCannonAt !== null && !this.demoCannonFired && this.time >= this.demoCannonAt) {
      this.demoCannonFired = true;
      const ty = this.challenge.current.id === 'demolition'
        ? GROUND_Y - 90 : GROUND_Y - 320;
      this.fireCannon(760, ty);
    }
    if (this.mode === 'play') {
      this.world.bodies = this.bodies;
      // the bridge test ball hops onto the deck the moment simulation starts
      if (this.challenge.current.id === 'bridge' && !this.ballLaunched && this.testBall) {
        this.ballLaunched = true;
        this.testBall.particles[0].kick(9, -4.5);
      }
      // drive vehicles with arrow keys
      const dir = this.input.driveDirection();
      if (dir !== 0) {
        for (const v of this.vehicles) {
          for (const w of v.wheels) {
            const p = w.particles[0];
            p.kick(dir * 0.55, 0);
            w.spin = (w.spin || 0) + dir * 0.09;
          }
        }
      }
      const step = 1 / 60;
      let acc = dt;
      let n = 0;
      while (acc > 0 && n < 4) {
        this.world.step(Math.min(step, acc));
        acc -= step;
        n++;
      }
      // wheel spin follows rolling
      for (const v of this.vehicles) {
        for (const w of v.wheels) {
          const p = w.particles[0];
          w.spin = (w.spin || 0) + (p.x - p.px) / 26;
        }
      }
      // clean up bodies that fell into the pit or off the world
      for (const b of this.bodies) {
        if (b.cy > H + 200) {
          b.dead = true;
          this.world.removeBodyParticles(b.particles);
        }
      }
      this.bodies = this.bodies.filter((b) => !b.dead);
    }
    const wasWon = this.challenge.won;
    this.status = this.challenge.update(dt, this.facts());
    if (this.challenge.won && !wasWon) this.sounds.win();
    this.won = this.challenge.won;
    this.render();
  }

  render() {
    const ghost = (this.mode === 'build' && this.input.mouse.x > 120)
      ? { kind: this.selectedPart, x: this.input.mouse.x, y: this.input.mouse.y, angle: this.input.ghostAngle }
      : null;
    this.renderer.draw({
      world: this.world,
      bodies: this.bodies,
      time: this.time,
      groundY: GROUND_Y,
      challengeId: this.challenge.current.id,
      challengeIndex: this.challenge.index,
      challengeNames: CHALLENGES.map((c) => c.name),
      challengeBlurb: this.challenge.current.blurb,
      hint: this.challenge.current.hint,
      goalLineY: this.challenge.current.goalLineY,
      pitLeft: this.pitLeft,
      pitRight: this.pitRight,
      status: this.status,
      score: this.challenge.score,
      stars: this.challenge.stars,
      partCount: this.bodies.length,
      budget: this.budget,
      selectedPart: this.selectedPart,
      mode: this.mode,
      ghost,
      won: this.won,
    });
  }
}

function boot() {
  const canvas = document.getElementById('game');
  canvas.width = W;
  canvas.height = H;
  const game = new Game(canvas);
  window.__game = game; // debug handle: lets a CDP probe read live state
  const params = new URLSearchParams(location.search);
  const demo = parseInt(params.get('demo') || '0', 10);
  if (demo >= 1 && demo <= 4) buildDemo(game, demo);
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.frame(dt);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
