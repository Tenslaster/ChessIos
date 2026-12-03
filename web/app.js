import {
  Chess, MAX_ELO, MIN_ELO, REVIEW_VERSION, boardAt, colorName, finish, limitElo, makePgn, newGame,
  initialState, opposite, outcome, practiceQueue, precision, restore, resultLabel, sanLine, uci, winChance,
} from './model.js';
import { ChessEngine, chooseOpponentMove, playingStyle, positionCommand } from './engine.js';
import { drawBoard, pieceImage } from './board.js';
import { analyzeMove, evaluationFromPlayer, explanation } from './review.js';
import { evaluationDisplay, positionEvaluation, whiteEvaluation } from './evaluation.js';
import { adjacentMove, playMotion, replayCursor } from './motion.js';
import { ANIMATION_SPEEDS, HINT_MODES, OPENINGS, OPPONENT_DELAYS, QUICK_GAMES, REVIEW_SPEEDS, THEMES, TIME_CONTROLS, canTakeBack, clockText, firstPlayerPly,
  playerMoveCount, preferences, remainingTime, trainingSettings } from './options.js';
import { hintIdeas } from './coach.js';
import { createBackup, MAX_BACKUP_BYTES, mergeBackup } from './backup.js';
import { PUZZLES, calendarDay, dailyPuzzle, puzzleBoard, puzzleById, puzzleDefense, puzzleSolutions } from './puzzles.js';
import { EMPTY_STUDY, parseStudy, studyBoard, studySharePgn } from './study.js';
import { puzzleListScreen, puzzleScreen, studyScreen } from './activities.js';

const root = document.querySelector('#app');
const page = root.querySelector('#page');
const dialog = root.querySelector('#dialog');
const noticeElement = root.querySelector('#notice');
const storageKey = 'chessios.v1';
const native = window.webkit?.messageHandlers?.chess;
function readSaved() {
  try {
    return native ? window.chessIosInitialState : localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
const state = restore(readSaved());
const engine = new ChessEngine();
let live = new Chess();
let screen = 'play';
let selected;
let liveReplayPly = null;
let hint;
let task;
let error;
let saveError;
let noticeTimer;
let review;
let drill;
let boardView;
let renderedBoard;
let movement;
let evaluationRequest;
let clockSession;
let foreground = true;
let expandedSetup = false;
let resultFilter = 'all';
let practiceFilter = 'all';
let puzzleFilters = { topic: 'all', length: 'all', progress: 'all' };
let puzzleSession;
let studyInput = '';
let bookmarkName = '';
let studyAnalysis;
let studyFeedback = '';
let reviewReplay;
let audio;
let noteSave;
let historyScroll = 0;
let returnToHistory;
let historyFilters = { color: 'all', clock: 'all', favorite: false, sort: 'recent', text: '' };

try {
  if (state.active) live = boardAt(state.active.moves);
} catch {
  state.active = null;
}

function persist() {
  clearTimeout(noteSave);
  noteSave = null;
  try {
    const snapshot = clockSession
      ? { ...state, active: { ...state.active, clock: { ...state.active.clock,
        [clockSession.color]: clockMilliseconds(clockSession.color) } } } : state;
    const json = JSON.stringify(snapshot);
    if (native) native.postMessage({ action: 'save', text: json });
    else localStorage.setItem(storageKey, json);
    saveError = '';
  } catch {
    saveError = 'Your changes could not be saved on this device.';
  }
}

window.chessIosSaveFailed = () => {
  saveError = 'Your changes could not be saved on this device.';
  render();
};

const escape = (text = '') => String(text).replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const fontNumber = (n) => n.toLocaleString();
const percent = (n, decimals = 0) => Number.isFinite(n) ? n.toFixed(decimals) + '%' : '—';
const date = (stamp) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(stamp));
const gameLength = (game) => Math.ceil(game.moves.length / 2);
const btn = (label, action, options = {}) =>
  '<button type="button" class="button ' + (options.className || '') + '" data-action="' + action + '"' +
  (options.disabled ? ' disabled' : '') + (options.attrs ? ' ' + options.attrs : '') + '>' + label + '</button>';
const badge = (label, tone = '') => '<span class="badge ' + tone + '">' + escape(label) + '</span>';
const icons = {
  play: '<path d="M6 20h12M7 17h10l-1.2-4.6V8.8h2.1V4H15v2h-2V4h-2v2H9V4H6v4.8h2.1v3.6L7 17Z"/>',
  history: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5m4-1v5l3 2"/>',
  train: '<path d="M12 21v-8m0 3C12 9 8 6 3 6c0 6 3 10 9 10Zm0-3c0-6 3-9 9-9 0 5-3 9-9 9Z"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  back: '<path d="M19 12H5m6 6-6-6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  first: '<path d="M5 5v14m13-13-6 6 6 6"/>',
  last: '<path d="M19 5v14M6 6l6 6-6 6"/>',
  hint: '<path d="M9 18h6m-5 3h4m2-6a6 6 0 1 0-8 0l1 1h6l1-1Z"/>',
  undo: '<path d="M3 13h11a5 5 0 0 1 0 10M3 13l5-5m-5 5 5 5" transform="translate(0 -3)"/>',
  flag: '<path d="M5 21V4m0 1c4-4 9 4 14 0v9c-5 4-10-4-14 0"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4m3 5v8H5v-8"/>',
  study: '<path d="M3 4h6a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H3zm18 0h-6a3 3 0 0 0-3 3v14a3 3 0 0 1 3-3h6z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M9 3l-1 3-3 1-2 3 2 2-1 3 2 3 3-1 3 3 3-2 3 1 2-3-1-3 2-2-2-3-3-1-1-3z"/>',
  flip: '<path d="M4 7h15m-4-4 4 4-4 4m5 6H5m4 4-4-4 4-4"/>',
};
const icon = (kind) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + icons[kind] + '</svg>';
const openingPreview = new Chess();
for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']) openingPreview.move(move);

function boardOptions(board, color, extra = {}) {
  return { color, inCheck: state.preferences.checkHighlight && board.isCheck(),
    muted: !state.preferences.coordinates, ...extra };
}

function displayBoard(board, id, moves, options) {
  boardView = { id, board, moves: [...moves], color: options.color, last: options.last };
  return drawBoard(board, { ...options, showLast: state.preferences.lastMoveHighlight });
}

function activeTab() {
  if (screen === 'review') return 'history';
  if (['drill', 'puzzle', 'puzzles'].includes(screen)) return 'train';
  return screen;
}

function layout(body) {
  const tabs = [['play', 'Play'], ['history', 'History'], ['train', 'Practice'], ['study', 'Study'], ['settings', 'Settings']];
  return '<div class="shell"><header class="topbar"><div class="topbar-inner"><button type="button" class="brand" data-action="play" aria-label="ChessIos home">' +
    '<span class="brand-mark">♞</span><span>Chess<span class="brand-accent">Ios</span></span></button>' +
    '<span class="offline"><span></span>On-device AI</span></div></header><main id="content">' +
    (saveError ? '<p class="feedback warning" role="alert">' + escape(saveError) + '</p>' : '') +
    body + '</main><nav class="tabs" aria-label="Main navigation"><div class="tabs-inner">' +
    tabs.map(([id, label]) => '<button type="button" data-action="' + id + '" ' +
      (activeTab() === id ? 'aria-current="page"' : '') + '>' + icon(id) + '<span>' + label + '</span></button>').join('') +
    '</div></nav></div>';
}

function render(focus, motionFrom = renderedBoard) {
  const pages = { play: state.active ? gameScreen : setupScreen, history: historyScreen, review: reviewScreen, train: trainScreen, drill: drillScreen, settings: settingsScreen,
    puzzles: renderPuzzleList, puzzle: renderPuzzle, study: renderStudy };
  const oldShare = root.querySelector('.eval-fill')?.style.height;
  const oldTop = root.querySelector('.eval-track')?.dataset.top;
  const oldListScroll = page.querySelector('.move-table')?.scrollTop;
  const scoringOpen = page.querySelector('.scoring')?.open;
  const active = document.activeElement;
  const editor = ['study-input', 'study-name', 'game-note'].includes(active?.id) ? active : null;
  const replayButton = active?.dataset.replayControl;
  boardView = null;
  root.className = 'theme-' + state.preferences.theme +
    (state.preferences.pieceContrast ? ' piece-contrast' : '') + (state.preferences.strongMoveMarkers ? ' strong-markers' : '');
  page.innerHTML = layout(pages[screen]());
  const transition = adjacentMove(motionFrom, boardView);
  const samePosition = boardView && renderedBoard?.id === boardView.id &&
    renderedBoard.color === boardView.color && renderedBoard.moves.join(' ') === boardView.moves.join(' ');
  if (transition) movement = { ...transition, started: performance.now() };
  else if (!samePosition) movement = null;
  renderedBoard = boardView;
  if (movement && state.preferences.animation) playMotion(root.querySelector('.board'), { ...movement, duration: state.preferences.animationSpeed });
  const scoring = page.querySelector('.scoring');
  if (scoring && scoringOpen) scoring.open = true;
  keepMoveInView(samePosition ? oldListScroll : undefined);
  refreshEvaluation(oldTop, oldShare);
  syncClock();
  if (!dialog.open) {
    const selector = focus || (editor ? '#' + editor.id : replayButton ? '[data-replay-control="' + replayButton + '"]' : null);
    const target = selector && page.querySelector(selector);
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
      if (editor && target.id === editor.id) target.setSelectionRange(editor.selectionStart, editor.selectionEnd);
    }
  }
}

function keepMoveInView(previousScroll) {
  const list = page.querySelector('.move-table');
  if (!list) return;
  if (previousScroll !== undefined) {
    list.scrollTop = previousScroll;
    return;
  }
  const current = list.querySelector('.move.current');
  if (!current) return;
  const bounds = list.getBoundingClientRect();
  const move = current.getBoundingClientRect();
  if (move.bottom > bounds.bottom) list.scrollTop += move.bottom - bounds.bottom;
  else if (move.top < bounds.top) list.scrollTop -= bounds.top - move.top;
}

function announce(text) {
  clearTimeout(noticeTimer);
  noticeElement.textContent = text;
  noticeTimer = setTimeout(() => { noticeElement.textContent = ''; }, 2600);
}

function selectField(label, id, options, value, group) {
  return '<label class="option-field" for="' + id + '"><strong>' + label + '</strong><select id="' + id +
    '" data-group="' + group + '">' + Object.entries(options).map(([key, option]) =>
      '<option value="' + key + '"' + (String(value) === key ? ' selected' : '') + (option.disabled ? ' disabled' : '') + '>' +
      (typeof option === 'string' ? option : option.name) + '</option>').join('') + '</select></label>';
}

function toggleField(label, id, checked, group, description = '') {
  return '<label class="toggle"><span><strong>' + label + '</strong>' +
    (description ? '<small>' + description + '</small>' : '') + '</span>' +
    '<input id="' + id + '" data-group="' + group + '" type="checkbox"' + (checked ? ' checked' : '') +
    '><span class="switch" aria-hidden="true"></span></label>';
}

function numberField(label, id, value, min, max) {
  return '<label class="option-field" for="' + id + '"><strong>' + label + '</strong><input id="' + id +
    '" data-group="game" type="number" inputmode="numeric" min="' + min + '" max="' + max +
    '" value="' + value + '"></label>';
}

function currentQuickSetup(settings) {
  return Object.entries(QUICK_GAMES).find(([, preset]) =>
    preset.elo === settings.elo && preset.opening === settings.opening && preset.timeControl === settings.timeControl &&
    preset.assist === settings.assist && (!settings.assist ||
      (settings.legalMoves && settings.hints && settings.takebacks)))?.[0] || 'custom';
}

function gameOptions(settings) {
  return '<div class="option-grid game-options">' +
    selectField('Quick setup', 'quickGame', { custom: { name: 'Custom setup', disabled: true }, ...QUICK_GAMES },
      currentQuickSetup(settings), 'quick') +
    selectField('Time control', 'timeControl', TIME_CONTROLS, settings.timeControl, 'game') +
    selectField('Opening', 'opening', OPENINGS, settings.opening, 'game') +
    (settings.timeControl === 'custom' ? numberField('Minutes per side', 'minutes', settings.minutes, 1, 90) +
      numberField('Seconds added per move', 'increment', settings.increment, 0, 60) : '') +
    '</div><details id="setup-help"' + (expandedSetup ? ' open' : '') + '><summary>Training options</summary>' +
    toggleField('Training help', 'assist', settings.assist, 'game', 'Use the selected help during this game.') +
    (settings.assist ? toggleField('Show legal destinations', 'legalMoves', settings.legalMoves, 'game') +
      toggleField('Allow hints', 'hints', settings.hints, 'game') +
      toggleField('Allow takebacks', 'takebacks', settings.takebacks, 'game', 'Available in untimed games.') : '') + '</details>';
}

function settingsScreen() {
  const config = state.preferences;
  return '<div class="page-heading"><h1>Settings</h1><p>Make ChessIos work the way you want to play.</p></div>' +
    '<div class="settings-grid"><section class="panel settings-card"><h2>Board</h2>' +
    '<div class="option-grid">' + selectField('Board theme', 'theme', THEMES, config.theme, 'preferences') + '</div>' +
    '<div class="theme-preview">' + drawBoard(openingPreview, { muted: !config.coordinates, preview: true }) + '</div>' +
    toggleField('Coordinates', 'coordinates', config.coordinates, 'preferences') +
    toggleField('Piece animations', 'animation', config.animation, 'preferences') +
    selectField('Animation speed', 'animationSpeed', ANIMATION_SPEEDS, config.animationSpeed, 'preferences') +
    toggleField('Highlight the last move', 'lastMoveHighlight', config.lastMoveHighlight, 'preferences') +
    toggleField('Highlight kings in check', 'checkHighlight', config.checkHighlight, 'preferences') +
    toggleField('Larger legal-move markers', 'strongMoveMarkers', config.strongMoveMarkers, 'preferences') +
    toggleField('High-contrast pieces', 'pieceContrast', config.pieceContrast, 'preferences') + '</section>' +
    '<section class="panel settings-card"><h2>Play</h2>' +
    selectField('Untimed opponent reply pace', 'opponentDelay', OPPONENT_DELAYS, config.opponentDelay, 'preferences') +
    toggleField('Promote to queen automatically', 'autoQueen', config.autoQueen, 'preferences', 'Applies only to games against the AI.') +
    toggleField('Show move list during play', 'showMoveList', config.showMoveList, 'preferences') +
    toggleField('Confirm resignation', 'confirmResign', config.confirmResign, 'preferences') +
    toggleField('Play move sounds', 'moveSounds', config.moveSounds, 'preferences') +
    (native ? toggleField('Move haptics', 'haptics', config.haptics, 'preferences') : '') + '</section>' +
    '<section class="panel settings-card"><h2>Coaching</h2><div class="option-grid">' +
    selectField('Hint choices', 'hintMode', HINT_MODES, config.hintMode, 'preferences') +
    selectField('New review depth', 'reviewDepth', {13: 'Standard', 15: 'Deep'}, config.reviewDepth, 'preferences') +
    selectField('Autoplay speed', 'replaySpeed', REVIEW_SPEEDS, config.replaySpeed, 'preferences') +
    '</div>' + toggleField('Review completed games automatically', 'autoReview', config.autoReview, 'preferences') +
    toggleField('Show evaluation bar', 'showEvaluation', config.showEvaluation, 'preferences') +
    toggleField('Show winning-chance losses', 'showPrecisionLoss', config.showPrecisionLoss, 'preferences') + '</section>' +
    '<section class="panel settings-card"><h2>Saved data</h2><p class="muted small">Keep a backup of your games, progress, and settings in Files.</p>' +
    '<div class="actions">' + btn(icon('share') + ' Export backup', 'export-backup') +
    '<label class="button file-button">Import backup<input type="file" id="backup-file" accept=".json,application/json"></label></div>' +
    btn('Clear saved data', 'clear-data', { className: 'quiet' }) +
    '</section><section class="panel settings-card"><h2>About ChessIos</h2><p class="muted small">Offline chess against Stockfish. Version ' +
    escape(window.chessIosBuildVersion || '1.2.2') + '.</p>' +
    '<div class="actions">' + btn('Privacy policy', 'privacy') + btn('Licenses', 'licenses') + '</div></section></div>';
}

function setupScreen() {
  const { elo, side } = state.settings;
  const sides = [['w', 'White'], ['b', 'Black'], ['random', 'Random']];
  return '<section class="welcome"><div><h1>Play the engine.</h1><p>Set the challenge, play a game, and learn from your moves.</p></div>' +
    '<div class="hero-board">' + drawBoard(openingPreview, { muted: true, preview: true }) + '</div></section>' +
    '<section class="panel setup"><div class="section-heading"><div><h2>New game</h2><p>Stockfish 18</p></div><span class="section-symbol">♞</span></div>' +
    '<div class="setup-grid"><div class="configuration"><h3>Play as</h3><div class="side-options" aria-label="Play as">' +
    sides.map(([id, label]) => '<button type="button" class="side" data-action="choose-side" data-side="' + id +
      '" aria-pressed="' + (id === side) + '"><span class="side-piece">' +
      (id === 'random' ? '◐' : pieceImage('k', id)) + '</span>' + label + '</button>').join('') + '</div></div>' +
    '<div class="configuration"><div class="rating-heading"><label for="elo-entry">AI strength</label>' +
    '<div class="elo-entry"><input id="elo-entry" type="number" inputmode="numeric" step="1" min="' + MIN_ELO +
    '" max="' + MAX_ELO + '" value="' + elo + '"><span> ELO</span></div></div>' +
    '<input id="elo-slider" class="elo-slider" type="range" min="' + MIN_ELO + '" max="' + MAX_ELO +
    '" value="' + elo + '" aria-label="Estimated opponent Elo"><div class="range-labels"><span>400</span><span>3,000</span></div>' +
    '<div class="presets" aria-label="Elo presets">' + [600, 1000, 1400, 1800, 2200, 2600].map((value) =>
      '<button type="button" data-action="elo-preset" data-elo="' + value + '" aria-pressed="' + (elo === value) +
      '">' + fontNumber(value) + '</button>').join('') + '</div><p class="muted small">Approximate playing strength.</p></div></div>' +
    gameOptions(state.settings) + btn('Start game ' + icon('arrow'), 'start', { className: 'primary wide' }) + '</section>';
}

function clockBadge(game, color, label) {
  if (!game.clock) return '';
  return '<span class="clock" data-clock="' + color + '" aria-label="' + label + ' time remaining">' +
    clockText(clockMilliseconds(color)) + '</span>';
}

function hintPanel(current) {
  if (!current) return '';
  const { ideas, revealed, index } = current;
  if (!revealed) {
    const sources = [...new Set(ideas.map(({ move }) => '<strong>' + move.slice(0, 2) + '</strong>'))].join(' or ');
    return '<div class="feedback">Consider the piece on ' + sources + ' ' +
      btn(ideas.length === 2 ? 'Show both ideas' : 'Show idea', 'reveal-hint', { className: 'quiet compact' }) + '</div>';
  }
  return '<div class="hint-cards">' + ideas.map((idea, item) =>
    '<div class="feedback hint-card"><strong>' + (item === 0 ? 'Best idea' : 'Alternative') + ' · ' + escape(idea.san) +
    '</strong><p>' + escape(idea.advice) + '</p>' +
    btn('Highlight ' + escape(idea.san), 'show-hint', { className: 'quiet compact',
      attrs: 'data-index="' + item + '" aria-pressed="' + (item === index) + '"' }) + '</div>').join('') + '</div>';
}

function gameReplayControls(game, ply, last) {
  const count = game.moves.length;
  const atLive = liveReplayPly === null;
  const who = ply <= (game.openingPly || 0) ? 'Opening setup' : last?.color === game.color ? 'You' : 'Stockfish';
  const moveText = last
    ? who + ' · ' + Math.ceil(ply / 2) + (ply % 2 ? '. ' : '… ') + last.san + ' · ' + last.from + ' → ' + last.to
    : 'Starting position';
  const buttons = [
    ['first', 'First position', 0],
    ['left', 'Previous position', ply - 1],
    ['right', 'Next position', ply + 1],
    ['last', 'Return to live position', count],
  ];
  return '<section class="live-replay" aria-label="In-game replay">' +
    '<div class="live-replay-status" role="status"><span class="badge ' + (atLive ? 'win' : '') + '">' +
    (atLive ? 'Live' : 'Replaying') + '</span><span>' + escape(moveText) + '</span></div>' +
    '<div class="playback live-replay-buttons" aria-label="Replay controls">' +
    buttons.map(([symbol, label, value]) => btn(icon(symbol) + (symbol === 'last' ? '<span>Live</span>' : ''),
      'live-step', { attrs: 'aria-label="' + label + '" data-ply="' + value + '" data-replay-control="' + symbol + '"',
        disabled: value === ply || value < 0 || value > count })).join('') + '</div>' +
    (atLive ? '' : '<p class="muted small">Return to Live to play.' +
      (game.clock && !game.paused ? ' The game clock keeps running.' : '') + '</p>') + '</section>';
}

function showLivePly(ply, control) {
  if (dialog.open || screen !== 'play' || !state.active) return;
  liveReplayPly = replayCursor(ply, state.active.moves.length);
  selected = null;
  const focus = control ? '[data-replay-control="' + control + '"]' : '[data-action="live-ply"][aria-current="step"]';
  render(focus);
  if (control && document.activeElement === document.body) {
    page.querySelector('.live-replay [data-replay-control]:not(:disabled)')?.focus({ preventScroll: true });
  }
}

function gameScreen() {
  const game = state.active;
  const human = live.turn() === game.color;
  const atLive = liveReplayPly === null;
  const ply = liveReplayPly ?? game.moves.length;
  const board = atLive ? live : boardAt(game.moves, ply);
  const last = board.history({ verbose: true }).at(-1);
  const legal = atLive && selected && game.assist && game.legalMoves !== false ? live.moves({ square: selected, verbose: true }) : [];
  const selectedIdea = hint?.ideas[hint.index];
  const hintSquares = atLive && hint ? (hint.revealed
    ? [selectedIdea.move.slice(0, 2), selectedIdea.move.slice(2, 4)]
    : hint.ideas.map(({ move }) => move.slice(0, 2))) : undefined;
  const message = error || (game.paused ? 'Clock paused' : task?.kind === 'ai' || !human ? 'Stockfish is thinking…' :
    task?.kind === 'hint' ? 'Finding coaching ideas…' : live.isCheck() ? 'You’re in check' : 'Your move');
  const orientation = game.flipped ? opposite(game.color) : game.color;
  const player = (color, bottom = false) => {
    const bot = color !== game.color;
    return '<div class="player' + (bottom ? ' self' : '') + '"><span class="avatar ' +
    (bot ? 'ai">♞' : 'user">' + pieceImage('k', color)) + '</span><div><strong>' + (bot ? 'Stockfish' : 'You') +
    '</strong><small>' + (bot ? fontNumber(game.elo) + ' Elo · ' : '') + colorName(color) + '</small></div>' +
    clockBadge(game, color, bot ? 'Stockfish' : 'Your') + (live.turn() === color && !game.paused ?
      '<span class="turn-light" aria-label="' + (bot ? 'Stockfish' : 'You') + ' to move"></span>' : '') + '</div>';
  };
  return '<div class="game-layout"><section class="board-panel">' + player(opposite(orientation)) +
    displayBoard(board, game.id, game.moves.slice(0, ply), boardOptions(board, orientation, {
      action: 'live-square', selected, legal, last, hintSquares, disabled: game.paused || !atLive || !human,
    })) + player(orientation, true) + gameReplayControls(game, ply, last) + '</section>' +
    '<section class="panel game-details"><h1>' + (game.openingPly ? OPENINGS[game.opening].name : 'Practice game') + '</h1>' +
    '<p class="game-message ' + (error ? 'warning' : '') + '" role="status">' + escape(message) + '</p>' + (atLive ? hintPanel(hint) : '') +
    (error && !human ? btn('Retry engine', 'retry-ai', { className: 'primary' }) : '') +
    '<div class="actions">' + (game.assist && game.hints !== false ? btn(icon('hint') + ' Hint', 'hint',
      { disabled: !atLive || !human || Boolean(task) || game.paused }) : '') +
    (canTakeBack(game) ? btn(icon('undo') + ' Take back', 'undo', { disabled: !atLive || playerMoveCount(game) === 0 }) : '') +
    (game.clock ? btn(game.paused ? 'Resume clock' : 'Pause clock', 'pause-clock') : '') +
    btn(icon('flip') + ' Flip board', 'live-flip') + btn(icon('flag') + ' Resign', 'resign', { className: 'quiet' }) + '</div>' +
    (state.preferences.showMoveList ? '<h2 class="moves-title">Moves</h2>' + movesTable(live.history(), ply, 'live-ply') : '') +
    '</section></div>';
}

function movesTable(moves, selectedPly, action = 'review-ply') {
  if (!moves.length) return '<p class="muted small">Moves will appear here.</p>';
  const entry = (index) => {
    if (!moves[index]) return '<span></span>';
    if (selectedPly === null) return '<span class="move">' + escape(moves[index]) + '</span>';
    const current = index + 1 === selectedPly;
    return '<button type="button" class="move ' + (current ? 'current' : '') + '" data-action="' + action + '" data-ply="' +
      (index + 1) + '"' + (current ? ' aria-current="step"' : '') + ' aria-label="Move ' +
      (Math.floor(index / 2) + 1) + (index % 2 ? ' Black, ' : ' White, ') + escape(moves[index]) + '">' +
      escape(moves[index]) + '</button>';
  };
  let rows = '';
  for (let index = 0; index < moves.length; index += 2) {
    rows += '<div class="move-row"><span>' + (index / 2 + 1) + '.</span>' + entry(index) + entry(index + 1) + '</div>';
  }
  return '<div class="move-table" aria-label="Move list">' + rows + '</div>';
}

function historyScreen() {
  const filters = historyFilters;
  const search = filters.text.trim().toLowerCase();
  const history = state.history.filter((game) =>
    (resultFilter === 'all' || resultLabel(game).toLowerCase() === resultFilter) &&
    (filters.color === 'all' || game.color === filters.color) &&
    (filters.clock === 'all' || Boolean(game.clock) === (filters.clock === 'timed')) &&
    (!filters.favorite || game.favorite) &&
    (!search || [game.elo, OPENINGS[game.opening]?.name, game.note, game.result.reason, date(game.endedAt)]
      .some((value) => String(value ?? '').toLowerCase().includes(search))));
  const reviewed = history.filter((game) => game.review?.complete && Number.isFinite(game.review.precision));
  const recent = reviewed.slice(0, 10).reverse();
  const wins = history.filter((game) => resultLabel(game) === 'Win');
  const average = recent.length ? recent.reduce((sum, game) => sum + game.review.precision, 0) / recent.length : null;
  const byDate = (a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt);
  const order = {
    recent: byDate,
    oldest: (a, b) => byDate(b, a),
    elo: (a, b) => b.elo - a.elo || byDate(a, b),
    precision: (a, b) => (b.review?.precision ?? -1) - (a.review?.precision ?? -1) || byDate(a, b),
  };
  const sorted = [...history].sort(order[filters.sort]);
  const trend = recent.length ? '<div class="chart" role="img" aria-label="Precision in the latest ' + recent.length +
    ' reviewed games, oldest to newest: ' + recent.map((game) => percent(game.review.precision)).join(', ') + '">' +
    recent.map((game) => '<div title="' + percent(game.review.precision, 1) + '" style="--score:' + Math.round(game.review.precision) + '%"></div>').join('') +
    '</div>' : '<p class="muted small">Review a completed game to see your precision trend.</p>';
  return '<div class="page-heading"><h1>Game history</h1></div>' +
    '<section class="panel history-controls"><div class="actions"><label class="option-field"><strong>Search games</strong>' +
    '<input id="history-search" type="search" placeholder="Opening, Elo, or note" value="' + escape(filters.text) +
    '"></label>' + btn('Find', 'history-search') + '</div><div class="option-grid">' +
    selectField('Result', 'resultFilter', {all: 'All results', win: 'Wins', loss: 'Losses', draw: 'Draws'}, resultFilter, 'filter') +
    selectField('Side', 'historyColor', {all: 'Either side', w: 'White', b: 'Black'}, filters.color, 'filter') +
    selectField('Clock', 'historyClock', {all: 'Any clock', timed: 'Timed', untimed: 'Untimed'}, filters.clock, 'filter') +
    selectField('Sort', 'historySort', {recent: 'Newest first', oldest: 'Oldest first', elo: 'Strongest AI', precision: 'Highest precision'}, filters.sort, 'filter') +
    '</div>' + toggleField('Favorites only', 'historyFavorite', filters.favorite, 'filter') + '</section>' +
    '<div class="summary-grid"><div class="panel stat"><span>Games</span><strong>' + history.length + '</strong></div>' +
    '<div class="panel stat"><span>Win rate</span><strong>' + percent(history.length ? wins.length / history.length * 100 : null) + '</strong></div>' +
    '<div class="panel stat"><span>Recent precision</span><strong>' + percent(average) + '</strong></div></div>' +
    '<section class="panel trend"><div class="section-heading"><div><h2>Precision trend</h2><p>Last ' + (recent.length || 10) + ' reviewed games</p></div></div>' +
    trend + '</section><section class="panel list"><h2>Completed games</h2>' +
    (sorted.length ? sorted.map((game) => {
      const result = resultLabel(game);
      return '<button type="button" class="list-row" data-action="open-review" data-id="' + escape(game.id) + '">' +
        '<span class="list-main"><strong>' + (game.favorite ? '★ ' : '') + 'AI ' + fontNumber(game.elo) + ' · ' + colorName(game.color) + '</strong><small>' +
        escape(date(game.endedAt)) + ' · ' + gameLength(game) + ' moves' +
        (game.openingPly ? ' · ' + OPENINGS[game.opening].name : '') + '</small></span><span class="list-end">' +
        badge(result, result.toLowerCase()) + '<small>' +
        (game.review?.complete ? percent(game.review.precision, 1) : 'Review') + '</small></span>' + icon('right') + '</button>';
    }).join('') : '<p class="empty">No completed games match this view.</p>') + '</section>';
}

function reviewSequence(row, line) {
  return line === 'played' ? row.playedLine : row.bestPv?.length ? row.bestPv : row.bestLine;
}

function reviewScreen() {
  const { game, ply, flipped, variation, line, step, mistakesOnly } = review;
  const moves = game.moves.slice(0, variation ? variation.ply : ply);
  const board = boardAt(moves);
  let last = board.history({ verbose: true }).at(-1);
  const sequence = variation && reviewSequence(variation, line);
  if (sequence) {
    for (const move of sequence.slice(0, step)) {
      last = board.move(move);
      moves.push(uci(last));
    }
  }
  const orientation = flipped ? opposite(game.color) : game.color;
  const reviewData = game.review;
  const rows = reviewData?.rows || [];
  const total = playerMoveCount(game);
  const selectedRow = variation || rows.find((row) => row.ply + 1 === ply);
  const displayed = rows.filter((row) => (!mistakesOnly || row.loss >= 0.04) &&
    (review.gradeFilter === 'all' || row.label === review.gradeFilter));
  const hasMistakes = rows.some((row) => row.loss >= 0.04);
  const grades = { all: 'All grades', Best: 'Best', Excellent: 'Excellent', Good: 'Good',
    Inaccuracy: 'Inaccuracies', Mistake: 'Mistakes', Blunder: 'Blunders', Forced: 'Forced' };
  const busy = task?.kind === 'review';
  const result = resultLabel(game);
  const playbackMax = sequence ? sequence.length : game.moves.length;
  const playbackPosition = variation ? step : ply;
  const lesson = selectedRow ? reviewLesson(selectedRow, game, variation && line) : '';
  const display = state.preferences.showEvaluation && evaluationDisplay(positionEvaluation(board, review, moves), orientation);
  const heading = variation
    ? '<span>' + (line === 'played' ? 'Played continuation' : 'Engine variation') + '</span><small class="variation-step">' +
      (step ? escape(last.san) + ' · ' + step + ' / ' + sequence.length : 'Before the move') + '</small>'
    : ply ? 'Move ' + Math.ceil(ply / 2) + ' · ' + (ply % 2 ? 'White' : 'Black') : 'Starting position';

  return '<div class="review-top">' + btn(icon('back') + ' History', 'history', { className: 'quiet compact' }) +
    '<div class="actions">' + btn(game.favorite ? '★ Favorite' : '☆ Favorite', 'favorite',
      { className: 'compact', attrs: 'aria-pressed="' + Boolean(game.favorite) + '"' }) +
    btn('Rematch', 'rematch', { className: 'compact' }) + btn(icon('share') + ' PGN', 'share', { className: 'compact' }) + '</div></div>' +
    '<div class="game-layout"><section class="board-panel review-board"><div class="review-board-heading">' +
    '<div id="review-board-position" tabindex="-1">' + heading + '</div>' +
    btn(icon('flip'), 'flip', { className: 'quiet compact', attrs: 'aria-label="Flip board"' }) + '</div>' +
    (display ? '<div class="evaluated-board"><div class="eval-track" data-top="' + display.top + '" aria-hidden="true">' +
      '<span class="eval-fill" style="height:' + display.topShare + '%"></span></div>' : '') +
    displayBoard(board, game.id, moves, boardOptions(board, orientation, { last })) +
    (display ? '</div><div class="eval-caption"><span>Position evaluation</span><strong>' + display.caption + '</strong></div>' : '') +
    '<div class="playback" aria-label="Replay controls">' +
    [['first', 'First position', 0], ['left', 'Previous position', playbackPosition - 1],
     ['right', 'Next position', playbackPosition + 1], ['last', 'Last position', playbackMax]]
      .map(([symbol, label, value]) => btn(icon(symbol), 'step', {
        className: 'compact', attrs: 'aria-label="' + label + '" data-ply="' + value + '" data-replay-control="' + symbol + '"',
        disabled: value === playbackPosition || value < 0 || value > playbackMax,
      })).join('') + '</div><div class="actions review-actions">' +
    btn(reviewReplay ? 'Pause replay' : 'Autoplay', 'autoplay', { disabled: playbackMax === 0, className: 'compact' }) +
    btn('Biggest mistake', 'worst-move', { disabled: !hasMistakes, className: 'compact' }) +
    btn('Next mistake', 'next-mistake', { disabled: !hasMistakes, className: 'compact' }) +
    '</div>' + movesTable(boardAt(game.moves).history(), ply) + '</section>' +
    '<section class="panel review-details"><div class="section-heading"><div><h1>Game review</h1><p>' +
    colorName(game.color) + ' · AI ' + fontNumber(game.elo) + ' · ' + escape(game.result.reason) + '</p></div>' +
    badge(result, result.toLowerCase()) + '</div>' +
    '<div class="precision"><strong>' + percent(reviewData?.complete ? reviewData.precision : precision(rows), 1) +
    '</strong><span>' + (reviewData?.complete ? 'Game precision' : 'Running precision') + '</span></div>' +
    (total === 0 ? '<p class="muted small">Play at least one move to get a precision score.</p>' : '') +
    (busy ? '<div class="review-progress" role="status"><p>Analyzing your moves · ' + rows.length + '/' + total + '</p>' +
      '<progress max="' + total + '" value="' + rows.length + '"></progress>' +
      btn('Pause', 'pause-review', { className: 'quiet compact' }) + '</div>' :
      !reviewData?.complete && total ? btn(rows.length ? 'Continue analysis' : 'Analyze game', 'analyze', { className: 'primary wide' }) : '') +
    (error ? '<p class="feedback warning" role="alert">' + escape(error) + '</p>' : '') + lesson +
    (rows.length ? '<div class="section-heading review-filter"><h2>Your moves</h2><label><input type="checkbox" id="mistakes-only" ' +
      (mistakesOnly ? 'checked' : '') + '> Mistakes only</label></div>' +
      selectField('Move grade', 'reviewGrade', grades, review.gradeFilter, 'review') + '<div class="review-rows">' +
      (displayed.length ? displayed.map((row) =>
        '<button type="button" class="analysis-row ' + (selectedRow?.ply === row.ply ? 'current' : '') +
        '" data-action="review-ply" data-ply="' + (row.ply + 1) + '">' +
        '<span><strong>' + (Math.floor(row.ply / 2) + 1) + (row.ply % 2 ? '… ' : '. ') + escape(row.playedSan) +
        '</strong><small>' + (row.playedUci !== row.bestUci ? 'Better line: ' + escape(row.bestSan) : 'Engine choice') +
        '</small></span>' + badge(row.label, row.label.toLowerCase()) + (state.preferences.showPrecisionLoss ?
        '<span class="loss">' + (row.loss ? '−' + Math.round(row.loss * 100) + ' pp' : '—') + '</span>' : '') +
        '</button>').join('') :
        '<p class="muted small">No moves match these filters.</p>') + '</div>' +
      '<details class="scoring"><summary>How precision is calculated</summary><p>Stockfish compares each move with its top choice ' +
      'at the same search depth. Precision averages how much winning chance your moves preserved. ' +
      'Forced moves are excluded. A loss in winning chance is shown in percentage points (pp).</p></details>' : '') +
    '<label class="option-field game-notes"><strong>Game notes</strong><textarea id="game-note" maxlength="1500" rows="3">' +
    escape(game.note || '') + '</textarea></label></section></div>';
}

function reviewLesson(row, game, currentLine) {
  const lines = row.playedUci === row.bestUci ? ['best'] : ['played', 'best'];
  const lineCard = (kind) => {
    const best = kind === 'best';
    const moves = best ? row.bestLine : row.playedLine;
    if (!moves.length) return '';
    const active = currentLine === kind;
    return '<div class="variation"><small>' + (best ? 'Stockfish’s choice' : 'Your move') + '</small><strong>' +
      escape(moves.slice(0, 5).join(' ')) + '</strong><span class="line-score">' +
      evaluationFromPlayer(best ? row.bestScore : row.playedScore) + '</span>' +
      btn(active ? 'Back to game' : best ? 'Replay best line' : 'Replay your line', 'variation',
        { className: 'compact', attrs: 'data-line="' + kind + '"' }) + '</div>';
  };
  return '<div class="lesson"><div class="lesson-heading"><strong>' +
    escape(row.playedSan) + '</strong>' + badge(row.label, row.label.toLowerCase()) + '</div>' +
    '<p>' + escape(explanation(row, game)) + '</p>' +
    (row.loss >= 0.04 && state.preferences.showPrecisionLoss ? '<p class="lesson-loss">Estimated winning chance lost <strong>' +
      Math.round(row.loss * 100) + ' percentage points</strong></p>' : '') +
    '<div class="review-lines">' + lines.map(lineCard).join('') + '</div>' +
    (row.loss >= 0.04 ? btn('Practice this position', 'practice-row', { className: 'quiet compact' }) : '') + '</div>';
}

function stopEvaluation() {
  if (!evaluationRequest) return;
  clearTimeout(evaluationRequest.timer);
  evaluationRequest.controller.abort();
  evaluationRequest = null;
}

function refreshEvaluation(oldTop, oldShare) {
  if (screen !== 'review' || !state.preferences.showEvaluation) {
    stopEvaluation();
    return;
  }
  const view = review;
  const { board, moves, color } = boardView;
  const key = moves.join(' ');
  const score = positionEvaluation(board, view, moves);
  const display = evaluationDisplay(score, color);
  const fill = root.querySelector('.eval-fill');
  const height = display.topShare + '%';
  if (oldTop === display.top && oldShare && oldShare !== height && score &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    fill.animate([{ height: oldShare }, { height }], { duration: 240, easing: 'ease-out' });
  }
  fill.style.height = height;
  root.querySelector('.eval-caption strong').textContent = display.caption;

  if (score !== undefined || task || evaluationRequest?.view !== view || evaluationRequest?.key !== key) {
    stopEvaluation();
  }
  if (score !== undefined || task || evaluationRequest) return;
  const controller = new AbortController();
  const request = { view, key, controller };
  evaluationRequest = request;
  request.timer = setTimeout(async () => {
    try {
      const result = await engine.search(positionCommand(moves), { limit: 'depth 12' }, controller.signal);
      controller.signal.throwIfAborted();
      view.evaluations.set(key, whiteEvaluation(result.lines[0]?.score, board.turn()));
    } catch {
      if (!controller.signal.aborted) view.evaluations.set(key, null);
    } finally {
      if (evaluationRequest === request) {
        evaluationRequest = null;
        refreshEvaluation(display.top, height);
      }
    }
  }, 130);
}

function trainScreen() {
  const queue = practiceQueue(state.history, state.drills);
  const remaining = queue.filter((item) => !item.mastered);
  const visible = queue.filter((item) => practiceFilter === 'all' || item.mastered === (practiceFilter === 'mastered'));
  const rows = visible.map((item) => '<button type="button" class="list-row" data-action="open-drill" data-key="' + escape(item.key) + '">' +
    '<span class="list-main"><strong>Find a better move</strong><small>' + colorName(item.game.color) + ' · Move ' +
    (Math.floor(item.row.ply / 2) + 1) + ' · AI ' + fontNumber(item.game.elo) + '</small></span><span class="list-end">' +
    badge(item.mastered ? 'Mastered' : item.row.label, item.mastered ? 'win' : item.row.label.toLowerCase()) +
    '</span>' + icon('right') + '</button>').join('');
  return '<div class="page-heading"><h1>Practice</h1></div>' +
    '<section class="panel list activity-cards"><h2>Tactics</h2><p class="muted small">Solve original mating positions and build a daily streak.</p>' +
    '<div class="actions">' + btn('Browse puzzles', 'puzzles', { className: 'primary' }) +
    btn('Today’s puzzle', 'daily-puzzle') + '</div></section>' +
    '<div class="page-heading"><h2>Practice your mistakes</h2><p>Retry positions from your own games.</p></div>' +
    '<div class="summary-grid two"><div class="panel stat"><span>To practice</span><strong>' + remaining.length +
    '</strong></div><div class="panel stat"><span>Mastered</span><strong>' + (queue.length - remaining.length) + '</strong></div></div>' +
    '<section class="panel list"><h2>Your positions</h2>' +
    (remaining.length ? btn('Start next position ' + icon('arrow'), 'next-drill', { className: 'primary wide' }) : '') +
    selectField('Show', 'practiceFilter', {all: 'All positions', todo: 'To practice', mastered: 'Mastered'}, practiceFilter, 'filter') +
    (queue.length ? rows || '<p class="empty">No positions match this view.</p>' :
      '<p class="empty">Complete a game review to build a practice set from your mistakes.</p>') + '</section>';
}

function drillScreen() {
  const { game, row, status, move, revealed, hinting, attempts } = drill;
  const moves = game.moves.slice(0, row.ply);
  const board = boardAt(moves);
  if (status === 'solved' && move) {
    board.move(move);
    moves.push(move);
  }
  const legal = selected ? board.moves({ square: selected, verbose: true }) : [];
  const text = status === 'solved' ? (revealed ? 'That was a strong move. Try again later without the solution.' : 'Position mastered. That move preserved your chances.') :
    status === 'checking' ? 'Checking your move…' :
    status === 'retry' ? 'There is a stronger move here. Try again.' : colorName(game.color) + ' to move. Find a stronger option.';
  return '<div class="review-top">' + btn(icon('back') + ' Practice', 'train', { className: 'quiet compact' }) + '</div>' +
    '<div class="game-layout"><section class="board-panel">' + displayBoard(board, game.id + ':drill:' + row.ply, moves, boardOptions(board, game.color, {
      action: 'drill-square', selected, legal: status === 'solved' ? [] : legal,
      last: board.history({ verbose: true }).at(-1), hint: (revealed || status === 'solved') ? (move || row.bestUci) : hinting ? row.bestUci.slice(0, 2) : '',
    })) + '</section><section class="panel game-details"><h1>Find the better move</h1>' +
    '<p class="muted">Move ' + (Math.floor(row.ply / 2) + 1) + ' · ' + colorName(game.color) + '</p>' +
    '<p class="feedback" role="status">' + escape(error || text) + '</p>' +
    (attempts ? '<p class="small muted">Attempts: ' + attempts + '</p>' : '') +
    (revealed || status === 'solved' ? '<div class="variation"><small>Stockfish line</small><strong>' +
      escape(row.bestLine.slice(0, 5).join(' ')) + '</strong></div>' : '') +
    '<div class="actions">' + (status !== 'solved' ? btn(icon('hint') + ' Hint', 'drill-hint', { disabled: status === 'checking' || revealed }) +
      btn('Show solution', 'drill-reveal', { disabled: status === 'checking' }) :
      btn('Next position ' + icon('arrow'), 'next-drill', { className: 'primary' }) +
      btn('Retry position', 'retry-drill')) + '</div></section></div>';
}

function activityUi() {
  return { btn, escape, movesTable, selectField };
}

function matchingPuzzles() {
  return PUZZLES.filter((puzzle) => {
    const { topic, length, progress } = puzzleFilters;
    return (topic === 'all' || puzzle.topic === topic) &&
      (length === 'all' || puzzle.inMoves === Number(length)) &&
      (progress === 'all' || Boolean(state.puzzles.records[puzzle.id]?.solved) === (progress === 'solved'));
  });
}

function renderPuzzleList() {
  return puzzleListScreen(state.puzzles, matchingPuzzles(), puzzleFilters, activityUi());
}

function renderPuzzle() {
  const session = puzzleSession;
  const board = puzzleBoard(session.puzzle, session.moves);
  const legal = selected && !session.pending ? board.moves({ square: selected, verbose: true }) : [];
  const html = displayBoard(board, 'puzzle:' + session.puzzle.id, session.moves,
    boardOptions(board, session.puzzle.fen.split(' ')[1], {
      action: 'puzzle-square', selected, legal, last: board.history({ verbose: true }).at(-1),
      hintSquares: session.reveal ? [session.reveal.slice(0, 2), session.reveal.slice(2, 4)] :
        session.clue ? [session.clue] : [], disabled: session.pending || session.solved,
    }));
  return puzzleScreen(session, html, activityUi());
}

function openPuzzle(puzzle, daily = false) {
  if (!puzzle) {
    navigate('puzzles');
    announce('No unsolved puzzles in this selection');
    return;
  }
  puzzleSession = { puzzle, daily, day: calendarDay(), moves: [], remaining: puzzle.inMoves,
    pending: false, clue: null, reveal: null, assisted: false, mistakes: 0, solved: false };
  navigate('puzzle');
  window.scrollTo(0, 0);
}

function playPuzzleMove(move) {
  const session = puzzleSession;
  const board = puzzleBoard(session.puzzle, session.moves);
  const progress = state.puzzles.records[session.puzzle.id] ||= { attempts: 0, solved: false, clean: false };
  progress.attempts++;
  selected = null;
  const win = puzzleSolutions(board, session.remaining).find((option) => uci(option) === move);
  if (!win) {
    session.mistakes++;
    session.feedback = 'That move misses the forced mate. Try another idea.';
    persist();
    render();
    return;
  }
  board.move(win);
  session.moves.push(move);
  session.clue = null;
  session.reveal = null;
  if (board.isCheckmate()) {
    const clean = !session.assisted && !session.mistakes;
    session.solved = true;
    session.feedback = clean ? 'Solved without assistance.' : 'Solved. Try it again without a hint.';
    progress.solved = true;
    progress.clean ||= clean;
    if (session.daily && !state.puzzles.days.includes(session.day)) state.puzzles.days.push(session.day);
    persist();
    render();
    return;
  }

  const reply = puzzleDefense(board);
  session.pending = true;
  session.feedback = 'Good move. Look for mate after the defense.';
  persist();
  render();
  setTimeout(() => {
    if (screen !== 'puzzle' || puzzleSession !== session) return;
    session.moves.push(uci(reply));
    session.remaining--;
    session.pending = false;
    render();
  }, 360);
}

function revealPuzzle(showMove) {
  const session = puzzleSession;
  if (session.pending || session.solved) return;
  const board = puzzleBoard(session.puzzle, session.moves);
  const move = puzzleSolutions(board, session.remaining)[0];
  if (!move) return;
  session.assisted = true;
  if (showMove) {
    session.reveal = uci(move);
    session.feedback = 'Try ' + move.san + '.';
  } else {
    session.clue = move.from;
    session.feedback = 'Look at the piece on ' + move.from + '.';
  }
  render();
}

function choosePuzzle(random = false) {
  const remaining = matchingPuzzles().filter((puzzle) => !state.puzzles.records[puzzle.id]?.solved &&
    puzzle.id !== puzzleSession?.puzzle.id);
  const available = random && !remaining.length ? matchingPuzzles() : remaining;
  openPuzzle(available[random ? Math.floor(Math.random() * available.length) : 0]);
}

function renderStudy() {
  const studio = state.study;
  const board = studyBoard(studio);
  const html = displayBoard(board, 'study:' + studio.fen, studio.moves,
    boardOptions(board, studio.flipped ? 'b' : 'w', {
      action: 'study-square', selected,
      legal: selected ? board.moves({ square: selected, verbose: true }) : [],
      last: board.history({ verbose: true }).at(-1),
    }));
  return studyScreen({ studio, input: studyInput, analysis: studyAnalysis,
    busy: task?.kind === 'study', message: error || studyFeedback, bookmarkName }, html, board, activityUi());
}

function changeStudy(update) {
  stopTask();
  Object.assign(state.study, update);
  selected = null;
  error = null;
  studyAnalysis = null;
  studyFeedback = '';
  persist();
  render();
}

function playStudyMove(move) {
  const board = studyBoard(state.study);
  try { board.move(move); } catch {
    announce('This move is no longer legal in the position');
    return;
  }
  changeStudy({ moves: [...state.study.moves, move] });
}

function analyzeStudy() {
  const { fen, moves } = state.study;
  const board = studyBoard(state.study);
  if (!board.moves().length || outcome(board)) {
    studyAnalysis = null;
    studyFeedback = outcome(board)?.reason || 'This position is finished.';
    render();
    return;
  }
  studyFeedback = 'Stockfish is checking this position…';
  void runTask('study', async (signal) => {
    const position = 'fen ' + fen + (moves.length ? ' moves ' + moves.join(' ') : '');
    const result = await engine.search(position, { limit: 'depth 12', lines: 3 }, signal);
    signal.throwIfAborted();
    studyAnalysis = result.lines.map((line) => ({
      move: line.pv[0], san: sanLine(board, line.pv).slice(0, 6),
      score: evaluationDisplay(whiteEvaluation(line.score, board.turn()), 'w').caption,
    })).filter((line) => line.san.length);
    studyFeedback = studyAnalysis.length ? '' : 'No engine line is available.';
  });
}

function loadStudyInput() {
  try {
    const position = parseStudy(studyInput);
    studyInput = '';
    changeStudy(position);
    announce('Position loaded');
  } catch (caught) {
    studyFeedback = caught.message;
    render('#study-input');
  }
}

function saveStudyPosition() {
  const { bookmarks } = state.study;
  const fen = studyBoard(state.study).fen();
  if (bookmarks.some((item) => item.fen === fen)) return announce('This position is already saved');
  if (bookmarks.length >= 250) return announce('Remove a saved position to make room');
  bookmarks.push({ fen, title: bookmarkName.trim() || 'Position ' + (bookmarks.length + 1) });
  bookmarkName = '';
  persist();
  render();
}

function enableAudio() {
  if (!state.preferences.moveSounds || !window.AudioContext) return;
  try {
    audio ||= new AudioContext();
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch {
    // Some preview environments have no audio output.
  }
}

function playMoveSound(move) {
  if (!state.preferences.moveSounds || audio?.state !== 'running') return;
  const starts = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = move.san.endsWith('#') ? 600 : move.captured ? 220 : 390;
  volume.gain.setValueAtTime(.07, starts);
  volume.gain.exponentialRampToValueAtTime(.001, starts + .09);
  tone.connect(volume).connect(audio.destination);
  tone.start(starts);
  tone.stop(starts + .1);
}

function delay(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, milliseconds);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function clockMilliseconds(color, now = performance.now()) {
  const game = state.active;
  const elapsed = clockSession?.color === color ? now - clockSession.started : 0;
  return remainingTime(game.clock, color, elapsed);
}

function stopClock() {
  if (!clockSession) return;
  clearInterval(clockSession.interval);
  const { color, game, started } = clockSession;
  game.clock[color] = remainingTime(game.clock, color, performance.now() - started);
  clockSession = null;
}

function clockIsRunning(game) {
  return screen === 'play' && game?.clock && !game.paused && foreground && !document.hidden &&
    !(dialog.open && dialog.dataset.pauseClock === 'true');
}

function timeExpired() {
  const game = state.active;
  const color = live.turn();
  if (!game?.clock || clockMilliseconds(color) > 0) return false;
  const opponent = opposite(color);
  const canMate = live.board().flat().some((piece) => piece?.color === opponent && piece.type !== 'k');
  ended({ winner: canMate ? opponent : null, reason: canMate ? 'Time expired' : 'Time expired · bare king' });
  return true;
}

function paintClock() {
  if (!state.active?.clock) return;
  for (const label of root.querySelectorAll('[data-clock]')) {
    const color = label.dataset.clock;
    const remaining = clockMilliseconds(color);
    label.textContent = clockText(remaining);
    label.classList.toggle('running', clockSession?.color === color);
    label.classList.toggle('low', remaining <= 10_000);
  }
}

function syncClock() {
  const game = state.active;
  if (!clockIsRunning(game)) {
    const running = Boolean(clockSession);
    stopClock();
    if (running) persist();
    paintClock();
    return;
  }
  if (!clockSession) {
    const now = performance.now();
    clockSession = { game, color: live.turn(), started: now, savedAt: now, interval: setInterval(() => {
      if (timeExpired()) return;
      paintClock();
      const current = performance.now();
      if (current - clockSession.savedAt >= 3000) {
        clockSession.savedAt = current;
        persist();
      }
    }, 150) };
  }
  paintClock();
}

function setForeground(value) {
  foreground = value;
  if ((!foreground || document.hidden) && noteSave) persist();
  if ((!foreground || document.hidden) && reviewReplay) {
    stopReplay();
    render();
  }
  if ((!value || document.hidden) && screen === 'play') stopTask();
  syncClock();
  if (value && !document.hidden && screen === 'play') {
    paintClock();
    maybeAskOpponent();
  }
}

window.chessIosSetForeground = setForeground;
document.addEventListener('visibilitychange', () => setForeground(foreground));
window.addEventListener('pagehide', () => setForeground(false));
window.addEventListener('pageshow', () => setForeground(true));

function stopTask() {
  if (!task) return;
  const previous = task;
  task = null;
  previous.controller.abort();
}

function runTask(kind, work) {
  stopTask();
  const current = { kind, controller: new AbortController() };
  task = current;
  error = null;
  render();
  return (async () => {
    try {
      await work(current.controller.signal);
    } catch (caught) {
      if (!current.controller.signal.aborted) error = caught instanceof Error ? caught.message : 'The engine stopped. Try again.';
    } finally {
      if (task === current) {
        task = null;
        render();
      }
    }
  })();
}

function navigate(destination) {
  const changed = screen !== destination;
  const returning = screen === 'review' && destination === 'history';
  if (changed) {
    if (screen === 'history') historyScroll = window.scrollY;
    if (dialog.open) dialog.close();
    stopReplay();
    stopTask();
    if (noteSave) persist();
    if (clockSession) { stopClock(); persist(); }
  }
  screen = destination;
  liveReplayPly = null;
  selected = null;
  hint = null;
  if (changed) error = null;
  render(returning && returnToHistory ? '[data-action="open-review"][data-id="' + CSS.escape(returnToHistory) + '"]' : undefined);
  if (changed) window.scrollTo(0, returning ? historyScroll : 0);
  if (screen === 'play') maybeAskOpponent();
}

function begin(settings) {
  stopTask();
  stopClock();
  state.active = newGame(settings);
  live = boardAt(state.active.moves);
  error = null;
  persist();
  navigate('play');
}

function ended(result) {
  stopClock();
  stopTask();
  const finished = finish(state.active, result);
  state.history.unshift(finished);
  state.active = null;
  persist();
  openReview(finished);
  if (state.preferences.autoReview && playerMoveCount(finished)) startReview();
}

function commitMove(move, refocus) {
  if (timeExpired()) return;
  const color = live.turn();
  stopClock();
  const completedMove = live.move(move);
  if (state.active.clock) state.active.clock[color] += state.active.clock.increment;
  state.active.moves.push(move);
  playMoveSound(completedMove);
  if (native && state.preferences.haptics) native.postMessage({ action: 'haptic', text: completedMove.captured ? 'capture' : 'move' });
  hint = null;
  selected = null;
  error = null;
  const result = outcome(live);
  if (result) {
    ended(result);
    return;
  }
  persist();
  render(refocus ? '[data-action="live-square"][data-square="' + move.slice(2, 4) + '"]' : undefined);
  if (live.turn() !== state.active.color) maybeAskOpponent();
}

function maybeAskOpponent() {
  const game = state.active;
  if (screen !== 'play' || !game || game.paused || !foreground || document.hidden ||
      game.color === live.turn() || task || error) return;
  if (timeExpired()) return;
  void runTask('ai', async (signal) => {
    const result = await engine.search(positionCommand(game.moves), playingStyle(game.elo), signal);
    signal.throwIfAborted();
    if (state.preferences.opponentDelay && !game.clock) await delay(state.preferences.opponentDelay, signal);
    signal.throwIfAborted();
    const move = chooseOpponentMove(result, game.elo);
    if (!live.moves({ verbose: true }).some((candidate) => uci(candidate) === move)) {
      throw new Error('Stockfish returned an illegal move. Try again.');
    }
    commitMove(move);
  });
}

function askHint() {
  const game = state.active;
  if (liveReplayPly !== null || !game.assist || game.hints === false || game.paused || game.color !== live.turn()) return;
  const mode = state.preferences.hintMode;
  void runTask('hint', async (signal) => {
    const styles = mode === 'single' ? { limit: 'depth 12' } : { limit: 'depth 11', lines: 2 };
    const search = await engine.search(positionCommand(game.moves), styles, signal);
    signal.throwIfAborted();
    const ideas = hintIdeas(live, search.lines, mode);
    if (!ideas.length) throw new Error('No hint was available. Try again.');
    hint = { ideas, index: 0, revealed: false };
  });
}

function takeBack() {
  const game = state.active;
  if (liveReplayPly !== null || !canTakeBack(game) || !playerMoveCount(game)) return;
  const humanPly = game.moves.findLastIndex((_, index) =>
    index >= (game.openingPly || 0) && index % 2 === (game.color === 'w' ? 0 : 1));
  stopTask();
  game.moves = game.moves.slice(0, humanPly);
  live = boardAt(game.moves);
  error = null;
  persist();
  navigate('play');
}

function confirmAction(title, text, action, accept) {
  stopReplay();
  const playback = page.querySelector('[data-action="autoplay"]');
  if (playback) playback.textContent = 'Autoplay';
  dialog.dataset.pauseClock = String(action === 'confirm-resign');
  dialog.innerHTML = '<h2 id="dialog-title">' + title + '</h2><p>' + text + '</p><div class="actions">' +
    btn('Cancel', 'close-dialog', { className: 'quiet', attrs: 'autofocus' }) +
    btn(accept, action, { className: 'primary' }) + '</div>';
  dialog.showModal();
}

function promotionDialog(moves, play) {
  delete dialog.dataset.pauseClock;
  dialog.innerHTML = '<h2 id="dialog-title">Promote your pawn</h2><div class="promotion-options">' + moves.map((move) =>
    '<button type="button" aria-label="Promote to ' + ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' })[move.promotion] +
    '" data-promotion="' + move.promotion + '">' + pieceImage(move.promotion, move.color) + '</button>').join('') +
    '</div>' + btn('Cancel', 'close-dialog', { className: 'quiet wide' });
  dialog.querySelectorAll('[data-promotion]').forEach((button) => {
    button.addEventListener('click', () => {
      const move = moves.find((option) => option.promotion === button.dataset.promotion);
      dialog.close();
      play(uci(move));
    });
  });
  dialog.showModal();
}

function tapSquare(board, square, action, play) {
  const choices = selected ? board.moves({ square: selected, verbose: true }).filter((move) => move.to === square) : [];
  if (choices.length > 1) {
    if (action === 'live-square' && state.preferences.autoQueen) play(uci(choices.find((move) => move.promotion === 'q')));
    else promotionDialog(choices, play);
    return;
  }
  if (choices.length) {
    play(uci(choices[0]));
    return;
  }
  const piece = board.get(square);
  selected = selected !== square && piece?.color === board.turn() ? square : null;
  render('[data-action="' + action + '"][data-square="' + square + '"]');
}

function openReview(game) {
  stopReplay();
  if (screen !== 'history') historyScroll = 0;
  returnToHistory = game.id;
  review = { game, ply: game.moves.length, flipped: false, variation: null, line: null,
    step: 0, mistakesOnly: false, gradeFilter: 'all', evaluations: new Map() };
  navigate('review');
}

function startReview() {
  const view = review;
  const game = view.game;
  if (task?.kind === 'review') return;
  if (game.review?.version !== REVIEW_VERSION) game.review = {
    version: REVIEW_VERSION, rows: [], complete: false, depth: state.preferences.reviewDepth,
  };
  if (game.review.complete) return;
  const progress = game.review;
  const first = firstPlayerPly(game);
  void runTask('review', async (signal) => {
    for (let ply = first + progress.rows.length * 2; ply < game.moves.length; ply += 2) {
      const row = await analyzeMove(engine, game, ply, signal);
      signal.throwIfAborted();
      progress.rows.push(row);
      persist();
      refreshEvaluation();
      // Update only the progress meter while the user is browsing the review.
      const progressElement = root.querySelector('.review-progress');
      if (progressElement) {
        progressElement.querySelector('p').textContent = 'Analyzing your moves · ' + progress.rows.length + '/' +
          playerMoveCount(game);
        progressElement.querySelector('progress').value = progress.rows.length;
      }
    }
    progress.precision = precision(progress.rows);
    progress.complete = true;
    const biggest = progress.rows.reduce((worst, row) => !worst || row.loss > worst.loss ? row : worst, null);
    if (biggest?.loss >= 0.04 && view.ply === game.moves.length && !view.variation) view.ply = biggest.ply + 1;
    persist();
  });
}

function stopReplay() {
  if (!reviewReplay) return;
  clearInterval(reviewReplay);
  reviewReplay = null;
}

function stepReview(value, autoplay = false) {
  if (!autoplay) stopReplay();
  if (review.variation) review.step = value;
  else review.ply = value;
  render();
}

function showPly(value) {
  stopReplay();
  review.ply = value;
  review.variation = null;
  render();
}

function startReplay() {
  if (reviewReplay) {
    stopReplay();
    render();
    return;
  }
  const next = root.querySelector('[aria-label="Next position"]');
  if (next.disabled) {
    if (review.variation) review.step = 0;
    else review.ply = 0;
  }
  reviewReplay = setInterval(() => {
    const control = root.querySelector('[aria-label="Next position"]');
    if (!control || control.disabled) {
      stopReplay();
      if (screen === 'review') render();
      return;
    }
    stepReview(Number(control.dataset.ply), true);
  }, state.preferences.replaySpeed);
  render();
}

function jumpMistake(worst) {
  const rows = (review.game.review?.rows || []).filter((row) => row.loss >= .04);
  const target = worst ? rows.reduce((a, b) => a.loss >= b.loss ? a : b) :
    rows.find((row) => row.ply + 1 > review.ply) || rows[0];
  if (target) showPly(target.ply + 1);
}

function currentReviewRow() {
  return review.variation || review.game.review?.rows.find((row) => row.ply + 1 === review.ply);
}

function showReviewLine(line) {
  const row = currentReviewRow();
  if (!row || !reviewSequence(row, line).length) return;
  stopReplay();
  const closing = review.variation && review.line === line;
  review.variation = closing ? null : row;
  review.line = line;
  review.step = closing ? 0 : 1;

  // Animate from the shared position before the game move, which may differ from the board on screen.
  const { game, flipped } = review;
  const beforeMove = {
    id: game.id,
    color: flipped ? opposite(game.color) : game.color,
    moves: game.moves.slice(0, row.ply),
  };
  render('#review-board-position', closing ? undefined : beforeMove);
  page.querySelector('.review-board').scrollIntoView({ block: 'start' });
}

function openDrill(game, row) {
  stopTask();
  const key = game.id + ':' + row.ply;
  const { attempts = 0 } = state.drills[key] || {};
  drill = { game, row, key, status: null, move: null, attempts, revealed: false, hinting: false };
  selected = null;
  error = null;
  navigate('drill');
  window.scrollTo(0, 0);
}

function recordDrill(move, accepted) {
  const current = drill;
  current.attempts += 1;
  current.move = accepted ? move : null;
  current.status = accepted ? 'solved' : 'retry';
  const mastered = Boolean(state.drills[current.key]?.mastered || (accepted && !current.revealed));
  state.drills[current.key] = { attempts: current.attempts, mastered };
  persist();
}

function tryDrillMove(move) {
  selected = null;
  error = null;
  if (move === drill.row.bestUci || move === drill.row.playedUci) {
    recordDrill(move, move === drill.row.bestUci);
    render();
    return;
  }
  const { row, game } = drill;
  drill.status = 'checking';
  void runTask('drill', async (signal) => {
    try {
      const result = await engine.search(positionCommand(game.moves, row.ply), { limit: 'depth 13', only: move }, signal);
      signal.throwIfAborted();
      const candidate = result.lines[0];
      if (!candidate) throw new Error('Stockfish could not check that move. Try again.');
      const good = winChance(row.bestScore) - winChance(candidate.score) < 0.025;
      recordDrill(move, good);
    } finally {
      if (!signal.aborted && drill.status === 'checking') drill.status = null;
    }
  });
}

function shareText(text, filename, type) {
  if (native) {
    native.postMessage({ action: 'share', filename, text });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function shareGame() {
  shareText(makePgn(review.game), 'ChessIos-' + review.game.startedAt.slice(0, 10) + '.pgn', 'application/x-chess-pgn');
  announce('PGN ready to share');
}

async function importData(file) {
  if (!file) return;
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new Error('This backup is too large to import.');
    const content = await file.text();
    if (screen !== 'settings') return;
    const imported = mergeBackup(state, content);
    Object.assign(state, imported.state);
    live = state.active ? boardAt(state.active.moves) : new Chess();
    persist();
    if (screen === 'settings') render();
    announce(imported.added ? 'Imported ' + imported.added + (imported.added === 1 ? ' game' : ' games') : 'Backup merged');
  } catch (caught) {
    announce(caught.message);
  }
}

function showTextFile(title, path) {
  delete dialog.dataset.pauseClock;
  dialog.innerHTML = '<h2 id="dialog-title">' + title + '</h2><p></p><div class="actions">' +
    (path === 'privacy' ? btn('View online', 'privacy-link') : '') +
    btn('Done', 'close-dialog', { className: 'primary' }) + '</div>';
  dialog.showModal();
  // The native file URL disallows fetch. The build embeds the same text distributed in the repository.
  const content = window.chessIosDocuments?.[path];
  dialog.querySelector('p').textContent = content || 'This information could not be loaded.';
  dialog.querySelector('p').classList.add('document');
}

function setElo(elo) {
  state.settings.elo = limitElo(elo);
  root.querySelector('#elo-entry').value = state.settings.elo;
  root.querySelector('#elo-slider').value = state.settings.elo;
  root.querySelector('#quickGame').value = currentQuickSetup(state.settings);
  for (const preset of root.querySelectorAll('[data-elo]')) {
    preset.setAttribute('aria-pressed', Number(preset.dataset.elo) === state.settings.elo);
  }
}

const actions = {
  play: () => navigate('play'),
  history: () => navigate('history'),
  train: () => navigate('train'),
  puzzles: () => navigate('puzzles'),
  study: () => navigate('study'),
  settings: () => navigate('settings'),
  'daily-puzzle': () => openPuzzle(dailyPuzzle(), true),
  'open-puzzle': ({ id }) => openPuzzle(puzzleById(id)),
  'random-puzzle': () => choosePuzzle(true),
  'next-puzzle': () => choosePuzzle(),
  'retry-puzzle': () => openPuzzle(puzzleSession.puzzle, puzzleSession.daily),
  'puzzle-clue': () => revealPuzzle(false),
  'puzzle-reveal': () => revealPuzzle(true),
  'puzzle-square': ({ square }) => {
    if (puzzleSession.solved || puzzleSession.pending) return;
    tapSquare(puzzleBoard(puzzleSession.puzzle, puzzleSession.moves), square, 'puzzle-square', playPuzzleMove);
  },
  'study-square': ({ square }) => tapSquare(studyBoard(state.study), square, 'study-square', playStudyMove),
  'study-analyze': analyzeStudy,
  'study-stop': () => { stopTask(); studyFeedback = ''; render(); },
  'study-line': ({ move }) => playStudyMove(move),
  'study-load': loadStudyInput,
  'study-reset': () => confirmAction('Reset study board?', 'The current variation will be cleared. You can still open your saved positions.', 'confirm-study-reset', 'Reset board'),
  'confirm-study-reset': () => { dialog.close(); studyInput = ''; changeStudy({ fen: EMPTY_STUDY, moves: [] }); },
  'study-undo': () => changeStudy({ moves: state.study.moves.slice(0, -1) }),
  'study-flip': () => { state.study.flipped = !state.study.flipped; persist(); render(); },
  'study-save': saveStudyPosition,
  'study-bookmark': ({ index }) => changeStudy({ fen: state.study.bookmarks[index].fen, moves: [] }),
  'study-remove': ({ index }) => { state.study.bookmarks.splice(Number(index), 1); persist(); render(); },
  'study-share-fen': () => shareText(studyBoard(state.study).fen(), 'ChessIos-position.fen', 'text/plain'),
  'study-share-pgn': () => shareText(studySharePgn(state.study), 'ChessIos-study.pgn', 'application/x-chess-pgn'),
  'choose-side': ({ side }) => {
    state.settings.side = side;
    persist();
    render('[data-side="' + side + '"]');
  },
  'elo-preset': ({ elo }) => { setElo(elo); persist(); },
  start: () => {
    setElo(root.querySelector('#elo-entry').value || state.settings.elo);
    begin(state.settings);
    window.scrollTo(0, 0);
  },
  'live-square': ({ square }) => {
    if (liveReplayPly !== null || state.active.paused || live.turn() !== state.active.color) return;
    if (task?.kind === 'hint') stopTask();
    tapSquare(live, square, 'live-square', (move) => commitMove(move, true));
  },
  'live-step': ({ ply, replayControl }) => showLivePly(Number(ply), replayControl),
  'live-ply': ({ ply }) => showLivePly(Number(ply)),
  'live-flip': () => { state.active.flipped = !state.active.flipped; persist(); render(); },
  'retry-ai': () => { error = null; maybeAskOpponent(); },
  hint: askHint,
  'reveal-hint': () => { hint.revealed = true; render(); },
  'show-hint': ({ index }) => { hint.index = Number(index); render(); },
  'pause-clock': () => {
    if (timeExpired()) return;
    state.active.paused = !state.active.paused;
    if (state.active.paused) { stopClock(); stopTask(); }
    persist();
    render();
    maybeAskOpponent();
  },
  undo: takeBack,
  resign: () => {
    stopTask();
    stopClock();
    persist();
    if (!state.preferences.confirmResign) {
      actions['confirm-resign']();
      return;
    }
    confirmAction('Resign this game?', 'The game will be recorded as a loss. You can review the moves you played.', 'confirm-resign', 'Resign');
  },
  'confirm-resign': () => { if (dialog.open) dialog.close(); ended({ winner: opposite(state.active.color), reason: 'Resignation' }); },
  'close-dialog': () => { dialog.close(); syncClock(); maybeAskOpponent(); },
  'open-review': ({ id }) => openReview(state.history.find((game) => game.id === id)),
  rematch: () => {
    if (state.active) confirmAction('Start a rematch?', 'This replaces your unfinished practice game.', 'confirm-rematch', 'Start rematch');
    else actions['confirm-rematch']();
  },
  'confirm-rematch': () => begin({ ...review.game, side: review.game.color }),
  analyze: startReview,
  'pause-review': () => { stopTask(); render(); },
  'review-ply': ({ ply }) => showPly(Number(ply)),
  step: ({ ply }) => stepReview(Number(ply)),
  autoplay: startReplay,
  'worst-move': () => jumpMistake(true),
  'next-mistake': () => jumpMistake(false),
  'history-search': () => render('#history-search'),
  favorite: () => { review.game.favorite = !review.game.favorite; persist(); render(); },
  flip: () => { review.flipped = !review.flipped; render(); },
  variation: ({ line }) => showReviewLine(line),
  'practice-row': () => openDrill(review.game, currentReviewRow()),
  share: shareGame,
  'open-drill': ({ key }) => {
    const item = practiceQueue(state.history, state.drills).find((entry) => entry.key === key);
    openDrill(item.game, item.row);
  },
  'next-drill': () => {
    const item = practiceQueue(state.history, state.drills).find((entry) => !entry.mastered && entry.key !== drill?.key);
    if (item) openDrill(item.game, item.row);
    else navigate('train');
  },
  'drill-square': ({ square }) => {
    if (drill.status === 'solved' || drill.status === 'checking') return;
    tapSquare(boardAt(drill.game.moves, drill.row.ply), square, 'drill-square', tryDrillMove);
  },
  'retry-drill': () => openDrill(drill.game, drill.row),
  'export-backup': () => shareText(createBackup(state), 'ChessIos-backup.json', 'application/json'),
  'clear-data': () => confirmAction('Clear saved data?', 'This removes your games, current practice game, and preferences from this device.', 'confirm-clear-data', 'Clear data'),
  'confirm-clear-data': () => {
    dialog.close();
    stopTask();
    stopClock();
    Object.assign(state, initialState());
    live = new Chess();
    resetFilters();
    persist();
    render();
    announce('Saved data cleared');
  },
  privacy: () => showTextFile('Privacy policy', 'privacy'),
  'privacy-link': () => {
    if (native) native.postMessage({ action: 'privacy', text: '' });
    else window.open('https://github.com/Tenslaster/ChessIos/blob/main/PRIVACY.md', '_blank', 'noopener,noreferrer');
  },
  licenses: () => showTextFile('Licenses', 'licenses'),
  'drill-hint': () => { drill.hinting = true; render(); },
  'drill-reveal': () => { drill.revealed = true; render(); },
};

root.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (target && !target.disabled) {
    enableAudio();
    actions[target.dataset.action]?.(target.dataset);
  }
});
root.addEventListener('input', (event) => {
  if (event.target.id === 'elo-slider') setElo(event.target.value);
  if (event.target.id === 'study-input') studyInput = event.target.value;
  if (event.target.id === 'study-name') bookmarkName = event.target.value;
  if (event.target.id === 'history-search') historyFilters.text = event.target.value;
  if (event.target.id === 'game-note') {
    review.game.note = event.target.value;
    clearTimeout(noteSave);
    noteSave = setTimeout(persist, 300);
  }
});
root.addEventListener('focusin', ({ target }) => {
  if (target.id === 'game-note' && reviewReplay) {
    stopReplay();
    root.querySelector('[data-action="autoplay"]').textContent = 'Autoplay';
  }
});
root.addEventListener('change', (event) => {
  const { target } = event;
  if (target.id === 'elo-entry' || target.id === 'elo-slider') {
    setElo(target.value || state.settings.elo);
    persist();
  }
  if (target.id === 'quickGame' && Object.hasOwn(QUICK_GAMES, target.value)) {
    const { elo, timeControl, opening, assist } = QUICK_GAMES[target.value];
    Object.assign(state.settings, { elo, timeControl, opening, assist, legalMoves: true, hints: true, takebacks: true });
    persist();
    render('#quickGame');
  }
  if (target.dataset.group === 'game') {
    expandedSetup = root.querySelector('#setup-help').open;
    const value = target.type === 'checkbox' ? target.checked : target.value;
    if (target.id === 'assist') state.settings.assist = value;
    else Object.assign(state.settings, trainingSettings({ ...state.settings, [target.id]: value }));
    persist();
    if (target.id === 'timeControl' || target.id === 'assist') render('#' + target.id);
    else {
      if (target.type === 'number') target.value = state.settings[target.id];
      root.querySelector('#quickGame').value = currentQuickSetup(state.settings);
    }
  }
  if (target.dataset.group === 'preferences') {
    const value = target.type === 'checkbox' ? target.checked : target.value;
    state.preferences = preferences({ ...state.preferences, [target.id]: value });
    persist();
    render('#' + target.id);
  }
  if (target.id === 'resultFilter') { resultFilter = target.value; render('#resultFilter'); }
  const historyOptions = { historyColor: 'color', historyClock: 'clock', historySort: 'sort', historyFavorite: 'favorite' };
  if (Object.hasOwn(historyOptions, target.id)) {
    historyFilters[historyOptions[target.id]] = target.type === 'checkbox' ? target.checked : target.value;
    render('#' + target.id);
  }
  if (target.id === 'reviewGrade') { review.gradeFilter = target.value; render('#reviewGrade'); }
  const puzzles = { puzzleTopic: 'topic', puzzleLength: 'length', puzzleProgress: 'progress' };
  if (Object.hasOwn(puzzles, target.id)) {
    puzzleFilters[puzzles[target.id]] = target.value;
    render('#' + target.id);
  }
  if (target.id === 'practiceFilter') { practiceFilter = target.value; render('#practiceFilter'); }
  if (target.id === 'backup-file') {
    const file = target.files?.[0];
    target.value = '';
    void importData(file);
  }
  if (target.id === 'mistakes-only') {
    review.mistakesOnly = target.checked;
    render('#mistakes-only');
  }
});
root.addEventListener('cancel', () => setTimeout(() => { syncClock(); maybeAskOpponent(); }, 0), true);
root.addEventListener('toggle', ({ target }) => {
  if (target.id === 'setup-help' && target.isConnected) expandedSetup = target.open;
}, true);

function resetFilters() {
  expandedSetup = false;
  puzzleFilters = { topic: 'all', length: 'all', progress: 'all' };
  puzzleSession = null;
  studyAnalysis = null;
  studyInput = '';
  studyFeedback = '';
  bookmarkName = '';
  historyFilters = { color: 'all', clock: 'all', favorite: false, sort: 'recent', text: '' };
  resultFilter = 'all';
  historyScroll = 0;
  returnToHistory = null;
  practiceFilter = 'all';
}

document.addEventListener('keydown', (event) => {
  if (screen === 'history' && event.key === 'Enter' && event.target.id === 'history-search') {
    event.preventDefault();
    render('#history-search');
    return;
  }
  if (event.defaultPrevented || dialog.open || !['review', 'play'].includes(screen) ||
      event.metaKey || event.altKey || event.ctrlKey || event.shiftKey ||
      !['ArrowLeft', 'ArrowRight'].includes(event.key) || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return;
  const control = page.querySelector('[aria-label="' + (event.key === 'ArrowLeft' ? 'Previous position' : 'Next position') + '"]');
  if (control && !control.disabled) {
    event.preventDefault();
    control.click();
  }
});

render();
maybeAskOpponent();
