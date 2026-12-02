export function parseInfo(line) {
  const score = line.match(/\bscore (cp|mate) (-?\d+)(?: (upperbound|lowerbound))?/);
  const pv = line.match(/\bpv (.+)$/);
  if (!score || !pv || score[3]) return null;
  return {
    rank: Number(line.match(/\bmultipv (\d+)/)?.[1] || 1),
    depth: Number(line.match(/\bdepth (\d+)/)?.[1] || 0),
    score: { kind: score[1], value: Number(score[2]) },
    pv: pv[1].trim().split(/\s+/),
  };
}

function makeStockfishWorker() {
  const source = window.stockfishSource;
  const encoded = window.stockfishWasm;
  if (!source || !encoded) throw new Error('The chess engine is missing from this build.');
  const binary = atob(encoded);
  const wasm = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) wasm[index] = binary.charCodeAt(index);
  // File-backed WebKit workers cannot fetch a second blob URL. Give the
  // engine loader a local response backed by the buffer transferred to it.
  const wasmUrl = 'https://engine.chessios.invalid/stockfish.wasm';
  const bootstrap = `self.onmessage = ({ data: { wasm } }) => {
    self.onmessage = null;
    self.fetch = (request) => {
      const url = typeof request === 'string' ? request : request.url;
      if (url !== ${JSON.stringify(wasmUrl)}) return Promise.reject(new Error('Unexpected engine resource'));
      return Promise.resolve(new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } }));
    };
    ${source}
  };`;
  const jsUrl = URL.createObjectURL(new Blob([bootstrap], { type: 'text/javascript' }));
  let worker;
  try {
    worker = new Worker(jsUrl + '#' + encodeURIComponent(wasmUrl));
    worker.postMessage({ wasm: wasm.buffer }, [wasm.buffer]);
    return { worker, release: () => {
      worker.terminate();
      URL.revokeObjectURL(jsUrl);
    } };
  } catch (error) {
    worker?.terminate();
    URL.revokeObjectURL(jsUrl);
    throw error;
  }
}

export class ChessEngine {
  constructor(factory = makeStockfishWorker) {
    this.factory = factory;
    this.queue = Promise.resolve();
  }

  connect() {
    this.transport = this.factory();
    const { worker } = this.transport;
    worker.onmessage = ({ data }) => {
      for (const line of String(data).split('\n')) this.pending?.receive(line.trim());
    };
    worker.onerror = () => this.close(new Error('Stockfish could not start. Try again.'));
    worker.onmessageerror = () => this.close(new Error('Stockfish returned unreadable data.'));
  }

  close(error = new Error('The engine stopped responding. Try again.')) {
    this.pending?.fail(error);
    this.transport?.release();
    this.transport = null;
    this.ready = false;
  }

  send(command) {
    this.transport.worker.postMessage(command);
  }

  response(commands, receive, timeoutMs) {
    return new Promise((resolve, reject) => {
      const finish = (value, error) => {
        clearTimeout(timeout);
        this.pending = null;
        if (error) reject(error);
        else resolve(value);
      };
      const timeout = setTimeout(() => this.close(), timeoutMs);
      this.pending = {
        receive: (line) => {
          const value = receive(line);
          if (value !== undefined) finish(value);
        },
        fail: (error) => finish(null, error),
      };
      try {
        for (const command of commands) this.send(command);
      } catch (error) {
        this.close(error);
      }
    });
  }

  async start() {
    if (this.ready) return;
    this.connect();
    await this.response(['uci'], (line) => line === 'uciok' ? true : undefined, 15000);
    await this.response(['setoption name Hash value 16', 'isready'],
      (line) => line === 'readyok' ? true : undefined, 10000);
    this.ready = true;
  }

  search(position, style, signal) {
    const run = async () => {
      signal?.throwIfAborted();
      await this.start();
      signal?.throwIfAborted();
      const lines = new Map();
      const commands = [
        'setoption name UCI_LimitStrength value ' + Boolean(style.elo),
        'setoption name Skill Level value 20',
        'setoption name UCI_Elo value ' + (style.elo || 1320),
        'setoption name MultiPV value ' + (style.lines || 1),
        'position ' + position,
        'go ' + style.limit + (style.only ? ' searchmoves ' + style.only : ''),
      ];
      // Ending a search by terminating its worker keeps old bestmove messages out of new games.
      const cancel = () => this.close(signal.reason);
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        return await this.response(commands, (line) => {
          const info = parseInfo(line);
          if (info && info.depth >= (lines.get(info.rank)?.depth ?? 0)) lines.set(info.rank, info);
          if (line.startsWith('bestmove ')) {
            return { move: line.split(/\s+/)[1], lines: [...lines.values()].sort((a, b) => a.rank - b.rank) };
          }
        }, 20000);
      } finally {
        signal?.removeEventListener('abort', cancel);
      }
    };
    const response = this.queue.then(run);
    this.queue = response.catch(() => {});
    return response;
  }
}

export const positionCommand = (moves, ply = moves.length) =>
  'startpos' + (ply ? ' moves ' + moves.slice(0, ply).join(' ') : '');

export function playingStyle(elo) {
  if (elo >= 1320) return { elo, limit: 'movetime ' + Math.round(300 + (elo - 1320) / 4) };
  const ability = (elo - 400) / 920;
  return { lines: Math.round(8 - ability * 4), limit: 'depth ' + Math.round(4 + ability * 4) };
}

function scoreOrder(score) {
  if (score.kind === 'mate') return score.value > 0 ? 3000 - score.value : -3000 - score.value;
  return score.value;
}

export function chooseOpponentMove(result, elo, random = Math.random) {
  if (elo >= 1320 || result.lines.length < 2) return result.move;
  const top = result.lines[0];
  const temperature = 25 + (1320 - elo) * 0.24;
  const weights = result.lines.map((line, index) => {
    const gap = Math.max(0, scoreOrder(top.score) - scoreOrder(line.score));
    const allowance = elo < 850 ? (850 - elo) / 450 * 0.32 : 0;
    return Math.exp(-gap / temperature) / (1 + index / 4) + allowance;
  });
  let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [index, weight] of weights.entries()) {
    pick -= weight;
    if (pick <= 0) return result.lines[index].pv[0];
  }
  return top.pv[0];
}
