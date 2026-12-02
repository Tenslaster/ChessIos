import { boardAt, gradeMove, PIECE_NAMES, sanLine, uci } from './model.js';
import { positionCommand } from './engine.js';

const standard = { limit: 'depth 13' };
export const hintStyle = { limit: 'depth 12' };

const materialValue = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function material(board, color) {
  return board.board().flat().reduce((sum, piece) => piece
    ? sum + materialValue[piece.type] * (piece.color === color ? 1 : -1)
    : sum, 0);
}

function follow(game, row, line, distance) {
  const board = boardAt(game.moves, row.ply);
  const before = material(board, game.color);
  const moves = [];
  for (const notation of line.slice(0, distance)) moves.push(board.move(notation));
  return { moves, delta: material(board, game.color) - before };
}

export function explanation(row, game) {
  if (row.label === 'Forced') return 'You had only one legal move here.';
  if (row.playedUci === row.bestUci) return 'Stockfish also chose this move.';
  if (row.loss < 0.04) return 'Your move kept roughly the same chances as ' + row.bestSan + '.';

  const reply = row.playedLine[1];
  const gaveMate = row.playedScore.kind === 'mate' && row.playedScore.value < 0;
  const missedMate = row.bestScore.kind === 'mate' && row.bestScore.value > 0;
  if (gaveMate) {
    const lead = 'Your move allows a forced mate' + (reply ? ' starting with ' + reply : '') + '.';
    return lead + (missedMate ? ' You could force mate yourself with ' + row.bestSan + '.' : ' Compare it with ' + row.bestSan + '.');
  }
  if (missedMate) {
    const distance = row.bestScore.value;
    return row.bestSan + ' forces mate in ' + distance + (distance === 1 ? ' move.' : ' moves.') +
      (reply ? ' After ' + row.playedSan + ', the opponent instead has ' + reply + '.' : '');
  }

  const depth = Math.min(4, row.playedLine.length, row.bestLine.length);
  if (game && reply && depth >= 2) {
    const played = follow(game, row, row.playedLine, depth);
    const best = follow(game, row, row.bestLine, depth);
    const response = played.moves[1];
    if (response.captured && played.delta < best.delta) {
      const from = response.flags.includes('e') ? response.to[0] + response.from[1] : response.to;
      const lost = PIECE_NAMES[response.captured] + ' on ' + from;
      return reply + ' takes your ' + lost + '. Over the shown line, you come out ' +
        (best.delta - played.delta) + ' points of material worse off than after ' + row.bestSan + '.';
    }
    if (played.delta < best.delta && played.moves.some((move) => move.captured)) {
      return 'Follow ' + reply + ' through the next few moves. The shown line leaves you ' +
        (best.delta - played.delta) + ' points of material worse off than the line starting with ' + row.bestSan + '.';
    }
    if (/[+#]$/.test(reply)) {
      return 'The opponent can play ' + reply + ' with check, forcing you to respond. Compare that continuation with ' + row.bestSan + '.';
    }
  }
  if (reply) {
    const response = row.bestLine[1] ? ' Stockfish’s alternative starts ' + row.bestSan + ' ' + row.bestLine[1] + '.' : '';
    return 'After ' + row.playedSan + ', the opponent’s strongest reply is ' + reply + '.' + response +
      ' Replay both lines to see where your position worsens.';
  }
  return row.bestSan + ' preserved more of your winning chances in the engine’s search.';
}

export function evaluationFromPlayer(score) {
  if (score.kind === 'mate') return (score.value > 0 ? 'Mate in ' : 'Mated in ') + Math.abs(score.value);
  return (score.value > 0 ? '+' : score.value < 0 ? '−' : '') + (Math.abs(score.value) / 100).toFixed(2);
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
