import { opposite } from './model.js';
import { pieceImage } from './pieces.js';

export const MOVE_DURATION = 210;

// A null cursor follows the live game, including moves made while browsing history.
export function replayCursor(ply, moveCount) {
  return Number.isInteger(ply) && ply < moveCount ? Math.max(0, ply) : null;
}

export function adjacentMove(previous, current) {
  if (!previous || !current || previous.id !== current.id || previous.color !== current.color) return null;
  const forward = current.moves.length === previous.moves.length + 1;
  const backward = previous.moves.length === current.moves.length + 1;
  if (!forward && !backward) return null;
  const shorter = forward ? previous : current;
  const longer = forward ? current : previous;
  if (!shorter.moves.every((move, index) => move === longer.moves[index])) return null;
  return { move: longer.last, backward };
}

export function movementSquares(move, backward) {
  const pairs = [[move.from, move.to]];
  const rank = move.from[1];
  if (move.flags.includes('k')) pairs.push(['h' + rank, 'f' + rank]);
  if (move.flags.includes('q')) pairs.push(['a' + rank, 'd' + rank]);
  return backward ? pairs.map(([from, to]) => [to, from]) : pairs;
}

export function playMotion(board, { move, backward, started, duration = MOVE_DURATION }, elapsed = performance.now() - started) {
  if (elapsed >= duration || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const square = (name) => board.querySelector('[data-square="' + name + '"]');
  const slide = (element, source, target) => {
    const from = source.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const offset = 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px)';
    const animation = element.animate([
      { transform: offset },
      { transform: 'translate(0,0)' },
    ], { duration, easing: 'cubic-bezier(.18,.72,.29,1)' });
    animation.currentTime = elapsed;
    return animation;
  };

  if (move.captured && !backward) {
    const captured = move.flags.includes('e') ? move.to[0] + move.from[1] : move.to;
    const target = square(captured);
    // Build the captured piece from the move record. The final board already has the new position.
    const layer = document.createElement('span');
    layer.className = 'capture-ghost';
    layer.innerHTML = pieceImage(move.captured, opposite(move.color));
    target.append(layer);
    const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration * .65 });
    fade.currentTime = elapsed;
    fade.onfinish = () => layer.remove();
  }

  for (const [from, to] of movementSquares(move, backward)) {
    const target = square(to);
    const piece = target?.querySelector('.piece');
    if (!piece) continue;
    target.classList.add('moving');
    const animation = slide(piece, square(from), target);
    animation.onfinish = () => target.classList.remove('moving');
  }
}
