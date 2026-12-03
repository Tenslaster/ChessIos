import { Chess, DEFAULT_POSITION } from 'chess.js';

export const EMPTY_STUDY = DEFAULT_POSITION;
const asUci = ({ from, to, promotion }) => from + to + (promotion || '');
const coordinate = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export function checkedPosition(fen) {
  const board = new Chess(fen);
  const other = board.turn() === 'w' ? 'b' : 'w';
  const lastKing = board.board().flat().find((piece) => piece?.type === 'k' && piece.color === other);
  if (board.isAttacked(lastKing.square, board.turn())) throw new Error('The side that just moved is still in check.');
  const pieces = board.board().flat().filter(Boolean);
  for (const color of ['w', 'b']) {
    const own = pieces.filter((piece) => piece.color === color);
    if (own.length > 16 || own.filter((piece) => piece.type === 'p').length > 8) {
      throw new Error('A side has too many pieces.');
    }
    const rank = color === 'w' ? '1' : '8';
    const rights = board.getCastlingRights(color);
    for (const [side, file] of [['k', 'h'], ['q', 'a']]) {
      if (!rights[side]) continue;
      const king = board.get('e' + rank);
      const rook = board.get(file + rank);
      if (king?.type !== 'k' || king.color !== color || rook?.type !== 'r' || rook.color !== color) {
        throw new Error('Castling rights require a king and rook on their original squares.');
      }
    }
  }
  if (pieces.some((piece) => piece.type === 'p' && ['1', '8'].includes(piece.square[1]))) {
    throw new Error('A pawn on the first or eighth rank must be promoted.');
  }
  return board;
}

export function studyBoard(study) {
  const board = checkedPosition(study.fen);
  for (const move of study.moves) board.move(move);
  return board;
}

export function parseStudy(text) {
  const input = text.trim();
  if (!input || input.length > 85_000) throw new Error('Enter a FEN or a single PGN game under 85,000 characters.');
  try {
    if (/^[1-8prnbqkPRNBQK]+\//.test(input)) return { fen: checkedPosition(input).fen(), moves: [] };
    const pgn = new Chess();
    pgn.loadPgn(input);
    const history = pgn.history({ verbose: true });
    if (!history.length && !pgn.getHeaders().FEN) throw new Error('The PGN has no moves.');
    const fen = checkedPosition(history[0]?.before || pgn.getHeaders().FEN).fen();
    const moves = history.map(asUci);
    if (moves.length > 6000) throw new Error('This PGN has too many moves for Study.');
    return { fen, moves };
  } catch (error) {
    throw new Error('Could not open position. ' + (error instanceof Error ? error.message : 'Check the FEN or PGN.'));
  }
}

export function studyState(saved) {
  const state = { fen: EMPTY_STUDY, moves: [], flipped: false, bookmarks: [] };
  if (!saved) return state;
  try {
    if (!Array.isArray(saved.moves) || saved.moves.length > 6000 ||
        saved.moves.some((move) => typeof move !== 'string' || !coordinate.test(move))) throw new Error('Invalid move list');
    studyBoard(saved);
    state.fen = saved.fen;
    state.moves = saved.moves;
    state.flipped = saved.flipped === true;
  } catch {
    // A damaged working position can be discarded independently of saved positions.
  }
  if (!Array.isArray(saved.bookmarks)) return state;
  for (const item of saved.bookmarks.slice(0, 250)) {
    if (typeof item?.fen !== 'string' || typeof item.title !== 'string' || item.title.length > 50) continue;
    try {
      const fen = checkedPosition(item.fen).fen();
      if (!state.bookmarks.some((bookmark) => bookmark.fen === fen)) state.bookmarks.push({ fen, title: item.title });
    } catch {
      // Keep the other saved positions.
    }
  }
  return state;
}

export function studySharePgn(study) {
  const board = studyBoard(study);
  board.setHeader('Event', 'ChessIos Study');
  return board.pgn({ maxWidth: 76 });
}
