// Volcano Derby — team brains: pressing, support runs, goalkeeping and
// the automatic switch of the player you control when possession changes.

import { PITCH, SPEEDS, AI, STAMINA } from './config.js';
import {
  goalXFor,
  otherTeam,
  teamPlayers,
  nearestToBall,
  controlledPlayer,
} from './world.js';
import { clampToPitch, movePlayer, tryTackle, tryTrap, passBall, shootBall } from './physics.js';

function setVelocity(player, tx, ty, speed) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  player.vx = (dx / d) * speed;
  player.vy = (dy / d) * speed;
}

function goalAngleClear(match, shooter) {
  const gx = goalXFor(shooter.team);
  const top = { x: gx, y: PITCH.height / 2 - PITCH.goalWidth / 2 + 12 };
  const bottom = { x: gx, y: PITCH.height / 2 + PITCH.goalWidth / 2 - 12 };
  const a1 = Math.atan2(top.y - shooter.y, top.x - shooter.x);
  const a2 = Math.atan2(bottom.y - shooter.y, bottom.x - shooter.x);
  return Math.abs(a1 - a2) > AI.shootAngle * 0.4;
}

function bestPassTarget(match, passer) {
  const mates = teamPlayers(match, passer.team).filter((p) => p !== passer);
  const gx = goalXFor(passer.team);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    // Prefer teammates further up the pitch and in space.
    const progress = (m.x - passer.x) * (passer.team === 'home' ? 1 : -1);
    let nearestFoe = Infinity;
    for (const foe of teamPlayers(match, otherTeam(passer.team))) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - m.x, foe.y - m.y));
    }
    const score = progress * 1.4 + Math.min(nearestFoe, 220) - Math.hypot(m.x - passer.x, m.y - passer.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function goalkeeperBrain(match, gk, dt) {
  const b = match.ball;
  const ownGoalX = gk.team === 'home' ? 0 : PITCH.width;
  const guardX = gk.team === 'home' ? 34 : PITCH.width - 34;
  const ballSpeed = Math.hypot(b.vx, b.vy);
  // A shot is incoming when the loose ball travels fast toward our own goal.
  const towardOwnGoal = ownGoalX === 0 ? b.vx < 0 : b.vx > 0;
  const incoming = b.owner === null && ballSpeed > 260 && towardOwnGoal;
  let targetY = PITCH.height / 2 + (b.y - PITCH.height / 2) * 0.55;
  let speed = SPEEDS.goalkeeper;
  if (incoming) {
    // Dive across: sprint toward the ball's line to cut the shot off.
    targetY = b.y + b.vy * 0.12;
    speed = SPEEDS.goalkeeper * 1.35;
  }
  targetY = Math.max(PITCH.height / 2 - PITCH.goalWidth / 2 - 26, Math.min(PITCH.height / 2 + PITCH.goalWidth / 2 + 26, targetY));
  setVelocity(gk, guardX, targetY, speed);
  movePlayer(gk, dt);
  if (!b.owner) tryTrap(match, gk);
  if (gk.hasBall) {
    // A keeper who catches it clears long up the pitch after a beat.
    const mate = bestPassTarget(match, gk);
    if (mate) passBall(match, gk, mate.x, mate.y);
  }
}

function outfieldBrain(match, player, dt) {
  const b = match.ball;
  const myTeam = teamPlayers(match, player.team);
  const foes = teamPlayers(match, otherTeam(player.team));
  const iAmNearest = nearestToBall(match, player.team) === player;
  const ballOwnedByUs = b.owner && b.owner.team === player.team;
  const ballOwnedByThem = b.owner && b.owner.team !== player.team;

  if (player.hasBall) {
    // Carrier: drive at the goal, shoot when in range, pass when pressed.
    const gx = goalXFor(player.team);
    const distGoal = Math.hypot(gx - player.x, PITCH.height / 2 - player.y);
    const nearestFoe = foes.reduce((m, f) => Math.min(m, Math.hypot(f.x - player.x, f.y - player.y)), Infinity);
    if (distGoal < AI.shootDistance && goalAngleClear(match, player)) {
      shootBall(match, player);
      player.vx = 0;
      player.vy = 0;
      return;
    }
    if (nearestFoe < 46) {
      const mate = bestPassTarget(match, player);
      if (mate) {
        passBall(match, player, mate.x + mate.vx * 0.3, mate.y + mate.vy * 0.3);
        return;
      }
    }
    setVelocity(player, gx, PITCH.height / 2 + (player.y - PITCH.height / 2) * 0.4, SPEEDS.aiJog * 1.15);
    movePlayer(player, dt);
    return;
  }

  if (ballOwnedByUs) {
    // Support: spread out ahead of the ball, stay onside of the play.
    const carrier = b.owner;
    const ahead = player.team === 'home' ? 1 : -1;
    const lane = (player.number % 2 === 0 ? -1 : 1) * AI.supportSpread;
    const tx = Math.max(60, Math.min(PITCH.width - 60, carrier.x + ahead * 130 + (player.role === 'fw' ? ahead * 60 : 0)));
    const ty = Math.max(50, Math.min(PITCH.height - 50, carrier.y + lane * 0.8));
    setVelocity(player, tx, ty, SPEEDS.aiJog);
    movePlayer(player, dt);
    return;
  }

  if (ballOwnedByThem) {
    if (iAmNearest) {
      // Press the carrier and try the tackle.
      setVelocity(player, b.x, b.y, SPEEDS.aiJog * 1.25);
      movePlayer(player, dt);
      tryTackle(match, player, dt);
    } else {
      // Mark space: drop between the ball and our goal, near our home spot.
      const tx = (player.homeX + b.x) / 2;
      const ty = (player.homeY + b.y) / 2;
      setVelocity(player, tx, ty, SPEEDS.aiJog * 0.9);
      movePlayer(player, dt);
    }
    return;
  }

  // Loose ball: the nearest player of each team chases it, the rest hold shape.
  if (iAmNearest) {
    setVelocity(player, b.x, b.y, SPEEDS.aiJog * 1.3);
    movePlayer(player, dt);
    tryTrap(match, player);
  } else {
    setVelocity(player, player.homeX, player.homeY, SPEEDS.aiJog * 0.8);
    movePlayer(player, dt);
  }
}

export function stepAi(match, dt) {
  for (const p of match.players) {
    if (p.isControlled) continue;
    if (p.role === 'gk') goalkeeperBrain(match, p, dt);
    else outfieldBrain(match, p, dt);
    // Stamina recovers for AI players; they never sprint.
    p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regenPerSecond * dt);
  }
}

// After possession changes, control passes to the teammate nearest the ball.
export function autoSwitchControl(match) {
  const current = controlledPlayer(match);
  const b = match.ball;
  if (b.owner && b.owner.team === 'home') {
    if (current !== b.owner) {
      if (current) current.isControlled = false;
      b.owner.isControlled = true;
    }
    return;
  }
  const nearest = nearestToBall(match, 'home');
  if (nearest && current !== nearest) {
    if (current) current.isControlled = false;
    nearest.isControlled = true;
  }
}

export function moveControlledPlayer(match, player, dir, sprinting, dt) {
  const carrying = player.hasBall;
  let speed = sprinting && player.stamina > STAMINA.minToSprint ? SPEEDS.sprint : SPEEDS.walk;
  if (carrying) speed = Math.min(speed, SPEEDS.dribble + (sprinting ? 40 : 0));
  player.sprinting = sprinting && speed === SPEEDS.sprint;
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - STAMINA.sprintDrainPerSecond * dt);
  } else {
    player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.regenPerSecond * dt);
  }
  player.vx = dir.x * speed;
  player.vy = dir.y * speed;
  movePlayer(player, dt);
  clampToPitch(player, player.radius);
}
