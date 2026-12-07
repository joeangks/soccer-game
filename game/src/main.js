// Volcano Derby — game loop and match flow: menu, kick-off, play, goal,
// full time. Owns the clock, the score and the switch between phases.

import { MATCH_SECONDS, GOAL_CELEBRATION_SECONDS, TEAMS } from './config.js';
import {
  makeMatch,
  placeForKickoff,
  controlledPlayer,
  nearestToBall,
  otherTeam,
  teamName,
  decideWinner,
} from './world.js';
import { stepBall, tryTrap, passBall, shootBall, separatePlayers } from './physics.js';
import { stepAi, autoSwitchControl, moveControlledPlayer } from './ai.js';
import { makeInput, attachInput, moveDirection, isSprinting, consumeActions } from './input.js';
import { makeAudio, ensureAudio, playKick, playWhistle, playCheer, playClick } from './audio.js';
import { render, toPitch, CANVAS_WIDTH, CANVAS_HEIGHT } from './render.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;
const ctx = canvas.getContext('2d');

const match = makeMatch();
const input = makeInput();
const audio = makeAudio();
attachInput(input, canvas, toPitch);

let lastTime = performance.now();
let elapsed = 0;

function startMatch() {
  ensureAudio(audio);
  playClick(audio);
  match.phase = 'playing';
  match.clock = MATCH_SECONDS;
  match.score = { home: 0, away: 0 };
  match.shotCount = { home: 0, away: 0 };
  match.passCount = { home: 0, away: 0 };
  match.goalBanner = null;
  match.winner = null;
  placeForKickoff(match, 'home');
  playWhistle(audio, 1);
}

function onGoal(scorer) {
  match.score[scorer] += 1;
  match.phase = 'goal';
  match.goalBanner = {
    text: `${teamName(scorer)} score — ${match.score.home} : ${match.score.away}`,
    timer: GOAL_CELEBRATION_SECONDS,
  };
  match.crowdExcitement = 1;
  playCheer(audio, 1);
  playWhistle(audio, 1);
  setTimeout(() => {
    // The banner timer is driven by the loop; this only clears the roar.
    match.crowdExcitement = 0.25;
  }, 2200);
}

function endMatch() {
  match.phase = 'fulltime';
  match.winner = decideWinner(match);
  match.crowdExcitement = match.winner === 'home' ? 0.8 : 0.3;
  playWhistle(audio, 3);
}

function bestPassTargetFor(player) {
  const mates = match.players.filter((p) => p.team === player.team && p !== player);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const progress = (m.x - player.x) * (player.team === 'home' ? 1 : -1);
    let nearestFoe = Infinity;
    for (const foe of match.players.filter((p) => p.team !== player.team)) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - m.x, foe.y - m.y));
    }
    const score = progress * 1.4 + Math.min(nearestFoe, 220) - Math.hypot(m.x - player.x, m.y - player.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function handlePlayerActions(actions) {
  const player = controlledPlayer(match);
  if (!player) return;
  if (actions.pass && player.hasBall) {
    let target = null;
    if (actions.clickPoint) {
      target = actions.clickPoint;
    } else {
      target = bestPassTargetFor(player);
    }
    if (target) {
      if (passBall(match, player, target.x, target.y)) playKick(audio);
    }
  } else if (actions.clickPoint && player.hasBall) {
    // A pitch click without a pass key still passes toward the clicked spot.
    if (passBall(match, player, actions.clickPoint.x, actions.clickPoint.y)) playKick(audio);
  }
  if (actions.shoot && player.hasBall) {
    if (shootBall(match, player)) playKick(audio);
  }
}

function handleMenuClick(actions) {
  const c = actions.clickCanvas;
  if (!c) return false;
  if (match.phase === 'menu') {
    if (c.x >= CANVAS_WIDTH / 2 - 150 && c.x <= CANVAS_WIDTH / 2 + 150 && c.y >= 520 && c.y <= 584) {
      startMatch();
      return true;
    }
  }
  if (match.phase === 'fulltime') {
    if (c.x >= CANVAS_WIDTH / 2 - 170 && c.x <= CANVAS_WIDTH / 2 + 170 && c.y >= 420 && c.y <= 484) {
      startMatch();
      return true;
    }
  }
  return false;
}

function step(dt) {
  const actions = consumeActions(input);
  if (match.phase === 'menu' || match.phase === 'fulltime') {
    if (input.anyKeyPressed && (input.keys.has('Enter') || input.keys.has('NumpadEnter'))) {
      input.anyKeyPressed = false;
      startMatch();
      return;
    }
    input.anyKeyPressed = false;
    if (handleMenuClick(actions)) return;
    return;
  }
  input.anyKeyPressed = false;

  if (match.phase === 'goal') {
    match.goalBanner.timer -= dt;
    match.crowdExcitement = Math.max(0.25, match.crowdExcitement - dt * 0.25);
    stepBall(match, dt);
    separatePlayers(match);
    if (match.goalBanner.timer <= 0) {
      match.goalBanner = null;
      match.phase = 'playing';
      // The team that conceded kicks off again.
      placeForKickoff(match, otherTeam(match.goalScorer ?? 'home'));
    }
    return;
  }

  // Playing: the clock runs.
  match.clock -= dt;
  if (match.kickoffGrace > 0) match.kickoffGrace -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    endMatch();
    return;
  }

  // The player you control.
  const player = controlledPlayer(match);
  if (player) {
    const dir = moveDirection(input);
    moveControlledPlayer(match, player, dir, isSprinting(input), dt);
    if (player.hasBall && (dir.x !== 0 || dir.y !== 0)) {
      player.facing = Math.atan2(dir.y, dir.x);
    }
  }
  handlePlayerActions(actions);

  // Everyone else thinks, then the ball moves and traps resolve.
  stepAi(match, dt);
  const goal = stepBall(match, dt);
  if (goal) {
    match.goalScorer = goal.scorer;
    onGoal(goal.scorer);
    return;
  }
  for (const p of match.players) {
    if (!match.ball.owner) tryTrap(match, p);
  }
  // A loose ball rolling to a stop near a player is picked up by the nearest.
  if (!match.ball.owner && Math.hypot(match.ball.vx, match.ball.vy) < 8) {
    const near = nearestToBall(match, match.ball.lastTouch ?? 'home');
    if (near && Math.hypot(near.x - match.ball.x, near.y - match.ball.y) < 40) {
      tryTrap(match, near);
    }
  }
  autoSwitchControl(match);
  separatePlayers(match);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;
  ensureAudioOnGesture();
  step(dt);
  render(ctx, match, elapsed);
  requestAnimationFrame(frame);
}

let gestureArmed = false;
function ensureAudioOnGesture() {
  if (gestureArmed) return;
  gestureArmed = true;
  window.addEventListener(
    'pointerdown',
    () => ensureAudio(audio),
    { once: true },
  );
  window.addEventListener(
    'keydown',
    () => ensureAudio(audio),
    { once: true },
  );
}

requestAnimationFrame(frame);

// Safe debug hook for automated play-testing only: it never changes normal play.
// Lets a test set the clock near full time, set a score, or force a kick-off.
window.__game = {
  match,
  input,
  start: startMatch,
  setClock(seconds) {
    match.clock = seconds;
  },
  setScore(home, away) {
    match.score.home = home;
    match.score.away = away;
  },
  kickoff(team) {
    placeForKickoff(match, team);
  },
  phase() {
    return match.phase;
  },
};
