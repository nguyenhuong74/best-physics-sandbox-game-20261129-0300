// demo.js — scripted scenes for screenshots (?demo=1/2/3). Each one builds a
// lively scene with the game's own placement code and starts the simulation,
// so a screenshot is a real render of the game playing itself.
// Scenes are laid out with a hair of air between touching parts (rows 59px
// apart for 56px bricks) so nothing starts out overlapping and exploding.

import { Constraint } from './physics.js';
import { spawnPart, linkParts, spawnVehicle } from './parts.js';

export function buildDemo(game, mode) {
  const world = game.world;
  const gy = game.groundY;
  // Register a spawned body with the game so it renders and scores.
  const add = (body) => { if (body) game.bodies.push(body); return body; };

  if (mode === 1) {
    // A tall brick tower reaching past the gold line; a cannonball is
    // launched at it 1.2s after load, so the shot catches it mid-collapse.
    game.selectChallenge(0);
    const cx = 700;
    for (let row = 0; row < 7; row++) {
      const y = gy - 28 - row * 59;
      add(spawnPart(world, 'brick', cx - 30, y));
      add(spawnPart(world, 'brick', cx + 30, y));
    }
    add(spawnPart(world, 'plank', cx, gy - 28 - 6 * 59 - 36, 0));
    add(spawnPart(world, 'ball', cx - 120, gy - 20));
    add(spawnPart(world, 'wheel', cx + 170, gy - 26));
    add(spawnPart(world, 'beam', cx - 215, gy - 90, 0.5));
    game.mode = 'play';
    game.demoCannonAt = 1.2;
  } else if (mode === 2) {
    // A plank deck across the pit, flush with the banks, pinned at its
    // middle joint and held by ropes from the cliff anchors; the test ball
    // rolls across it.
    game.selectChallenge(1);
    const { pitLeft, pitRight } = game;
    const deckY = gy - 8;
    const left = add(spawnPart(world, 'plank', pitLeft + 40, deckY, 0));
    const right = add(spawnPart(world, 'plank', pitRight - 40, deckY, 0));
    // pin the two planks together at their touching corners (a hinge)
    world.addConstraint(new Constraint(left.particles[1], right.particles[0], 0, 'rigid', 1, 0.3));
    world.addConstraint(new Constraint(left.particles[2], right.particles[3], 0, 'rigid', 1, 0.3));
    // triangulate the joint so it cannot fold open under the ball
    const d1 = Math.hypot(right.particles[3].x - left.particles[1].x, right.particles[3].y - left.particles[1].y);
    const d2 = Math.hypot(right.particles[0].x - left.particles[2].x, right.particles[0].y - left.particles[2].y);
    world.addConstraint(new Constraint(left.particles[1], right.particles[3], d1, 'rigid', 1, 0.3));
    world.addConstraint(new Constraint(left.particles[2], right.particles[0], d2, 'rigid', 1, 0.3));
    // ropes from the cliff anchors to the deck ends and the middle joint.
    // The joint ropes are pre-tensioned (rest 97% of their span) so they
    // hold the joint up instead of going slack under the deck's own weight.
    const anchorL = game.anchorL;
    const anchorR = game.anchorR;
    linkParts(world, 'rope', anchorL, left.particles[0]);
    linkParts(world, 'rope', anchorR, right.particles[1]);
    for (const [anchor, joint] of [[anchorL, left.particles[1]], [anchorR, right.particles[0]]]) {
      const rest = Math.hypot(joint.x - anchor.x, joint.y - anchor.y) * 0.995;
      world.addConstraint(new Constraint(anchor, joint, rest, 'rope', 1, 0.5));
    }
    // X-brace: each anchor also holds the far end of the opposite plank,
    // so the deck cannot rotate down at the joint
    linkParts(world, 'rope', anchorL, right.particles[1]);
    linkParts(world, 'rope', anchorR, left.particles[0]);
    // the test ball, already rolling in from the left bank (the sim launch
    // in main.js gives it its hop onto the deck)
    game.mode = 'play';
  } else if (mode === 3) {
    // Demolition: the setup tower (bricks + 5 target crates) is already in
    // place; add a wheel and fire a cannonball at it.
    game.selectChallenge(2);
    add(spawnPart(world, 'wheel', 960, gy - 26));
    game.mode = 'play';
    game.demoCannonAt = 0.6;
  } else if (mode === 4) {
    // Free play: a drivable vehicle beside a plank ramp leaning on a brick.
    game.selectChallenge(3);
    add(spawnPart(world, 'brick', 660, gy - 28));
    add(spawnPart(world, 'plank', 600, gy - 35, -0.35));
    const { chassis, wheels } = spawnVehicle(world, 380, gy - 26);
    game.bodies.push(chassis, ...wheels);
    game.vehicles.push({ chassis, wheels });
    add(spawnPart(world, 'ball', 900, gy - 20));
    game.mode = 'play';
  }
}
