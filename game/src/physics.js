// Volcano Derby — ball physics: rolling, shot arcs, posts, goals and tackles.
// Physics never reads input and never draws; it moves the world one step.

import { PITCH, BALL, BALL_RADIUS, AI, MATCH_SECONDS } from './config.js';
import { goalXFor, otherTeam, teamPlayers } from './world.js';

const GOAL_TOP = PITCH.height / 2 - PITCH.goalWidth / 2;
const GOAL_BOTTOM = PITCH.height / 2 + PITCH.goalWidth / 2;
const GRAVITY = 520; // pulls a lifted ball back to the turf

export function clampToPitch(p, radius) {
  p.x = Math.max(radius, Math.min(PITCH.width - radius, p.x));
  p.y = Math.max(radius, Math.min(PITCH.height - radius, p.y));
}

export function stepBall(match, dt) {
  const b = match.ball;
  if (b.ignoreTimer > 0) b.ignoreTimer -= dt;
  if (b.owner) {
    // Dribbling: the ball rides just ahead of its carrier's feet.
    const o = b.owner;
    b.x = o.x + Math.cos(o.facing) * (o.radius + BALL_RADIUS + 2);
    b.y = o.y + Math.sin(o.facing) * (o.radius + BALL_RADIUS + 2);
    b.vx = 0;
    b.vy = 0;
    b.z = 0;
    b.vz = 0;
    return null;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  b.vz -= GRAVITY * dt;
  if (b.z <= 0) {
    b.z = 0;
    b.vz = 0;
  }
  // Rolling drag: exponential decay, so fast balls keep gliding and slow ones settle.
  const drag = Math.pow(BALL.friction, dt);
  b.vx *= drag;
  b.vy *= drag;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < BALL.stopSpeed) {
    b.vx = 0;
    b.vy = 0;
  }
  if (speed > BALL.maxSpeed) {
    b.vx = (b.vx / speed) * BALL.maxSpeed;
    b.vy = (b.vy / speed) * BALL.maxSpeed;
  }
  b.looseTimer += dt;
  return checkGoalOrPosts(match);
}

function checkGoalOrPosts(match) {
  const b = match.ball;
  // A ball crossing a goal line inside the mouth, while low, is a goal.
  if (b.x - BALL_RADIUS <= 0 && b.y > GOAL_TOP && b.y < GOAL_BOTTOM && b.z < 46) {
    return { scorer: 'away' };
  }
  if (b.x + BALL_RADIUS >= PITCH.width && b.y > GOAL_TOP && b.y < GOAL_BOTTOM && b.z < 46) {
    return { scorer: 'home' };
  }
  // Posts: the ball bounces off the two uprights of each goal.
  for (const gx of [0, PITCH.width]) {
    for (const gy of [GOAL_TOP, GOAL_BOTTOM]) {
      const dx = b.x - gx;
      const dy = b.y - gy;
      const d = Math.hypot(dx, dy);
      if (d < BALL_RADIUS + 4 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 2 * dot * nx;
          b.vy -= 2 * dot * ny;
        }
        b.x = gx + nx * (BALL_RADIUS + 4);
        b.y = gy + ny * (BALL_RADIUS + 4);
      }
    }
  }
  // Touchlines and the goal line outside the mouth: the ball bounces back in.
  if (b.x < BALL_RADIUS) {
    b.x = BALL_RADIUS;
    b.vx = Math.abs(b.vx) * 0.55;
  }
  if (b.x > PITCH.width - BALL_RADIUS) {
    b.x = PITCH.width - BALL_RADIUS;
    b.vx = -Math.abs(b.vx) * 0.55;
  }
  if (b.y < BALL_RADIUS) {
    b.y = BALL_RADIUS;
    b.vy = Math.abs(b.vy) * 0.55;
  }
  if (b.y > PITCH.height - BALL_RADIUS) {
    b.y = PITCH.height - BALL_RADIUS;
    b.vy = -Math.abs(b.vy) * 0.55;
  }
  return null;
}

// A loose ball close to a player's feet is trapped and becomes a dribble.
export function tryTrap(match, player) {
  const b = match.ball;
  if (b.owner || b.z > 30) return false;
  if (b.ignorePlayer === player && b.ignoreTimer > 0) return false;
  const d = Math.hypot(player.x - b.x, player.y - b.y);
  if (d < player.radius + BALL_RADIUS + 6) {
    giveBall(match, player);
    return true;
  }
  return false;
}

export function logEvent(match, type, detail) {
  match.events.push({ t: +(MATCH_SECONDS - match.clock).toFixed(2), type, ...detail });
  if (match.events.length > 40) match.events.shift();
}

export function giveBall(match, player) {
  if (match.ball.owner) match.ball.owner.hasBall = false;
  match.ball.owner = player;
  player.hasBall = true;
  match.ball.lastTouch = player.team;
  match.ball.looseTimer = 0;
}

export function releaseBall(match) {
  if (match.ball.owner) {
    match.ball.ignorePlayer = match.ball.owner;
    match.ball.ignoreTimer = 0.5;
    match.ball.owner.hasBall = false;
  }
  match.ball.owner = null;
  match.ball.looseTimer = 0;
}

export function passBall(match, passer, targetX, targetY) {
  const b = match.ball;
  if (!passer.hasBall) return false;
  const dx = targetX - b.x;
  const dy = targetY - b.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return false;
  releaseBall(match);
  const speed = Math.min(BALL.passSpeed + d * 0.55, 760);
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.lastTouch = passer.team;
  match.passCount[passer.team] += 1;
  logEvent(match, 'pass', { team: passer.team, from: passer.number, to: `${Math.round(targetX)},${Math.round(targetY)}` });
  return true;
}

export function shootBall(match, shooter) {
  const b = match.ball;
  if (!shooter.hasBall) return false;
  const gx = goalXFor(shooter.team);
  const gy = PITCH.height / 2 + (Math.random() - 0.5) * PITCH.goalWidth * 0.55;
  const dx = gx - b.x;
  const dy = gy - b.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return false;
  releaseBall(match);
  b.vx = (dx / d) * BALL.shootSpeed;
  b.vy = (dy / d) * BALL.shootSpeed;
  b.vz = BALL.shootLift * (0.7 + Math.random() * 0.5);
  b.lastTouch = shooter.team;
  match.shotCount[shooter.team] += 1;
  logEvent(match, 'shot', { team: shooter.team, by: shooter.number });
  return true;
}

// A defender close to the carrier can win the ball, on a cooldown.
export function tryTackle(match, tackler, dt) {
  const b = match.ball;
  if (match.kickoffGrace > 0) return false; // let the kick-off breathe
  if (!b.owner || b.owner.team === tackler.team) return false;
  if (tackler.tackleCooldown > 0) return false;
  const d = Math.hypot(tackler.x - b.owner.x, tackler.y - b.owner.y);
  if (d < AI.tackleRange + tackler.radius) {
    tackler.tackleCooldown = AI.tackleCooldownSeconds;
    giveBall(match, tackler);
    logEvent(match, 'tackle', { team: tackler.team, by: tackler.number, from: b.owner?.number ?? null });
    return true;
  }
  return false;
}

// Soft body separation so players never stack on one another.
export function separatePlayers(match) {
  const ps = match.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampToPitch(a, a.radius);
        clampToPitch(b, b.radius);
      }
    }
  }
}

export function movePlayer(player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampToPitch(player, player.radius);
  if (Math.hypot(player.vx, player.vy) > 20) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
  if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
}
