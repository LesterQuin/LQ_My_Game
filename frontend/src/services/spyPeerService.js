import { Peer } from 'peerjs';
import { pickRandomSpyPair } from '../data/spyWords.js';

const SPY_PEER_PREFIX = 'spy-v1-';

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

export class SpyPeerManager {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.roomCode = null;
    this.playerId = null;
    this.playerName = 'Ace';
    this.maxPlayers = 8;

    this.connections = new Map();
    this.hostConn = null;

    // Authoritative Host State
    this.players = []; // { id, name, isHost, alive, connected, clue, hasVoted, votesReceived, revealedRole }
    this.gameState = 'LOBBY'; // 'LOBBY' | 'CLUE' | 'VOTING' | 'FINISHED'
    this.round = 0;
    this.clueRoundsBeforeVote = 2;
    this.spyMode = 'RELATED'; // 'RELATED' | 'BLANK'
    this.category = '';
    this.civilianWord = '';
    this.spyWord = '';
    this.usedPairIndices = [];

    // Private per-player maps (host only)
    this.roles = {}; // Map<playerId, 'CIVILIAN' | 'SPY'>
    this.words = {}; // Map<playerId, string>
    this.votes = {}; // Map<voterId, targetPlayerId>

    // Local player's private info
    this.myWord = '';
    this.myRole = null; // revealed only at FINISHED (or BLANK mode if SPY)

    this.currentCluePlayerId = null;
    this.lastEjected = null; // { name, wasSpy, tied }
    this.winnerSide = null; // 'CIVILIANS' | 'SPY'
    this.messages = [];

    this._resultTimer = null;

    // Callbacks
    this.onStateUpdate = null;
    this.onPlayersUpdate = null;
    this.onToast = null;
    this.onError = null;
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
    if (this._resultTimer) {
      clearTimeout(this._resultTimer);
      this._resultTimer = null;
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
    this.category = '';
    this.civilianWord = '';
    this.spyWord = '';
    this.roles = {};
    this.words = {};
    this.votes = {};
    this.myWord = '';
    this.myRole = null;
    this.currentCluePlayerId = null;
    this.lastEjected = null;
    this.winnerSide = null;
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

  createRoom({ name = 'Ace', maxPlayers = 8, spyMode = 'RELATED', clueRoundsBeforeVote = 2 }) {
    this.destroy();
    this.isHost = true;
    this.roomCode = SpyPeerManager.generateCode();
    this.playerName = name.trim() || 'Ace';
    this.playerId = `player_${Math.random().toString(36).substring(2, 8)}`;
    this.maxPlayers = Math.min(10, Math.max(3, maxPlayers));
    this.spyMode = spyMode;
    this.clueRoundsBeforeVote = Math.min(5, Math.max(1, clueRoundsBeforeVote));

    this.players = [
      {
        id: this.playerId,
        name: this.playerName,
        isHost: true,
        alive: true,
        connected: true,
        clue: '',
        hasVoted: false,
        votesReceived: 0,
        revealedRole: null
      }
    ];
    this.gameState = 'LOBBY';

    const peerId = `${SPY_PEER_PREFIX}${this.roomCode.toLowerCase()}`;

    return new Promise((resolve, reject) => {
      try {
        this.peer = new Peer(peerId, { config: ICE_CONFIG, debug: 0 });

        this.peer.on('open', () => {
          this._addMessage('SYSTEM', `🕵️ Room ${this.roomCode} created by ${this.playerName}.`);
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
          console.error('[SpyPeer] Host Error:', err);
          if (err.type === 'unavailable-id') {
            this.createRoom({ name, maxPlayers, spyMode }).then(resolve).catch(reject);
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

    const hostPeerId = `${SPY_PEER_PREFIX}${this.roomCode.toLowerCase()}`;
    const myGuestPeerId = `${SPY_PEER_PREFIX}guest-${this.playerId}-${Math.random().toString(36).substring(2, 5)}`;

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
              this._applyClientState(data.state, data.yourWord, data.yourRole);
            } else if (data.type === 'TOAST') {
              if (this.onToast) this.onToast(data.message, data.toastType);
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
          conn.send({ type: 'TOAST', message: 'Game already in progress!', toastType: 'error' });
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
          clue: '',
          hasVoted: false,
          votesReceived: 0,
          revealedRole: null
        };

        this.players.push(newPlayer);
        this.connections.set(data.playerId, { conn, name: newPlayer.name });

        conn.send({ type: 'JOIN_SUCCESS', roomCode: this.roomCode, playerId: data.playerId });
        this._addMessage('SYSTEM', `🕵️ ${newPlayer.name} joined the table.`);

        if (this.onPlayersUpdate) {
          this.onPlayersUpdate(this.players.map((p) => ({ ...p })));
        }
        this._broadcastState();
      } else if (data.type === 'SUBMIT_CLUE') {
        this.hostSubmitClue(data.playerId, data.clue);
      } else if (data.type === 'SUBMIT_VOTE') {
        this.hostSubmitVote(data.playerId, data.targetId);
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
      if (this.currentCluePlayerId === pId && this.gameState === 'CLUE') {
        this._advanceClueTurn();
      }
      this._checkWinConditions();
    }

    this._addMessage('SYSTEM', `🚪 ${p.name} left the room.`);
    if (this.onPlayersUpdate) {
      this.onPlayersUpdate(this.players.map((pl) => ({ ...pl })));
    }
    this._broadcastState();
  }

  // --- HOST GAME ENGINE ---

  hostStartGame(spyMode = this.spyMode, clueRoundsBeforeVote = this.clueRoundsBeforeVote) {
    if (!this.isHost || this.players.length < 3) return;
    this._clearTimers();

    this.spyMode = spyMode;
    this.clueRoundsBeforeVote = Math.min(5, Math.max(1, clueRoundsBeforeVote));
    this.round = 1;
    this.winnerSide = null;
    this.lastEjected = null;
    this.roles = {};
    this.words = {};
    this.votes = {};

    const pair = pickRandomSpyPair(this.usedPairIndices);
    this.usedPairIndices.push(pair.idx);
    this.category = pair.category;
    this.civilianWord = pair.civilianWord;
    this.spyWord = pair.spyWord;

    // Randomize player turn order so who goes first is random each match
    for (let i = this.players.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.players[i], this.players[j]] = [this.players[j], this.players[i]];
    }

    // Pick 1 random Spy among connected players; everyone else is INNOCENT
    const spyIndex = Math.floor(Math.random() * this.players.length);
    this.players = this.players.map((p, idx) => {
      const role = idx === spyIndex ? 'SPY' : 'INNOCENT';
      this.roles[p.id] = role;
      this.words[p.id] =
        role === 'SPY'
          ? this.spyMode === 'BLANK'
            ? 'No Word — Blend In!'
            : this.spyWord
          : this.civilianWord;

      return {
        ...p,
        alive: true,
        clue: '',
        clues: [],
        hasVoted: false,
        votesReceived: 0,
        revealedRole: null
      };
    });

    this.gameState = 'CLUE';
    this.currentCluePlayerId = this.players[0].id;

    this._addMessage(
      'SYSTEM',
      `🎮 Match started! ${this.clueRoundsBeforeVote} clue round${this.clueRoundsBeforeVote > 1 ? 's' : ''} before voting. Category: ${this.category}. 🎲 ${this.players[0].name} goes first!`
    );
    this._broadcastState();
  }

  hostSubmitClue(playerId, rawClue) {
    if (this.gameState !== 'CLUE' || this.currentCluePlayerId !== playerId) return;

    const clean = (rawClue || '').trim();
    if (!clean) {
      this._sendToast(playerId, 'Please enter a clue describing your word!', 'error');
      return;
    }

    const myWord = (this.words[playerId] || '').toLowerCase();
    if (this.roles[playerId] !== 'SPY' && myWord && clean.toLowerCase().includes(myWord)) {
      this._sendToast(playerId, "Don't type your secret word directly! Describe it instead.", 'error');
      return;
    }

    const player = this.players.find((p) => p.id === playerId);
    if (!player || !player.alive) return;

    player.clue = clean;
    player.clues = [...(player.clues || []), clean];
    this._addMessage('ACTION', `💬 [Round ${this.round}] ${player.name}: "${clean}"`);
    this._advanceClueTurn();
    this._broadcastState();
  }

  _advanceClueTurn() {
    const alive = this.players.filter((p) => p.alive && p.connected);
    const nextPending = alive.find((p) => (p.clues || []).length < this.round);

    if (nextPending) {
      this.currentCluePlayerId = nextPending.id;
    } else if (this.round < this.clueRoundsBeforeVote) {
      // Advance to the next clue round before voting
      this.round += 1;
      this.players = this.players.map((p) => ({ ...p, clue: '' }));
      this.currentCluePlayerId = alive[0] ? alive[0].id : null;
      this._addMessage('SYSTEM', `📢 Clue Round ${this.round} of ${this.clueRoundsBeforeVote}! Give another clue.`);
    } else {
      // All clue rounds finished -> move to VOTING!
      this.currentCluePlayerId = null;
      this.votes = {};
      this.players = this.players.map((p) => ({ ...p, hasVoted: false, votesReceived: 0 }));
      this.gameState = 'VOTING';
      this._addMessage('SYSTEM', '🗳️ All clue rounds done! VOTE for who you think is the Spy!');
    }
  }

  hostSubmitVote(voterId, targetId) {
    if (this.gameState !== 'VOTING') return;
    const voter = this.players.find((p) => p.id === voterId);
    const target = this.players.find((p) => p.id === targetId);
    if (!voter || !voter.alive || !target || !target.alive || voterId === targetId) return;

    this.votes[voterId] = targetId;
    voter.hasVoted = true;

    // Recalculate vote counts
    const counts = {};
    for (const tId of Object.values(this.votes)) {
      counts[tId] = (counts[tId] || 0) + 1;
    }
    this.players = this.players.map((p) => ({
      ...p,
      votesReceived: counts[p.id] || 0
    }));

    this._broadcastState();

    // If all alive connected players have voted, tally immediately!
    const alive = this.players.filter((p) => p.alive && p.connected);
    if (alive.every((p) => Boolean(this.votes[p.id]))) {
      setTimeout(() => this._resolveVotes(), 600);
    }
  }

  _resolveVotes() {
    if (this.gameState !== 'VOTING') return;

    const alive = this.players.filter((p) => p.alive && p.connected);
    const maxVotes = Math.max(0, ...alive.map((p) => p.votesReceived || 0));
    const topTargets = alive.filter((p) => (p.votesReceived || 0) === maxVotes);

    this._revealAllRoles();

    if (maxVotes === 0 || topTargets.length > 1) {
      // Tie vote -> Innocents failed to catch the Spy -> Spy Wins & Game Ends!
      this.lastEjected = { name: null, wasSpy: false, tied: true };
      this.winnerSide = 'SPY';
      this.gameState = 'FINISHED';
      this._addMessage('SYSTEM', '🤝 Vote tied! The Spy escaped and wins the game!');
      this._broadcastState();
      return;
    }

    const accused = topTargets[0];
    const wasSpy = this.roles[accused.id] === 'SPY';
    this.lastEjected = { name: accused.name, wasSpy, tied: false };
    this.winnerSide = wasSpy ? 'INNOCENTS' : 'SPY';
    this.gameState = 'FINISHED';

    this._addMessage(
      'ACTION',
      wasSpy
        ? `🚨 ${accused.name} WAS THE SPY! Innocents win!`
        : `❌ Wrong guess! ${accused.name} was INNOCENT — the Spy wins!`
    );
    this._broadcastState();
  }

  _checkWinConditions() {
    const alive = this.players.filter((p) => p.alive && p.connected);
    const aliveSpies = alive.filter((p) => this.roles[p.id] === 'SPY');
    const aliveCivilians = alive.filter((p) => this.roles[p.id] === 'CIVILIAN');

    if (aliveSpies.length === 0) {
      this.gameState = 'FINISHED';
      this.winnerSide = 'CIVILIANS';
      this._revealAllRoles();
      this._addMessage('SYSTEM', `🎉 Civilians caught the Spy! Civilian word: "${this.civilianWord}" | Spy word: "${this.spyWord}"`);
      return true;
    }

    if (aliveCivilians.length <= aliveSpies.length) {
      this.gameState = 'FINISHED';
      this.winnerSide = 'SPY';
      this._revealAllRoles();
      this._addMessage('SYSTEM', `🕵️‍♂️ The Spy survived and won! Civilian word: "${this.civilianWord}" | Spy word: "${this.spyWord}"`);
      return true;
    }

    return false;
  }

  _revealAllRoles() {
    this.players = this.players.map((p) => ({
      ...p,
      revealedRole: this.roles[p.id] || null
    }));
  }

  _startNextClueRound() {
    this._clearTimers();
    this.round += 1;
    this.votes = {};
    this.lastEjected = null;
    this.players = this.players.map((p) => ({
      ...p,
      clue: '',
      hasVoted: false,
      votesReceived: 0
    }));
    const firstAlive = this.players.find((p) => p.alive && p.connected);
    this.currentCluePlayerId = firstAlive ? firstAlive.id : null;
    this.gameState = 'CLUE';
    this._addMessage('SYSTEM', `📢 Round ${this.round}: Give a new clue for your secret word!`);
    this._broadcastState();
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
    if (this.messages.length > 60) {
      this.messages = this.messages.slice(-60);
    }
  }

  _sendToast(playerId, message, toastType = 'info') {
    if (playerId === this.playerId) {
      if (this.onToast) this.onToast(message, toastType);
    } else {
      const info = this.connections.get(playerId);
      if (info && info.conn && info.conn.open) {
        info.conn.send({ type: 'TOAST', message, toastType });
      }
    }
  }

  _broadcastState() {
    const publicState = {
      roomCode: this.roomCode,
      players: this.players.map((p) => ({ ...p })),
      gameState: this.gameState,
      round: this.round,
      clueRoundsBeforeVote: this.clueRoundsBeforeVote,
      spyMode: this.spyMode,
      category: this.category,
      currentCluePlayerId: this.currentCluePlayerId,
      lastEjected: this.lastEjected ? { ...this.lastEjected } : null,
      winnerSide: this.winnerSide,
      civilianWord: this.gameState === 'FINISHED' ? this.civilianWord : '',
      spyWord: this.gameState === 'FINISHED' ? this.spyWord : '',
      messages: [...this.messages]
    };

    const hostRole = this.roles[this.playerId] || null;
    this._applyClientState(publicState, this.words[this.playerId] || '', hostRole);

    for (const [pId, info] of this.connections.entries()) {
      if (info.conn && info.conn.open) {
        const guestRole = this.roles[pId] || null;
        info.conn.send({
          type: 'STATE_UPDATE',
          state: publicState,
          yourWord: this.words[pId] || '',
          yourRole: guestRole
        });
      }
    }
  }

  _applyClientState(state, word, role) {
    this.roomCode = state.roomCode;
    this.players = (state.players || []).map((p) => ({ ...p }));
    this.gameState = state.gameState;
    this.round = state.round;
    this.clueRoundsBeforeVote = state.clueRoundsBeforeVote || 2;
    this.spyMode = state.spyMode;
    this.category = state.category;
    this.currentCluePlayerId = state.currentCluePlayerId;
    this.lastEjected = state.lastEjected;
    this.winnerSide = state.winnerSide;
    this.messages = [...(state.messages || [])];
    if (word !== undefined) this.myWord = word;
    if (role !== undefined) this.myRole = role;

    if (this.onPlayersUpdate) {
      this.onPlayersUpdate(this.players.map((p) => ({ ...p })));
    }
    if (this.onStateUpdate) {
      this.onStateUpdate({
        ...state,
        players: this.players.map((p) => ({ ...p })),
        messages: [...this.messages],
        myWord: this.myWord,
        myRole: this.myRole,
        playerId: this.playerId,
        isHost: this.isHost
      });
    }
  }

  // --- CLIENT ACTIONS ---

  submitClue(clue) {
    if (this.isHost) {
      this.hostSubmitClue(this.playerId, clue);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'SUBMIT_CLUE', playerId: this.playerId, clue });
    }
  }

  submitVote(targetId) {
    if (this.isHost) {
      this.hostSubmitVote(this.playerId, targetId);
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'SUBMIT_VOTE', playerId: this.playerId, targetId });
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

let spyInstance = null;
export function getSpyPeerManager() {
  if (!spyInstance) {
    spyInstance = new SpyPeerManager();
  }
  return spyInstance;
}
