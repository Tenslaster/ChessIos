import { colorName } from './model.js';
import { PUZZLES, PUZZLE_TOPICS, dailyPuzzle, dailyStreak } from './puzzles.js';

export function puzzleListScreen(progress, list, filters, ui) {
  const { btn, selectField, escape } = ui;
  const solved = Object.values(progress.records).filter((record) => record.solved).length;
  const clean = Object.values(progress.records).filter((record) => record.clean).length;
  const daily = dailyPuzzle();
  return '<div class="page-heading"><h1>Tactics puzzles</h1><p>Find a forced mate. Every legal solution is accepted.</p></div>' +
    '<div class="summary-grid"><div class="panel stat"><span>Solved</span><strong>' + solved + ' / ' + PUZZLES.length +
    '</strong></div><div class="panel stat"><span>Unassisted</span><strong>' + clean +
    '</strong></div><div class="panel stat"><span>Daily streak</span><strong>' + dailyStreak(progress.days) + '</strong></div></div>' +
    '<section class="panel list"><div class="actions">' +
    btn('Today’s puzzle', 'daily-puzzle', { className: 'primary' }) + btn('Surprise me', 'random-puzzle') + '</div>' +
    '<p class="muted small">Today · ' + colorName(daily.fen.split(' ')[1]) + ' to mate in ' + daily.inMoves + '</p>' +
    '<div class="option-grid">' +
    selectField('Theme', 'puzzleTopic', { all: 'All themes', ...PUZZLE_TOPICS }, filters.topic, 'activity') +
    selectField('Length', 'puzzleLength', { all: 'Any length', 1: 'Mate in one', 2: 'Mate in two' }, filters.length, 'activity') +
    selectField('Progress', 'puzzleProgress', { all: 'All puzzles', new: 'Unsolved', solved: 'Solved' }, filters.progress, 'activity') +
    '</div>' + (list.length ? list.map((puzzle) => {
      const record = progress.records[puzzle.id];
      const number = Number(puzzle.id.slice(-2));
      return '<button type="button" class="list-row" data-action="open-puzzle" data-id="' + puzzle.id + '">' +
        '<span class="list-main"><strong>' + escape(PUZZLE_TOPICS[puzzle.topic]) + ' · ' + number + '</strong><small>Mate in ' +
        puzzle.inMoves + ' · ' + colorName(puzzle.fen.split(' ')[1]) + ' to play</small></span>' +
        '<span class="badge ' + (record?.solved ? 'win' : '') + '">' +
        (record?.clean ? 'Unassisted' : record?.solved ? 'Solved' : 'Play') + '</span></button>';
    }).join('') : '<p class="empty">No puzzles match these filters.</p>') + '</section>';
}

export function puzzleScreen(session, boardHtml, ui) {
  const { puzzle, daily, solved, feedback, reveal, clue, remaining } = session;
  const { btn, escape } = ui;
  return '<div class="review-top">' + btn('‹ Puzzles', 'puzzles', { className: 'quiet compact' }) + '</div>' +
    '<div class="game-layout"><section class="board-panel">' + boardHtml + '</section>' +
    '<section class="panel game-details"><h1>' + (daily ? 'Daily puzzle' : PUZZLE_TOPICS[puzzle.topic]) +
    '</h1><p class="muted">' + colorName(puzzle.fen.split(' ')[1]) +
    (solved ? ' delivered checkmate' : ' to mate in ' + remaining) + '</p><p role="status" class="feedback">' +
    escape(feedback || 'Find a move that forces checkmate.') + '</p><div class="actions">' +
    (solved ? btn('Next unsolved puzzle', 'next-puzzle', { className: 'primary' }) :
      btn('Hint', 'puzzle-clue', { disabled: Boolean(clue) }) + btn('Reveal move', 'puzzle-reveal', { disabled: Boolean(reveal) })) +
    btn('Start over', 'retry-puzzle') + '</div></section></div>';
}

export function studyScreen(data, boardHtml, board, ui) {
  const { studio, input, analysis, busy, message, bookmarkName } = data;
  const { btn, escape, movesTable } = ui;
  return '<div class="page-heading"><h1>Study board</h1><p>Explore both sides, import a position, or compare Stockfish lines.</p></div>' +
    '<div class="game-layout"><section class="board-panel">' + boardHtml + '<p class="muted small study-turn">' +
    colorName(board.turn()) + ' to move</p><div class="actions">' +
    btn('Undo move', 'study-undo', { disabled: !studio.moves.length }) + btn('Flip board', 'study-flip') +
    btn('Share FEN', 'study-share-fen') + btn('Share PGN', 'study-share-pgn') + '</div>' +
    (studio.moves.length ? movesTable(board.history(), null) : '') + '</section>' +
    '<section class="panel game-details"><h2>Analyze</h2><div class="actions">' +
    btn('Analyze this position', 'study-analyze', { className: 'primary', disabled: busy }) +
    (busy ? btn('Cancel', 'study-stop') : '') + '</div>' +
    (message ? '<p class="feedback" role="status">' + escape(message) + '</p>' : '') +
    (analysis ? '<div class="review-lines">' + analysis.map((line, index) =>
      '<div class="variation"><small>' + (index === 0 ? 'Top line' : 'Alternative') + ' · ' + escape(line.score) + '</small>' +
      '<strong>' + escape(line.san.join(' ')) + '</strong>' + btn('Play ' + escape(line.san[0]), 'study-line',
        { className: 'compact', attrs: 'data-move="' + line.move + '"' }) + '</div>').join('') + '</div>' : '') +
    '<label class="option-field"><strong>Paste FEN or PGN</strong><textarea id="study-input" rows="3" maxlength="85000" spellcheck="false">' +
    escape(input) + '</textarea></label><div class="actions">' + btn('Load position', 'study-load') +
    btn('Reset board', 'study-reset') + '</div></section></div>' +
    '<section class="panel list study-library"><h2>Saved positions</h2>' +
    '<div class="actions"><label class="option-field"><strong>Position name</strong><input id="study-name" maxlength="50" value="' +
    escape(bookmarkName) + '"></label>' + btn('Save position', 'study-save') + '</div>' +
    (studio.bookmarks.length ? studio.bookmarks.map((bookmark, index) =>
      '<div class="saved-position">' + btn(escape(bookmark.title), 'study-bookmark', { attrs: 'data-index="' + index + '"' }) +
      btn('Remove', 'study-remove', { className: 'quiet compact', attrs: 'data-index="' + index + '"' }) + '</div>').join('') :
      '<p class="empty">Save a position to come back to it later.</p>') + '</section>';
}
