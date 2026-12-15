/* YaneuraOu WASM bridge for SHOGI LAB
 * Required globals from shogi.js: moveFromUSI(), moveUSI(), legalMoves()
 * Expected engine build: engine/{sse42|nosimd}/yaneuraou.js + .wasm + .worker.js
 */
'use strict';

class YaneuraOuBridge {
  constructor(options = {}) {
    this.basePath = options.basePath || './engine';
    this.variant = options.variant || 'auto';
    this.engine = null;
    this.ready = false;
    this.starting = null;
    this.searching = false;
    this._listener = null;
    this._scriptPromise = null;
  }

  static supportsSIMD() {
    if (typeof WebAssembly === 'undefined' || !WebAssembly.validate) return false;
    // Minimal WebAssembly module using the v128 type.
    const bytes = new Uint8Array([
      0,97,115,109,1,0,0,0, 1,5,1,96,0,1,123
    ]);
    try { return WebAssembly.validate(bytes); } catch (_) { return false; }
  }

  _chooseVariant() {
    if (this.variant !== 'auto') return this.variant;
    return YaneuraOuBridge.supportsSIMD() ? 'sse42' : 'nosimd';
  }

  async _loadScript(variant) {
    if (this._scriptPromise) return this._scriptPromise;
    const src = `${this.basePath}/${variant}/yaneuraou.js`;
    this._scriptPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-yaneuraou="${variant}"]`);
      if (existing) {
        if (typeof window[`YaneuraOu_${variant}`] === 'function') return resolve();
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', () => reject(new Error(`エンジンJSを読み込めません: ${src}`)), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.dataset.yaneuraou = variant;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`エンジンJSを読み込めません: ${src}`));
      document.head.appendChild(script);
    });
    return this._scriptPromise;
  }

  _waitFor(prefix, timeoutMs = 30000) {
    if (!this.engine) return Promise.reject(new Error('エンジンが起動していません。'));
    return new Promise((resolve, reject) => {
      const listener = line => {
        const value = String(line);
        if (value.startsWith(prefix)) {
          clearTimeout(timer);
          this.engine.removeMessageListener(listener);
          resolve(value);
        }
      };
      const timer = setTimeout(() => {
        this.engine.removeMessageListener(listener);
        reject(new Error(`エンジン応答がありません: ${prefix}`));
      }, timeoutMs);
      this.engine.addMessageListener(listener);
    });
  }

  async _sendAndWait(command, expected, timeoutMs) {
    const waiting = this._waitFor(expected, timeoutMs);
    this.engine.postMessage(command);
    return waiting;
  }

  async start() {
    if (this.ready) return this;
    if (this.starting) return this.starting;

    this.starting = (async () => {
      if (!globalThis.isSecureContext) {
        throw new Error('HTTPSのページで開いてください。');
      }
      if (globalThis.crossOriginIsolated !== true ||
          typeof SharedArrayBuffer === 'undefined') {
        throw new Error('Cross-Origin Isolationが有効ではありません。ページを再読み込みして確認してください。');
      }

      const variant = this._chooseVariant();
      await this._loadScript(variant);
      const factory = globalThis[`YaneuraOu_${variant}`];
      if (typeof factory !== 'function') {
        throw new Error(`YaneuraOu_${variant} が見つかりません。`);
      }

      this.engine = await factory();
      this._listener = () => {};
      this.engine.addMessageListener(this._listener);

      await this._sendAndWait('usi', 'usiok', 30000);
      this.engine.postMessage('setoption name USI_Ponder value false');
      await this._sendAndWait('isready', 'readyok', 60000);

      this.variant = variant;
      this.ready = true;
      return this;
    })();

    try {
      return await this.starting;
    } catch (error) {
      this.starting = null;
      throw error;
    }
  }

  async search(state, options = {}) {
    await this.start();
    if (this.searching) throw new Error('エンジンはすでに思考中です。');

    const movetime = Math.max(100, Number(options.movetime) || 3000);
    const sfen = shogiStateToSFEN(state);
    this.searching = true;

    try {
      this.engine.postMessage(`position sfen ${sfen}`);
      const waiting = this._waitFor('bestmove', movetime + 30000);
      this.engine.postMessage(`go movetime ${movetime}`);
      const response = await waiting;
      const bestmove = response.trim().split(/\s+/)[1];
      if (!bestmove || bestmove === '(none)' || bestmove === 'resign') return null;
      return shogiEngineMoveToLegal(bestmove, state);
    } finally {
      this.searching = false;
    }
  }

  stop() {
    if (this.engine && this.searching) this.engine.postMessage('stop');
  }

  terminate() {
    try {
      if (this.engine) this.engine.terminate();
    } finally {
      this.engine = null;
      this.ready = false;
      this.starting = null;
      this.searching = false;
      this._scriptPromise = null;
    }
  }
}

function shogiStateToSFEN(state) {
  if (!state || !Array.isArray(state.board) || !Array.isArray(state.hands)) {
    throw new Error('将棋局面データの形式が正しくありません。');
  }

  const ranks = state.board.map(row => {
    let empty = 0;
    let out = '';
    for (const piece of row) {
      if (!piece) {
        empty++;
        continue;
      }
      if (empty) {
        out += String(empty);
        empty = 0;
      }
      let letter = piece.t;
      if (piece.owner === 1) letter = letter.toLowerCase();
      if (piece.prom) out += '+';
      out += letter;
    }
    if (empty) out += String(empty);
    return out;
  }).join('/');

  const handOrder = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
  let handText = '';
  for (const side of [0, 1]) {
    for (const type of handOrder) {
      const count = Number(state.hands[side][type] || 0);
      if (!count) continue;
      const letter = side === 0 ? type : type.toLowerCase();
      handText += (count > 1 ? String(count) : '') + letter;
    }
  }

  return `${ranks} ${state.turn === 0 ? 'b' : 'w'} ${handText || '-'} ${Number(state.ply || 0) + 1}`;
}

function shogiEngineMoveToLegal(bestmove, state) {
  if (typeof moveFromUSI !== 'function' || typeof legalMoves !== 'function') {
    throw new Error('shogi.js の moveFromUSI / legalMoves が見つかりません。');
  }
  const parsed = moveFromUSI(bestmove, 0);
  if (!parsed) throw new Error(`エンジンの指し手を解析できません: ${bestmove}`);

  const legal = legalMoves(state);
  const found = legal.find(move =>
    (move.drop || '') === (parsed.drop || '') &&
    !!move.prom === !!parsed.prom &&
    move.to[0] === parsed.to[0] && move.to[1] === parsed.to[1] &&
    ((!move.from && !parsed.from) ||
      (move.from && parsed.from &&
       move.from[0] === parsed.from[0] && move.from[1] === parsed.from[1]))
  );
  if (!found) throw new Error(`エンジンの指し手が合法手にありません: ${bestmove}`);
  return found;
}

if (typeof window !== 'undefined') {
  window.YaneuraOuBridge = YaneuraOuBridge;
  window.shogiStateToSFEN = shogiStateToSFEN;
  window.shogiEngineMoveToLegal = shogiEngineMoveToLegal;
}
