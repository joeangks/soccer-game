// Volcano Derby — everything on screen: stands and crowd, the marked pitch,
// both teams, the ball, the scoreboard, the clock and the menu/result screens.

import { PITCH, TEAMS } from './config.js';
import { formatClock, teamShort, teamName, decideWinner } from './world.js';

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;

// Pitch drawing area on the canvas; the scoreboard lives above it.
const SCALE = 1.1;
const OX = 90;
const OY = 72;

export function toPitch(canvasX, canvasY) {
  const px = (canvasX - OX) / SCALE;
  const py = (canvasY - OY) / SCALE;
  if (px < -20 || px > PITCH.width + 20 || py < -20 || py > PITCH.height + 20) return null;
  return { x: Math.max(0, Math.min(PITCH.width, px)), y: Math.max(0, Math.min(PITCH.height, py)) };
}

function px(x) {
  return OX + x * SCALE;
}
function py(y) {
  return OY + y * SCALE;
}
function ps(v) {
  return v * SCALE;
}

// Deterministic crowd dots, so the stands look the same every frame.
const CROWD = [];
{
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 520; i++) {
    const side = Math.floor(rand() * 4);
    let x;
    let y;
    if (side === 0) {
      x = rand() * CANVAS_WIDTH;
      y = 66 + rand() * 4;
    } else if (side === 1) {
      x = rand() * CANVAS_WIDTH;
      y = CANVAS_HEIGHT - 6 - rand() * 14;
    } else if (side === 2) {
      x = 8 + rand() * 66;
      y = 70 + rand() * (CANVAS_HEIGHT - 80);
    } else {
      x = CANVAS_WIDTH - 8 - rand() * 66;
      y = 70 + rand() * (CANVAS_HEIGHT - 80);
    }
    CROWD.push({ x, y, hue: rand(), phase: rand() * Math.PI * 2, size: 2.5 + rand() * 2.5 });
  }
}

const CROWD_COLORS = ['#ffd23e', '#e8442e', '#2e7fd9', '#f2f2f2', '#ff8fb3', '#7ee081'];

function drawStands(ctx, match, time) {
  ctx.fillStyle = '#274b2f';
  ctx.fillRect(0, 64, CANVAS_WIDTH, CANVAS_HEIGHT - 64);
  const exc = match.crowdExcitement;
  for (const dot of CROWD) {
    const jump = exc > 0.05 ? Math.abs(Math.sin(time * 9 + dot.phase)) * exc * 7 : 0;
    ctx.fillStyle = CROWD_COLORS[Math.floor(dot.hue * CROWD_COLORS.length)];
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards between the crowd and the pitch.
  ctx.fillStyle = '#12351a';
  ctx.fillRect(OX - 14, OY - 14, ps(PITCH.width) + 28, 10);
  ctx.fillRect(OX - 14, OY + ps(PITCH.height) + 4, ps(PITCH.width) + 28, 10);
  ctx.fillStyle = '#e8f5e9';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VOLCANO DERBY  •  MAKE.FUN  •  PLAYED WITH KEYBOARD + MOUSE', CANVAS_WIDTH / 2, OY - 5);
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da34a' : '#35953f';
    ctx.fillRect(px((PITCH.width / stripes) * i), py(0), ps(PITCH.width / stripes) + 1, ps(PITCH.height));
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(px(0), py(0), ps(PITCH.width), ps(PITCH.height));
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(px(PITCH.width / 2), py(0));
  ctx.lineTo(px(PITCH.width / 2), py(PITCH.height));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px(PITCH.width / 2), py(PITCH.height / 2), ps(PITCH.centerRadius), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(px(PITCH.width / 2), py(PITCH.height / 2), 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const left of [true, false]) {
    const bx = left ? 0 : PITCH.width - PITCH.boxWidth;
    const sx = left ? 0 : PITCH.width - PITCH.sixYardWidth;
    const spotX = left ? PITCH.boxWidth * 0.72 : PITCH.width - PITCH.boxWidth * 0.72;
    ctx.strokeRect(px(bx), py((PITCH.height - PITCH.boxHeight) / 2), ps(PITCH.boxWidth), ps(PITCH.boxHeight));
    ctx.strokeRect(px(sx), py((PITCH.height - PITCH.sixYardHeight) / 2), ps(PITCH.sixYardWidth), ps(PITCH.sixYardHeight));
    ctx.beginPath();
    ctx.arc(px(spotX), py(PITCH.height / 2), 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs, quarter-circles tucked into each corner.
    const cx = left ? 0 : PITCH.width;
    const cornerArc = (cy, start, end) => {
      ctx.beginPath();
      ctx.arc(px(cx), py(cy), ps(16), start, end);
      ctx.stroke();
    };
    if (left) {
      cornerArc(0, 0, Math.PI / 2);
      cornerArc(PITCH.height, -Math.PI / 2, 0);
    } else {
      cornerArc(0, Math.PI / 2, Math.PI);
      cornerArc(PITCH.height, Math.PI, (Math.PI * 3) / 2);
    }
  }
}

function drawGoals(ctx) {
  const top = PITCH.height / 2 - PITCH.goalWidth / 2;
  for (const left of [true, false]) {
    const gx = left ? 0 : PITCH.width;
    const out = left ? -PITCH.goalDepth : PITCH.goalDepth;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(px(gx + Math.min(0, out)), py(top), ps(PITCH.goalDepth), ps(PITCH.goalWidth));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(px(gx + Math.min(0, out)), py(top), ps(PITCH.goalDepth), ps(PITCH.goalWidth));
    ctx.beginPath();
    ctx.moveTo(px(gx), py(top));
    ctx.lineTo(px(gx), py(top + PITCH.goalWidth));
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, time) {
  const team = TEAMS[p.team];
  const x = px(p.x);
  const y = py(p.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, ps(p.radius) * 0.95, ps(p.radius) * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (p.isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, ps(p.radius) + 7 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', x, y - ps(p.radius) - 12);
  }
  // Body: jersey circle with trim ring and number.
  ctx.fillStyle = team.primary;
  ctx.beginPath();
  ctx.arc(x, y, ps(p.radius), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = team.secondary;
  ctx.font = `bold ${Math.round(ps(11))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), x, y + 0.5);
  ctx.textBaseline = 'alphabetic';
  // Facing tick.
  ctx.strokeStyle = team.secondary;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(p.facing) * ps(p.radius) * 0.55, y + Math.sin(p.facing) * ps(p.radius) * 0.55);
  ctx.lineTo(x + Math.cos(p.facing) * ps(p.radius) * 1.05, y + Math.sin(p.facing) * ps(p.radius) * 1.05);
  ctx.stroke();
  // Stamina bar under the controlled player.
  if (p.isControlled) {
    const w = ps(34);
    const h = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - w / 2, y + ps(p.radius) + 6, w, h);
    ctx.fillStyle = p.stamina > 30 ? '#7ee081' : '#ffb020';
    ctx.fillRect(x - w / 2, y + ps(p.radius) + 6, (w * p.stamina) / 100, h);
  }
}

function drawBall(ctx, match, time) {
  const b = match.ball;
  const speed = Math.hypot(b.vx, b.vy);
  const x = px(b.x);
  const y = py(b.y) - ps(b.z) * 0.55;
  // Motion trail so the ball reads at speed.
  if (speed > 240) {
    const trail = Math.min(46, speed * 0.06);
    const nx = b.vx / speed;
    const ny = b.vy / speed;
    const grad = ctx.createLinearGradient(x, y, x - nx * trail, y - ny * trail);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = ps(BALL_RADIUS) * 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - nx * trail, y - ny * trail);
    ctx.stroke();
  }
  // Shadow on the turf, shrinking as the ball rises.
  const shadowScale = Math.max(0.45, 1 - b.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(px(b.x) + 3, py(b.y) + 4, ps(BALL_RADIUS) * shadowScale, ps(BALL_RADIUS) * 0.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ball: white with dark patches, spinning seam.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, ps(BALL_RADIUS), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const spin = time * (2 + speed / 160);
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x + Math.cos(spin) * ps(3.5), y + Math.sin(spin) * ps(3.5), ps(2.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - Math.cos(spin + 1.1) * ps(3.5), y - Math.sin(spin + 1.1) * ps(3.5), ps(2), 0, Math.PI * 2);
  ctx.fill();
}

const BALL_RADIUS = 8;

function drawScoreboard(ctx, match) {
  const w = 560;
  const h = 56;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 4;
  ctx.fillStyle = '#101418';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#3a4550';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS.home.primary;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(teamShort('home'), x + 66, y + h / 2);
  ctx.fillStyle = TEAMS.away.primary;
  ctx.fillText(teamShort('away'), x + w - 66, y + h / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${match.score.home}  -  ${match.score.away}`, x + w / 2, y + h / 2 - 1);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px monospace';
  const clockText = match.phase === 'fulltime' ? 'FT' : formatClock(match.clock);
  ctx.fillText(clockText, x + w / 2, y + h - 12);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8fa3b3';
  ctx.textAlign = 'left';
  ctx.fillText('2:00 match  •  first to the final whistle wins', 12, 30);
  ctx.textAlign = 'right';
  ctx.fillText('WASD move  •  J pass  •  K shoot  •  Shift sprint', CANVAS_WIDTH - 12, 30);
  ctx.textAlign = 'center';
}

function drawGoalBanner(ctx, match) {
  if (!match.goalBanner) return;
  const t = match.goalBanner.timer;
  const alpha = Math.min(1, t * 2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(10,14,18,0.72)';
  ctx.fillRect(0, CANVAS_HEIGHT / 2 - 74, CANVAS_WIDTH, 148);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL!', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(match.goalBanner.text, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 52);
  ctx.restore();
}

function drawMenu(ctx, match) {
  ctx.fillStyle = 'rgba(8,20,12,0.82)';
  ctx.fillRect(0, 64, CANVAS_WIDTH, CANVAS_HEIGHT - 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 76px sans-serif';
  ctx.fillText('VOLCANO DERBY', CANVAS_WIDTH / 2, 260);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Cinder Volcanoes  vs  Harbor Waves', CANVAS_WIDTH / 2, 312);
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '20px sans-serif';
  ctx.fillText('A two-minute soccer match. Control the circled player — pass, press and shoot', CANVAS_WIDTH / 2, 356);
  ctx.fillText('before the clock runs out. Your teammates and the opposition are AI.', CANVAS_WIDTH / 2, 384);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('WASD / Arrows — move     J / Space — pass     K — shoot     Shift — sprint', CANVAS_WIDTH / 2, 448);
  ctx.fillText('Click the pitch to pass toward that spot.', CANVAS_WIDTH / 2, 478);
  // Kick-off button.
  ctx.fillStyle = '#e8442e';
  ctx.beginPath();
  ctx.roundRect(CANVAS_WIDTH / 2 - 150, 520, 300, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('KICK OFF', CANVAS_WIDTH / 2, 561);
  ctx.fillStyle = '#8fa3b3';
  ctx.font = '16px sans-serif';
  ctx.fillText('or press Enter', CANVAS_WIDTH / 2, 614);
}

function drawFulltime(ctx, match) {
  ctx.fillStyle = 'rgba(8,20,12,0.85)';
  ctx.fillRect(0, 64, CANVAS_WIDTH, CANVAS_HEIGHT - 64);
  const winner = decideWinner(match);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  const line =
    winner === 'draw'
      ? `It's a draw — ${match.score.home} : ${match.score.away}`
      : `${teamName(winner)} win ${match.score.home} : ${match.score.away}`;
  ctx.fillText(line, CANVAS_WIDTH / 2, 312);
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '22px sans-serif';
  ctx.fillText(
    `Shots — ${teamShort('home')} ${match.shotCount.home}  •  ${teamShort('away')} ${match.shotCount.away}      Passes — ${teamShort('home')} ${match.passCount.home}  •  ${teamShort('away')} ${match.passCount.away}`,
    CANVAS_WIDTH / 2,
    368,
  );
  ctx.fillStyle = '#e8442e';
  ctx.beginPath();
  ctx.roundRect(CANVAS_WIDTH / 2 - 170, 420, 340, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('PLAY AGAIN', CANVAS_WIDTH / 2, 461);
  ctx.fillStyle = '#8fa3b3';
  ctx.font = '16px sans-serif';
  ctx.fillText('or press Enter', CANVAS_WIDTH / 2, 522);
}

export function render(ctx, match, time) {
  ctx.fillStyle = '#1c2b1f';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  drawStands(ctx, match, time);
  drawPitch(ctx);
  drawGoals(ctx);
  for (const p of match.players) drawPlayer(ctx, p, time);
  drawBall(ctx, match, time);
  drawScoreboard(ctx, match);
  drawGoalBanner(ctx, match);
  if (match.phase === 'menu') drawMenu(ctx, match);
  if (match.phase === 'fulltime') drawFulltime(ctx, match);
  // Bottom hint during play.
  if (match.phase === 'playing' || match.phase === 'goal') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('You control the circled player — J pass, K shoot, Shift sprint, click pitch to pass there', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 4);
  }
}
