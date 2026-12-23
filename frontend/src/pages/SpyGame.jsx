import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trophy,
  Users,
  Vote
} from 'lucide-react';
import { getSpyPeerManager } from '../services/spyPeerService.js';
import { HostPasscodeModal, isHostUnlocked } from '../components/PasswordGate.jsx';

const PLAYER_BADGES = [
  { emoji: '🦊', bg: '#FFEDD5', border: '#FDBA74' },
  { emoji: '🐼', bg: '#F1F5F9', border: '#CBD5E1' },
  { emoji: '🦁', bg: '#FEF3C7', border: '#FCD34D' },
  { emoji: '🐸', bg: '#DCFCE7', border: '#86EFAC' },
  { emoji: '🐙', bg: '#FCE7F3', border: '#F9A8D4' },
  { emoji: '🦄', bg: '#EDE9FE', border: '#C4B5FD' },
  { emoji: '🐨', bg: '#E0F2FE', border: '#7DD3FC' },
  { emoji: '🐯', bg: '#FEE2E2', border: '#FCA5A5' },
  { emoji: '🐧', bg: '#E0E7FF', border: '#A5B4FC' },
  { emoji: '🐝', bg: '#FEF9C3', border: '#FDE047' }
];

export function SpyGame() {
  const { initialRoom: routeRoom } = useParams();
  const [searchParams] = useSearchParams();
  const initialRoom = routeRoom || searchParams.get('room') || '';
  const navigate = useNavigate();

  const [playerName, setPlayerName] = useState(() => {
    if (initialRoom) return '';
    return sessionStorage.getItem('cc_player_name') || localStorage.getItem('matinik_player_name') || '';
  });
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [clueRoundsBeforeVote, setClueRoundsBeforeVote] = useState(2);
  const [spyMode, setSpyMode] = useState('RELATED'); // 'RELATED' | 'BLANK'
  const [joinInputCode, setJoinInputCode] = useState(initialRoom || '');

  const [onlineStatus, setOnlineStatus] = useState('idle');
  const [onlineMessage, setOnlineMessage] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [hideWord, setHideWord] = useState(false);

  // Live Match State
  const [gameState, setGameState] = useState('LOBBY');
  const [roomCode, setRoomCode] = useState(initialRoom || '');
  const [myPlayerId, setMyPlayerId] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [players, setPlayers] = useState([]);
  const [round, setRound] = useState(0);
  const [category, setCategory] = useState('');
  const [myWord, setMyWord] = useState('');
  const [myRole, setMyRole] = useState(null);
  const [currentCluePlayerId, setCurrentCluePlayerId] = useState(null);
  const [lastEjected, setLastEjected] = useState(null);
  const [winnerSide, setWinnerSide] = useState(null);
  const [civilianWord, setCivilianWord] = useState('');
  const [spyWord, setSpyWord] = useState('');
  const [messages, setMessages] = useState([]);

  const [clueInput, setClueInput] = useState('');
  const [chatInput, setChatInput] = useState('');

  const peerManagerRef = useRef(null);
  const chatBottomRef = useRef(null);

  const getPeerManager = () => {
    if (!peerManagerRef.current) {
      const pm = getSpyPeerManager();

      pm.onPlayersUpdate = (updated) => {
        setPlayers([...updated]);
      };

      pm.onStateUpdate = (state) => {
        setGameState(state.gameState);
        setRoomCode(state.roomCode);
        setPlayers([...(state.players || [])]);
        setMyPlayerId(state.playerId);
        setIsHost(state.isHost);
        setRound(state.round || 0);
        if (state.clueRoundsBeforeVote) setClueRoundsBeforeVote(state.clueRoundsBeforeVote);
        setCategory(state.category || '');
        setMyWord(state.myWord || '');
        setMyRole(state.myRole || null);
        setCurrentCluePlayerId(state.currentCluePlayerId);
        setLastEjected(state.lastEjected || null);
        setWinnerSide(state.winnerSide || null);
        setCivilianWord(state.civilianWord || '');
        setSpyWord(state.spyWord || '');
        setMessages([...(state.messages || [])]);
      };

      pm.onToast = (msg) => {
        setOnlineMessage(msg);
        setTimeout(() => setOnlineMessage(''), 4000);
      };

      pm.onError = (err) => {
        setOnlineMessage(typeof err === 'string' ? err : err.message || 'Connection error.');
      };

      peerManagerRef.current = pm;
    }
    return peerManagerRef.current;
  };

  useEffect(() => {
    if (gameState === 'FINISHED' && winnerSide) {
      try {
        confetti({ particleCount: 130, spread: 85, origin: { y: 0.55 } });
      } catch (e) {}
    }
  }, [gameState, winnerSide]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (peerManagerRef.current) {
        peerManagerRef.current.leaveRoom();
      }
    };
  }, []);

  const executeCreateRoom = async () => {
    const finalName = playerName.trim() || 'Ace';
    sessionStorage.setItem('cc_player_name', finalName);
    setPlayerName(finalName);

    setOnlineStatus('creating');
    const pm = getPeerManager();

    try {
      const res = await pm.createRoom({ name: finalName, maxPlayers, spyMode, clueRoundsBeforeVote });
      setRoomCode(res.roomCode);
      setMyPlayerId(res.playerId);
      setPlayers([...(res.players || [])]);
      setIsHost(true);
      setOnlineStatus('connected');
      navigate(`/spy/${res.roomCode}`, { replace: true });
    } catch (err) {
      setOnlineStatus('idle');
      setOnlineMessage(err.message || 'Failed to create room.');
    }
  };

  const handleHostClick = () => {
    if (isHostUnlocked()) {
      executeCreateRoom();
    } else {
      setShowPassModal(true);
    }
  };

  const handleJoinRoom = async (codeToJoin) => {
    const cleanCode = (codeToJoin || joinInputCode || '').trim().toUpperCase();
    if (!cleanCode) {
      setOnlineMessage('Please enter a room code.');
      return;
    }
    const finalName = playerName.trim() || 'Ace';
    sessionStorage.setItem('cc_player_name', finalName);
    setPlayerName(finalName);

    setOnlineStatus('joining');
    const pm = getPeerManager();

    try {
      const res = await pm.joinRoom({ roomCode: cleanCode, name: finalName });
      setRoomCode(res.roomCode);
      setMyPlayerId(res.playerId);
      setPlayers([...(pm.players || [])]);
      setIsHost(false);
      setOnlineStatus('connected');
      navigate(`/spy/${res.roomCode}`, { replace: true });
    } catch (err) {
      setOnlineStatus('idle');
      setOnlineMessage(err.message || 'Failed to join room.');
    }
  };

  const handleLeaveRoom = () => {
    if (peerManagerRef.current) {
      peerManagerRef.current.leaveRoom();
    }
    setOnlineStatus('idle');
    setGameState('LOBBY');
    setPlayers([]);
    setRoomCode('');
    navigate('/spy', { replace: true });
  };

  const handleSubmitClue = (e) => {
    e.preventDefault();
    if (!clueInput.trim()) return;
    getPeerManager().submitClue(clueInput.trim());
    setClueInput('');
  };

  const handleVote = (targetId) => {
    getPeerManager().submitVote(targetId);
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    getPeerManager().sendChatMessage(chatInput.trim());
    setChatInput('');
  };

  const handleCopyCode = () => {
    if (!roomCode) return;
    navigator.clipboard.writeText(roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyInviteLink = () => {
    if (!roomCode) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/spy/${roomCode}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const me = players.find((p) => p.id === myPlayerId);
  const amAlive = me ? me.alive : true;
  const isMyClueTurn = gameState === 'CLUE' && currentCluePlayerId === myPlayerId && amAlive;
  const currentCluePlayer = players.find((p) => p.id === currentCluePlayerId);

  return (
    <div style={{ width: '100%', maxWidth: '980px', margin: '0 auto', textAlign: 'center' }}>
      {/* Header Nav */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', padding: '0 0.5rem' }}>
        <Link to="/" className="btn-subtle" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.88rem' }}>
          <ArrowLeft size={16} />
          <span>Back to Hub</span>
        </Link>
        {onlineStatus === 'connected' && (
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="btn-subtle"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#DC2626', fontSize: '0.84rem' }}
          >
            <LogOut size={15} />
            <span>Leave Room</span>
          </button>
        )}
      </div>

      {/* Title */}
      <div style={{ marginBottom: '1.25rem' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            backgroundColor: '#EDE9FE',
            color: '#6D28D9',
            padding: '0.35rem 1rem',
            borderRadius: 'var(--radius-pill)',
            fontSize: '0.82rem',
            fontWeight: 700,
            marginBottom: '0.6rem'
          }}
        >
          <Search size={15} />
          <span>Social Deduction • Find the Impostor</span>
        </div>
        <h1 style={{ fontSize: '2.35rem', fontWeight: 900, marginBottom: '0.2rem' }}>🕵️ Spy si Les</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          Everyone describes their secret word — but 1 player has a different word. Spot the Spy and vote them out!
        </p>
      </div>

      {onlineMessage && (
        <div
          style={{
            maxWidth: '520px',
            margin: '0 auto 1rem',
            padding: '0.65rem 1rem',
            backgroundColor: '#FEF2F2',
            border: '1.5px solid #FCA5A5',
            color: '#B91C1C',
            borderRadius: 'var(--radius-md)',
            fontWeight: 700,
            fontSize: '0.88rem'
          }}
        >
          {onlineMessage}
        </div>
      )}

      {/* LANDING: CREATE OR JOIN */}
      {onlineStatus !== 'connected' && (
        <div style={{ maxWidth: '580px', margin: '0 auto' }}>
          {/* Friendly 3-Step How to Play */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '0.65rem', marginBottom: '1.1rem' }}>
            <div style={{ background: '#F5F3FF', border: '1.5px solid #DDD6FE', borderRadius: 'var(--radius-md)', padding: '0.75rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.35rem', marginBottom: '0.2rem' }}>🃏</div>
              <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#5B21B6' }}>1. Check Your Card</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Innocents share 1 word; 1 Spy gets a twist!</div>
            </div>
            <div style={{ background: '#ECFDF5', border: '1.5px solid #A7F3D0', borderRadius: 'var(--radius-md)', padding: '0.75rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.35rem', marginBottom: '0.2rem' }}>💬</div>
              <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#065F46' }}>2. Give Clues</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Describe your word without saying it out loud!</div>
            </div>
            <div style={{ background: '#FFFBEB', border: '1.5px solid #FDE68A', borderRadius: 'var(--radius-md)', padding: '0.75rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.35rem', marginBottom: '0.2rem' }}>🗳️</div>
              <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#92400E' }}>3. Vote the Spy</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Catch the Spy to win — wrong vote & Spy wins!</div>
            </div>
          </div>

          <div className="panel" style={{ maxWidth: '100%', width: '100%', margin: '0 auto', padding: '1.75rem', textAlign: 'left', borderRadius: '20px', boxShadow: '0 10px 28px rgba(109, 40, 217, 0.08)', boxSizing: 'border-box' }}>
            {initialRoom && (
              <div style={{ background: '#EDE9FE', color: '#5B21B6', padding: '0.65rem 0.9rem', borderRadius: 'var(--radius-md)', fontWeight: 800, fontSize: '0.86rem', marginBottom: '1rem', textAlign: 'center' }}>
                🎉 You're invited to Room <strong>{initialRoom}</strong>! Enter your nickname below to join.
              </div>
            )}
            <div style={{ marginBottom: '1.1rem' }}>
            <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.4rem', fontSize: '0.9rem' }}>
              Your Nickname
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Ace"
              maxLength={20}
              style={{
                width: '100%',
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius-md)',
                border: '1.5px solid var(--accent-border)',
                fontSize: '1rem',
                fontWeight: 600,
                boxSizing: 'border-box'
              }}
            />
          </div>

          {!initialRoom && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', marginBottom: '1.1rem' }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.35rem', fontSize: '0.82rem' }}>
                    Max Players
                  </label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    style={{ width: '100%', padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700, boxSizing: 'border-box' }}
                  >
                    {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>{n} Players</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.35rem', fontSize: '0.82rem' }}>
                    Clue Rounds
                  </label>
                  <select
                    value={clueRoundsBeforeVote}
                    onChange={(e) => setClueRoundsBeforeVote(Number(e.target.value))}
                    style={{ width: '100%', padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700, boxSizing: 'border-box' }}
                  >
                    <option value={1}>1 Round</option>
                    <option value={2}>2 Rounds</option>
                    <option value={3}>3 Rounds</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.35rem', fontSize: '0.82rem' }}>
                    Spy Mode
                  </label>
                  <select
                    value={spyMode}
                    onChange={(e) => setSpyMode(e.target.value)}
                    style={{ width: '100%', padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-md)', border: '1.5px solid var(--accent-border)', fontWeight: 700, boxSizing: 'border-box' }}
                  >
                    <option value="RELATED">Related Word</option>
                    <option value="BLANK">No Word (Hard)</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleHostClick}
                disabled={onlineStatus === 'creating'}
                className="btn btn-primary btn-block"
                style={{ padding: '0.9rem', fontSize: '1rem', fontWeight: 800, backgroundColor: '#6D28D9', borderColor: '#6D28D9' }}
              >
                {onlineStatus === 'creating' ? 'Creating Room...' : '🕵️ Host Spy si Les Room'}
              </button>

              <div style={{ textAlign: 'center', margin: '1rem 0', fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                — OR JOIN WITH CODE —
              </div>
            </>
          )}

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              value={joinInputCode}
              onChange={(e) => setJoinInputCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              maxLength={8}
              style={{
                flex: 1,
                padding: '0.75rem',
                borderRadius: 'var(--radius-md)',
                border: '1.5px solid var(--accent-border)',
                fontFamily: 'monospace',
                fontSize: '1rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                textAlign: 'center'
              }}
            />
            <button
              type="button"
              onClick={() => handleJoinRoom()}
              disabled={onlineStatus === 'joining'}
              className="btn btn-secondary"
              style={{ padding: '0.75rem 1.35rem', fontWeight: 800 }}
            >
              {onlineStatus === 'joining' ? 'Joining...' : 'Join'}
            </button>
          </div>
        </div>
        </div>
      )}

      {/* CONNECTED ROOM */}
      {onlineStatus === 'connected' && (
        <div
          className="panel"
          style={{
            maxWidth: '920px',
            width: '100%',
            margin: '0 auto',
            padding: '1.5rem',
            borderRadius: '22px',
            boxShadow: '0 12px 32px rgba(109, 40, 217, 0.08)',
            boxSizing: 'border-box'
          }}
        >
          {/* LOBBY */}
          {gameState === 'LOBBY' && (
            <div>
              <div
                style={{
                  background: 'linear-gradient(135deg, #F5F3FF, #EDE9FE)',
                  border: '1.5px solid #DDD6FE',
                  borderRadius: '16px',
                  padding: '1.15rem',
                  marginBottom: '1.25rem'
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#6D28D9', letterSpacing: '0.1em', marginBottom: '0.2rem' }}>
                  ROOM CODE
                </div>
                <div style={{ fontSize: '2.7rem', fontWeight: 900, letterSpacing: '0.2em', color: '#4C1D95', fontFamily: 'monospace' }}>
                  {roomCode}
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', marginTop: '0.85rem', flexWrap: 'wrap' }}>
                  <button type="button" onClick={handleCopyCode} className="btn btn-secondary" style={{ padding: '0.45rem 0.95rem', fontSize: '0.82rem', fontWeight: 700, background: '#FFF' }}>
                    <Copy size={14} />
                    <span>{copiedCode ? 'Code Copied!' : 'Copy Code'}</span>
                  </button>
                  <button type="button" onClick={handleCopyInviteLink} className="btn btn-secondary" style={{ padding: '0.45rem 0.95rem', fontSize: '0.82rem', fontWeight: 700, background: '#FFF' }}>
                    <Check size={14} />
                    <span>{copiedLink ? 'Link Copied!' : 'Copy Invite Link'}</span>
                  </button>
                </div>
              </div>

              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700, marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span>
                    <Users size={16} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                    Players ({players.length} / {maxPlayers})
                  </span>
                  <span style={{ fontSize: '0.8rem', color: '#5B21B6', background: '#F5F3FF', padding: '0.25rem 0.7rem', borderRadius: '99px', fontWeight: 700 }}>
                    {clueRoundsBeforeVote} Clue Round{clueRoundsBeforeVote > 1 ? 's' : ''} • {spyMode === 'RELATED' ? 'Related Word' : 'Blank Spy'}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.75rem' }}>
                  {players.map((p, idx) => {
                    const badge = PLAYER_BADGES[idx % PLAYER_BADGES.length];
                    return (
                      <div
                        key={p.id}
                        style={{
                          padding: '0.85rem',
                          background: p.id === myPlayerId ? badge.bg : '#FAFAFA',
                          border: `2px solid ${p.id === myPlayerId ? '#6D28D9' : badge.border}`,
                          borderRadius: '14px',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                        }}
                      >
                        <div style={{ fontSize: '1.55rem', marginBottom: '0.25rem' }}>{badge.emoji}</div>
                        <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                          {p.name} {p.isHost ? '👑' : ''}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                          {p.id === myPlayerId ? 'You' : p.isHost ? 'Host' : 'Ready'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => getPeerManager().hostStartGame(spyMode, clueRoundsBeforeVote)}
                  disabled={players.length < 3}
                  className="btn btn-primary btn-block"
                  style={{ padding: '1rem', fontSize: '1.05rem', fontWeight: 800, backgroundColor: '#6D28D9', borderColor: '#6D28D9' }}
                >
                  <Play size={18} />
                  <span>{players.length < 3 ? 'NEED AT LEAST 3 PLAYERS...' : 'ASSIGN SECRET WORDS & START'}</span>
                </button>
              ) : (
                <div style={{ padding: '1rem', background: 'var(--bg-canvas)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Waiting for Host to start the match (min 3 players)...
                </div>
              )}
            </div>
          )}

          {/* ACTIVE GAME: CLUE / VOTING */}
          {(gameState === 'CLUE' || gameState === 'VOTING') && (
            <div>
              {/* Friendly Step Progress Pills */}
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
                {Array.from({ length: clueRoundsBeforeVote }, (_, i) => i + 1).map((rNum) => {
                  const isCurrent = gameState === 'CLUE' && round === rNum;
                  const isDone = gameState === 'VOTING' || round > rNum;
                  return (
                    <span
                      key={rNum}
                      style={{
                        padding: '0.3rem 0.75rem',
                        borderRadius: '99px',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        background: isCurrent ? '#6D28D9' : isDone ? '#DCFCE7' : '#F1F5F9',
                        color: isCurrent ? '#FFF' : isDone ? '#166534' : '#64748B',
                        border: `1.5px solid ${isCurrent ? '#6D28D9' : isDone ? '#86EFAC' : '#E2E8F0'}`
                      }}
                    >
                      {isDone ? '✓ ' : ''}Clue Round {rNum}
                    </span>
                  );
                })}
                <span
                  style={{
                    padding: '0.3rem 0.75rem',
                    borderRadius: '99px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    background: gameState === 'VOTING' ? '#F59E0B' : '#F1F5F9',
                    color: gameState === 'VOTING' ? '#FFF' : '#64748B',
                    border: `1.5px solid ${gameState === 'VOTING' ? '#D97706' : '#E2E8F0'}`
                  }}
                >
                  🗳️ Final Vote
                </span>
              </div>

              {/* Secret Role & Word Card */}
              <div
                style={{
                  background:
                    !hideWord && myRole === 'SPY'
                      ? 'linear-gradient(135deg, #DC2626, #991B1B)'
                      : 'linear-gradient(135deg, #059669, #065F46)',
                  color: '#FFF',
                  borderRadius: '18px',
                  padding: '1.1rem 1.35rem',
                  marginBottom: '1rem',
                  border: `2px solid ${!hideWord && myRole === 'SPY' ? '#FCA5A5' : '#6EE7B7'}`,
                  boxShadow: '0 8px 22px rgba(15, 23, 42, 0.14)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, opacity: 0.9, letterSpacing: '0.06em' }}>
                    CATEGORY: {category.toUpperCase()}
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, marginTop: '0.2rem' }}>
                    {hideWord
                      ? '🔒 CARD HIDDEN'
                      : myRole === 'SPY'
                        ? '🕵️‍♂️ YOU ARE THE SPY!'
                        : '😇 YOU ARE INNOCENT'}
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: '0.15rem' }}>
                    {hideWord ? '🔒 ••••••••' : `🔑 Secret Word: ${myWord}`}
                  </div>
                  {!hideWord && (
                    <div style={{ fontSize: '0.76rem', opacity: 0.9, marginTop: '0.25rem' }}>
                      {myRole === 'SPY'
                        ? 'Tip: Blend in with your clues so nobody votes for you!'
                        : 'Tip: Describe your word clearly without saying it!'}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setHideWord((v) => !v)}
                  className="btn btn-secondary"
                  style={{ padding: '0.5rem 0.95rem', fontSize: '0.82rem', fontWeight: 800, borderRadius: '99px' }}
                >
                  {hideWord ? <Eye size={15} /> : <EyeOff size={15} />}
                  <span>{hideWord ? 'Show Card' : 'Hide Card'}</span>
                </button>
              </div>

              {/* Phase Banner */}
              <div
                style={{
                  padding: '0.55rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1rem',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  background:
                    gameState === 'VOTING'
                      ? '#FEF3C7'
                      : gameState === 'ROUND_RESULT'
                        ? '#FEE2E2'
                        : isMyClueTurn
                          ? '#DCFCE7'
                          : '#EDE9FE',
                  color:
                    gameState === 'VOTING'
                      ? '#92400E'
                      : gameState === 'ROUND_RESULT'
                        ? '#991B1B'
                        : isMyClueTurn
                          ? '#166534'
                          : '#5B21B6',
                  border: '1.5px solid currentColor'
                }}
              >
                {gameState === 'CLUE' &&
                  (isMyClueTurn
                    ? '👉 YOUR TURN! Type a short clue describing your word (do not say the word itself!).'
                    : `⏳ Waiting for ${currentCluePlayer?.name || 'player'} to give a clue...`)}
                {gameState === 'VOTING' &&
                  (amAlive
                    ? me?.hasVoted
                      ? '✅ Vote locked in! Waiting for others to vote...'
                      : '🗳️ VOTING TIME! Click VOTE on the player you think is the Spy!'
                    : '👻 You were ejected. Watching the remaining players vote...')}
                {gameState === 'ROUND_RESULT' &&
                  (lastEjected?.tied
                    ? '🤝 Vote tied! Nobody was ejected. Next clue round starting...'
                    : lastEjected?.wasSpy
                      ? `🚨 ${lastEjected.name} WAS THE SPY!`
                      : `💨 ${lastEjected?.name} was ejected... and was a CIVILIAN!`)}
              </div>

              {/* Players Grid with Clue Bubbles & Vote Buttons */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
                {players.map((p, idx) => {
                  const badge = PLAYER_BADGES[idx % PLAYER_BADGES.length];
                  const isTurn = gameState === 'CLUE' && p.id === currentCluePlayerId;
                  const canVoteThis = gameState === 'VOTING' && amAlive && !me?.hasVoted && p.alive && p.id !== myPlayerId;

                  return (
                    <div
                      key={p.id}
                      style={{
                        padding: '0.95rem',
                        borderRadius: '16px',
                        background: !p.alive ? '#F1F5F9' : isTurn ? '#ECFDF5' : '#FFFFFF',
                        border: isTurn
                          ? '2px solid #10B981'
                          : p.id === myPlayerId
                            ? '2px solid #6D28D9'
                            : `1.5px solid ${badge.border}`,
                        boxShadow: isTurn ? '0 6px 16px rgba(16, 185, 129, 0.16)' : '0 3px 10px rgba(15, 23, 42, 0.05)',
                        opacity: p.alive ? 1 : 0.55,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '0.55rem',
                        textAlign: 'left',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                          <span
                            style={{
                              width: '30px',
                              height: '30px',
                              borderRadius: '50%',
                              background: badge.bg,
                              border: `1.5px solid ${badge.border}`,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '1rem',
                              flexShrink: 0
                            }}
                          >
                            {p.alive ? badge.emoji : '💀'}
                          </span>
                          <span style={{ fontWeight: 800, fontSize: '0.92rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.name} {p.id === myPlayerId ? '(You)' : ''}
                          </span>
                        </div>
                        {gameState === 'VOTING' && p.votesReceived > 0 && (
                          <span style={{ background: '#DC2626', color: '#FFF', fontSize: '0.72rem', fontWeight: 900, padding: '0.15rem 0.5rem', borderRadius: '99px', flexShrink: 0 }}>
                            {p.votesReceived} vote{p.votesReceived > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      {/* Clue Bubbles (All rounds so far) */}
                      <div
                        style={{
                          padding: '0.45rem 0.65rem',
                          borderRadius: '8px',
                          background: (p.clues || []).length > 0 ? '#FFF' : 'rgba(0,0,0,0.04)',
                          border: '1px solid var(--accent-border)',
                          fontSize: '0.82rem',
                          fontWeight: (p.clues || []).length > 0 ? 700 : 500,
                          color: (p.clues || []).length > 0 ? 'var(--text-main)' : 'var(--text-muted)',
                          minHeight: '34px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.2rem',
                          justifyContent: 'center'
                        }}
                      >
                        {(p.clues || []).length > 0
                          ? p.clues.map((c, cIdx) => (
                              <div key={cIdx}>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>R{cIdx + 1}: </span>
                                “{c}”
                              </div>
                            ))
                          : isTurn
                            ? '✏️ Thinking of a clue...'
                            : 'Waiting...'}
                        {(p.clues || []).length > 0 && isTurn && (p.clues || []).length < round && (
                          <div style={{ fontSize: '0.75rem', color: '#059669' }}>✏️ Writing R{round} clue...</div>
                        )}
                      </div>

                      {canVoteThis && (
                        <button
                          type="button"
                          onClick={() => handleVote(p.id)}
                          className="btn btn-primary"
                          style={{ padding: '0.4rem', fontSize: '0.8rem', fontWeight: 800, backgroundColor: '#DC2626', borderColor: '#DC2626' }}
                        >
                          <Vote size={14} />
                          <span>VOTE SPY</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Clue Input Bar */}
              {isMyClueTurn && (
                <form onSubmit={handleSubmitClue} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    value={clueInput}
                    onChange={(e) => setClueInput(e.target.value)}
                    placeholder="Describe your word in 1 short clue..."
                    autoFocus
                    maxLength={45}
                    style={{
                      flex: '1 1 220px',
                      padding: '0.85rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      border: '2px solid #6D28D9',
                      fontSize: '1rem',
                      fontWeight: 700
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!clueInput.trim()}
                    className="btn btn-primary"
                    style={{ padding: '0.85rem 1.5rem', fontWeight: 900, backgroundColor: '#6D28D9', borderColor: '#6D28D9' }}
                  >
                    SEND CLUE
                  </button>
                </form>
              )}
            </div>
          )}

          {/* FINISHED SCREEN */}
          {gameState === 'FINISHED' && (
            <div style={{ padding: '1.25rem 0' }}>
              {winnerSide === 'INNOCENTS' ? (
                <Trophy size={54} color="#16A34A" style={{ marginBottom: '0.5rem' }} />
              ) : (
                <ShieldAlert size={54} color="#DC2626" style={{ marginBottom: '0.5rem' }} />
              )}

              <h2 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.25rem' }}>
                {winnerSide === 'INNOCENTS' ? '🎉 Innocents Caught the Spy!' : '🕵️‍♂️ Wrong Guess! The Spy Wins!'}
              </h2>
              {lastEjected && (
                <p style={{ fontWeight: 800, color: winnerSide === 'INNOCENTS' ? '#16A34A' : '#DC2626', marginBottom: '0.5rem' }}>
                  {lastEjected.tied
                    ? '🤝 Vote tied — the Spy escaped!'
                    : lastEjected.wasSpy
                      ? `🚨 Everyone voted ${lastEjected.name} — and they were the Spy!`
                      : `❌ Everyone voted ${lastEjected.name} — they were INNOCENT!`}
                </p>
              )}
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '1rem' }}>
                Innocent Word: <strong>{civilianWord}</strong> &nbsp;|&nbsp; Spy Word:{' '}
                <strong>{spyMode === 'BLANK' ? '(No Word)' : spyWord}</strong>
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxWidth: '440px', margin: '0 auto 1.5rem', textAlign: 'left' }}>
                {players.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '0.65rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      background: p.revealedRole === 'SPY' ? '#FEE2E2' : '#DCFCE7',
                      border: `1.5px solid ${p.revealedRole === 'SPY' ? '#EF4444' : '#22C55E'}`,
                      fontWeight: 800
                    }}
                  >
                    <span>{p.revealedRole === 'SPY' ? '🕵️‍♂️' : '😇'} {p.name}</span>
                    <span>{p.revealedRole === 'SPY' ? 'THE SPY' : 'INNOCENT'}</span>
                  </div>
                ))}
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => getPeerManager().hostStartGame(spyMode, clueRoundsBeforeVote)}
                  className="btn btn-primary"
                  style={{ padding: '0.85rem 2rem', fontWeight: 800, backgroundColor: '#6D28D9', borderColor: '#6D28D9' }}
                >
                  <RotateCcw size={18} />
                  <span>Play Again</span>
                </button>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Waiting for Host to start a new round...</div>
              )}
            </div>
          )}

          {/* LIVE DISCUSSION CHAT */}
          <div style={{ marginTop: '1.25rem', borderTop: '1.5px solid var(--accent-border)', paddingTop: '1rem', textAlign: 'left' }}>
            <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.45rem' }}>💬 Table Discussion & Activity</div>
            <div
              style={{
                height: '130px',
                overflowY: 'auto',
                background: 'var(--bg-canvas)',
                border: '1px solid var(--accent-border)',
                borderRadius: 'var(--radius-md)',
                padding: '0.6rem 0.75rem',
                fontSize: '0.82rem',
                marginBottom: '0.5rem'
              }}
            >
              {messages.map((m) => (
                <div key={m.id} style={{ marginBottom: '0.3rem' }}>
                  {m.type === 'CHAT' ? (
                    <span>
                      <strong>{m.sender}:</strong> {m.text}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{m.text}</span>
                  )}
                </div>
              ))}
              <div ref={chatBottomRef} />
            </div>
            <form onSubmit={handleSendChat} style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Discuss who the spy is..."
                maxLength={120}
                style={{
                  flex: 1,
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1.5px solid var(--accent-border)',
                  fontSize: '0.88rem'
                }}
              />
              <button type="submit" className="btn btn-secondary" style={{ padding: '0.5rem 0.9rem' }}>
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      <HostPasscodeModal
        isOpen={showPassModal}
        onClose={() => setShowPassModal(false)}
        onSuccess={() => {
          setShowPassModal(false);
          executeCreateRoom();
        }}
      />
    </div>
  );
}
