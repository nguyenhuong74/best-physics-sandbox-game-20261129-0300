// challenges.js — the goals that turn the sandbox into a game. Three
// challenges plus free play; each one is scored live so the player can see
// the visible result of what they built.

export const CHALLENGES = [
  {
    id: 'skyline',
    name: 'SKYLINE',
    blurb: 'Build a tower that reaches the gold line — then keep it standing for 5s.',
    hint: 'Bricks at the base, planks across the top. Wide feet, narrow crown.',
    goalLineY: 300,
  },
  {
    id: 'bridge',
    name: 'BRIDGE THE GAP',
    blurb: 'Span the pit so the test ball can roll from the left bank to the right.',
    hint: 'Ropes from the cliff anchors hold a plank deck. Triangles don\'t sag.',
    goalLineY: null,
  },
  {
    id: 'demolition',
    name: 'DEMOLITION',
    blurb: 'Knock every target crate off its perch. You have 6 cannonballs.',
    hint: 'Aim high: a ball through the tower\'s middle drops the whole stack.',
    goalLineY: null,
  },
  {
    id: 'free',
    name: 'FREE PLAY',
    blurb: 'No rules. Build, break, rebuild. Press B to spawn a drivable vehicle.',
    hint: 'Arrow keys drive a vehicle. Space launches a cannonball.',
    goalLineY: null,
  },
];

export class ChallengeState {
  constructor() {
    this.index = 0;
    this.score = 0;         // total stars banked across challenges
    this.stars = [0, 0, 0, 0];
    this.bestHeight = 0;    // skyline: highest structure top reached (px above ground)
    this.holdTimer = 0;     // skyline: seconds the line has been held
    this.ballCrossed = false;
    this.targetsDown = 0;
    this.targetsTotal = 0;
    this.cannonballsLeft = 6;
    this.won = false;
    this.winTimer = 0;
  }

  get current() { return CHALLENGES[this.index]; }

  select(i) {
    this.index = i;
    this.won = false;
    this.winTimer = 0;
    this.holdTimer = 0;
    this.ballCrossed = false;
    this.targetsDown = 0;
    this.cannonballsLeft = 6;
    this.bestHeight = 0;
  }

  awardStars(n) {
    const i = this.index;
    if (n > this.stars[i]) {
      this.score += n - this.stars[i];
      this.stars[i] = n;
    }
    this.won = true;
  }

  // Called every frame with live world facts; returns a short status string.
  update(dt, facts) {
    const ch = this.current;
    if (this.won) { this.winTimer += dt; return 'CHALLENGE COMPLETE'; }
    if (ch.id === 'skyline') {
      const height = Math.max(0, facts.groundY - facts.highestTop);
      this.bestHeight = Math.max(this.bestHeight, height);
      const line = facts.groundY - (facts.groundY - ch.goalLineY);
      if (facts.highestTop <= ch.goalLineY && facts.settled) {
        this.holdTimer += dt;
        if (this.holdTimer >= 5) { this.awardStars(3); return 'CHALLENGE COMPLETE'; }
        return `HOLD IT… ${Math.ceil(5 - this.holdTimer)}s`;
      }
      this.holdTimer = 0;
      const need = Math.max(0, Math.round((facts.highestTop - ch.goalLineY) / 10));
      return need === 0 ? 'REACH THE GOLD LINE' : `${need * 10} px TO THE LINE`;
    }
    if (ch.id === 'bridge') {
      if (facts.ballX > facts.pitRight && facts.ballOnGround) {
        this.ballCrossed = true;
        this.awardStars(3);
        return 'CHALLENGE COMPLETE';
      }
      return facts.ballFell ? 'THE BALL FELL IN THE PIT — TRY AGAIN' : 'ROLL THE BALL ACROSS THE PIT';
    }
    if (ch.id === 'demolition') {
      this.targetsDown = facts.targetsDown;
      this.targetsTotal = facts.targetsTotal;
      if (facts.targetsTotal > 0 && facts.targetsDown >= facts.targetsTotal) {
        this.awardStars(this.cannonballsLeft >= 3 ? 3 : this.cannonballsLeft >= 1 ? 2 : 1);
        return 'CHALLENGE COMPLETE';
      }
      if (this.cannonballsLeft <= 0 && facts.cannonballsSettled) return 'OUT OF CANNONBALLS — PRESS R TO RESET';
      return `${facts.targetsDown}/${facts.targetsTotal} TARGETS DOWN · ${this.cannonballsLeft} BALLS LEFT`;
    }
    return `SCORE ${this.score} ★ · BUILD ANYTHING`;
  }
}
