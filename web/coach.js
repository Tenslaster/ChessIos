import { Chess, PIECE_NAMES, sanLine, winChance } from './model.js';

const central = new Set(['d4', 'e4', 'd5', 'e5']);

function moveAdvice(board, analysis) {
  const line = new Chess(board.fen());
  const move = line.move(analysis.pv[0]);
  const reply = sanLine(line, analysis.pv.slice(1, 2))[0];
  const followUp = reply ? ' Watch for ' + reply + ' in reply.' : '';
  if (analysis.score.kind === 'mate' && analysis.score.value > 0) {
    const distance = analysis.score.value;
    return 'Forces mate in ' + distance + (distance === 1 ? ' move.' : ' moves.') + followUp;
  }
  if (move.flags.includes('k') || move.flags.includes('q')) return 'Castle to shelter your king and bring the rook closer to the center.' + followUp;
  if (move.captured) return 'Captures the ' + PIECE_NAMES[move.captured] + ' on ' +
    (move.flags.includes('e') ? move.to[0] + move.from[1] : move.to) + '.' + followUp;
  if (line.isCheck()) return 'Gives check, so your opponent has to answer the threat to their king.' + followUp;
  if (move.promotion) return 'Promotes your pawn to a ' + PIECE_NAMES[move.promotion] + '.' + followUp;
  if (move.piece === 'p' && central.has(move.to)) return 'Puts a pawn in the center and contests nearby squares.' + followUp;
  if (['n', 'b'].includes(move.piece) && move.from[1] === (move.color === 'w' ? '1' : '8')) {
    return 'Brings your ' + PIECE_NAMES[move.piece] + ' out from the back rank.' + followUp;
  }
  return reply ? 'Consider the position after ' + move.san + ' ' + reply + '.' : 'This is Stockfish’s suggestion in the current position.';
}

export function hintIdeas(board, lines, mode) {
  const primary = lines[0];
  if (!primary) return [];
  const alternatives = [primary];
  const second = lines.find((line) => line.pv[0] !== primary.pv[0] && line.depth === primary.depth);
  if (mode !== 'single' && second) {
    const close = winChance(primary.score) - winChance(second.score) <= (mode === 'two' ? .18 : .08);
    const throwsMate = (primary.score.kind === 'mate' && primary.score.value > 0 &&
      !(second.score.kind === 'mate' && second.score.value > 0)) ||
      (second.score.kind === 'mate' && second.score.value < 0 &&
        !(primary.score.kind === 'mate' && primary.score.value < 0));
    if (close && !throwsMate) alternatives.push(second);
  }
  return alternatives.map((analysis) => ({
    move: analysis.pv[0],
    san: sanLine(board, analysis.pv.slice(0, 1))[0],
    advice: moveAdvice(board, analysis),
  }));
}
