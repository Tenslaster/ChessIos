import { colorName, outcome } from './model.js';

export function whiteEvaluation(score, perspective, afterMove = false) {
  if (!score) return null;
  const distance = afterMove && score.kind === 'mate' && score.value > 1 ? score.value - 1 : score.value;
  return { kind: score.kind, value: distance * (perspective === 'w' ? 1 : -1) };
}

export function positionEvaluation(board, view, moves) {
  const result = outcome(board);
  if (result) return result.winner ? { kind: 'checkmate', value: result.winner === 'w' ? 1 : -1 } :
    { kind: 'cp', value: 0 };

  const { variation, step, game } = view;
  if (variation && step <= 1) return whiteEvaluation(
    view.line === 'played' && step === 1 ? variation.playedScore : variation.bestScore,
    game.color, step === 1);
  if (!variation) {
    const rows = game.review?.rows || [];
    const upcoming = rows.find((row) => row.ply === moves.length);
    if (upcoming) return whiteEvaluation(upcoming.bestScore, game.color);
    const played = rows.find((row) => row.ply + 1 === moves.length);
    if (played) return whiteEvaluation(played.playedScore, game.color, true);
  }
  return view.evaluations.get(moves.join(' '));
}

export function evaluationDisplay(score, bottom) {
  if (score === undefined) return { topShare: 50, caption: 'Evaluating…', top: bottom === 'w' ? 'b' : 'w' };
  if (score === null) return { topShare: 50, caption: 'Evaluation unavailable', top: bottom === 'w' ? 'b' : 'w' };
  const top = bottom === 'w' ? 'b' : 'w';
  const side = colorName(score.value >= 0 ? 'w' : 'b');
  const edge = score.kind === 'cp'
    ? 46 * Math.tanh(score.value / 350)
    : (score.kind === 'checkmate' ? 50 : 46) * Math.sign(score.value);
  const topShare = 50 + (top === 'w' ? edge : -edge);
  if (score.kind === 'checkmate') return { top, topShare, caption: side + ' checkmates' };
  if (score.kind === 'mate') return { top, topShare, caption: side + ' mate in ' + Math.abs(score.value) };
  const magnitude = (Math.abs(score.value) / 100).toFixed(2);
  return { top, topShare, caption: Number(magnitude) ? side + ' +' + magnitude : 'Equal · 0.00' };
}
