import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { Chess, boardAt, finish, gradeMove, makePgn, newGame, outcome, precision, practiceQueue, restore, initialState, uci } from '../web/model.js';
import { ChessEngine, chooseOpponentMove, parseInfo, playingStyle, positionCommand } from '../web/engine.js';
import { analyzeMove, explanation } from '../web/review.js';
import { evaluationDisplay, positionEvaluation, whiteEvaluation } from '../web/evaluation.js';
import { adjacentMove, movementSquares, replayCursor } from '../web/motion.js';
import { OPENINGS, QUICK_GAMES, TIME_CONTROLS, preferences, canTakeBack, clockText, firstPlayerPly, playerMoveCount, remainingTime } from '../web/options.js';
import { hintIdeas } from '../web/coach.js';
import { createBackup, mergeBackup } from '../web/backup.js';
import { PUZZLES, calendarDay, dailyPuzzle, dailyStreak, puzzleBoard, puzzleDefense, puzzleSolutions } from '../web/puzzles.js';
import { checkedPosition, parseStudy, studyBoard, studySharePgn } from '../web/study.js';

const startingDate = new Date('2026-12-02T12:00:00Z');
const fool = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

test('standard moves, terminal results, and PGN round trip', () => {
  const board = boardAt(fool);
  assert.deepEqual(outcome(board), { winner: 'b', reason: 'Checkmate' });
  assert.deepEqual(board.history(), ['f3', 'e5', 'g4', 'Qh4#']);
  const game = finish({ ...newGame({ side: 'w', elo: 1487, assist: false }, startingDate), moves: fool }, outcome(board), startingDate);
  const pgn = makePgn(game);
  const imported = new Chess();
  imported.loadPgn(pgn);
  assert.equal(imported.fen(), board.fen());
  assert.match(pgn, /\[BlackElo "1487"\]/);
  assert.match(pgn, /0-1$/);
});

test('castling, en passant, promotion, and automatic draws', () => {
  const castle = boardAt(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1']);
  assert.equal(castle.get('f1').type, 'r');
  const ep = boardAt(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']);
  assert.equal(ep.get('d5'), undefined);
  const promotion = new Chess('8/P6k/8/8/8/8/8/4K3 w - - 0 1');
  promotion.move('a7a8n');
  assert.equal(promotion.get('a8').type, 'n');
  assert.equal(outcome(promotion).reason, 'Insufficient material');
  const repetition = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  assert.equal(outcome(boardAt([...repetition, ...repetition])).reason, 'Threefold repetition');
  assert.equal(outcome(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).reason, 'Stalemate');
  assert.equal(outcome(new Chess('7k/8/8/8/8/8/8/R3K3 w - - 100 51')).reason, 'Fifty-move rule');
});

test('precision excludes forced moves and mistake practice sorts unmastered positions', () => {
  const best = { pv: ['d2d4'], score: { kind: 'cp', value: 75 } };
  const played = { pv: ['f2f3'], score: { kind: 'cp', value: -180 } };
  const excellent = gradeMove({ move: 'd2d4', best, played: best, forced: false });
  const bad = gradeMove({ move: 'f2f3', best, played, forced: false });
  const forced = gradeMove({ move: 'd2d4', best, played: best, forced: true });
  assert.equal(excellent.accuracy, 100);
  assert.equal(bad.label, 'Blunder');
  assert.equal(forced.accuracy, null);
  assert.equal(precision([excellent, forced]), 100);
  const history = [{ id: 'game', review: { complete: true, rows: [{ ...bad, ply: 2 }, { ...bad, ply: 4 }] } }];
  assert.deepEqual(practiceQueue(history, { 'game:2': { mastered: true } }).map((item) => item.row.ply), [4, 2]);
});

test('custom strength is preserved and UCI feedback excludes unconfirmed bounds', () => {
  assert.equal(restore('{"settings":{"side":"b","elo":1743},"history":[]}').settings.elo, 1743);
  assert.equal(restore('{"settings":{"elo":4000},"history":[]}').settings.elo, 3000);
  assert.equal(playingStyle(1743).elo, 1743);
  assert.equal(playingStyle(500).elo, undefined);
  assert.equal(parseInfo('info depth 4 score cp 20 upperbound pv e2e4'), null);
  assert.deepEqual(parseInfo('info depth 8 multipv 2 score mate -3 nodes 10 pv d2d4 d7d5'), {
    depth: 8, rank: 2, score: { kind: 'mate', value: -3 }, pv: ['d2d4', 'd7d5'],
  });
  const choices = { move: 'e2e4', lines: [
    { score: { kind: 'cp', value: 20 }, pv: ['e2e4'] },
    { score: { kind: 'cp', value: 15 }, pv: ['d2d4'] },
  ] };
  assert.equal(chooseOpponentMove(choices, 400, () => 0.999), 'd2d4');
  assert.equal(chooseOpponentMove(choices, 1800, () => 0.999), 'e2e4');
});

function childWorker() {
  const stockfish = new URL('../node_modules/stockfish/src/stockfish-18-lite-single.js', import.meta.url);
  const child = spawn(process.execPath, [stockfish.pathname], { stdio: ['pipe', 'pipe', 'pipe'] });
  const stdout = createInterface({ input: child.stdout });
  const worker = { postMessage: (line) => child.stdin.write(line + '\n') };
  child.on('error', () => worker.onerror?.());
  child.stdin.on('error', () => worker.onerror?.());
  stdout.on('line', (line) => worker.onmessage?.({ data: line }));
  return { worker, release: () => { stdout.close(); child.kill(); } };
}

test('bundled Stockfish plays at custom strength and identifies a missed defense', async (t) => {
  const engine = new ChessEngine(childWorker);
  t.after(() => engine.close());
  const game = { moves: fool };
  const opening = await engine.search(positionCommand([]), playingStyle(1687));
  assert.doesNotThrow(() => new Chess().move(opening.move));
  const mistake = await analyzeMove(engine, game, 2);
  assert.equal(mistake.playedSan, 'g4');
  assert.equal(mistake.playedScore.kind, 'mate');
  assert.equal(mistake.playedLine[1], 'Qh4#');
  assert.notEqual(mistake.bestUci, mistake.playedUci);
  assert.match(explanation(mistake), /forced mate/);
});

test('a canceled engine search can be restarted', async (t) => {
  const engine = new ChessEngine(childWorker);
  t.after(() => engine.close());
  const abort = new AbortController();
  const pending = engine.search('startpos', { limit: 'depth 30' }, abort.signal);
  setTimeout(() => abort.abort(), 300);
  await assert.rejects(pending, { name: 'AbortError' });
  const { move } = await engine.search('startpos', { limit: 'depth 4' });
  assert.doesNotThrow(() => new Chess().move(move));
});

test('review evaluation follows the board orientation and handles terminal positions', () => {
  const win = whiteEvaluation({ kind: 'cp', value: 240 }, 'b');
  assert.deepEqual(win, { kind: 'cp', value: -240 });
  const whiteBottom = evaluationDisplay(win, 'w');
  const blackBottom = evaluationDisplay(win, 'b');
  assert.equal(whiteBottom.caption, 'Black +2.40');
  assert.equal(blackBottom.caption, whiteBottom.caption);
  assert.equal(whiteBottom.top, 'b');
  assert(whiteBottom.topShare > 50);
  assert.equal(whiteBottom.topShare + blackBottom.topShare, 100);
  assert.deepEqual(whiteEvaluation({ kind: 'mate', value: 3 }, 'b', true), { kind: 'mate', value: -2 });

  const row = { ply: 2, playedScore: { kind: 'mate', value: -1 }, bestScore: { kind: 'cp', value: -60 } };
  const view = { game: { color: 'w', review: { rows: [row] } }, evaluations: new Map() };
  assert.equal(positionEvaluation(boardAt(fool, 2), view, fool.slice(0, 2)).value, -60);
  assert.equal(positionEvaluation(boardAt(fool, 3), view, fool.slice(0, 3)).value, -1);
  assert.equal(evaluationDisplay(positionEvaluation(boardAt(fool), view, fool), 'w').caption, 'Black checkmates');
});

test('review coaching explains a concrete material mistake from a saved SAN continuation', () => {
  const game = { moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'h5e5'], color: 'w' };
  const row = {
    ply: 4, label: 'Blunder', loss: .55, playedUci: 'h5e5', bestUci: 'f1c4',
    playedSan: 'Qxe5+', bestSan: 'Bc4',
    playedLine: ['Qxe5+', 'Nxe5'], bestLine: ['Bc4', 'Nf6'],
    playedScore: { kind: 'cp', value: -800 }, bestScore: { kind: 'cp', value: 8 },
  };
  assert.match(explanation(row, game), /Nxe5 takes your queen on e5/);
  assert.match(explanation(row, game), /8 points of material worse off/);
  assert.match(explanation(row, game), /Bc4/);
});

test('an adjacent replay animates both castling pieces and reverses direction when going back', () => {
  const before = { id: 'replay', color: 'w', moves: ['e2e4'] };
  const after = { ...before, moves: ['e2e4', 'e8c8'], last: { from: 'e8', to: 'c8', flags: 'q' } };
  const forward = adjacentMove(before, after);
  const backward = adjacentMove(after, before);
  assert.deepEqual(movementSquares(forward.move, forward.backward), [['e8', 'c8'], ['a8', 'd8']]);
  assert.deepEqual(movementSquares(backward.move, backward.backward), [['c8', 'e8'], ['d8', 'a8']]);
  assert.equal(adjacentMove(before, { ...after, color: 'b' }), null);
  assert.equal(adjacentMove(before, { ...after, moves: ['d2d4', 'e8c8'] }), null);
});

test('opening presets are legal and their setup moves do not affect review precision or takebacks', () => {
  for (const opening of Object.keys(OPENINGS)) {
    const game = newGame({ side: 'w', elo: 1000, assist: true, opening }, startingDate);
    assert.doesNotThrow(() => boardAt(game.moves));
    assert.equal(playerMoveCount(game), 0);
    assert.equal(firstPlayerPly(game), game.moves.length);
    game.moves.push(uci(boardAt(game.moves).moves({ verbose: true })[0]));
    assert.equal(playerMoveCount(game), 1);
  }
  const black = newGame({ side: 'b', elo: 1000, opening: 'sicilian' }, startingDate);
  assert.equal(firstPlayerPly(black), 3);
  assert.equal(playerMoveCount(black), 0);
});

test('clock presets, custom bounds, display rounding and existing untimed games', () => {
  const timed = newGame({ side: 'w', elo: 1000, assist: true, timeControl: '3+2' }, startingDate);
  assert.deepEqual(timed.clock, { initial: 180000, increment: 2000, w: 180000, b: 180000 });
  assert.equal(canTakeBack(timed), false);
  assert.equal(remainingTime(timed.clock, 'w', 179200), 800);
  assert.equal(remainingTime(timed.clock, 'b', 200000), 0);
  assert.equal(clockText(800), '0:01');
  assert.equal(clockText(0), '0:00');
  assert.equal(canTakeBack({ assist: true }), true);
  const custom = newGame({ side: 'w', elo: 1000, timeControl: 'custom', minutes: 0, increment: 800 }, startingDate);
  assert.equal(custom.clock.initial, 60000);
  assert.equal(custom.clock.increment, 60000);
});

test('smart coaching gives two close distinct ideas and avoids losing a forced mate', () => {
  const board = new Chess();
  const best = { depth: 11, score: { kind: 'cp', value: 24 }, pv: ['e2e4', 'e7e5'] };
  const next = { depth: 11, score: { kind: 'cp', value: 14 }, pv: ['d2d4', 'd7d5'] };
  const hints = hintIdeas(board, [best, next], 'smart');
  assert.deepEqual(hints.map((hint) => hint.san), ['e4', 'd4']);
  assert.match(hints[0].advice, /pawn in the center/);
  assert.equal(hintIdeas(board, [best, next], 'single').length, 1);
  assert.equal(hintIdeas(board, [best, { ...next, score: { kind: 'mate', value: -2 } }], 'two').length, 1);
  assert.equal(hintIdeas(board, [best, { ...next, depth: 10 }], 'two').length, 1);
});

test('backup round trip validates games, keeps existing games and merges drill progress', () => {
  const first = finish({ ...newGame({ side: 'w', elo: 1487 }, startingDate), id: 'existing', moves: fool },
    { winner: 'b', reason: 'Checkmate' }, startingDate);
  const second = { ...first, id: 'imported' };
  const current = { ...initialState(), history: [first], drills: { 'existing:2': { attempts: 2, mastered: true } } };
  const imported = { ...initialState(), preferences: { theme: 'sage', coordinates: false }, history: [first, second],
    drills: { 'existing:2': { attempts: 3, mastered: false } } };
  const merged = mergeBackup(current, createBackup(imported));
  assert.equal(merged.added, 1);
  assert.equal(merged.state.history.length, 2);
  assert.equal(merged.state.preferences.theme, 'sage');
  assert.deepEqual(merged.state.drills['existing:2'], { attempts: 3, mastered: true });
  assert.equal(current.history.length, 1);
  assert.throws(() => mergeBackup(current, createBackup({ ...imported, history: [{ ...second, moves: ['a2h8'] }] })),
    /illegal move/);
  assert.throws(() => mergeBackup(current, '{"history":[]}'), /supported/);
});

test('new quick setups load valid combinations and settings restore from older saves', () => {
  assert.equal(Object.keys(OPENINGS).length, 33);
  assert.equal(Object.keys(TIME_CONTROLS).length, 15);
  for (const preset of Object.values(QUICK_GAMES)) {
    const game = newGame({ ...preset, side: 'w' }, startingDate);
    assert(game.elo > 0);
    assert.doesNotThrow(() => boardAt(game.moves));
    assert.equal(Boolean(game.clock), preset.timeControl !== 'none');
  }
  const selected = preferences({ theme: 'orchid', animationSpeed: '340', replaySpeed: '650',
    opponentDelay: '850', showEvaluation: false, autoQueen: true });
  assert.equal(selected.theme, 'orchid');
  assert.equal(selected.animationSpeed, 340);
  assert.equal(selected.replaySpeed, 650);
  assert.equal(selected.opponentDelay, 850);
  assert.equal(selected.showEvaluation, false);
  assert.equal(selected.autoQueen, true);
  assert.equal(restore(JSON.stringify({ history: [], settings: {} })).puzzles.days.length, 0);
});

test('every catalog puzzle has a legal forced mate and a legal defense when needed', () => {
  assert.equal(PUZZLES.length, 30);
  assert.equal(new Set(PUZZLES.map(({ fen }) => fen)).size, 30);
  for (const puzzle of PUZZLES) {
    const board = puzzleBoard(puzzle);
    assert.doesNotThrow(() => checkedPosition(puzzle.fen));
    const solutions = puzzleSolutions(board, puzzle.inMoves);
    assert(solutions.length, puzzle.id);
    for (const solution of solutions) {
      const copy = puzzleBoard(puzzle, [uci(solution)]);
      if (puzzle.inMoves === 1) assert(copy.isCheckmate(), puzzle.id);
      else {
        assert(!copy.isGameOver(), puzzle.id);
        const defense = puzzleDefense(copy);
        copy.move(defense);
        const mate = puzzleSolutions(copy, 1)[0];
        copy.move(mate);
        assert(copy.isCheckmate(), puzzle.id);
      }
    }
    assert.equal(board.fen(), puzzle.fen);
  }
});

test('daily puzzles rotate across the full catalog and count consecutive local days', () => {
  const first = new Date(2026, 11, 6, 12);
  const ids = Array.from({ length: 30 }, (_, offset) => dailyPuzzle(new Date(2026, 11, 6 + offset, 12)).id);
  assert.equal(new Set(ids).size, 30);
  const day = calendarDay(first);
  assert.equal(dailyStreak([day, day - 1, day - 2], day), 3);
  assert.equal(dailyStreak([day - 1, day - 2], day), 2);
  assert.equal(dailyStreak([day - 2], day), 0);
});

test('study imports PGN and FEN, exports a variation, and rejects impossible king positions', () => {
  const study = parseStudy('1. e4 e5 2. Nf3 Nc6');
  assert.equal(study.moves.length, 4);
  assert.match(studySharePgn(study), /e4 e5 2\. Nf3 Nc6/);
  const fen = '8/8/4k3/8/4K3/8/3Q4/8 w - - 0 1';
  const custom = parseStudy(fen);
  assert.equal(studyBoard(custom).fen(), fen);
  assert.match(studySharePgn(custom), /\[FEN "/);
  assert.throws(() => parseStudy('8/8/4k3/4K3/8/8/8/8 w - - 0 1'), /still in check/);
  assert.throws(() => parseStudy('4k3/8/8/8/8/8/8/4K3 w K - 0 1'), /original squares/);
  assert.throws(() => parseStudy('INVALID'), /Could not open position/);
});

test('backups merge puzzle records and named study positions without duplicates', () => {
  const current = initialState();
  const incoming = initialState();
  const daily = calendarDay(startingDate);
  const id = PUZZLES[0].id;
  current.puzzles.records[id] = { solved: true, clean: false, attempts: 3 };
  incoming.puzzles.records[id] = { solved: true, clean: true, attempts: 1 };
  incoming.puzzles.days = [daily];
  incoming.study.bookmarks.push({ title: 'Practice', fen: PUZZLES[0].fen });
  const merged = mergeBackup(current, createBackup(incoming)).state;
  assert.deepEqual(merged.puzzles.records[id], { solved: true, clean: true, attempts: 3 });
  assert.deepEqual(merged.puzzles.days, [daily]);
  assert.equal(merged.study.bookmarks[0].title, 'Practice');
  assert.equal(mergeBackup(merged, createBackup(incoming)).state.study.bookmarks.length, 1);
});

test('in-game replay stays anchored to an older position as the opponent adds a move', () => {
  const moves = ['e2e4', 'd7d5'];
  const cursor = replayCursor(moves.length - 1, moves.length);
  assert.equal(cursor, 1);
  moves.push('e4d5');
  assert.equal(replayCursor(cursor, moves.length), 1);
  assert.equal(boardAt(moves, cursor).get('d7').type, 'p');
  assert.equal(boardAt(moves).get('d5').color, 'w');
  assert.equal(replayCursor(moves.length, moves.length), null);
  assert.equal(replayCursor(0, moves.length), 0);
  assert.equal(replayCursor(0, 0), null);
});
