import { Chess } from 'chess.js';

function opening(name, notation) {
  const board = new Chess();
  return { name, moves: notation.split(' ').map((san) => {
    const { from, to } = board.move(san);
    return from + to;
  }) };
}

export const OPENINGS = {
  standard: { name: 'Starting position', moves: [] },
  italian: { name: 'Italian Game', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'] },
  spanish: { name: 'Ruy Lopez', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'] },
  sicilian: { name: 'Sicilian Defense', moves: ['e2e4', 'c7c5'] },
  french: { name: 'French Defense', moves: ['e2e4', 'e7e6', 'd2d4', 'd7d5'] },
  caro: { name: 'Caro–Kann Defense', moves: ['e2e4', 'c7c6', 'd2d4', 'd7d5'] },
  queens: { name: 'Queen’s Gambit Declined', moves: ['d2d4', 'd7d5', 'c2c4', 'e7e6'] },
  london: { name: 'London System', moves: ['d2d4', 'd7d5', 'c1f4', 'g8f6'] },
  vienna: opening('Vienna Game', 'e4 e5 Nc3 Nf6'),
  scotch: opening('Scotch Game', 'e4 e5 Nf3 Nc6 d4 exd4'),
  twoKnights: opening('Two Knights Defense', 'e4 e5 Nf3 Nc6 Bc4 Nf6'),
  evans: opening('Evans Gambit Accepted', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4'),
  pianissimo: opening('Giuoco Pianissimo', 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6'),
  petrov: opening('Petrov Defense', 'e4 e5 Nf3 Nf6'),
  philidor: opening('Philidor Defense', 'e4 e5 Nf3 d6'),
  kingsGambit: opening('King’s Gambit Accepted', 'e4 e5 f4 exf4'),
  danish: opening('Danish Gambit Accepted', 'e4 e5 d4 exd4 c3 dxc3'),
  dragon: opening('Sicilian Dragon', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'),
  najdorf: opening('Sicilian Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'),
  accelerated: opening('Accelerated Dragon', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6'),
  alapin: opening('Alapin Sicilian', 'e4 c5 c3 Nf6'),
  pirc: opening('Pirc Defense', 'e4 d6 d4 Nf6 Nc3 g6'),
  scandi: opening('Scandinavian Defense', 'e4 d5 exd5 Qxd5'),
  alekhine: opening('Alekhine Defense', 'e4 Nf6 e5 Nd5'),
  queensAccepted: opening('Queen’s Gambit Accepted', 'd4 d5 c4 dxc4'),
  slav: opening('Slav Defense', 'd4 d5 c4 c6'),
  kingsIndian: opening('King’s Indian Defense', 'd4 Nf6 c4 g6 Nc3 Bg7'),
  nimzo: opening('Nimzo-Indian Defense', 'd4 Nf6 c4 e6 Nc3 Bb4'),
  grunfeld: opening('Grünfeld Defense', 'd4 Nf6 c4 g6 Nc3 d5'),
  english: opening('English Opening', 'c4 e5 Nc3 Nf6'),
  reti: opening('Réti Opening', 'Nf3 d5 c4 e6'),
  dutch: opening('Dutch Defense', 'd4 f5 g3 Nf6'),
  catalan: opening('Catalan Opening', 'd4 Nf6 c4 e6 g3 d5'),
};

export const TIME_CONTROLS = {
  none: { name: 'Untimed' },
  '1+1': { name: 'Bullet · 1 min + 1 sec', minutes: 1, increment: 1 },
  '2+1': { name: 'Bullet · 2 min + 1 sec', minutes: 2, increment: 1 },
  '3+0': { name: 'Blitz · 3 min', minutes: 3, increment: 0 },
  '5+3': { name: 'Blitz · 5 min + 3 sec', minutes: 5, increment: 3 },
  '10+0': { name: 'Rapid · 10 min', minutes: 10, increment: 0 },
  '20+10': { name: 'Rapid · 20 min + 10 sec', minutes: 20, increment: 10 },
  '30+0': { name: 'Classical · 30 min', minutes: 30, increment: 0 },
  '45+15': { name: 'Classical · 45 min + 15 sec', minutes: 45, increment: 15 },
  '1+0': { name: 'Bullet · 1 min', minutes: 1, increment: 0 },
  '3+2': { name: 'Blitz · 3 min + 2 sec', minutes: 3, increment: 2 },
  '5+0': { name: 'Blitz · 5 min', minutes: 5, increment: 0 },
  '10+5': { name: 'Rapid · 10 min + 5 sec', minutes: 10, increment: 5 },
  '15+10': { name: 'Rapid · 15 min + 10 sec', minutes: 15, increment: 10 },
  custom: { name: 'Custom time' },
};

export const THEMES = {
  walnut: 'Walnut', sage: 'Sage', slate: 'Slate', sand: 'Sandstone',
  ocean: 'Ocean', orchid: 'Orchid', charcoal: 'Charcoal', cobalt: 'Cobalt',
};

export const QUICK_GAMES = {
  first: { name: 'First game', elo: 450, timeControl: 'none', opening: 'standard', assist: true },
  casual: { name: 'Casual warm-up', elo: 800, timeControl: 'none', opening: 'standard', assist: true },
  italian: { name: 'Italian practice', elo: 1000, timeControl: 'none', opening: 'italian', assist: true },
  sicilian: { name: 'Sicilian practice', elo: 1300, timeControl: 'none', opening: 'sicilian', assist: true },
  blitz: { name: 'Blitz challenge', elo: 1500, timeControl: '3+2', opening: 'standard', assist: false },
  rapid: { name: 'Rapid challenge', elo: 1800, timeControl: '10+5', opening: 'standard', assist: false },
  classical: { name: 'Classical challenge', elo: 2100, timeControl: '30+0', opening: 'standard', assist: false },
  expert: { name: 'Expert challenge', elo: 2500, timeControl: '15+10', opening: 'standard', assist: false },
};

export const ANIMATION_SPEEDS = { 120: 'Fast', 210: 'Standard', 340: 'Slow' };
export const OPPONENT_DELAYS = { 0: 'Immediate', 350: 'Brief pause', 850: 'Relaxed' };
export const REVIEW_SPEEDS = { 650: 'Fast', 1150: 'Standard', 2100: 'Slow' };

export const HINT_MODES = { smart: 'Smart · up to two ideas', single: 'One idea', two: 'Two ideas when playable' };

export const defaultPreferences = () => ({
  theme: 'walnut',
  coordinates: true,
  animation: true,
  haptics: false,
  autoReview: true,
  hintMode: 'smart',
  reviewDepth: 13,
  lastMoveHighlight: true,
  checkHighlight: true,
  strongMoveMarkers: false,
  pieceContrast: false,
  animationSpeed: 210,
  moveSounds: false,
  autoQueen: false,
  opponentDelay: 0,
  showMoveList: true,
  showEvaluation: true,
  showPrecisionLoss: true,
  confirmResign: true,
  replaySpeed: 1150,
});

const choose = (options, value, fallback) => Object.hasOwn(options, value) ? value : fallback;
const bool = (value, fallback) => typeof value === 'boolean' ? value : fallback;
const clamp = (value, fallback, min, max) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.round(parsed))) : fallback;
};

export function trainingSettings(settings) {
  return {
    opening: choose(OPENINGS, settings.opening, 'standard'),
    timeControl: choose(TIME_CONTROLS, settings.timeControl, 'none'),
    minutes: clamp(settings.minutes, 10, 1, 90),
    increment: clamp(settings.increment, 5, 0, 60),
    legalMoves: bool(settings.legalMoves, true),
    hints: bool(settings.hints, true),
    takebacks: bool(settings.takebacks, true),
  };
}

export function preferences(saved) {
  const defaults = defaultPreferences();
  return {
    theme: choose(THEMES, saved?.theme, defaults.theme),
    coordinates: bool(saved?.coordinates, defaults.coordinates),
    animation: bool(saved?.animation, defaults.animation),
    haptics: bool(saved?.haptics, defaults.haptics),
    autoReview: bool(saved?.autoReview, defaults.autoReview),
    hintMode: choose(HINT_MODES, saved?.hintMode, defaults.hintMode),
    reviewDepth: Number(saved?.reviewDepth) === 15 ? 15 : 13,
    lastMoveHighlight: bool(saved?.lastMoveHighlight, true),
    checkHighlight: bool(saved?.checkHighlight, true),
    strongMoveMarkers: bool(saved?.strongMoveMarkers, false),
    pieceContrast: bool(saved?.pieceContrast, false),
    animationSpeed: Object.hasOwn(ANIMATION_SPEEDS, saved?.animationSpeed) ? Number(saved.animationSpeed) : 210,
    moveSounds: bool(saved?.moveSounds, false),
    autoQueen: bool(saved?.autoQueen, false),
    opponentDelay: [0, 350, 850].includes(Number(saved?.opponentDelay)) ? Number(saved.opponentDelay) : 0,
    showMoveList: bool(saved?.showMoveList, true),
    showEvaluation: bool(saved?.showEvaluation, true),
    showPrecisionLoss: bool(saved?.showPrecisionLoss, true),
    confirmResign: bool(saved?.confirmResign, true),
    replaySpeed: [650, 1150, 2100].includes(Number(saved?.replaySpeed)) ? Number(saved.replaySpeed) : 1150,
  };
}

export function makeClock(settings) {
  if (settings.timeControl === 'none') return null;
  const control = settings.timeControl === 'custom' ? settings : TIME_CONTROLS[settings.timeControl];
  const initial = control.minutes * 60_000;
  return { initial, increment: control.increment * 1000, w: initial, b: initial };
}

export function clockText(milliseconds) {
  const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function remainingTime(clock, color, elapsed) {
  return Math.max(0, clock[color] - Math.max(0, elapsed));
}

export function canTakeBack(game) {
  return game.assist && game.takebacks !== false && !game.clock;
}

export function firstPlayerPly(game) {
  const start = game.openingPly || 0;
  const color = game.color === 'w' ? 0 : 1;
  return start + Number(start % 2 !== color);
}

export function playerMoveCount(game) {
  return Math.max(0, Math.ceil((game.moves.length - firstPlayerPly(game)) / 2));
}
