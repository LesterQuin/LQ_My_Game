import { Peer } from 'peerjs';
import { pickRandomCategory, validateCategoryAnswer } from '../data/sinkingFloorData.js';

const SF_PEER_PREFIX = 'sf-v1-';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    { urls: 'stun:openrelay.metered.ca:80' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelay',
      credential: 'openrelay'
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelay',
      credential: 'openrelay'
    }
  ]
};

export class SinkingFloorPeerManager {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.roomCode = null;
    this.playerId = null;
    this.playerName = 'Ace';
    this.maxPlayers = 8;

    this.connections = new Map();
    this.hostConn = null;

    // Authoritative Game State
    this.players = [];
    this.gameState = 'LOBBY'; // 'LOBBY' | 'TYPING' | 'REVEAL' | 'FINISHED'
    this.round = 0;
    this.roundDurationSec = 20;
    this.roundEndTime = 0;
    this.category = null; // { id, label, prompt, icon }
    this.usedCategoryIds = [];
    this.submissions = {}; // Map<playerId, { word, normalized, height }>
    this.waterLevel = 0;
    this.winner = null;
    this.messages = [];

    // Timers (host only)
    this._roundTimer = null;
    this._revealTimer = null;

    // Event Callbacks
    this.onStateUpdate = null;
    this.onPlayersUpdate = null;
    this.onToast = null;
    this.onError = null;
    this.onAnswerFeedback = null; // ({ accepted, reason, word, height })
  }

  static generateCode() {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  _clearTimers() {
    if (this._roundTimer) {
      clearTimeout(this._roundTimer);
      this._roundTimer = null;
    }
    if (this._revealTimer) {
      clearTimeout(this._revealTimer);
      this._revealTimer = null;
    }
  }

  destroy() {
    this._clearTimers();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (e) {}
      this.peer = null;
    }
    this.connections.clear();
    this.hostConn = null;
    this.players = [];
    this.gameState = 'LOBBY';
    this.round = 0;
    this.roundEndTime = 0;
    this.category = null;
    this.usedCategoryIds = [];
    this.submissions = {};
    this.waterLevel = 0;
    this.winner = null;
    this.messages = [];
  }

  leaveRoom() {
    if (this.hostConn && this.hostConn.open) {
      try {
        this.hostConn.send({ type: 'GUEST_LEAVE', playerId: this.playerId });
      } catch (e) {}
    }
    this.destroy();
  }

  createRoom({ name = 'Ace', maxPlayers = 8, roundDurationSec = 20 }) {
    this.destroy();
    this.isHost = true;
    this.roomCode = SinkingFloorPeerManager.generateCode();
    this.playerName = name.trim() || 'Ace';
    this.playerId = `player_${Math.random().toString(36).substring(2, 8)}`;
    this.maxPlayers = Math.min(8, Math.max(2, maxPlayers));
    this.roundDurationSec = roundDurationSec;

    this.players = [
      {
        id: this.playerId,
        name: this.playerName,
        isHost: true,
        alive: true,
        connected: true,
        hasSubmitted: false,
        lastWord: '',
        lastHeight: 0,
        totalHeight: 0,
        letterHistory: [],
        eliminatedRound: null,
        justSank: false
      }
    ];
    this.gameState = 'LOBBY';

    const peerId = `${SF_PEER_PREFIX}${this.roomCode.toLowerCase()}`;

    return new Promise((resolve, reject) => {
      try {
        this.peer = new Peer(peerId, { config: ICE_CONFIG, debug: 0 });

        this.peer.on('open', () => {
          this._addMessage('SYSTEM', `🌊 Room ${this.roomCode} created by ${this.playerName}.`);
          this._broadcastState();
          resolve({
            roomCode: this.roomCode,
            playerId: this.playerId,
            players: this.players.map((p) => ({ ...p }))
          });
        });

        this.peer.on('connection', (conn) => {
          this._handleHostIncomingConnection(conn);
        });

        this.peer.on('error', (err) => {
          console.error('[SinkingFloorPeer] Host Error:', err);
          if (err.type === 'unavailable-id') {
            this.createRoom({ name, maxPlayers, roundDurationSec }).then(resolve).catch(reject);
          } else {
            if (this.onError) this.onError(err.message || 'Host connection error.');
            reject(err);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  joinRoom({ roomCode, name = 'Ace' }) {
    this.destroy();
    this.isHost = false;
    this.roomCode = roomCode.toUpperCase().trim();
    this.playerName = name.trim() || 'Ace';
    this.playerId = `player_${Math.random().toString(36).substring(2, 8)}`;

    const hostPeerId = `${SF_PEER_PREFIX}${this.roomCode.toLowerCase()}`;
    const myGuestPeerId = `${SF_PEER_PREFIX}guest-${this.playerId}-${Math.random().toString(36).substring(2, 5)}`;

    return new Promise((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.destroy();
          reject(new Error('Room not found or host unreachable. Check room code.'));
        }
      }, 12000);

      try {
        this.peer = new Peer(myGuestPeerId, { config: ICE_CONFIG, debug: 0 });

        this.peer.on('open', () => {
          const conn = this.peer.connect(hostPeerId, { reliable: true });
          this.hostConn = conn;

          conn.on('open', () => {
            conn.send({
              type: 'GUEST_JOIN',
              playerId: this.playerId,
              playerName: this.playerName
            });
          });

          conn.on('data', (data) => {
            if (data.type === 'JOIN_SUCCESS') {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                resolve({ roomCode: this.roomCode, playerId: this.playerId });
              }
            } else if (data.type === 'STATE_UPDATE') {
              this._applyClientState(data.state);
            } else if (data.type === 'TOAST') {
              if (this.onToast) this.onToast(data.message, data.toastType);
            } else if (data.type === 'ANSWER_FEEDBACK') {
              if (this.onAnswerFeedback) this.onAnswerFeedback(data.feedback);
            }
          });

          conn.on('close', () => {
            if (this.onToast) this.onToast('Disconnected from host.', 'error');
          });

          conn.on('error', (err) => {
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              reject(err);
            }
          });
        });

        this.peer.on('error', (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            reject(err);
          }
        });
      } catch (err) {
        clearTimeout(timeout);
        reject(err);
      }
    });
  }

  _handleHostIncomingConnection(conn) {
    conn.on('data', (data) => {
      if (data.type === 'GUEST_JOIN') {
        if (this.gameState !== 'LOBBY') {
          conn.send({ type: 'TOAST', message: 'Match already in progress!', toastType: 'error' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        if (this.players.length >= this.maxPlayers) {
          conn.send({ type: 'TOAST', message: 'Room is full!', toastType: 'error' });
          setTimeout(() => conn.close(), 300);
          return;
        }

        const newPlayer = {
          id: data.playerId,
          name: (data.playerName || 'Ace').trim(),
          isHost: false,
          alive: true,
          connected: true,
          hasSubmitted: false,
          lastWord: '',
          lastHeight: 0,
          totalHeight: 0,
          letterHistory: [],
          eliminatedRound: null,
          justSank: false
        };

        this.players.push(newPlayer);
        this.connections.set(data.playerId, { conn, name: newPlayer.name });

        conn.send({ type: 'JOIN_SUCCESS', roomCode: this.roomCode, playerId: data.playerId });
        this._addMessage('SYSTEM', `🌊 ${newPlayer.name} stepped onto the floor!`);

        if (this.onPlayersUpdate) {
          this.onPlayersUpdate(this.players.map((p) => ({ ...p })));
        }
        this._broadcastState();
      } else if (data.type === 'SUBMIT_ANSWER') {
        this.hostSubmitAnswer(data.playerId, data.answer);
      } else if (data.type === 'CHAT_MSG') {
        this._addMessage('CHAT', data.text, data.playerName, data.playerId);
        this._broadcastState();
      } else if (data.type === 'GUEST_LEAVE') {
        this._removePlayer(data.playerId);
      }
    });

    conn.on('close', () => {
      for (const [pId, info] of this.connections.entries()) {
        if (info.conn === conn) {
          this._removePlayer(pId);
          break;
        }
      }
    });
  }

  _removePlayer(pId) {
    this.connections.delete(pId);
    const p = this.players.find((pl) => pl.id === pId);
    if (!p) return;

    if (this.gameState === 'LOBBY' || this.gameState === 'FINISHED') {
      this.players = this.players.filter((pl) => pl.id !== pId);
    } else {
      this.players = this.players.map((pl) =>
        pl.id === pId ? { ...pl, connected: false, alive: false } : pl
      );
      const aliveRemaining = this.players.filter((pl) => pl.alive && pl.connected);
      if (aliveRemaining.length <= 1 && this.gameState !== 'FINISHED') {
        this._clearTimers();
        this.gameState = 'FINISHED';
        this.winner = aliveRemaining[0] || null;
        this._addMessage('SYSTEM', `🏆 ${this.winner ? `${this.winner.name} survived and won!` : 'Match ended!'}`);
      }
    }

    this._addMessage('SYSTEM', `🚪 ${p.name} left the room.`);
    if (this.onPlayersUpdate) {
      this.onPlayersUpdate(this.players.map((pl) => ({ ...pl })));
    }
    this._broadcastState();
  }

  // --- HOST GAME ENGINE ---

  hostSetRoundDuration(sec) {
    if (!this.isHost || this.gameState !== 'LOBBY') return;
    this.roundDurationSec = sec;
    this._broadcastState();
  }

  hostStartGame() {
    if (!this.isHost || this.players.length < 2) return;
    this._clearTimers();

    this.round = 0;
    this.usedCategoryIds = [];
    this.waterLevel = 0;
    this.winner = null;

    this.players = this.players.map((p) => ({
      ...p,
      alive: true,
      hasSubmitted: false,
      lastWord: '',
      lastHeight: 0,
      totalHeight: 0,
      letterHistory: [],
      eliminatedRound: null,
      justSank: false
    }));

    this._addMessage('SYSTEM', `🎮 Sinking Floor ni Les started! Longest valid word survives!`);
    this._startNextRound();
  }

  _startNextRound() {
    this._clearTimers();
    this.round += 1;
    this.submissions = {};

    const cat = pickRandomCategory(this.usedCategoryIds);
    this.usedCategoryIds.push(cat.id);
    this.category = { id: cat.id, label: cat.label, prompt: cat.prompt, icon: cat.icon };

    this.players = this.players.map((p) => ({
      ...p,
      hasSubmitted: false,
      lastWord: p.alive ? '' : p.lastWord,
      lastHeight: p.alive ? 0 : p.lastHeight,
      letterHistory: [],
      justSank: false
    }));

    this.gameState = 'TYPING';
    this.roundEndTime = Date.now() + this.roundDurationSec * 1000;

    this._addMessage('SYSTEM', `📢 Round ${this.round}: ${cat.icon} ${cat.prompt}`);
    this._broadcastState();

    this._roundTimer = setTimeout(() => {
      this._resolveRound();
    }, this.roundDurationSec * 1000 + 250);
  }

  hostSubmitAnswer(playerId, rawAnswer) {
    if (this.gameState !== 'TYPING' || !this.category) return;

    const player = this.players.find((p) => p.id === playerId);
    if (!player || !player.alive || !player.connected) return;

    if (this.submissions[playerId]) {
      this._sendAnswerFeedback(playerId, {
        accepted: false,
        reason: 'You already locked in your answer for this round!'
      });
      return;
    }

    const result = validateCategoryAnswer(this.category.id, rawAnswer);
    if (!result.valid) {
      this._sendAnswerFeedback(playerId, {
        accepted: false,
        reason: result.reason
      });
      return;
    }

    // Prevent duplicate word in the same round
    const alreadyUsed = Object.values(this.submissions).some(
      (sub) => sub.normalized === result.normalized
    );
    if (alreadyUsed) {
      this._sendAnswerFeedback(playerId, {
        accepted: false,
        reason: `"${result.displayWord}" was already taken! Think of another!`
      });
      return;
    }

    this.submissions[playerId] = {
      word: result.displayWord,
      normalized: result.normalized,
      height: result.length
    };
    player.hasSubmitted = true;

    this._sendAnswerFeedback(playerId, {
      accepted: true,
      word: result.displayWord,
      height: result.length
    });
    this._broadcastState();

    // If all alive connected players have submitted, resolve immediately!
    const alivePlayers = this.players.filter((p) => p.alive && p.connected);
    const allSubmitted = alivePlayers.every((p) => Boolean(this.submissions[p.id]));
    if (allSubmitted && alivePlayers.length > 0) {
      this._clearTimers();
      setTimeout(() => this._resolveRound(), 600);
    }
  }

  _resolveRound() {
    if (this.gameState !== 'TYPING') return;
    this._clearTimers();

    const alivePlayers = this.players.filter((p) => p.alive && p.connected);
    if (alivePlayers.length === 0) {
      this.gameState = 'FINISHED';
      this._broadcastState();
      return;
    }

    // Apply submitted words & heights
    for (const p of alivePlayers) {
      const sub = this.submissions[p.id];
      if (sub) {
        p.lastWord = sub.word;
        p.lastHeight = sub.height;
        p.totalHeight += sub.height;
        p.letterHistory = sub.normalized.toUpperCase().split('');
      } else {
        p.lastWord = '(No answer)';
        p.lastHeight = 0;
      }
    }

    // Water progression: Round 1 = 1, Round 2 = 2, Round 3 = 4, Round 4 = 8, then +6 max per round
    if (this.round === 1) {
      this.waterLevel = 1;
    } else if (this.waterLevel < 8) {
      this.waterLevel = this.waterLevel * 2;
    } else {
      this.waterLevel += 6;
    }

    const sunkNames = [];

    // Instant Elimination: anyone whose cumulative tower height is at or below the rising water level sinks
    for (const p of alivePlayers) {
      if (p.totalHeight <= this.waterLevel) {
        p.alive = false;
        p.justSank = true;
        p.eliminatedRound = this.round;
        sunkNames.push(`${p.name} (${p.totalHeight}F)`);
      }
    }

    if (sunkNames.length > 0) {
      this._addMessage('ACTION', `🌊 Water rose to ${this.waterLevel} floors! Eliminated: ${sunkNames.join(', ')}`);
    } else {
      this._addMessage('ACTION', `🌊 Water rose to ${this.waterLevel} floors! Everyone stayed above water!`);
    }

    this.gameState = 'REVEAL';
    this._broadcastState();

    const survivors = this.players.filter((p) => p.alive && p.connected);

    this._revealTimer = setTimeout(() => {
      if (survivors.length <= 1) {
        this.gameState = 'FINISHED';
        if (survivors.length === 1) {
          this.winner = { ...survivors[0] };
          this._addMessage('SYSTEM', `🏆 ${this.winner.name} is the Last Survivor & Winner! 🎉`);
        } else {
          // Everyone sank in the final round — pick whoever had highest total letters
          const ranked = [...this.players].sort((a, b) => b.totalHeight - a.totalHeight);
          this.winner = ranked[0] ? { ...ranked[0] } : null;
          this._addMessage('SYSTEM', `🌊 Everyone sank! Tiebreak winner: ${this.winner?.name || 'None'}!`);
        }
        this._broadcastState();
      } else {
        this._startNextRound();
      }
    }, 4500);
  }

  hostNextRoundNow() {
    if (!this.isHost || this.gameState !== 'REVEAL') return;
    this._clearTimers();
    const survivors = this.players.filter((p) => p.alive && p.connected);
    if (survivors.length <= 1) {
      this.gameState = 'FINISHED';
      this.winner = survivors[0] ? { ...survivors[0] } : null;
      this._broadcastState();
    } else {
      this._startNextRound();
    }
  }

  // --- INTERNAL HELPERS ---

  _addMessage(type, text, sender = '', senderId = '') {
    this.messages.push({
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type,
      text,
      sender: sender || (type === 'SYSTEM' ? 'System' : ''),
      senderId,
      timestamp: Date.now()
    });
    if (this.messages.length > 50) {
      this.messages = this.messages.slice(-50);
    }
  }

  _sendAnswerFeedback(playerId, feedback) {
    if (playerId === this.playerId) {
      if (this.onAnswerFeedback) this.onAnswerFeedback(feedback);
    } else {
      const info = this.connections.get(playerId);
      if (info && info.conn && info.conn.open) {
        info.conn.send({ type: 'ANSWER_FEEDBACK', feedback });
      }
    }
  }

  _broadcastState() {
    const publicPlayers = this.players.map((p) => ({
      ...p,
      // Hide submitted word during TYPING so players cannot peek
      lastWord: this.gameState === 'TYPING' ? '' : p.lastWord,
      lastHeight: this.gameState === 'TYPING' ? 0 : p.lastHeight
    }));

    const publicState = {
      roomCode: this.roomCode,
      players: publicPlayers,
      gameState: this.gameState,
      round: this.round,
      roundDurationSec: this.roundDurationSec,
      roundEndTime: this.roundEndTime,
      category: this.category ? { ...this.category } : null,
      waterLevel: this.waterLevel,
      winner: this.winner ? { ...this.winner } : null,
      messages: [...this.messages]
    };

    this._applyClientState(publicState);

    for (const [, info] of this.connections.entries()) {
      if (info.conn && info.conn.open) {
        info.conn.send({ type: 'STATE_UPDATE', state: publicState });
      }
    }
  }

  _applyClientState(state) {
    this.roomCode = state.roomCode;
    this.players = (state.players || []).map((p) => ({ ...p }));
    this.gameState = state.gameState;
    this.round = state.round;
    this.roundDurationSec = state.roundDurationSec;
    this.roundEndTime = state.roundEndTime;
    this.category = state.category;
    this.waterLevel = state.waterLevel || 0;
    this.winner = state.winner;
    this.messages = [...(state.messages || [])];

    if (this.onPlayersUpdate) {
      this.onPlayersUpdate(this.players.map((p) => ({ ...p })));
    }
    if (this.onStateUpdate) {
      this.onStateUpdate({
        ...state,
        players: this.players.map((p) => ({ ...p })),
        messages: [...this.messages],
        playerId: this.playerId,
        isHost: this.isHost
      });
    }
  }

  // --- CLIENT ACTIONS ---

  submitAnswer(answer) {
    if (this.isHost) {
      this.hostSubmitAnswer(this.playerId, answer);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'SUBMIT_ANSWER', playerId: this.playerId, answer });
    }
  }

  sendChatMessage(text) {
    if (this.isHost) {
      this._addMessage('CHAT', text, this.playerName, this.playerId);
      this._broadcastState();
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: 'CHAT_MSG',
        playerId: this.playerId,
        playerName: this.playerName,
        text
      });
    }
  }
}

let sfInstance = null;
export function getSinkingFloorPeerManager() {
  if (!sfInstance) {
    sfInstance = new SinkingFloorPeerManager();
  }
  return sfInstance;
}
