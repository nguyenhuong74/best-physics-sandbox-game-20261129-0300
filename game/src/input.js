// input.js — mouse + keyboard for Tumbleworks. Click a toolbar part, then
// click the yard to place it. Ropes and springs link two points: click one
// anchor, then another. Drag a placed part to nudge it; Delete erases the
// part under the cursor. Wheel / Q E rotate the ghost.

import { TOOLBAR } from './render.js';
import { PART_DEFS, nearestParticle } from './parts.js';

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game; // the main Game object (set by main.js)
    this.mouse = { x: 0, y: 0, down: false };
    this.ghostAngle = 0;
    this.linkAnchor = null; // {x, y, particle} for rope/spring first click
    this.eraseMode = false;
    this.dragging = null; // particle being dragged
    this.keys = new Set();

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      if (this.dragging) {
        this.dragging.x = this.mouse.x;
        this.dragging.y = this.mouse.y;
        this.dragging.px = this.mouse.x;
        this.dragging.py = this.mouse.y;
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.down = true;
      if (e.button === 0) this.handleClick();
    });
    canvas.addEventListener('mouseup', () => {
      this.mouse.down = false;
      this.dragging = null;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.ghostAngle += (e.deltaY > 0 ? 1 : -1) * Math.PI / 12;
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.handleKey(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  toolbarSlotAt(x, y) {
    return TOOLBAR.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
  }

  handleClick() {
    const g = this.game;
    const { x, y } = this.mouse;
    const slot = this.toolbarSlotAt(x, y);
    if (slot) {
      g.selectPart(slot.kind);
      g.sounds.click();
      this.linkAnchor = null;
      return;
    }
    const tab = g.challengeTabAt(x, y);
    if (tab >= 0) {
      g.selectChallenge(tab);
      g.sounds.click();
      return;
    }
    if (x < 120) return; // toolbar gutter
    if (this.eraseMode) { g.eraseAt(x, y); return; }
    const kind = g.selectedPart;
    if (kind === 'rope' || kind === 'spring') {
      const p = nearestParticle(g.world, x, y, 70);
      if (!p) { this.linkAnchor = null; return; }
      if (!this.linkAnchor) {
        this.linkAnchor = p;
        g.sounds.click();
      } else if (this.linkAnchor !== p) {
        g.link(kind, this.linkAnchor, p);
        this.linkAnchor = null;
      }
      return;
    }
    // Drag an existing part instead of placing on top of it (only in build mode).
    if (g.mode === 'build') {
      const p = nearestParticle(g.world, x, y, 26);
      if (p && p.body && p.body.kind !== 'anchor') {
        this.dragging = p;
        return;
      }
    }
    g.placePart(kind, x, y, this.ghostAngle);
  }

  handleKey(e) {
    const g = this.game;
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === ' ') { e.preventDefault(); g.toggleSim(); return; }
    if (k === 'r') { g.resetChallenge(); return; }
    if (k === 'b') { g.spawnVehicleAt(640, 640); return; }
    if (k === 'delete' || k === 'backspace') { this.eraseMode = !this.eraseMode; return; }
    if (k === 'q') { this.ghostAngle -= Math.PI / 12; return; }
    if (k === 'e') { this.ghostAngle += Math.PI / 12; return; }
    const def = Object.entries(PART_DEFS).find(([, d]) => d.key === k);
    if (def) { g.selectPart(def[0]); this.linkAnchor = null; return; }
    if (k === 'f1') g.selectChallenge(0);
    if (k === 'f2') g.selectChallenge(1);
    if (k === 'f3') g.selectChallenge(2);
    if (k === 'f4') g.selectChallenge(3);
  }

  // Vehicle driving: left/right arrows apply a push to motor wheels.
  driveDirection() {
    let dir = 0;
    if (this.keys.has('arrowleft')) dir -= 1;
    if (this.keys.has('arrowright')) dir += 1;
    return dir;
  }
}
