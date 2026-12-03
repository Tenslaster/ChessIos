import { Chess } from 'chess.js';
import { puzzleState } from './puzzles.js';
import { studyState } from './study.js';
import { OPENINGS, defaultPreferences, makeClock, preferences, trainingSettings } from './options.js';

export { Chess };
export const MIN_ELO = 400;
export const MAX_ELO = 3000;
export const REVIEW_VERSION = 1;
export const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const opposite = (color) => color === 'w' ? 'b' : 'w';
export const colorName = (color) => color === 'w' ? 'White' : 'Black';
export const uci = ({ from, to, promotion }) => from + to + (promotion || '');

export function limitElo(value) {
  return Math.min(MAX_ELO, Math.max(MIN_ELO, Math.round(Number(value) || MIN_ELO)));
}

export function newGame(settings, now = new Date()) {
  const color = settings.side === 'random'
    ? (Math.random() < 0.5 ? 'w' : 'b')
    : settings.side;
  const options = trainingSettings(settings);
  const openingMoves = OPENINGS[options.opening].moves;
  return {
    ...options,
    id: globalThis.crypto?.randomUUID?.() || now.getTime() + '-' + Math.random().toString(36).slice(2),
    color,
    elo: limitElo(settings.elo),
    assist: settings.assist,
    startedAt: now.toISOString(),
    moves: [...openingMoves],
    openingPly: openingMoves.length,
    clock: makeClock(options),
  };
}

export function boardAt(moves, ply = moves.length) {
  const board = new Chess();
  for (const move of moves.slice(0, ply)) board.move(move);
  return board;
}

export function outcome(board) {
  if (board.isCheckmate()) return { winner: opposite(board.turn()), reason: 'Checkmate' };
  if (board.isStalemate()) return { winner: null, reason: 'Stalemate' };
  if (board.isInsufficientMaterial()) return { winner: null, reason: 'Insufficient material' };
  if (board.isThreefoldRepetition()) return { winner: null, reason: 'Threefold repetition' };
  if (board.isDrawByFiftyMoves()) return { winner: null, reason: 'Fifty-move rule' };
  return null;
}

export function finish(game, result, now = new Date()) {
  return { ...game, result, endedAt: now.toISOString() };
}

export function resultLabel(game) {
  if (game.result.winner === null) return 'Draw';
  return game.result.winner === game.color ? 'Win' : 'Loss';
}

export function resultCode(game) {
  if (!game.result) return '*';
  if (game.result.winner === null) return '1/2-1/2';
  return game.result.winner === 'w' ? '1-0' : '0-1';
}

export function makePgn(game) {
  const board = boardAt(game.moves);
  board.setHeader('Event', game.opening && game.opening !== 'standard' ? OPENINGS[game.opening].name : 'ChessIos practice');
  if (game.clock) board.setHeader('TimeControl', game.clock.initial / 1000 + '+' + game.clock.increment / 1000);
  board.setHeader('Site', 'ChessIos');
  board.setHeader('Date', game.startedAt.slice(0, 10).replaceAll('-', '.'));
  board.setHeader('Round', '-');
  board.setHeader('White', game.color === 'w' ? 'Player' : 'Stockfish');
  board.setHeader('Black', game.color === 'b' ? 'Player' : 'Stockfish');
  board.setHeader('Result', resultCode(game));
  board.setHeader(game.color === 'w' ? 'BlackElo' : 'WhiteElo', String(game.elo));
  return board.pgn({ maxWidth: 76 });
}

export function sanLine(board, moves) {
  const line = new Chess(board.fen());
  const san = [];
  for (const move of moves) {
    try {
      san.push(line.move(move).san);
    } catch {
      break;
    }
  }
  return san;
}

export function winChance(score) {
  if (score.kind === 'mate') return score.value > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-score.value / 175));
}

export function gradeMove({ move, best, played, forced }) {
  const same = move === best.pv[0];
  const loss = same ? 0 : Math.max(0, winChance(best.score) - winChance(played.score));
  let label = 'Best';
  if (forced) label = 'Forced';
  else if (!same && loss < 0.015) label = 'Excellent';
  else if (loss >= 0.20) label = 'Blunder';
  else if (loss >= 0.10) label = 'Mistake';
  else if (loss >= 0.04) label = 'Inaccuracy';
  else if (!same) label = 'Good';

  return { label, loss, accuracy: forced ? null : 100 * Math.exp(-4.2 * loss) };
}

export function precision(rows) {
  const scored = rows.filter(({ accuracy }) => Number.isFinite(accuracy));
  if (!scored.length) return null;
  return scored.reduce((sum, row) => sum + row.accuracy, 0) / scored.length;
}

export function practiceQueue(history, stats = {}) {
  return history.flatMap((game) => game.review?.complete
    ? game.review.rows.filter((row) => row.loss >= 0.04).map((row) => {
      const key = game.id + ':' + row.ply;
      return { game, row, key, mastered: Boolean(stats[key]?.mastered) };
    })
    : []).sort((left, right) => Number(left.mastered) - Number(right.mastered) || right.row.loss - left.row.loss);
}

export const initialState = () => ({
  settings: { side: 'w', elo: 1000, assist: true, ...trainingSettings({}) },
  preferences: defaultPreferences(),
  active: null,
  history: [],
  drills: {},
  puzzles: puzzleState(),
  study: studyState(),
});

export function restore(raw) {
  if (!raw) return initialState();
  try {
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.history)) return initialState();
    const settings = { ...initialState().settings, ...saved.settings };
    settings.side = ['w', 'b', 'random'].includes(settings.side) ? settings.side : 'w';
    settings.elo = limitElo(settings.elo);
    return { ...initialState(), ...saved,
      settings: { ...settings, ...trainingSettings(settings) },
      preferences: preferences(saved.preferences),
      puzzles: puzzleState(saved.puzzles),
      study: studyState(saved.study) };
  } catch {
    return initialState();
  }
}
