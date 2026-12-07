// Volcano Derby — match state: teams, players, ball, score and clock.
// World owns no drawing and no input; it only builds and resets state.

import { PITCH, TEAMS, MATCH_SECONDS, STAMINA, PLAYER_RADIUS } from './config.js';

export function makePlayer(teamKey, number, role, homeX, homeY) {
  return {
    team: teamKey,
    number,
    role, // 'gk' | 'df' | 'mf' | 'fw'
    homeX,
    homeY,
    x: homeX,
    y: homeY,
    vx: 0,
    vy: 0,
    facing: teamKey === 'home' ? 0 : Math.PI, // radians, 0 = to the right
    radius: PLAYER_RADIUS,
    stamina: STAMINA.max,
    sprinting: false,
    tackleCooldown: 0,
    hasBall: false,
    isControlled: false,
  };
}

// Formation spots, mirrored for the away team. x is measured from the team's own goal.
function formationSpots(teamKey) {
  const left = teamKey === 'home';
  const sign = left ? 1 : -1;
  const gx = left ? 30 : PITCH.width - 30;
  const mid = (f) => (left ? f : PITCH.width - f);
  return [
    makePlayer(teamKey, 1, 'gk', gx, PITCH.height / 2),
    makePlayer(teamKey, 2, 'df', mid(170), PITCH.height * 0.24),
    makePlayer(teamKey, 3, 'df', mid(170), PITCH.height * 0.76),
    makePlayer(teamKey, 4, 'mf', mid(360), PITCH.height * 0.38),
    makePlayer(teamKey, 5, 'fw', mid(430), PITCH.height * 0.62),
  ];
}

export function makeBall() {
  return {
    x: PITCH.width / 2,
    y: PITCH.height / 2,
    vx: 0,
    vy: 0,
    z: 0, // height above the pitch, for shot arcs
    vz: 0,
    owner: null, // the player currently dribbling it, or null when loose
    lastTouch: null,
    looseTimer: 0,
    ignorePlayer: null, // the player who just passed/shot may not trap it straight back
    ignoreTimer: 0,
  };
}

export function makeMatch() {
  const match = {
    phase: 'menu', // 'menu' | 'playing' | 'goal' | 'fulltime'
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players: [...formationSpots('home'), ...formationSpots('away')],
    ball: makeBall(),
    kickoffTeam: 'home',
    goalBanner: null, // { text, timer }
    goalScorer: null,
    shotCount: { home: 0, away: 0 },
    passCount: { home: 0, away: 0 },
    crowdExcitement: 0, // 0..1, drives the crowd animation and cheer volume
    message: null,
    winner: null,
    kickoffGrace: 0, // seconds after a kick-off during which no tackle lands
    events: [], // short trail of match events (pass, tackle, shot, goal), for debugging
  };
  placeForKickoff(match, 'home');
  return match;
}

export function teamPlayers(match, teamKey) {
  return match.players.filter((p) => p.team === teamKey);
}

export function otherTeam(teamKey) {
  return teamKey === 'home' ? 'away' : 'home';
}

export function goalXFor(teamKey) {
  // the goal the team attacks: home attacks the right-hand goal
  return teamKey === 'home' ? PITCH.width : 0;
}

export function placeForKickoff(match, teamKey) {
  match.kickoffTeam = teamKey;
  match.kickoffGrace = 1.2; // a beat to play before the press arrives
  for (const p of match.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.hasBall = false;
    p.isControlled = false;
    p.tackleCooldown = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
  }
  match.ball = makeBall();
  const kicker = teamPlayers(match, teamKey).find((p) => p.role === 'fw');
  match.ball.owner = kicker;
  kicker.hasBall = true;
  kicker.x = PITCH.width / 2 - (teamKey === 'home' ? 26 : -26);
  kicker.y = PITCH.height / 2;
  match.ball.x = kicker.x + (teamKey === 'home' ? 18 : -18);
  match.ball.y = kicker.y;
  // the controlled player is the teammate nearest the ball
  const controlled = nearestToBall(match, teamKey);
  if (controlled) controlled.isControlled = true;
}

export function controlledPlayer(match) {
  return match.players.find((p) => p.isControlled) ?? null;
}

export function nearestToBall(match, teamKey) {
  let best = null;
  let bestD = Infinity;
  for (const p of teamPlayers(match, teamKey)) {
    const d = Math.hypot(p.x - match.ball.x, p.y - match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function teamName(teamKey) {
  return TEAMS[teamKey].name;
}

export function teamShort(teamKey) {
  return TEAMS[teamKey].short;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function decideWinner(match) {
  if (match.score.home > match.score.away) return 'home';
  if (match.score.away > match.score.home) return 'away';
  return 'draw';
}
