import { boardAt, gradeMove, sanLine, uci } from './model.js';
import { positionCommand } from './engine.js';

const standard = { limit: 'depth 13' };
export const hintStyle = { limit: 'depth 12' };

export function explanation(row) {
  if (row.label === 'Forced') return 'You had only one legal move here.';
  if (row.playedUci === row.bestUci) return 'Stockfish also chose this move.';
  if (row.loss < 0.04) return 'Your move kept roughly the same chances as ' + row.bestSan + '.';
  if (row.bestScore.kind === 'mate' && row.bestScore.value > 0) {
    return row.bestSan + ' starts a forced mate in ' + row.bestScore.value +
      (row.bestScore.value === 1 ? ' move.' : ' moves.');
  }
  if (row.playedScore.kind === 'mate' && row.playedScore.value < 0) {
    return 'Your move allows a forced mate. Start by looking for ' + (row.playedLine[1] || 'the opponent’s strongest reply') + '.';
  }
  const reply = row.playedLine[1] ? ' After your move, look at ' + row.playedLine[1] + ' first.' : '';
  return row.bestSan + ' kept more winning chances.' + reply;
}

export async function analyzeMove(engine, game, ply, signal) {
  const board = boardAt(game.moves, ply);
  const playedUci = game.moves[ply];
  const legal = board.moves({ verbose: true });
  const position = positionCommand(game.moves, ply);
  const bestResult = await engine.search(position, standard, signal);
  const best = bestResult.lines[0];
  if (!best) throw new Error('Stockfish did not return a score. Try again.');
  const bestUci = best.pv[0];
  const played = bestUci === playedUci
    ? best
    : (await engine.search(position, { ...standard, only: playedUci }, signal)).lines[0];
  if (!played || played.pv[0] !== playedUci) throw new Error('Stockfish could not score this move. Try again.');
  const [bestLine, playedLine] = [sanLine(board, best.pv), sanLine(board, played.pv)];
  return {
    ply,
    playedUci,
    bestUci,
    playedSan: legal.find((move) => uci(move) === playedUci).san,
    bestSan: bestLine[0],
    bestScore: best.score,
    playedScore: played.score,
    bestLine,
    playedLine,
    bestPv: best.pv,
    ...gradeMove({ move: playedUci, best, played, forced: legal.length === 1 }),
  };
}
