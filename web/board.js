import { colorName, PIECE_NAMES } from './model.js';

import { pieceImage } from './pieces.js';

export { pieceImage };
const files = [...'abcdefgh'];

export function drawBoard(board, options = {}) {
  const { color = 'w', action, selected, legal = [], last, hint, hintSquares, muted, preview, disabled, showLast = true } = options;
  const visualFiles = color === 'w' ? files : [...files].reverse();
  const ranks = color === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const highlights = new Set(legal.map((move) => move.to));
  const squares = ranks.flatMap((rank, row) => visualFiles.map((file, column) => {
    const square = file + rank;
    const piece = board.get(square);
    const isTarget = highlights.has(square);
    const classes = [
      'square', (rank + files.indexOf(file)) % 2 === 0 ? 'light' : 'dark',
      showLast && last && (square === last.from || square === last.to) ? 'last' : '',
      (hintSquares?.includes(square) || (hint && (square === hint.slice(0, 2) || square === hint.slice(2, 4)))) ? 'hint' : '',
      selected === square ? 'selected' : '',
      isTarget ? (piece ? 'capture' : 'target') : '',
      piece?.type === 'k' && piece.color === board.turn() && options.inCheck ? 'check' : '',
    ].join(' ');
    const image = piece ? pieceImage(piece.type, piece.color) : '';
    const coords = muted ? '' :
      (column === 0 ? '<span class="coordinate rank" aria-hidden="true">' + rank + '</span>' : '') +
      (row === 7 ? '<span class="coordinate file" aria-hidden="true">' + file + '</span>' : '');
    if (!action) return '<div class="' + classes + '" data-square="' + square + '">' + image + coords + '</div>';
    const label = square + (piece ? ', ' + colorName(piece.color) + ' ' + PIECE_NAMES[piece.type] : ', empty');
    return '<button type="button" class="' + classes + '" data-action="' + action + '" data-square="' + square +
      '" aria-label="' + label + (isTarget ? ', legal move' : '') +
      '" aria-pressed="' + (selected === square) + '"' + (disabled ? ' disabled' : '') + '>' + image + coords + '</button>';
  })).join('');
  return '<div class="board' + (preview ? ' preview-board' : '') + '" ' +
    (preview ? 'aria-hidden="true"' : 'role="group" aria-label="Chessboard, ' + colorName(color) + ' at bottom"') +
    '>' + squares + '</div>';
}
