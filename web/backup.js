import { mergePuzzles } from './puzzles.js';
import { EMPTY_STUDY } from './study.js';
import { Chess, REVIEW_VERSION, limitElo, precision, restore, uci } from './model.js';
import { OPENINGS, firstPlayerPly, playerMoveCount, trainingSettings } from './options.js';

export const MAX_BACKUP_BYTES = 20_000_000;
const backupFormat = 'ChessIos backup';
const movePattern = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const idPattern = /^[A-Za-z0-9_-]{1,100}$/;

export function createBackup(state) {
  return JSON.stringify({ format: backupFormat, version: 1, data: state });
}

function checkedReview(saved, game, positions) {
  if (saved?.version !== REVIEW_VERSION || !Array.isArray(saved.rows) ||
      saved.rows.length > playerMoveCount(game)) return undefined;
  const score = (value) => ['cp', 'mate'].includes(value?.kind) && Number.isSafeInteger(value.value);
  try {
    for (const [index, row] of saved.rows.entries()) {
      const ply = firstPlayerPly(game) + index * 2;
      if (row.ply !== ply || row.playedUci !== game.moves[ply] || !movePattern.test(row.bestUci) ||
          !score(row.bestScore) || !score(row.playedScore) || !Number.isFinite(row.loss) ||
          row.loss < 0 || row.loss > 1 || (row.accuracy !== null &&
            (!Number.isFinite(row.accuracy) || row.accuracy < 0 || row.accuracy > 100)) ||
          !['Forced', 'Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'].includes(row.label)) return undefined;
      const allowedLine = (line, expected) => {
        if (!Array.isArray(line) || !line.length || line.length > 100) return false;
        const board = new Chess(positions[ply]);
        return line.map((notation) => uci(board.move(notation)))[0] === expected;
      };
      if (!allowedLine(row.playedLine, row.playedUci) || !allowedLine(row.bestLine, row.bestUci) ||
          !allowedLine(row.bestPv, row.bestUci) || row.playedSan !== row.playedLine[0] ||
          row.bestSan !== row.bestLine[0]) return undefined;
    }
    const complete = saved.complete === true && saved.rows.length === playerMoveCount(game);
    return { version: REVIEW_VERSION, rows: saved.rows, depth: saved.depth === 15 ? 15 : 13,
      complete, precision: complete ? precision(saved.rows) : null };
  } catch {
    return undefined;
  }
}

function readGame(game, completed) {
  if (!game || typeof game.id !== 'string' || !idPattern.test(game.id) ||
      !['w', 'b'].includes(game.color) || !Array.isArray(game.moves) || game.moves.length > 20_000 ||
      !Number.isFinite(Date.parse(game.startedAt)) ||
      (completed && (!Number.isFinite(Date.parse(game.endedAt)) ||
        ![null, 'w', 'b'].includes(game.result?.winner) || typeof game.result?.reason !== 'string'))) {
    throw new Error('The backup contains an invalid game record.');
  }
  const board = new Chess();
  const positions = [];
  for (const move of game.moves) {
    if (typeof move !== 'string' || !movePattern.test(move)) throw new Error('The backup contains an invalid move.');
    positions.push(board.fen());
    try { board.move(move); } catch { throw new Error('The backup contains an illegal move.'); }
  }
  const settings = trainingSettings(game);
  const preset = OPENINGS[settings.opening].moves;
  const openingPly = preset.every((move, index) => game.moves[index] === move) ? preset.length : 0;
  const clock = game.clock;
  if (clock && (!['w', 'b', 'initial', 'increment'].every((key) =>
      Number.isFinite(clock[key]) && clock[key] >= 0 && clock[key] <= 3_600_000_000) || clock.initial === 0)) {
    throw new Error('The backup contains an invalid clock.');
  }
  const saved = {
    ...settings, opening: openingPly ? settings.opening : 'standard', openingPly,
    id: game.id, color: game.color, elo: limitElo(game.elo), assist: game.assist !== false, moves: game.moves,
    startedAt: new Date(game.startedAt).toISOString(), flipped: game.flipped === true, clock: clock ?
      { w: clock.w, b: clock.b, initial: clock.initial, increment: clock.increment } : null,
  };
  if (!completed) return { ...saved, paused: Boolean(clock) };
  return { ...saved, endedAt: new Date(game.endedAt).toISOString(),
    result: { winner: game.result.winner, reason: game.result.reason.slice(0, 80) },
    review: checkedReview(game.review, saved, positions),
    favorite: game.favorite === true, note: typeof game.note === 'string' ? game.note.slice(0, 1500) : '' };
}

export function mergeBackup(current, text) {
  let payload;
  try { payload = JSON.parse(text); } catch { throw new Error('This file is not a ChessIos backup.'); }
  const { format, version, data } = payload || {};
  if (format !== backupFormat || version !== 1 || !Array.isArray(data?.history)) {
    throw new Error('This file is not a supported ChessIos backup.');
  }
  const imported = restore(JSON.stringify(data));
  const history = new Map(current.history.map((game) => [game.id, game]));
  let added = 0;
  for (const record of imported.history) {
    const game = readGame(record, true);
    if (current.active?.id === game.id) continue;
    const existing = history.get(game.id);
    if (!existing) {
      history.set(game.id, game);
      added++;
    } else if (game.moves.join(' ') === existing.moves.join(' ')) {
      history.set(game.id, {
        ...existing,
        review: game.review?.complete && !existing.review?.complete ? game.review : existing.review,
        favorite: Boolean(existing.favorite || game.favorite),
        note: existing.note || game.note,
      });
    }
  }
  const existingActive = current.active || (imported.active ? readGame(imported.active, false) : null);
  const active = existingActive && !history.has(existingActive.id) ? existingActive : null;
  const drills = { ...current.drills };
  for (const [key, value] of Object.entries(imported.drills || {})) {
    const [id, ply] = key.split(':');
    const game = history.get(id);
    if (!game || !/^\d+$/.test(ply || '') || Number(ply) >= game.moves.length ||
        !Number.isSafeInteger(value?.attempts) || value.attempts < 0) continue;
    drills[key] = {
      attempts: Math.max(drills[key]?.attempts || 0, value.attempts),
      mastered: Boolean(drills[key]?.mastered || value.mastered === true),
    };
  }
  const bookmarks = [...current.study.bookmarks];
  for (const bookmark of imported.study.bookmarks) {
    if (!bookmarks.some((old) => old.fen === bookmark.fen) && bookmarks.length < 250) bookmarks.push(bookmark);
  }
  const hasWorkingPosition = current.study.fen !== EMPTY_STUDY || current.study.moves.length;
  const workingStudy = hasWorkingPosition || !data.study ? current.study : imported.study;
  return {
    added,
    state: {
      ...current, history: [...history.values()].sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt)),
      active, drills, settings: imported.settings, preferences: imported.preferences,
      puzzles: mergePuzzles(current.puzzles, imported.puzzles), study: { ...workingStudy, bookmarks },
    },
  };
}
