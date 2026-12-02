// Original silhouettes drawn on a 48 × 48 grid. Both colors share the same outlines.
const base = '<path class="piece-body" d="M10 36h28l3 5v2H7v-2z"/><path class="piece-detail" d="M11 39h26"/>';
const pieces = {
  p: '<path class="piece-body" d="M14 35c3-4 6-9 7-14a7 7 0 1 1 6 0c1 5 4 10 7 14z"/>' + base +
    '<path class="piece-detail" d="M16 32h16"/>',
  n: '<path class="piece-body" d="M12 36c0-8 4-13 11-18l-7 4-6-3 4-7 7-5 2-5 6 5c9 4 13 13 11 29z"/>' + base +
    '<path class="piece-detail" d="M25 12c7 3 12 11 11 19m-19-15 1 1m-5 0 1 1"/>',
  b: '<path class="piece-body" d="M14 35c1-3 4-7 5-11-4-1-6-4-6-8 0-4 6-8 10-11a3 3 0 1 1 3 0c4 3 9 7 9 11 0 4-2 7-6 8 1 4 4 8 5 11z"/>' + base +
    '<path class="piece-detail" d="m27 9-7 9m-4 4c5 3 11 3 16 0m-15 9h14"/>',
  r: '<path class="piece-body" d="M12 8h6v5h3V8h6v5h3V8h6v10l-5 4 2 13H15l2-13-5-4z"/>' + base +
    '<path class="piece-detail" d="M14 17h20m-17 6h14m-15 9h16"/>',
  q: '<path class="piece-body" d="m10 12 9 9 5-14 5 14 9-9-5 23H15z"/>' +
    '<path class="piece-body" d="M13 25c5 2 17 2 22 0l-2 10H15z"/>' +
    '<circle class="piece-body" cx="9" cy="10" r="2.5"/><circle class="piece-body" cx="24" cy="5" r="2.5"/><circle class="piece-body" cx="39" cy="10" r="2.5"/>' +
    base + '<path class="piece-detail" d="M15 30h18"/>',
  k: '<path class="piece-body" d="M21 3h6v4h5v5h-5v6h-6v-6h-5V7h5z"/>' +
    '<path class="piece-body" d="M15 35c0-5-6-9-6-15 0-4 3-7 7-7 3 0 6 2 8 5 2-3 5-5 8-5 4 0 7 3 7 7 0 6-6 10-6 15z"/>' + base +
    '<path class="piece-detail" d="M15 27c4 2 14 2 18 0m-17 5h16m-6-13-2 3-2-3"/>',
};
// Match the artwork bounds to each square's center, including the shorter pawn and rook.
const yOffsets = { p: 1.3, n: -1.5, b: -2.8, r: 1.5, q: -1.25, k: -1 };

export function pieceImage(type, color) {
  return '<svg aria-hidden="true" focusable="false" class="piece ' + color + '" viewBox="' +
    '0 ' + yOffsets[type] + ' 48 48" xmlns="http://www.w3.org/2000/svg">' + pieces[type] + '</svg>';
}
