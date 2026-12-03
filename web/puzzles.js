import { Chess } from 'chess.js';
import { PUZZLES } from './puzzle-catalog.js';

export { PUZZLES };
export const PUZZLE_TOPICS = {
  queen: 'Queen mates',
  rook: 'Rook mates',
  pair: 'Two-rook mates',
  minor: 'Minor-piece mates',
  promotion: 'Promotion mates',
};

export function puzzleBoard(puzzle, moves = []) {
  const board = new Chess(puzzle.fen);
  for (const move of moves) board.move(move);
  return board;
}

const isMateMove = (move) => move.san.endsWith('#');

export function puzzleSolutions(board, remaining) {
  const candidates = board.moves({ verbose: true });
  if (remaining === 1) return candidates.filter(isMateMove);
  return candidates.filter((candidate) => {
    board.move(candidate);
    const replies = board.moves({ verbose: true });
    const forced = replies.length > 0 && replies.every((reply) => {
      board.move(reply);
      const mate = board.moves({ verbose: true }).some(isMateMove);
      board.undo();
      return mate;
    });
    board.undo();
    return forced;
  });
}

export function puzzleDefense(board) {
  const replies = board.moves({ verbose: true }).map((move) => {
    board.move(move);
    const mates = puzzleSolutions(board, 1).length;
    board.undo();
    return { move, mates };
  });
  return replies.sort((a, b) => a.mates - b.mates)[0]?.move;
}

export const puzzleById = (id) => PUZZLES.find((puzzle) => puzzle.id === id);
const day = 86_400_000;

export function calendarDay(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / day);
}

export function dailyPuzzle(date = new Date()) {
  // 19 is coprime with 30, so the rotation reaches every puzzle.
  return PUZZLES[(calendarDay(date) * 19 % PUZZLES.length + PUZZLES.length) % PUZZLES.length];
}

export function dailyStreak(days, today = calendarDay()) {
  const completed = new Set(days);
  let cursor = completed.has(today) ? today : today - 1;
  let streak = 0;
  while (completed.has(cursor--)) streak++;
  return streak;
}

export function puzzleState(saved) {
  const records = {};
  for (const puzzle of PUZZLES) {
    const record = saved?.records?.[puzzle.id];
    if (!record) continue;
    records[puzzle.id] = {
      solved: record.solved === true,
      clean: record.clean === true,
      attempts: Number.isSafeInteger(record.attempts) ? Math.max(0, record.attempts) : 0,
    };
  }
  const days = Array.isArray(saved?.days) ? saved.days.filter(Number.isSafeInteger) : [];
  return { records, days: [...new Set(days)].sort((a, b) => a - b).slice(-366) };
}

export function mergePuzzles(left, right) {
  const result = puzzleState({ records: left.records, days: [...left.days, ...right.days] });
  for (const [id, record] of Object.entries(right.records)) {
    const old = result.records[id];
    result.records[id] = {
      solved: Boolean(old?.solved || record.solved),
      clean: Boolean(old?.clean || record.clean),
      attempts: Math.max(old?.attempts || 0, record.attempts),
    };
  }
  return result;
}
