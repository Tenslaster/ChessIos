export const OPENINGS = {
  standard: { name: 'Starting position', moves: [] },
  italian: { name: 'Italian Game', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'] },
  spanish: { name: 'Ruy Lopez', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'] },
  sicilian: { name: 'Sicilian Defense', moves: ['e2e4', 'c7c5'] },
  french: { name: 'French Defense', moves: ['e2e4', 'e7e6', 'd2d4', 'd7d5'] },
  caro: { name: 'Caro–Kann Defense', moves: ['e2e4', 'c7c6', 'd2d4', 'd7d5'] },
  queens: { name: 'Queen’s Gambit Declined', moves: ['d2d4', 'd7d5', 'c2c4', 'e7e6'] },
  london: { name: 'London System', moves: ['d2d4', 'd7d5', 'c1f4', 'g8f6'] },
};

export const TIME_CONTROLS = {
  none: { name: 'Untimed' },
  '1+0': { name: 'Bullet · 1 min', minutes: 1, increment: 0 },
  '3+2': { name: 'Blitz · 3 min + 2 sec', minutes: 3, increment: 2 },
  '5+0': { name: 'Blitz · 5 min', minutes: 5, increment: 0 },
  '10+5': { name: 'Rapid · 10 min + 5 sec', minutes: 10, increment: 5 },
  '15+10': { name: 'Rapid · 15 min + 10 sec', minutes: 15, increment: 10 },
  custom: { name: 'Custom time' },
};

export const THEMES = { walnut: 'Walnut', sage: 'Sage', slate: 'Slate', sand: 'Sandstone' };
export const HINT_MODES = { smart: 'Smart · up to two ideas', single: 'One idea', two: 'Two ideas when playable' };

export const defaultPreferences = () => ({
  theme: 'walnut',
  coordinates: true,
  animation: true,
  haptics: false,
  autoReview: true,
  hintMode: 'smart',
  reviewDepth: 13,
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
