// render.js — everything the player sees: the yard, the materials, the
// toolbar and the HUD. All art is drawn in code — no image files anywhere.

import { PART_DEFS } from './parts.js';

export const TOOLBAR = [
  { kind: 'plank',  x: 14, y: 96,  w: 92, h: 46 },
  { kind: 'beam',   x: 14, y: 150, w: 92, h: 46 },
  { kind: 'brick',  x: 14, y: 204, w: 92, h: 46 },
  { kind: 'ball',   x: 14, y: 258, w: 92, h: 46 },
  { kind: 'wheel',  x: 14, y: 312, w: 92, h: 46 },
  { kind: 'rope',   x: 14, y: 366, w: 92, h: 46 },
  { kind: 'spring', x: 14, y: 420, w: 92, h: 46 },
  { kind: 'cannon', x: 14, y: 474, w: 92, h: 46 },
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shake = 0;
    this.particles = []; // dust / debris / sparks: {x,y,vx,vy,life,color,size}
    this.flash = 0;
  }

  burst(x, y, n, color, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
        life: 0.5 + Math.random() * 0.5, max: 1, color, size: 2 + Math.random() * 4,
      });
    }
  }

  draw(state) {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.save();
    if (this.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.86;
    }
    this.drawSky(ctx, W, H, state.time);
    this.drawGround(ctx, W, H, state);
    this.drawGoalLine(ctx, W, state);
    this.drawConstraints(ctx, state);
    this.drawBodies(ctx, state);
    this.drawEffects(ctx, state);
    ctx.restore();
    this.drawToolbar(ctx, state);
    this.drawHud(ctx, W, state);
  }

  drawSky(ctx, W, H, t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1c2a4a');
    g.addColorStop(0.55, '#3a5a7d');
    g.addColorStop(1, '#8a6a4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // sun
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(W - 180, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,138,0.25)';
    ctx.beginPath(); ctx.arc(W - 180, 90, 62, 0, Math.PI * 2); ctx.fill();
    // drifting clouds
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 4; i++) {
      const cx = ((t * 6 + i * 340) % (W + 260)) - 130;
      const cy = 70 + i * 46;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40, cy + 6, 50, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // far hills
    ctx.fillStyle = '#2c3f5c';
    ctx.beginPath();
    ctx.moveTo(0, 560);
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 560 - Math.sin(x * 0.006 + 2) * 46 - 20);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  }

  drawGround(ctx, W, H, state) {
    const gy = state.groundY;
    ctx.fillStyle = '#5d4a33';
    ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = '#6f5b3e';
    ctx.fillRect(0, gy, W, 10);
    // grass strip
    ctx.fillStyle = '#4d7a3a';
    ctx.fillRect(0, gy - 4, W, 8);
    // dirt speckles
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 90; i++) {
      const x = (i * 137) % W;
      const y = gy + 16 + ((i * 53) % (H - gy - 24));
      ctx.fillRect(x, y, 5, 3);
    }
    // the pit (bridge challenge): a dark chasm in the ground
    if (state.challengeId === 'bridge') {
      const { pitLeft, pitRight } = state;
      ctx.fillStyle = '#0c0a08';
      ctx.fillRect(pitLeft, gy - 2, pitRight - pitLeft, H - gy + 2);
      ctx.fillStyle = '#3a2c1c';
      ctx.fillRect(pitLeft - 8, gy - 2, 8, 12);
      ctx.fillRect(pitRight, gy - 2, 8, 12);
      // cliff anchors: a post on the left bank (clear of the ball's hop),
      // a gold bolt on the right cliff
      ctx.fillStyle = '#6b4a26';
      ctx.fillRect(pitLeft - 64, gy - 60, 8, 60);
      ctx.fillStyle = '#c9a25e';
      ctx.beginPath(); ctx.arc(pitLeft - 60, gy - 60, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(pitRight + 4, gy - 60, 7, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawGoalLine(ctx, W, state) {
    if (state.challengeId !== 'skyline') return;
    const y = state.goalLineY;
    ctx.save();
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.moveTo(130, y); ctx.lineTo(W - 20, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('★ GOLD LINE — BUILD ABOVE IT', 150, y - 10);
    ctx.restore();
  }

  drawConstraints(ctx, state) {
    for (const c of state.world.constraints) {
      if (c.broken) continue;
      if (c.kind === 'rigid') continue; // rigid body edges are drawn with the body
      const { a, b } = c;
      ctx.save();
      if (c.kind === 'rope') {
        ctx.strokeStyle = '#d8c08a';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      } else if (c.kind === 'spring') {
        ctx.strokeStyle = '#58b6c9';
        ctx.lineWidth = 3;
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const coils = 7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (let i = 1; i < coils; i++) {
          const t = i / coils;
          const off = (i % 2 === 0 ? -1 : 1) * 7;
          ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawBodies(ctx, state) {
    for (const body of state.bodies) {
      if (body.dead) continue;
      if (body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'cannon') {
        this.drawCircleBody(ctx, body);
      } else {
        this.drawBoxBody(ctx, body);
      }
    }
    // ghost preview of the part about to be placed
    if (state.ghost) this.drawGhost(ctx, state.ghost);
  }

  drawBoxBody(ctx, body) {
    const [a, b, c, d] = body.corners();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
    const fill = PART_DEFS[body.kind]?.color || '#888888';
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.stroke();
    // material texture
    ctx.clip();
    if (body.kind === 'plank' || body.material === 'wood') {
      ctx.strokeStyle = 'rgba(90,50,10,0.5)';
      ctx.lineWidth = 1.5;
      const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.beginPath();
      ctx.moveTo(mx - Math.cos(ang) * 40, my - Math.sin(ang) * 40);
      ctx.lineTo(mx + Math.cos(ang) * 40, my + Math.sin(ang) * 40);
      ctx.stroke();
      // nails
      ctx.fillStyle = 'rgba(60,35,8,0.8)';
      ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * 0.12, a.y + (b.y - a.y) * 0.12, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * 0.88, a.y + (b.y - a.y) * 0.88, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (body.kind === 'beam') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = 'rgba(20,26,36,0.9)';
      for (const t of [0.2, 0.5, 0.8]) {
        ctx.beginPath();
        ctx.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (body.kind === 'brick') {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo((a.x + d.x) / 2, (a.y + d.y) / 2);
      ctx.lineTo((b.x + c.x) / 2, (b.y + c.y) / 2);
      ctx.stroke();
    } else if (body.kind === 'vehicle') {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), 30, 6);
      ctx.fillStyle = '#22303f';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('TUMBLE-1', (a.x + c.x) / 2 - 26, (a.y + c.y) / 2 + 4);
    }
    ctx.restore();
  }

  drawCircleBody(ctx, body) {
    const p = body.particles[0];
    const r = body.r || p.r;
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    const fill = PART_DEFS[body.kind]?.color || '#888888';
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.stroke();
    if (body.kind === 'wheel') {
      // hub + spokes so rolling reads on screen
      ctx.fillStyle = '#d8d3c3';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      const rot = (body.spin || 0);
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * r * 0.35, p.y + Math.sin(a) * r * 0.35);
        ctx.lineTo(p.x + Math.cos(a) * (r - 3), p.y + Math.sin(a) * (r - 3));
        ctx.stroke();
      }
    } else if (body.kind === 'ball') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (body.kind === 'cannon') {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    if (ghost.kind === 'ball' || ghost.kind === 'wheel' || ghost.kind === 'cannon') {
      const r = PART_DEFS[ghost.kind].cornerR;
      ctx.beginPath(); ctx.arc(ghost.x, ghost.y, r, 0, Math.PI * 2); ctx.fill();
    } else {
      const def = PART_DEFS[ghost.kind];
      ctx.save();
      ctx.translate(ghost.x, ghost.y);
      ctx.rotate(ghost.angle);
      ctx.fillRect(-def.w / 2, -def.h / 2, def.w, def.h);
      ctx.restore();
    }
    ctx.restore();
  }

  drawEffects(ctx, state) {
    const now = state.time;
    this.particles = this.particles.filter((p) => now - (p.born ?? now) < p.life || p.born === undefined);
    for (const p of this.particles) {
      if (p.born === undefined) p.born = now;
      const age = now - p.born;
      const t = age / p.life;
      if (t >= 1) continue;
      p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.vy += 300 * 0.016;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  drawToolbar(ctx, state) {
    ctx.save();
    // panel
    ctx.fillStyle = 'rgba(12,16,24,0.82)';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(8, 8, 104, 560, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('BUILD', 18, 30);
    ctx.fillStyle = '#9fb2c8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('parts · $' + state.budget + ' left', 18, 48);
    ctx.fillText('click a part,', 18, 62);
    ctx.fillText('then click', 18, 76);
    ctx.fillText('the yard', 18, 90);
    for (const slot of TOOLBAR) {
      const selected = state.selectedPart === slot.kind;
      ctx.fillStyle = selected ? 'rgba(255,210,74,0.28)' : 'rgba(255,255,255,0.07)';
      ctx.strokeStyle = selected ? '#ffd24a' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(slot.x, slot.y, slot.w, slot.h, 7);
      ctx.fill(); ctx.stroke();
      const def = PART_DEFS[slot.kind];
      ctx.fillStyle = '#f2f5f8';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(def.label, slot.x + 8, slot.y + 17);
      ctx.fillStyle = '#9fb2c8';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(`[${def.key}]  $${def.cost}`, slot.x + 8, slot.y + 34);
      // mini icon
      ctx.fillStyle = def.color;
      if (slot.kind === 'ball' || slot.kind === 'wheel' || slot.kind === 'cannon') {
        ctx.beginPath(); ctx.arc(slot.x + 76, slot.y + 24, 10, 0, Math.PI * 2); ctx.fill();
      } else if (slot.kind === 'rope') {
        ctx.strokeStyle = def.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(slot.x + 66, slot.y + 14); ctx.lineTo(slot.x + 86, slot.y + 34); ctx.stroke();
      } else if (slot.kind === 'spring') {
        ctx.strokeStyle = def.color; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) ctx.lineTo(slot.x + 66 + i * 3, slot.y + 14 + (i % 2 ? 16 : 0));
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(slot.x + 76, slot.y + 24);
        ctx.fillRect(-11, -4, 22, 8);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  drawHud(ctx, W, state) {
    ctx.save();
    // top bar
    ctx.fillStyle = 'rgba(12,16,24,0.82)';
    ctx.fillRect(120, 8, W - 140, 52);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(120, 8, W - 140, 52);
    // challenge tabs
    let tx = 132;
    for (let i = 0; i < state.challengeNames.length; i++) {
      const name = state.challengeNames[i];
      const active = i === state.challengeIndex;
      const w = 118;
      ctx.fillStyle = active ? '#ffd24a' : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.roundRect(tx, 16, w, 36, 7); ctx.fill();
      ctx.fillStyle = active ? '#1a1a1a' : '#dfe7ef';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(name, tx + 10, 39);
      if (state.stars[i] > 0) {
        ctx.fillStyle = active ? '#1a1a1a' : '#ffd24a';
        ctx.fillText('★'.repeat(state.stars[i]), tx + 10, 52);
      }
      tx += w + 8;
    }
    // status line
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(state.status, 132, 84);
    ctx.fillStyle = '#9fb2c8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(state.challengeBlurb, 132, 102);
    // score + controls, right side
    ctx.fillStyle = '#ffd24a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`★ ${state.score}  ·  parts ${state.partCount}`, W - 24, 40);
    ctx.fillStyle = '#c8d4e0';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Space simulate · R reset · B vehicle · ← → drive', W - 24, 58);
    ctx.textAlign = 'left';
    // bottom hint
    ctx.fillStyle = 'rgba(12,16,24,0.7)';
    ctx.fillRect(120, 762 - 40, W - 140, 30);
    ctx.fillStyle = '#c8d4e0';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(state.hint, 132, 762 - 20);
    // win banner
    if (state.won) {
      ctx.fillStyle = 'rgba(20,26,10,0.85)';
      ctx.fillRect(W / 2 - 260, 300, 520, 110);
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 3;
      ctx.strokeRect(W / 2 - 260, 300, 520, 110);
      ctx.fillStyle = '#ffd24a';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ CHALLENGE COMPLETE ★', W / 2, 345);
      ctx.fillStyle = '#ffffff';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText('Click a challenge tab above to try the next one, or keep building.', W / 2, 378);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }
}
