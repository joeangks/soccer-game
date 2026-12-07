// Volcano Derby — pitch, teams and match tuning in one place.
// All lengths are in logical pitch units; the renderer scales them to the canvas.
export const PITCH = {
  width: 1000,
  height: 640,
  goalWidth: 180,
  goalDepth: 34,
  lineWidth: 4,
  centerRadius: 80,
  boxWidth: 150,
  boxHeight: 300,
  sixYardWidth: 70,
  sixYardHeight: 190,
};

export const MATCH_SECONDS = 120; // a short, full match: two minutes of play
export const GOAL_CELEBRATION_SECONDS = 3.2;
export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Cinder Volcanoes',
    short: 'VOL',
    primary: '#e8442e',
    secondary: '#ffd23e',
    trim: '#7a130b',
    attackRight: true,
  },
  away: {
    key: 'away',
    name: 'Harbor Waves',
    short: 'WAV',
    primary: '#2e7fd9',
    secondary: '#eaf6ff',
    trim: '#0b2f5c',
    attackRight: false,
  },
};

export const SPEEDS = {
  walk: 205,
  sprint: 305,
  dribble: 185,
  aiJog: 175,
  goalkeeper: 235,
};

export const STAMINA = {
  max: 100,
  sprintDrainPerSecond: 26,
  regenPerSecond: 14,
  minToSprint: 12,
};

export const BALL = {
  friction: 0.55, // fraction of ball speed retained each second while rolling
  stopSpeed: 6,
  passSpeed: 520,
  passLead: 0.32, // seconds the receiver's run is led by
  shootSpeed: 780,
  shootLift: 150, // vertical speed of a shot, for the visual arc
  maxSpeed: 900,
};

export const AI = {
  pressDistance: 260,
  shootDistance: 300,
  shootAngle: 0.55, // radians of goal mouth the shooter must see
  tackleRange: 26,
  tackleCooldownSeconds: 1.1,
  supportSpread: 150,
};
